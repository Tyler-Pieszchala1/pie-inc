#!/usr/bin/env python3
"""Serve the site and a small cached copy of upcoming and recent launches.

Local /api/launches stays the fast path on this machine. Hosted static builds
prefer the scheduled launches.json (and a GitHub raw mirror), with Launch
Library only as a browser backup.
"""

import json
import threading
import ssl
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import Request, urlopen

try:
    import certifi
except ImportError:
    certifi = None

from launch_cache import (
    LAUNCHES_JSON,
    build_payload,
    has_hot_launch,
    read_launches_file,
    write_launches_file,
)

ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
CACHE_SECONDS = 600
HOT_CACHE_SECONDS = 60
cache = {"at": 0.0, "payload": None, "retry_at": 0.0}
fetch_lock = threading.Lock()
PAGES = (
    "index.html",
    "boot.js",
    "script.js",
    "grades.js",
    "converter.js",
    "pdf-lib.min.js",
    "pdf.min.js",
    "pdf.worker.min.js",
    "converter-formats.js",
    "libheif.js",
    "UTIF.js",
    "pako.min.js",
    "styles.css",
)
PAGE_TYPES = {
    "index.html": "text/html; charset=utf-8",
    "boot.js": "text/javascript; charset=utf-8",
    "script.js": "text/javascript; charset=utf-8",
    "grades.js": "text/javascript; charset=utf-8",
    "converter.js": "text/javascript; charset=utf-8",
    "pdf-lib.min.js": "text/javascript; charset=utf-8",
    "pdf.min.js": "text/javascript; charset=utf-8",
    "pdf.worker.min.js": "text/javascript; charset=utf-8",
    "converter-formats.js": "text/javascript; charset=utf-8",
    "libheif.js": "text/javascript; charset=utf-8",
    "UTIF.js": "text/javascript; charset=utf-8",
    "pako.min.js": "text/javascript; charset=utf-8",
    "styles.css": "text/css; charset=utf-8",
    "favicon.ico": "image/x-icon",
    "apple-touch-icon.png": "image/png",
    "launches.json": "application/json; charset=utf-8",
    "catalog.json": "application/json; charset=utf-8",
}
ALLOWED_STATIC = frozenset(PAGE_TYPES)
static_files = {}
map_cache = {}
map_gate = {"lock": threading.Lock(), "times": [], "inflight": 0}
launch_gate = {"lock": threading.Lock(), "times": {}}
MAP_MAX_INFLIGHT = 2
MAP_MAX_PER_MINUTE = 30
MAP_MAX_BYTES = 2 * 1024 * 1024
MAP_CACHE_LIMIT = 12
LAUNCH_MAX_PER_MINUTE = 30
SECURITY_HEADERS = (
    ("Content-Security-Policy",
     "default-src 'self'; "
     "img-src 'self' data: blob: https:; "
     "media-src 'self' blob:; "
     "worker-src 'self'; "
     "style-src 'self'; "
     "script-src 'self'; "
     "connect-src 'self' blob: https://ll.thespacedevs.com https://raw.githubusercontent.com; "
     "frame-ancestors 'none'; "
     "base-uri 'self'; "
     "form-action 'self'"),
    ("X-Content-Type-Options", "nosniff"),
    ("X-Frame-Options", "DENY"),
    ("Referrer-Policy", "strict-origin-when-cross-origin"),
    ("Permissions-Policy", "geolocation=(), microphone=(), camera=()"),
)


class LaunchListError(Exception):
    def __init__(self, retry_after):
        super().__init__("launch list is waiting")
        self.retry_after = max(1, int(retry_after))


def note_failure(error):
    wait = 45
    if isinstance(error, HTTPError) and error.code == 429:
        header = error.headers.get("Retry-After") if error.headers else None
        try:
            wait = int(header)
        except (TypeError, ValueError):
            wait = 90
    elif not isinstance(error, HTTPError):
        wait = 30
    wait = max(15, min(wait, 300))
    cache["retry_at"] = time.time() + wait
    print(f"launch list failed: {error}; retry in {wait}s", flush=True)
    saved = stored_list()
    if saved is not None:
        print("serving the saved launch list", flush=True)
        return as_saved(saved)
    raise LaunchListError(wait)


def stored_list():
    if cache["payload"] is not None:
        return cache["payload"]
    data = read_launches_file(LAUNCHES_JSON)
    if data is None:
        return None
    data = {
        "launches": data.get("launches") or [],
        "pastError": bool(data.get("pastError")),
    }
    cache["payload"] = data
    cache["at"] = 0.0
    return data


def as_saved(payload):
    copy = dict(payload)
    copy["stale"] = True
    return copy


def remember_saved(payload):
    try:
        write_launches_file(payload, LAUNCHES_JSON)
        static_files.pop("launches.json", None)
    except OSError as error:
        print(f"could not save launch list: {error}", flush=True)


def static_path(name):
    """Page files live in public/. JSON may also exist at the repo root."""
    public_path = PUBLIC / name
    if public_path.is_file():
        return public_path
    if name in ("launches.json", "catalog.json"):
        return ROOT / name
    return public_path


def read_page(name):
    path = static_path(name)
    last_error = None
    for _ in range(6):
        try:
            return path.read_bytes()
        except OSError as error:
            last_error = error
            time.sleep(0.15)
    raise last_error


def remember_pages():
    for name in PAGES:
        static_files[name] = read_page(name)


def load_launches():
    with fetch_lock:
        return load_launches_locked()


def fetch_fresh():
    now = time.time()
    try:
        packed = build_payload()
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError, RuntimeError) as error:
        return note_failure(error)
    payload = {
        "launches": packed.get("launches") or [],
        "pastError": bool(packed.get("pastError")),
    }
    cache["payload"] = payload
    cache["at"] = now if not payload["pastError"] else now - CACHE_SECONDS + 45
    cache["retry_at"] = 0
    remember_saved(packed)
    return payload


def start_refresh():
    if cache.get("refreshing"):
        return
    cache["refreshing"] = True

    def run():
        try:
            with fetch_lock:
                fetch_fresh()
        except LaunchListError:
            pass
        finally:
            cache["refreshing"] = False

    threading.Thread(target=run, daemon=True).start()


def cache_ttl_seconds(payload):
    if payload and has_hot_launch(payload.get("launches") or []):
        return HOT_CACHE_SECONDS
    return CACHE_SECONDS


def load_launches_locked():
    now = time.time()
    ttl = cache_ttl_seconds(cache["payload"])
    if cache["payload"] is not None and now - cache["at"] < ttl and not cache["payload"].get("stale"):
        return cache["payload"]
    saved = stored_list()
    if saved is not None:
        if cache["retry_at"] <= now:
            start_refresh()
        return as_saved(saved)
    remaining = cache["retry_at"] - now
    if remaining > 0:
        raise LaunchListError(remaining)
    return fetch_fresh()


def static_name(path):
    """Return an allowlisted static file name, or None if the path is not public."""
    if path in ("/", "/index.html"):
        return "index.html"
    if not path.startswith("/") or path.startswith("//"):
        return None
    name = path[1:]
    if not name or "/" in name or "\\" in name or ".." in name or name.startswith("."):
        return None
    if name not in ALLOWED_STATIC:
        return None
    return name


def allow_map_request():
    """Limit map proxy rate and concurrent upstream fetches."""
    now = time.time()
    with map_gate["lock"]:
        map_gate["times"] = [stamp for stamp in map_gate["times"] if now - stamp < 60]
        if len(map_gate["times"]) >= MAP_MAX_PER_MINUTE:
            return False
        if map_gate["inflight"] >= MAP_MAX_INFLIGHT:
            return False
        map_gate["times"].append(now)
        map_gate["inflight"] += 1
        return True


def release_map_request():
    with map_gate["lock"]:
        map_gate["inflight"] = max(0, map_gate["inflight"] - 1)


def allow_launch_request(client_ip):
    """Limit /api/launches requests per visitor IP."""
    now = time.time()
    key = client_ip or "unknown"
    with launch_gate["lock"]:
        stamps = [stamp for stamp in launch_gate["times"].get(key, []) if now - stamp < 60]
        if len(stamps) >= LAUNCH_MAX_PER_MINUTE:
            launch_gate["times"][key] = stamps
            return False
        stamps.append(now)
        launch_gate["times"][key] = stamps
        if len(launch_gate["times"]) > 256:
            launch_gate["times"] = {
                ip: times for ip, times in launch_gate["times"].items() if times
            }
        return True


def read_limited(response, limit):
    chunks = []
    total = 0
    while True:
        chunk = response.read(65536)
        if not chunk:
            break
        total += len(chunk)
        if total > limit:
            raise ValueError("map image too large")
        chunks.append(chunk)
    return b"".join(chunks)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def end_headers(self):
        for header, value in SECURITY_HEADERS:
            self.send_header(header, value)
        super().end_headers()

    def do_GET(self):
        self.handle_request(write_body=True)

    def do_HEAD(self):
        self.handle_request(write_body=False)

    def handle_request(self, write_body):
        path = self.path.split("?", 1)[0]
        if path == "/api/launches":
            self.send_launches(write_body=write_body)
            return
        if path == "/api/map":
            self.send_map(write_body=write_body)
            return
        name = static_name(path)
        if name is None:
            self.send_error(404, "Not found")
            return
        self.send_page(name, write_body=write_body)

    def list_directory(self, path):
        self.send_error(404, "Not found")
        return None

    def write_bytes(self, body, write_body):
        if write_body:
            self.wfile.write(body)

    def send_page(self, name, write_body=True):
        body = static_files.get(name)
        if body is None:
            try:
                body = read_page(name)
                if name not in ("launches.json", "catalog.json"):
                    static_files[name] = body
            except OSError:
                self.send_error(503, "The page file could not be read")
                return
        self.send_response(200)
        self.send_header("Content-Type", PAGE_TYPES[name])
        if name in ("launches.json", "catalog.json"):
            self.send_header("Cache-Control", "public, max-age=60")
        else:
            self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.write_bytes(body, write_body)

    def send_map(self, write_body=True):
        query = parse_qs(urlparse(self.path).query)
        try:
            south = float(query["south"][0])
            west = float(query["west"][0])
            north = float(query["north"][0])
            east = float(query["east"][0])
        except (KeyError, IndexError, TypeError, ValueError):
            self.send_error(400, "Bad map area")
            return
        if not (-85 <= south < north <= 85 and -180 <= west < east <= 180):
            self.send_error(400, "Bad map area")
            return
        if north - south > 35 or east - west > 35:
            self.send_error(400, "Bad map area")
            return

        key = (round(south, 3), round(west, 3), round(north, 3), round(east, 3))
        body = map_cache.get(key)
        if body is None:
            if not allow_map_request():
                self.send_error(429, "Map requests are limited")
                return
            params = urlencode({
                "bbox": f"{west},{south},{east},{north}",
                "bboxSR": "4326",
                "imageSR": "4326",
                "size": "1024,1024",
                "format": "jpg",
                "f": "image",
            })
            url = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?" + params
            request = Request(url, headers={"User-Agent": "first-site-launch-tracker"})
            context = ssl.create_default_context()
            if certifi is not None:
                context.load_verify_locations(certifi.where())
            try:
                with urlopen(request, timeout=20, context=context) as response:
                    body = read_limited(response, MAP_MAX_BYTES)
            except (HTTPError, URLError, TimeoutError, ValueError) as error:
                print(error)
                release_map_request()
                self.send_error(502, "Map image is unavailable")
                return
            release_map_request()
            if len(map_cache) >= MAP_CACHE_LIMIT:
                map_cache.clear()
            map_cache[key] = body

        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.write_bytes(body, write_body)

    def send_launches(self, write_body=True):
        client_ip = self.client_address[0] if self.client_address else ""
        if not allow_launch_request(client_ip):
            body = json.dumps({
                "error": "Launch list requests are limited.",
                "retryAfter": 30,
            }).encode("utf-8")
            self.send_response(429)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Retry-After", "30")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.write_bytes(body, write_body)
            return

        try:
            body = json.dumps(load_launches()).encode("utf-8")
            status = 200
        except LaunchListError as error:
            body = json.dumps({
                "error": "Launch list is unavailable right now.",
                "retryAfter": error.retry_after,
            }).encode("utf-8")
            status = 503
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as error:
            body = json.dumps({"error": "Launch list is unavailable right now."}).encode("utf-8")
            status = 502
            print(error, flush=True)

        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.write_bytes(body, write_body)


if __name__ == "__main__":
    remember_pages()
    server = ThreadingHTTPServer(("127.0.0.1", 8765), Handler)
    print("Launch tracker at http://127.0.0.1:8765", flush=True)
    server.serve_forever()

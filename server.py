#!/usr/bin/env python3
"""Serve the site and a small cached copy of upcoming and recent launches.

The launch database does not allow a browser page to request it directly,
so this local server asks for the list and hands the useful parts to the page.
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

ROOT = Path(__file__).resolve().parent
UPCOMING_API = "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=40&mode=detailed"
PREVIOUS_API = "https://ll.thespacedevs.com/2.2.0/launch/previous/?limit=30&mode=detailed"
CACHE_SECONDS = 600
cache = {"at": 0.0, "payload": None, "retry_at": 0.0}
fetch_lock = threading.Lock()
PAGES = ("index.html", "script.js", "grades.js", "styles.css")
PAGE_TYPES = {
    "index.html": "text/html; charset=utf-8",
    "script.js": "text/javascript; charset=utf-8",
    "grades.js": "text/javascript; charset=utf-8",
    "styles.css": "text/css; charset=utf-8",
}
static_files = {}
map_cache = {}


class LaunchListError(Exception):
    def __init__(self, retry_after):
        super().__init__("launch list is waiting")
        self.retry_after = max(1, int(retry_after))


SAVED_LIST = Path("/tmp/first-site-launch-cache.json")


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
    try:
        data = json.loads(SAVED_LIST.read_text())
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict) or not data.get("launches"):
        return None
    data.pop("stale", None)
    cache["payload"] = data
    cache["at"] = 0.0
    return data


def as_saved(payload):
    copy = dict(payload)
    copy["stale"] = True
    return copy


def remember_saved(payload):
    try:
        SAVED_LIST.write_text(json.dumps(payload))
    except OSError as error:
        print(f"could not save launch list: {error}", flush=True)


def read_page(name):
    path = ROOT / name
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


def https_url(value):
    if isinstance(value, str) and value.startswith("https://"):
        return value
    return ""


def num(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value


def coord(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number


def first_link(items):
    for item in items or []:
        url = https_url((item or {}).get("url"))
        if url:
            return url
    return ""


def flag(value):
    if isinstance(value, bool):
        return value
    return None


def slim_booster(rocket):
    stages = rocket.get("launcher_stage") or []
    if not stages:
        return None
    stage = stages[0] or {}
    launcher = stage.get("launcher") or {}
    landing = stage.get("landing") or {}
    landing_type = (landing.get("type") or {}).get("name") or ""
    landing_place = (landing.get("location") or {}).get("name") or ""
    return {
        "serial": launcher.get("serial_number") or "",
        "flights": num(stage.get("launcher_flight_number")),
        "reused": bool(stage.get("reused")) if stage.get("reused") is not None else None,
        "turnaround": num(stage.get("turn_around_time_days")),
        "landing": landing.get("description") or "",
        "landingType": landing_type,
        "landingPlace": landing_place,
        "landingAttempt": flag(landing.get("attempt")),
        "landingSuccess": flag(landing.get("success")),
    }


def slim_rocket(cfg):
    manufacturer = cfg.get("manufacturer") or {}
    return {
        "name": cfg.get("full_name") or cfg.get("name") or "",
        "family": cfg.get("family") or "",
        "variant": cfg.get("variant") or "",
        "description": cfg.get("description") or "",
        "length": num(cfg.get("length")),
        "diameter": num(cfg.get("diameter")),
        "mass": num(cfg.get("launch_mass")),
        "leo": num(cfg.get("leo_capacity")),
        "gto": num(cfg.get("gto_capacity")),
        "thrust": num(cfg.get("to_thrust")),
        "reusable": bool(cfg.get("reusable")),
        "maiden": cfg.get("maiden_flight") or "",
        "flights": num(cfg.get("total_launch_count")),
        "successes": num(cfg.get("successful_launches")),
        "failures": num(cfg.get("failed_launches")),
        "manufacturer": manufacturer.get("name") or "",
        "info": https_url(cfg.get("info_url")) or https_url(cfg.get("wiki_url")),
    }


def name_list(items):
    names = []
    for item in items or []:
        if isinstance(item, dict):
            name = item.get("name") or ""
        elif isinstance(item, str):
            name = item
        else:
            name = ""
        name = name.strip()
        if name and name not in names:
            names.append(name)
    return names


def slim_timeline(items):
    events = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        kind = item.get("type") or {}
        relative = item.get("relative_time") or ""
        name = kind.get("abbrev") or ""
        detail = item.get("description") or kind.get("description") or ""
        if not relative or not (name or detail):
            continue
        events.append({"at": relative, "name": name, "detail": detail})
    return events


def slim(launch):
    mission = launch.get("mission") or {}
    pad = launch.get("pad") or {}
    location = pad.get("location") or {}
    rocket_block = launch.get("rocket") or {}
    rocket = rocket_block.get("configuration") or {}
    provider = launch.get("launch_service_provider") or {}
    status = launch.get("status") or {}
    orbit = (mission.get("orbit") or {}).get("name") or ""
    mission_type = (mission.get("type") or "")
    if isinstance(mission_type, dict):
        mission_type = mission_type.get("name") or ""
    return {
        "id": launch.get("id") or "",
        "name": launch.get("name") or "Launch",
        "net": launch.get("net"),
        "precision": (launch.get("net_precision") or {}).get("abbrev") or "",
        "windowStart": launch.get("window_start") or launch.get("net"),
        "windowEnd": launch.get("window_end") or "",
        "status": status.get("name") or "Schedule not set",
        "statusDetail": status.get("description") or "",
        "failReason": launch.get("failreason") or "",
        "holdReason": launch.get("holdreason") or "",
        "live": bool(launch.get("webcast_live")),
        "provider": provider.get("name") or "",
        "agencies": name_list(mission.get("agencies")),
        "rocket": rocket.get("full_name") or rocket.get("name") or "",
        "rocketFamily": rocket.get("family") or "",
        "pad": pad.get("name") or "",
        "location": location.get("name") or "",
        "latitude": coord(pad.get("latitude")),
        "longitude": coord(pad.get("longitude")),
        "mission": mission.get("name") or "",
        "missionType": mission_type or "",
        "description": mission.get("description") or "",
        "orbit": orbit,
        "image": https_url(launch.get("image")),
        "watch": first_link(launch.get("vidURLs")),
        "info": first_link(launch.get("infoURLs")),
        "rocketInfo": slim_rocket(rocket),
        "booster": slim_booster(rocket_block),
        "timeline": slim_timeline(launch.get("timeline")),
    }


def fetch_json(url):
    request = Request(url, headers={"User-Agent": "first-site-launch-tracker"})
    context = ssl.create_default_context()
    if certifi is not None:
        context.load_verify_locations(certifi.where())
    with urlopen(request, timeout=25, context=context) as response:
        return json.loads(response.read().decode("utf-8"))


def load_launches():
    with fetch_lock:
        return load_launches_locked()


def fetch_pair():
    results = {}
    errors = {}

    def grab(key, url):
        try:
            results[key] = fetch_json(url)
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError) as error:
            errors[key] = error

    workers = (
        threading.Thread(target=grab, args=("upcoming", UPCOMING_API)),
        threading.Thread(target=grab, args=("past", PREVIOUS_API)),
    )
    for worker in workers:
        worker.start()
    for worker in workers:
        worker.join()
    return results, errors


def fetch_fresh():
    now = time.time()
    results, errors = fetch_pair()
    if "upcoming" not in results:
        return note_failure(errors.get("upcoming"))
    past_error = "past" not in results
    if past_error:
        print(f"past launches failed: {errors.get('past')}", flush=True)
    seen = set()
    launches = []
    for group in ("upcoming", "past"):
        for launch in (results.get(group) or {}).get("results") or []:
            key = launch.get("id") or f"{launch.get('name')}-{launch.get('net')}"
            if key in seen:
                continue
            seen.add(key)
            item = slim(launch)
            item["group"] = group
            launches.append(item)
    payload = {"launches": launches, "pastError": past_error}
    cache["payload"] = payload
    cache["at"] = now if not past_error else now - CACHE_SECONDS + 45
    cache["retry_at"] = 0
    remember_saved(payload)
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


def load_launches_locked():
    now = time.time()
    if cache["payload"] is not None and now - cache["at"] < CACHE_SECONDS and not cache["payload"].get("stale"):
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


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/api/launches":
            self.send_launches()
            return
        if path == "/api/map":
            self.send_map()
            return
        name = "index.html" if path in ("/", "/index.html") else path.lstrip("/")
        if name in PAGES:
            self.send_page(name)
            return
        super().do_GET()

    def send_page(self, name):
        body = static_files.get(name)
        if body is None:
            try:
                body = read_page(name)
                static_files[name] = body
            except OSError:
                self.send_error(503, "The page file could not be read")
                return
        self.send_response(200)
        self.send_header("Content-Type", PAGE_TYPES[name])
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_map(self):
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
                    body = response.read()
            except (HTTPError, URLError, TimeoutError) as error:
                print(error)
                self.send_error(502, "Map image is unavailable")
                return
            if len(map_cache) > 12:
                map_cache.clear()
            map_cache[key] = body

        self.send_response(200)
        self.send_header("Content-Type", "image/jpeg")
        self.send_header("Cache-Control", "public, max-age=86400")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_launches(self):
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
        self.wfile.write(body)


if __name__ == "__main__":
    remember_pages()
    server = ThreadingHTTPServer(("127.0.0.1", 8765), Handler)
    print("Launch tracker at http://127.0.0.1:8765", flush=True)
    server.serve_forever()

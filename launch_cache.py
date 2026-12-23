#!/usr/bin/env python3
"""Build the shared slim launch list from Launch Library 2.

Live Rockets prefers the committed launches.json (refreshed on a schedule).
Local server.py reuses the same packing rules for /api/launches.
"""

from __future__ import annotations

import json
import ssl
import threading
import time
from datetime import datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

try:
    import certifi
except ImportError:
    certifi = None

ROOT = Path(__file__).resolve().parent
LAUNCHES_JSON = ROOT / "launches.json"
# Hosted static files live in public/. Keep the root copy so GitHub raw
# main/launches.json stays the live mirror the current published page reads.
PUBLIC_LAUNCHES_JSON = ROOT / "public" / "launches.json"
# mode=detailed includes vidURLs, infoURLs, and rocket info_url / wiki_url.
# mode=normal omits those keys, so the saved list would never have watch links.
UPCOMING_API = "https://ll.thespacedevs.com/2.2.0/launch/upcoming/?limit=40&mode=detailed"
PREVIOUS_API = "https://ll.thespacedevs.com/2.2.0/launch/previous/?limit=30&mode=detailed"
USER_AGENT = "pie-inc-launch-cache"
# Full list cadence vs faster status refresh inside T-20 / in flight.
FULL_REFRESH_SECONDS = 20 * 60
HOT_WINDOW_SECONDS = 20 * 60
HOT_GRACE_SECONDS = 60


def https_url(value):
    if isinstance(value, str) and value.startswith("https://"):
        return value
    if isinstance(value, dict):
        nested = value.get("image_url") or value.get("url")
        if isinstance(nested, str) and nested.startswith("https://"):
            return nested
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


def flag(value):
    if isinstance(value, bool):
        return value
    return None


def first_link(items):
    for item in items or []:
        url = https_url((item or {}).get("url"))
        if url:
            return url
    return ""


def is_youtube(url):
    text = (url or "").lower()
    return "youtube.com/" in text or "youtu.be/" in text


def video_kind(item):
    kind = (item or {}).get("type") or {}
    if isinstance(kind, dict):
        return (kind.get("name") or "").strip().lower()
    return str(kind).strip().lower()


def pick_webcast(items):
    """Prefer an official webcast, then any other video link."""
    official = ""
    fallback = ""
    for item in items or []:
        if not isinstance(item, dict):
            continue
        url = https_url(item.get("url"))
        if not url:
            continue
        if not fallback:
            fallback = url
        if not official and video_kind(item) == "official webcast":
            official = url
    return official or fallback


def pick_youtube(items):
    official = ""
    fallback = ""
    for item in items or []:
        if not isinstance(item, dict):
            continue
        url = https_url(item.get("url"))
        if not url or not is_youtube(url):
            continue
        if not fallback:
            fallback = url
        if not official and video_kind(item) == "official webcast":
            official = url
    return official or fallback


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


def slim_booster(rocket):
    stages = rocket.get("launcher_stage") or []
    if not stages:
        return None
    stage = stages[0] or {}
    launcher = stage.get("launcher") or {}
    landing = stage.get("landing") or {}
    return {
        "serial": launcher.get("serial_number") or "",
        "flights": num(stage.get("launcher_flight_number")),
        "reused": bool(stage.get("reused")) if stage.get("reused") is not None else None,
        "turnaround": num(stage.get("turn_around_time_days")),
        "landing": landing.get("description") or "",
        "landingType": (landing.get("type") or {}).get("name") or "",
        "landingPlace": (landing.get("location") or {}).get("name") or "",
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
        "reusable": flag(cfg.get("reusable")),
        "maiden": cfg.get("maiden_flight") or "",
        "flights": num(cfg.get("total_launch_count")),
        "successes": num(cfg.get("successful_launches")),
        "failures": num(cfg.get("failed_launches")),
        "manufacturer": manufacturer.get("name") or "",
        "info": https_url(cfg.get("info_url")) or https_url(cfg.get("wiki_url")),
    }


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
    mission_type = mission.get("type") or ""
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
        "watch": pick_webcast(launch.get("vidURLs")),
        "youtube": pick_youtube(launch.get("vidURLs")),
        "info": first_link(launch.get("infoURLs")),
        "rocketInfo": slim_rocket(rocket),
        "booster": slim_booster(rocket_block),
        "timeline": slim_timeline(launch.get("timeline")),
    }


def fetch_json(url):
    request = Request(url, headers={"User-Agent": USER_AGENT})
    context = ssl.create_default_context()
    if certifi is not None:
        context.load_verify_locations(certifi.where())
    with urlopen(request, timeout=25, context=context) as response:
        return json.loads(response.read().decode("utf-8"))


def fetch_pair():
    results = {}
    errors = {}

    def grab(key, url):
        try:
            results[key] = fetch_json(url)
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as error:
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


def pack_results(upcoming, past, past_error):
    index_by_key = {}
    launches = []
    for group, payload in (("upcoming", upcoming), ("past", past)):
        for launch in (payload or {}).get("results") or []:
            key = launch.get("id") or f"{launch.get('name')}-{launch.get('net')}"
            if key in index_by_key:
                if group == "past":
                    launches[index_by_key[key]]["group"] = "past"
                continue
            item = slim(launch)
            item["group"] = group
            index_by_key[key] = len(launches)
            launches.append(item)
    return {
        "at": int(time.time() * 1000),
        "launches": launches,
        "pastError": bool(past_error),
    }


def build_payload():
    results, errors = fetch_pair()
    if "upcoming" not in results:
        raise errors.get("upcoming") or RuntimeError("upcoming launches failed")
    past_error = "past" not in results
    if past_error and errors.get("past"):
        print(f"past launches failed: {errors['past']}", flush=True)
        # One retry for previous — same recovery path as the browser client.
        try:
            time.sleep(0.6)
            results["past"] = fetch_json(PREVIOUS_API)
            past_error = False
        except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError) as error:
            print(f"past launches retry failed: {error}", flush=True)
    return pack_results(results.get("upcoming"), results.get("past"), past_error)


def read_launches_file(path=None):
    target = Path(path) if path else LAUNCHES_JSON
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict) or not isinstance(data.get("launches"), list):
        return None
    return data


def write_launches_file(payload, path=None):
    target = Path(path) if path else LAUNCHES_JSON
    body = {
        "at": int(payload.get("at") or time.time() * 1000),
        "launches": payload.get("launches") or [],
        "pastError": bool(payload.get("pastError")),
    }
    text = json.dumps(body, separators=(",", ":"), ensure_ascii=False) + "\n"
    target.write_text(text, encoding="utf-8")
    _mirror_shared_json(target, text, LAUNCHES_JSON, PUBLIC_LAUNCHES_JSON)
    return body


def _mirror_shared_json(target, text, root_path, public_path):
    """Keep the GitHub raw copy and the published public/ copy in sync."""
    try:
        resolved = Path(target).resolve()
    except OSError:
        return
    mirrors = []
    if resolved == root_path.resolve():
        mirrors.append(public_path)
    elif resolved == public_path.resolve():
        mirrors.append(root_path)
    for mirror in mirrors:
        mirror.parent.mkdir(parents=True, exist_ok=True)
        if mirror.resolve() != resolved:
            mirror.write_text(text, encoding="utf-8")


def parse_net_ms(value):
    if not value or not isinstance(value, str):
        return None
    text = value.strip()
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        return int(datetime.fromisoformat(text).timestamp() * 1000)
    except ValueError:
        return None


def is_hot_launch(launch, now_ms=None):
    """True when a launch is inside T-20 or currently in flight."""
    if not isinstance(launch, dict):
        return False
    status = str(launch.get("status") or "").lower()
    if "in flight" in status:
        return True
    net_ms = parse_net_ms(launch.get("net"))
    if net_ms is None:
        return False
    now = int(now_ms if now_ms is not None else time.time() * 1000)
    delta_ms = net_ms - now
    if delta_ms > HOT_WINDOW_SECONDS * 1000:
        return False
    if delta_ms < -HOT_GRACE_SECONDS * 1000:
        # Well past NET and not in-flight: leave it to the regular cadence.
        return False
    if launch.get("group") == "past" and "in flight" not in status:
        return False
    return True


def has_hot_launch(launches, now_ms=None):
    now = int(now_ms if now_ms is not None else time.time() * 1000)
    for launch in launches or []:
        if is_hot_launch(launch, now_ms=now):
            return True
    return False


def should_refresh_hybrid(path=None, full_every_seconds=FULL_REFRESH_SECONDS):
    """Decide whether CI should hit Launch Library right now.

    Baseline: refresh about every 20 minutes.
    Hot: refresh whenever any launch is inside T-20 or in flight (checked every
    few minutes by the workflow cron).
    """
    existing = read_launches_file(path)
    if existing is None:
        return True, "missing"
    launches = existing.get("launches") or []
    if has_hot_launch(launches):
        return True, "hot"
    at = existing.get("at")
    try:
        at_ms = int(at)
    except (TypeError, ValueError):
        return True, "bad-at"
    age_seconds = (time.time() * 1000 - at_ms) / 1000
    if age_seconds < 0 or age_seconds >= full_every_seconds:
        return True, "schedule"
    return False, f"skip age={age_seconds:.0f}s"


def refresh_launches_file(path=None):
    payload = build_payload()
    launches = payload.get("launches") or []
    if not launches:
        raise RuntimeError("refusing to write an empty launch list")
    existing = read_launches_file(path)
    previous = (existing or {}).get("launches") or []
    # A thin pull must not replace a healthy saved list.
    if len(previous) >= 10 and len(launches) < max(10, len(previous) // 2):
        raise RuntimeError(
            f"refusing to replace {len(previous)} saved launches with {len(launches)}"
        )
    return write_launches_file(payload, path=path)

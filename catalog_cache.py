#!/usr/bin/env python3
"""Build the shared favorites catalog from Launch Library 2.

Browsers search this saved file. Launch Library stays the upstream refresh.
Anonymous Launch Library access is about 15 calls an hour, so a refresh
pages the catalog across runs and leaves room for the launch-list refresh.
"""

from __future__ import annotations

import json
import time
from pathlib import Path
from urllib.error import HTTPError, URLError

from launch_cache import _mirror_shared_json, fetch_json, read_launches_file

ROOT = Path(__file__).resolve().parent
CATALOG_JSON = ROOT / "catalog.json"
PUBLIC_CATALOG_JSON = ROOT / "public" / "catalog.json"
CATALOG_REFRESH_SECONDS = 24 * 60 * 60
PAGE_LIMIT = 100
PAGE_PAUSE_SECONDS = 0.4
# Keep a few calls free so the launch list can still refresh this hour.
LAUNCH_LIST_RESERVE = 3
THROTTLE_API = "https://ll.thespacedevs.com/2.2.0/api-throttle/"

COLLECTIONS = (
    ("rockets", "https://ll.thespacedevs.com/2.2.0/config/launcher/?mode=list"),
    ("agencies", "https://ll.thespacedevs.com/2.2.0/agencies/?mode=list"),
    ("locations", "https://ll.thespacedevs.com/2.2.0/location/?mode=list"),
    ("missions", "https://ll.thespacedevs.com/2.2.0/launch/?mode=list"),
)


def fetch_json_retry(url, attempts=3):
    last_error = None
    for attempt in range(attempts):
        try:
            return fetch_json(url)
        except HTTPError as error:
            last_error = error
            if error.code != 429 or attempt == attempts - 1:
                raise
            wait = 30
            header = error.headers.get("Retry-After") if error.headers else None
            try:
                wait = max(5, min(int(header), 120))
            except (TypeError, ValueError):
                wait = 30
            print(f"catalog refresh waiting {wait}s after 429", flush=True)
            time.sleep(wait)
        except (URLError, TimeoutError, json.JSONDecodeError, OSError) as error:
            last_error = error
            if attempt == attempts - 1:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise last_error or RuntimeError("catalog fetch failed")


def throttle_state():
    try:
        data = fetch_json(THROTTLE_API)
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError, OSError):
        return {"remaining": 0, "wait": 60}
    limit = int(data.get("your_request_limit") or 15)
    used = int(data.get("current_use") or 0)
    wait = int(data.get("next_use_secs") or 0)
    remaining = max(0, limit - used)
    return {"remaining": remaining, "wait": wait, "limit": limit, "used": used}


def slim_rocket(row):
    if not isinstance(row, dict):
        return None
    name = str(row.get("name") or "").strip()
    full_name = str(row.get("full_name") or name).strip()
    family = str(row.get("family") or "").strip()
    if not (full_name or name):
        return None
    return {"name": name, "fullName": full_name or name, "family": family}


def slim_agency(row):
    if not isinstance(row, dict):
        return None
    name = str(row.get("name") or "").strip()
    if not name:
        return None
    return {"name": name, "abbrev": str(row.get("abbrev") or "").strip()}


def slim_location(row):
    if not isinstance(row, dict):
        return None
    name = str(row.get("name") or "").strip()
    if not name:
        return None
    return {"name": name}


def slim_mission(row):
    if not isinstance(row, dict):
        return None
    launch_id = str(row.get("id") or "").strip()
    name = str(row.get("name") or "").strip()
    if not launch_id or not name:
        return None
    return {"id": launch_id, "name": name}


SLIMMERS = {
    "rockets": (slim_rocket, "fullName"),
    "agencies": (slim_agency, "name"),
    "locations": (slim_location, "name"),
    "missions": (slim_mission, "id"),
}


def unique_rows(rows, key):
    seen = set()
    kept = []
    for row in rows:
        if not row:
            continue
        marker = row.get(key)
        if not marker or marker in seen:
            continue
        seen.add(marker)
        kept.append(row)
    return kept


def missions_from_launches():
    saved = read_launches_file()
    rows = []
    for launch in (saved or {}).get("launches") or []:
        item = slim_mission({"id": launch.get("id"), "name": launch.get("name")})
        if item:
            rows.append(item)
    return rows


def empty_catalog():
    return {
        "at": 0,
        "rockets": [],
        "agencies": [],
        "locations": [],
        "missions": missions_from_launches(),
        "refresh": {
            "rockets": {"offset": 0, "done": False},
            "agencies": {"offset": 0, "done": False},
            "locations": {"offset": 0, "done": False},
            "missions": {"offset": 0, "done": False},
        },
    }


def read_catalog_file(path=None):
    target = Path(path) if path else CATALOG_JSON
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    catalog = empty_catalog()
    for key in ("rockets", "agencies", "locations", "missions"):
        if isinstance(data.get(key), list):
            catalog[key] = data.get(key) or []
    try:
        catalog["at"] = int(data.get("at") or 0)
    except (TypeError, ValueError):
        catalog["at"] = 0
    refresh = data.get("refresh") if isinstance(data.get("refresh"), dict) else {}
    for key, _url in COLLECTIONS:
        state = refresh.get(key) if isinstance(refresh.get(key), dict) else {}
        try:
            offset = int(state.get("offset") or 0)
        except (TypeError, ValueError):
            offset = 0
        catalog["refresh"][key] = {
            "offset": max(0, offset),
            "done": bool(state.get("done")),
        }
    catalog["missions"] = unique_rows(catalog["missions"] + missions_from_launches(), "id")
    return catalog


def catalog_complete(catalog):
    if not catalog:
        return False
    refresh = catalog.get("refresh") or {}
    return all(bool((refresh.get(key) or {}).get("done")) for key, _url in COLLECTIONS)


def write_catalog_file(payload, path=None):
    target = Path(path) if path else CATALOG_JSON
    body = {
        "at": int(payload.get("at") or time.time() * 1000),
        "rockets": payload.get("rockets") or [],
        "agencies": payload.get("agencies") or [],
        "locations": payload.get("locations") or [],
        "missions": payload.get("missions") or [],
        "refresh": payload.get("refresh") or {},
    }
    text = json.dumps(body, separators=(",", ":"), ensure_ascii=False) + "\n"
    target.write_text(text, encoding="utf-8")
    _mirror_shared_json(target, text, CATALOG_JSON, PUBLIC_CATALOG_JSON)
    return body


def should_refresh_catalog(path=None, max_age_seconds=CATALOG_REFRESH_SECONDS):
    existing = read_catalog_file(path)
    if existing is None or not catalog_complete(existing):
        return True, "incomplete"
    try:
        at_ms = int(existing.get("at"))
    except (TypeError, ValueError):
        return True, "bad-at"
    age_seconds = (time.time() * 1000 - at_ms) / 1000
    if age_seconds < 0 or age_seconds >= max_age_seconds:
        return True, "schedule"
    return False, f"skip age={age_seconds:.0f}s"


def page_url(base_url, offset):
    joiner = "&" if "?" in base_url else "?"
    return f"{base_url}{joiner}limit={PAGE_LIMIT}&offset={offset}"


def refresh_catalog_file(path=None, max_calls=None, restart_if_complete=False):
    catalog = read_catalog_file(path) or empty_catalog()
    if restart_if_complete and catalog_complete(catalog):
        kept_missions = catalog.get("missions") or []
        catalog = empty_catalog()
        catalog["missions"] = unique_rows(kept_missions + catalog["missions"], "id")

    budget = throttle_state()
    available = max(0, budget["remaining"] - LAUNCH_LIST_RESERVE)
    if max_calls is not None:
        available = min(available, max_calls)
    if available <= 0:
        print(
            f"catalog refresh paused; Launch Library calls left={budget['remaining']} reserve={LAUNCH_LIST_RESERVE}",
            flush=True,
        )
        if not (catalog.get("rockets") or catalog.get("agencies") or catalog.get("locations")):
            raise RuntimeError("favorites catalog is empty and Launch Library is rate limited")
        catalog["at"] = int(time.time() * 1000) if catalog_complete(catalog) else catalog.get("at") or 0
        return write_catalog_file(catalog, path=path)

    calls = 0
    for key, base_url in COLLECTIONS:
        state = catalog["refresh"][key]
        if state.get("done"):
            continue
        slimmer, unique_key = SLIMMERS[key]
        while calls < available and not state.get("done"):
            payload = fetch_json_retry(page_url(base_url, state["offset"]))
            calls += 1
            batch = payload.get("results") or []
            slimmed = unique_rows((slimmer(row) for row in batch), unique_key)
            catalog[key] = unique_rows((catalog.get(key) or []) + slimmed, unique_key)
            state["offset"] = int(state.get("offset") or 0) + len(batch)
            if not batch or not payload.get("next"):
                state["done"] = True
                state["offset"] = 0
            catalog["refresh"][key] = state
            print(
                f"catalog {key} offset={state['offset']} rows={len(catalog[key])} done={state['done']}",
                flush=True,
            )
            write_catalog_file(catalog, path=path)
            if calls < available and not state.get("done"):
                time.sleep(PAGE_PAUSE_SECONDS)
        if calls >= available:
            break

    if catalog_complete(catalog):
        catalog["at"] = int(time.time() * 1000)
    elif not catalog.get("at"):
        catalog["at"] = int(time.time() * 1000)
    return write_catalog_file(catalog, path=path)

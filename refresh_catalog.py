#!/usr/bin/env python3
"""Refresh catalog.json from Launch Library. Used by CI and local maintainers."""

from __future__ import annotations

import argparse
import sys

from catalog_cache import (
    CATALOG_JSON,
    CATALOG_REFRESH_SECONDS,
    refresh_catalog_file,
    should_refresh_catalog,
)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Refresh the shared Pie Inc favorites catalog JSON.")
    parser.add_argument(
        "-o",
        "--output",
        default=str(CATALOG_JSON),
        help="Path to write catalog.json (default: repo catalog.json)",
    )
    parser.add_argument(
        "--if-stale",
        action="store_true",
        help="Skip Launch Library unless catalog.json is missing, incomplete, or about a day old.",
    )
    parser.add_argument(
        "--max-calls",
        type=int,
        default=None,
        help="Maximum Launch Library calls to spend on this catalog refresh.",
    )
    args = parser.parse_args(argv)

    restart = False
    if args.if_stale:
        should, reason = should_refresh_catalog(args.output, CATALOG_REFRESH_SECONDS)
        if not should:
            print(f"skip catalog refresh ({reason})")
            return 0
        print(f"refreshing catalog ({reason})")
        restart = reason == "schedule"

    try:
        payload = refresh_catalog_file(args.output, max_calls=args.max_calls, restart_if_complete=restart)
    except Exception as error:  # noqa: BLE001 - CLI should print any upstream failure
        print(f"catalog refresh failed: {error}", file=sys.stderr)
        return 1
    refresh = payload.get("refresh") or {}
    done = all(bool((refresh.get(key) or {}).get("done")) for key in ("rockets", "agencies", "locations", "missions"))
    print(
        "wrote {path} rockets={rockets} agencies={agencies} locations={locations} missions={missions} complete={complete}".format(
            path=args.output,
            rockets=len(payload.get("rockets") or []),
            agencies=len(payload.get("agencies") or []),
            locations=len(payload.get("locations") or []),
            missions=len(payload.get("missions") or []),
            complete=done,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

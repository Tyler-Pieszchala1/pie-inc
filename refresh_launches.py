#!/usr/bin/env python3
"""Refresh launches.json from Launch Library. Used by CI and local maintainers."""

from __future__ import annotations

import argparse
import sys

from launch_cache import (
    FULL_REFRESH_SECONDS,
    LAUNCHES_JSON,
    refresh_launches_file,
    should_refresh_hybrid,
)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Refresh the shared Pie Inc launch cache JSON.")
    parser.add_argument(
        "-o",
        "--output",
        default=str(LAUNCHES_JSON),
        help="Path to write launches.json (default: repo launches.json)",
    )
    parser.add_argument(
        "--hybrid",
        action="store_true",
        help=(
            "Skip Launch Library unless the file is ~20 minutes old or any launch "
            "is inside T-20 / in flight (for the frequent CI checker)."
        ),
    )
    args = parser.parse_args(argv)

    if args.hybrid:
        should, reason = should_refresh_hybrid(args.output, FULL_REFRESH_SECONDS)
        if not should:
            print(f"skip refresh ({reason})")
            return 0
        print(f"refreshing ({reason})")

    try:
        payload = refresh_launches_file(args.output)
    except Exception as error:  # noqa: BLE001 - CLI should print any upstream failure
        print(f"refresh failed: {error}", file=sys.stderr)
        return 1
    count = len(payload.get("launches") or [])
    past_error = bool(payload.get("pastError"))
    print(f"wrote {args.output} launches={count} pastError={past_error}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

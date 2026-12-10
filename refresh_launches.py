#!/usr/bin/env python3
"""Refresh launches.json from Launch Library. Used by CI and local maintainers."""

from __future__ import annotations

import argparse
import sys

from launch_cache import LAUNCHES_JSON, refresh_launches_file


def main(argv=None):
    parser = argparse.ArgumentParser(description="Refresh the shared Pie Inc launch cache JSON.")
    parser.add_argument(
        "-o",
        "--output",
        default=str(LAUNCHES_JSON),
        help="Path to write launches.json (default: repo launches.json)",
    )
    args = parser.parse_args(argv)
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

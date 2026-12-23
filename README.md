# Pie Inc.

Pie Inc. is building an all-in-one app where users pick the tools they want. The rocket launch tracker is the first tool live.

## Roadmap

- Rocket launch tracker (live now): upcoming, in-flight, and recent launches, with countdowns and space news coming next
- Grade helper (live now): enter scores and weights to see your current grade and what you need on the final
- Tutor assistant: step-by-step help with math, physics, and engineering homework
- File converter: change files in the browser, combine PDFs, and turn text into PDF or PDF into text. Files are not uploaded.
- Pick-and-choose dashboard so each user turns on only the tools they want
- Pie Inc. branding and a custom domain

## Run it locally

```bash
python3 server.py
```

Then open http://127.0.0.1:8765

Python 3 is enough to start. If the launch list fails on a certificate error, install certifi:

```bash
python3 -m pip install certifi
```

## Launch list cache

Visitor files live in `public/`. The published host serves that folder only, so local Python sources and the refresh workflow stay off the live site. `launches.json` and `catalog.json` are also kept at the repo root so GitHub raw `main/launches.json` and `main/catalog.json` stay the mirrors the current live page already reads. Refreshes write both copies.

Live Rockets reads a shared `launches.json` refreshed from [Launch Library 2](https://thespacedevs.com/) `mode=detailed` on a hybrid schedule, so the saved list can include webcast, YouTube, and rocket website links when Launch Library provides them:

- About every **20 minutes** for the full list
- Every **5 minutes** while any launch is inside **T−20** or **In flight** (so scrubs/aborts land in the shared file sooner)
- Open Rockets tabs re-read that shared file every **60 seconds** during those hot windows

Browsers only call Launch Library directly if the shared file is missing. A saved list that loaded fine is shown without the busy banner, even when the scheduled refresh is later than 25 minutes. Locally, `python3 server.py` still serves `/api/launches` (60s cache while hot) and updates `launches.json` as it fetches.

Favorites search reads a shared `catalog.json` of rockets, agencies, places, and missions. The scheduled refresh pages that file from Launch Library, a few calls at a time, and rebuilds it about once a day. The browser searches the saved file and does not call Launch Library for each search. On the hosted site, search reads the shared GitHub copy first and keeps looking if a published copy is still incomplete.

```bash
python3 refresh_launches.py
python3 refresh_launches.py --hybrid
python3 refresh_catalog.py
python3 refresh_catalog.py --if-stale
```

## Tech

- HTML, CSS, and JavaScript for the page in `public/`
- Vendored `pdf-lib` and PDF.js in `public/` so PDF merge, PDF writing, and PDF text extraction stay in the browser. PDF.js is Apache-2.0; pdf-lib is MIT.
- Vendored `libheif.js` (LGPL-3.0), `UTIF.js` (MIT), and `pako.min.js` (MIT and Zlib) so HEIC and TIFF decoding stay on this site.
- Shared `launches.json` and `catalog.json` for the hosted static app, with matching GitHub raw copies at the repo root
- A small Python server for local `/api/launches` and map proxying
- [Launch Library 2](https://thespacedevs.com/) as the upstream source

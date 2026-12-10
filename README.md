# Pie Inc.

Pie Inc. is building an all-in-one app where users pick the tools they want. The rocket launch tracker is the first tool live.

## Roadmap

- Rocket launch tracker (live now): upcoming, in-flight, and recent launches, with countdowns and space news coming next
- Grade helper (live now): enter scores and weights to see your current grade and what you need on the final
- Tutor assistant: step-by-step help with math, physics, and engineering homework
- File converter: change files like JPEG or PNG to PDF right in the browser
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

Live Rockets reads a shared `launches.json` (refreshed about every 20 minutes by GitHub Actions from [Launch Library 2](https://thespacedevs.com/)). Browsers only call Launch Library directly if that shared file is missing. Locally, `python3 server.py` still serves `/api/launches` and will refresh `launches.json` as it fetches.

```bash
python3 refresh_launches.py
```

## Tech

- HTML, CSS, and JavaScript for the page
- Shared `launches.json` for the hosted static app
- A small Python server for local `/api/launches` and map proxying
- [Launch Library 2](https://thespacedevs.com/) as the upstream source

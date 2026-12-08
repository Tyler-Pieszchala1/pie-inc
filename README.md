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

## Tech

- HTML, CSS, and JavaScript for the page
- A small Python server that serves the site and fetches the launch list
- [Launch Library 2](https://thespacedevs.com/) for launch data

# Pie Inc.

Pie Inc. is a rocket launch tracking website. It shows upcoming, in-flight, and recent launches, with times in Eastern time and UTC.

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

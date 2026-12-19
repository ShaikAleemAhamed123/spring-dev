#!/usr/bin/env python3
"""Resolves perf base URLs from Render (or BASE_URL_OVERRIDE) and emits a JSON map."""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import yaml

services = json.loads(os.environ["SERVICES_JSON"])
override = os.environ.get("BASE_URL_OVERRIDE", "").strip()
api_key = os.environ.get("RENDER_API_KEY", "").strip()
urls: dict[str, str] = {}

for svc in services:
    base_url = override
    if not base_url and api_key:
        blueprint_path = Path(f"render/generated-blueprints/perf/{svc}.yaml")
        blueprint = yaml.safe_load(blueprint_path.read_text(encoding="utf-8")) if blueprint_path.exists() else {}
        services_list = (blueprint or {}).get("services") or []
        config = services_list[0] if isinstance(services_list, list) and services_list else None
        if isinstance(config, dict):
            service_name = config.get("name", "")
            encoded = urllib.parse.quote(str(service_name), safe="")
            request = urllib.request.Request(
                f"https://api.render.com/v1/services?name={encoded}&limit=20",
                headers={"Authorization": f"Bearer {api_key}", "Accept": "application/json"},
            )
            try:
                with urllib.request.urlopen(request) as response:
                    payload = json.loads(response.read().decode("utf-8"))
                match = next(
                    (
                        item
                        for item in payload
                        if isinstance(item, dict)
                        and (item.get("service") or {}).get("name") == service_name
                    ),
                    None,
                )
                base_url = (
                    ((match or {}).get("service") or {}).get("serviceDetails") or {}
                ).get("url", "")
            except (urllib.error.HTTPError, urllib.error.URLError):
                base_url = ""
    urls[svc] = base_url or ""

with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as handle:
    handle.write(f"service_urls={json.dumps(urls, separators=(',', ':'))}\n")
print(json.dumps(urls, indent=2))

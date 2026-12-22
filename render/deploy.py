#!/usr/bin/env python3
"""Render API operations used by .github/workflows/render-deploy.yml.

Each subcommand performs one logical deployment step and exposes outputs via
GITHUB_OUTPUT so the workflow stays readable.
"""
from __future__ import annotations

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from helpers import RenderError, load_yaml

SECRET_PREFIX = "SYNC_SECRET_"
API_BASE = "https://api.render.com/v1"


def write_output(key: str, value: Any) -> None:
    output_path = os.environ.get("GITHUB_OUTPUT", "")
    line = f"{key}={value}"
    if not output_path:
        print(line)
        return
    with open(output_path, "a", encoding="utf-8") as handle:
        handle.write(line + "\n")


def api_key() -> str:
    key = os.environ.get("RENDER_API_KEY", "").strip()
    if not key:
        raise RenderError("RENDER_API_KEY is required")
    return key


def target_env() -> str:
    env = os.environ.get("TARGET_ENV", "").strip()
    return env or "dev"


def render_request(method: str, path: str, key: str, body: Any = None) -> Any:
    method_upper = method.upper()
    if method_upper not in {"GET", "POST", "PUT"}:
        raise RenderError(f"Unsupported Render API method: {method}")
    data = None
    headers = {
        "Authorization": f"Bearer {key}",
        "Accept": "application/json",
    }
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request(f"{API_BASE}{path}", data=data, headers=headers, method=method_upper)
    try:
        with urllib.request.urlopen(request) as response:
            payload = response.read().decode("utf-8")
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RenderError(
            f"Render API {method_upper} {path} failed ({exc.code}): {error_body}"
        ) from exc
    except urllib.error.URLError as exc:
        raise RenderError(f"Render API {method_upper} {path} failed: {exc.reason}") from exc
    return json.loads(payload) if payload else None


def resolve_blueprint_path(service_input: str, env: str, override: str | None) -> str | None:
    override = (override or "").strip()
    if override:
        return override
    candidate = f"render/generated-blueprints/{env}/{service_input}.yaml"
    if Path(candidate).exists():
        return candidate
    for path in sorted(Path(f"render/generated-blueprints/{env}").glob("*.yaml")):
        config = load_yaml(path)
        services = config.get("services") or []
        if isinstance(services, list) and any(
            isinstance(svc, dict) and svc.get("name") == service_input for svc in services
        ):
            return str(path)
    return None


def load_service(blueprint_path: str, service_input: str) -> tuple[dict[str, Any], dict[str, Any]]:
    blueprint = load_yaml(blueprint_path)
    services = blueprint.get("services") or []
    for candidate in services:
        if not isinstance(candidate, dict):
            continue
        name_match = candidate.get("name") == service_input
        root_match = candidate.get("rootDir") == service_input
        dockerfile_path = candidate.get("dockerfilePath")
        dockerfile_match = isinstance(dockerfile_path, str) and dockerfile_path.removeprefix("./").startswith(
            f"{service_input}/"
        )
        image_url = (candidate.get("image") or {}).get("url") if isinstance(candidate.get("image"), dict) else None
        image_match = (
            isinstance(image_url, str)
            and image_url.split(":")[0].endswith(f"/{service_input.lower()}")
        )
        if name_match or root_match or dockerfile_match or image_match:
            return blueprint, candidate
    raise RenderError(f"Service {service_input} not found in {blueprint_path}")


def cmd_resolve_target() -> None:
    service_input = os.environ.get("INPUT_SERVICE", "").strip()
    if not service_input:
        raise RenderError("Render service input is required")
    env = target_env()
    blueprint_path = resolve_blueprint_path(
        service_input, env, os.environ.get("BLUEPRINT_PATH_OVERRIDE")
    )
    if not blueprint_path or not Path(blueprint_path).exists():
        raise RenderError(
            f"Render blueprint not found for service '{service_input}' in environment '{env}' "
            f"(expected render/generated-blueprints/{env}/{service_input}.yaml or a matching service name)"
        )
    _, service = load_service(blueprint_path, service_input)
    service_name = str(service.get("name") or "")
    if not service_name:
        raise RenderError(f"Service {service_input} in {blueprint_path} has no Render name")
    write_output("blueprint_path", blueprint_path)
    write_output("service_name", service_name)
    print(f"Resolved Render target: {service_name} ({blueprint_path})")


def cmd_resolve_service_id() -> None:
    key = api_key()
    service_name = os.environ["SERVICE_NAME"]
    encoded = urllib.parse.quote(service_name, safe="")
    services = render_request("get", f"/services?name={encoded}&limit=20", key)
    match = next(
        (
            item
            for item in services
            if isinstance(item, dict) and (item.get("service") or {}).get("name") == service_name
        ),
        None,
    )
    if not match:
        raise RenderError(
            f"Render service not found: {service_name} (from {os.environ.get('BLUEPRINT_PATH', '')})"
        )
    service_id = (match.get("service") or {}).get("id")
    write_output("service_id", service_id)
    print(f"Found Render service {service_name} ({service_id})")


def cmd_sync_env() -> None:
    key = api_key()
    blueprint_path = os.environ["BLUEPRINT_PATH"]
    service_name = os.environ["SERVICE_NAME"]
    service_id = os.environ["SERVICE_ID"]
    blueprint, service = load_service(blueprint_path, service_name)

    env_groups: dict[str, list[Any]] = {}
    for group in blueprint.get("envVarGroups") or []:
        if isinstance(group, dict) and group.get("name"):
            env_groups[group["name"]] = list(group.get("envVars") or [])
    service_env_vars: list[Any] = []
    for env_var in service.get("envVars") or []:
        if isinstance(env_var, dict) and env_var.get("fromGroup"):
            service_env_vars.extend(env_groups.get(env_var["fromGroup"], []))
        else:
            service_env_vars.append(env_var)

    blueprint_values: dict[str, str] = {}
    for env_var in service_env_vars:
        if isinstance(env_var, dict) and env_var.get("key") and "value" in env_var:
            blueprint_values[env_var["key"]] = str(env_var["value"])

    gh_secrets = {
        env_key[len(SECRET_PREFIX):]: value
        for env_key, value in os.environ.items()
        if env_key.startswith(SECRET_PREFIX)
    }
    explicit_keys = [
        part.strip()
        for part in os.environ.get("SECRET_KEYS", "").split(",")
        if part.strip()
    ]
    sync_false_keys = [
        env_var.get("key")
        for env_var in service_env_vars
        if isinstance(env_var, dict) and env_var.get("sync") is False
    ]
    requested_keys = list(dict.fromkeys(sync_false_keys + explicit_keys))
    empty_mapped_keys: list[str] = []
    for requested_key in requested_keys:
        if requested_key not in gh_secrets:
            print(
                f"::warning::Secret {requested_key} is declared for {service_name} "
                f"but not mapped in render-deploy.yml env (add {SECRET_PREFIX}{requested_key})"
            )
        elif not gh_secrets.get(requested_key):
            empty_mapped_keys.append(requested_key)

    keys_to_sync = [
        requested_key
        for requested_key in requested_keys
        if gh_secrets.get(requested_key)
    ]
    if not blueprint_values and not keys_to_sync and not empty_mapped_keys:
        return

    existing = render_request("get", f"/services/{service_id}/env-vars?limit=100", key)
    merged: dict[str, str] = {}
    for item in existing or []:
        env_var = item.get("envVar") if isinstance(item, dict) and item.get("envVar") else item
        if isinstance(env_var, dict) and env_var.get("key"):
            merged[env_var["key"]] = env_var.get("value", "")
    for empty_key in empty_mapped_keys:
        if empty_key in merged and merged[empty_key] != "":
            print(
                f"::warning::Secret {empty_key} is empty in GitHub Secrets for {service_name}; "
                "keeping existing Render value"
            )
        else:
            print(
                f"::warning::Secret {empty_key} is empty in GitHub Secrets and not set on Render "
                f"for {service_name}; skipping"
            )
    if not blueprint_values and not keys_to_sync:
        return
    before = dict(merged)
    merged.update(blueprint_values)
    for secret_key in keys_to_sync:
        merged[secret_key] = gh_secrets[secret_key]

    if merged != before:
        payload = [{"key": env_key, "value": value} for env_key, value in merged.items()]
        render_request("put", f"/services/{service_id}/env-vars", key, payload)
        print(
            f"Synced env var(s) to {service_name}: "
            f"blueprint=[{', '.join(blueprint_values.keys())}] "
            f"secrets=[{', '.join(keys_to_sync)}]"
        )
    else:
        print(f"Env var(s) already up to date for {service_name}")


def build_deploy_payload(service: dict[str, Any], env: str, tag: str) -> dict[str, str]:
    payload: dict[str, str] = {}
    image_url = str((service.get("image") or {}).get("url") or "")
    if service.get("runtime") == "image" and image_url:
        last_slash = image_url.rfind("/")
        colon_index = image_url.rfind(":")
        if colon_index > last_slash:
            base_image = image_url[:colon_index]
            declared_tag = image_url[colon_index + 1:]
        else:
            base_image = image_url
            declared_tag = ""
        default_tag = declared_tag or env
        resolved_tag = tag or default_tag
        payload["imageUrl"] = f"{base_image}:{resolved_tag}"
    elif tag and re.fullmatch(r"[0-9a-fA-F]{7,40}", tag):
        payload["commitId"] = tag
    return payload


def cmd_trigger_deploy() -> None:
    service_name = os.environ["SERVICE_NAME"]
    deploy_enabled = os.environ.get("DEPLOY", "true").strip().lower() == "true"
    if not deploy_enabled:
        print(
            f"Skipped Render deploy trigger for {service_name} (deploy=false); "
            "env vars and secrets are synced"
        )
        return
    key = api_key()
    blueprint_path = os.environ["BLUEPRINT_PATH"]
    service_id = os.environ["SERVICE_ID"]
    _, service = load_service(blueprint_path, service_name)
    payload = build_deploy_payload(service, target_env(), os.environ.get("IMAGE_TAG", ""))
    deploy = render_request("post", f"/services/{service_id}/deploys", key, payload)
    print(
        f"Triggered Render deploy for {service_name} ({service_id}) from "
        f"{blueprint_path}: deploy {deploy.get('id')}"
    )


COMMANDS = {
    "resolve-target": cmd_resolve_target,
    "resolve-service-id": cmd_resolve_service_id,
    "sync-env": cmd_sync_env,
    "trigger-deploy": cmd_trigger_deploy,
}


def main() -> int:
    args = sys.argv[1:]
    command = args.pop(0) if args else None
    if command not in COMMANDS:
        raise RenderError(f"Usage: python3 render/deploy.py <{'|'.join(COMMANDS)}>")
    if args:
        raise RenderError(f"Unexpected arguments: {' '.join(args)}")
    COMMANDS[command]()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except RenderError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

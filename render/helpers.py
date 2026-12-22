"""Shared helpers for the Render GitOps generator.

Keeps schema validation, defaults, env-var rendering, and Blueprint template
substitution in one place so every service and environment renders identically.
"""
from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parent.parent
VALUES_DIR = ROOT / "render" / "values"
GENERATED_BLUEPRINTS_DIR = ROOT / "render" / "generated-blueprints"
BLUEPRINT_TEMPLATE = ROOT / "render" / "blueprint.template.yaml"
STATIC_BLUEPRINT_TEMPLATE = ROOT / "render" / "blueprint.static.template.yaml"
RENDER_DEPLOY_WORKFLOW = ROOT / ".github" / "workflows" / "render-deploy.yml"

IMAGE_ALLOWED_KEYS = {
    "name",
    "runtime",
    "plan",
    "image",
    "healthCheckPath",
    "autoDeployTrigger",
    "publicEnvVars",
    "secretEnvVars",
}
IMAGE_REQUIRED_KEYS = {"name", "image", "healthCheckPath"}
STATIC_ALLOWED_KEYS = {
    "name",
    "runtime",
    "rootDir",
    "branch",
    "autoDeployTrigger",
    "buildCommand",
    "staticPublishPath",
    "routes",
    "headers",
    "publicEnvVars",
    "secretEnvVars",
}
STATIC_REQUIRED_KEYS = {"name", "buildCommand", "staticPublishPath"}
ALLOWED_RUNTIMES = {"image", "static"}
ALLOWED_AUTO_DEPLOY_TRIGGERS = {"off", "commit", "checksPass"}
ENV_KEY_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
SERVICE_NAME_PATTERN = re.compile(r"^[a-z0-9][a-z0-9-]*$")
IMAGE_PATTERN = re.compile(r"^[^/\s]+/.+:[^/:\s]+$")


class RenderError(Exception):
    pass


def relative(path: str | Path) -> str:
    try:
        return str(Path(path).resolve().relative_to(ROOT))
    except ValueError:
        return str(path)


def load_yaml(path: str | Path) -> dict[str, Any]:
    try:
        with open(path, encoding="utf-8") as handle:
            data = yaml.safe_load(handle)
    except yaml.YAMLError as exc:
        raise RenderError(f"Invalid YAML in {relative(path)}: {exc}") from exc
    return data or {}


def effective_runtime(values: dict[str, Any]) -> str:
    return values.get("runtime", "image")


def effective_plan(values: dict[str, Any]) -> str:
    return values.get("plan", "free")


def effective_auto_deploy_trigger(values: dict[str, Any]) -> str:
    return values.get("autoDeployTrigger", "off")


def validate_service(service_id: str, path: str | Path, values: dict[str, Any]) -> None:
    errors: list[str] = []
    runtime = effective_runtime(values)
    if runtime not in ALLOWED_RUNTIMES:
        errors.append('runtime must be "image" or "static"')
        raise RenderError(f"Invalid values in {relative(path)}:\n  - " + "\n  - ".join(errors))

    allowed_keys = STATIC_ALLOWED_KEYS if runtime == "static" else IMAGE_ALLOWED_KEYS
    required_keys = STATIC_REQUIRED_KEYS if runtime == "static" else IMAGE_REQUIRED_KEYS
    unknown_keys = sorted(set(values) - allowed_keys)
    if unknown_keys:
        errors.append(f"unknown key(s): {', '.join(unknown_keys)}")
    missing_keys = sorted(required_keys - set(values))
    if missing_keys:
        errors.append(f"missing required key(s): {', '.join(missing_keys)}")

    name = values.get("name")
    if not (isinstance(name, str) and SERVICE_NAME_PATTERN.fullmatch(name)):
        errors.append("name must be a lowercase Render service name")

    if runtime == "image":
        plan = effective_plan(values)
        if not (isinstance(plan, str) and plan.strip()):
            errors.append("plan must be a non-empty string")

        image = values.get("image")
        if isinstance(image, str) and IMAGE_PATTERN.fullmatch(image):
            image_name = image.split("/")[-1].split(":")[0]
            if image_name != service_id:
                errors.append(
                    f"image basename must match service folder {service_id!r} (got {image_name!r})"
                )
        else:
            errors.append("image must be a container image URL with an explicit tag")

        health_path = values.get("healthCheckPath")
        if not (isinstance(health_path, str) and health_path.startswith("/")):
            errors.append("healthCheckPath must start with /")
    else:
        root_dir = values.get("rootDir", service_id)
        if not (isinstance(root_dir, str) and root_dir == service_id):
            errors.append(f"rootDir must match service folder {service_id!r} (got {root_dir!r})")
        for key in ("buildCommand", "staticPublishPath"):
            val = values.get(key)
            if not (isinstance(val, str) and val.strip()):
                errors.append(f"{key} must be a non-empty string")
        if "branch" in values and not (isinstance(values["branch"], str) and values["branch"].strip()):
            errors.append("branch must be a non-empty string")
        routes = values.get("routes")
        if routes is not None:
            if not isinstance(routes, list):
                errors.append("routes must be a list of route mappings")
            else:
                for route in routes:
                    if not (
                        isinstance(route, dict)
                        and route.get("type") in {"rewrite", "redirect"}
                        and isinstance(route.get("source"), str)
                        and isinstance(route.get("destination"), str)
                    ):
                        errors.append("each route must define type (rewrite|redirect), source, and destination")
        headers = values.get("headers")
        if headers is not None:
            if not isinstance(headers, list):
                errors.append("headers must be a list of header mappings")
            else:
                for header in headers:
                    if not (
                        isinstance(header, dict)
                        and isinstance(header.get("path"), str)
                        and isinstance(header.get("name"), str)
                        and isinstance(header.get("value"), str)
                    ):
                        errors.append("each header must define string path, name, and value")

    if "autoDeployTrigger" in values:
        trigger = values["autoDeployTrigger"]
        if trigger is False:
            errors.append('autoDeployTrigger must be quoted "off" in YAML (bare off parses as boolean false)')
        elif not (isinstance(trigger, str) and trigger in ALLOWED_AUTO_DEPLOY_TRIGGERS):
            errors.append(
                f"autoDeployTrigger must be one of {', '.join(sorted(ALLOWED_AUTO_DEPLOY_TRIGGERS))}"
            )

    public_env = values.get("publicEnvVars")
    if public_env is None:
        public_env = {}
    if not isinstance(public_env, dict):
        errors.append("publicEnvVars must be a mapping")
        public_env = {}
    for key, value in public_env.items():
        if not (isinstance(key, str) and ENV_KEY_PATTERN.fullmatch(key)):
            errors.append(f"invalid public env var key {key!r}")
        if not isinstance(value, str):
            errors.append(f"public env var {key} must have a string value")

    secret_env = values.get("secretEnvVars")
    if secret_env is None:
        secret_env = []
    if not (isinstance(secret_env, list) and all(isinstance(key, str) for key in secret_env)):
        errors.append("secretEnvVars must be a list of env var names")
        secret_env = []
    for key in secret_env:
        if not ENV_KEY_PATTERN.fullmatch(key):
            errors.append(f"invalid secret env var key {key!r}")
    duplicates = [key for key, count in Counter(secret_env).items() if count > 1]
    if duplicates:
        errors.append(f"duplicate secretEnvVars key(s): {', '.join(duplicates)}")
    overlap = [key for key in public_env if key in set(secret_env)]
    if overlap:
        errors.append(f"env var(s) declared as both public and secret: {', '.join(overlap)}")

    if errors:
        raise RenderError(f"Invalid values in {relative(path)}:\n  - " + "\n  - ".join(errors))


def validate_secret_mappings(services: dict[str, dict[str, Any]]) -> None:
    if not RENDER_DEPLOY_WORKFLOW.exists():
        raise RenderError(f"Missing workflow: {relative(RENDER_DEPLOY_WORKFLOW)}")

    workflow = RENDER_DEPLOY_WORKFLOW.read_text(encoding="utf-8")
    secret_keys = sorted({
        key
        for env_services in services.values()
        for values in env_services.values()
        for key in (values.get("secretEnvVars") or [])
    })
    missing = [
        key
        for key in secret_keys
        if not re.search(rf"^\s*SYNC_SECRET_{re.escape(key)}:\s*\$?\{{\{{", workflow, re.MULTILINE)
    ]
    if missing:
        raise RenderError(
            f"Secret key(s) missing explicit SYNC_SECRET_<KEY> mapping in "
            f"{relative(RENDER_DEPLOY_WORKFLOW)}: {', '.join(missing)}"
        )


def build_env_vars(values: dict[str, Any]) -> list[dict[str, str]]:
    if "autoDeployTrigger" in values:
        trigger = values["autoDeployTrigger"]
        if trigger is False:
            errors.append('autoDeployTrigger must be quoted "off" in YAML (bare off parses as boolean false)')
        elif not (isinstance(trigger, str) and trigger in ALLOWED_AUTO_DEPLOY_TRIGGERS):
            errors.append(
                f"autoDeployTrigger must be one of {', '.join(sorted(ALLOWED_AUTO_DEPLOY_TRIGGERS))}"
            )

    public_env = values.get("publicEnvVars") or {}
    secret_env = values.get("secretEnvVars") or []
    return [{"key": key, "value": value} for key, value in public_env.items()] + [
        {"key": key} for key in secret_env
    ]


def build_env_vars_block(values: dict[str, Any]) -> str:
    env_vars = build_env_vars(values)
    if not env_vars:
        return "    envVars: []"
    lines = ["    envVars:"]
    for env_var in env_vars:
        lines.append(f"      - key: {env_var['key']}")
        if "value" in env_var:
            lines.append(f"        value: {json.dumps(env_var['value'], ensure_ascii=False)}")
        else:
            lines.append("        sync: false")
    return "\n".join(lines)


def build_routes_block(values: dict[str, Any]) -> str:
    routes = values.get("routes") or []
    if not routes:
        return ""
    lines = ["    routes:"]
    for route in routes:
        lines.append(f"      - type: {route['type']}")
        lines.append(f"        source: {json.dumps(route['source'], ensure_ascii=False)}")
        lines.append(f"        destination: {json.dumps(route['destination'], ensure_ascii=False)}")
    return "\n".join(lines) + "\n"


def build_headers_block(values: dict[str, Any]) -> str:
    headers = values.get("headers") or []
    if not headers:
        return ""
    lines = ["    headers:"]
    for header in headers:
        lines.append(f"      - path: {json.dumps(header['path'], ensure_ascii=False)}")
        lines.append(f"        name: {json.dumps(header['name'], ensure_ascii=False)}")
        lines.append(f"        value: {json.dumps(header['value'], ensure_ascii=False)}")
    return "\n".join(lines) + "\n"


def blueprint_replacements(env: str, service_id: str, values: dict[str, Any]) -> dict[str, str]:
    runtime = effective_runtime(values)
    trigger = effective_auto_deploy_trigger(values)
    rendered_trigger = json.dumps(trigger, ensure_ascii=False)
    common = {
        "source_path": f"render/values/{env}/{service_id}.yaml",
        "name": values["name"],
        "runtime": runtime,
        "envVarsBlock": build_env_vars_block(values),
    }
    if runtime == "static":
        auto_deploy_block = f"    autoDeployTrigger: {rendered_trigger}\n"
        if values.get("branch"):
            auto_deploy_block += f"    branch: {values['branch']}\n"
        return {
            **common,
            "rootDir": values.get("rootDir", service_id),
            "autoDeployBlock": auto_deploy_block,
            "buildCommand": json.dumps(values["buildCommand"], ensure_ascii=False),
            "staticPublishPath": values["staticPublishPath"],
            "routesBlock": build_routes_block(values),
            "headersBlock": build_headers_block(values),
        }
    return {
        **common,
        "plan": effective_plan(values),
        "image": values["image"],
        "healthCheckPath": values["healthCheckPath"],
        "autoDeployTrigger": rendered_trigger,
    }


def build_blueprint_yaml(env: str, service_id: str, values: dict[str, Any]) -> str:
    runtime = effective_runtime(values)
    template_path = STATIC_BLUEPRINT_TEMPLATE if runtime == "static" else BLUEPRINT_TEMPLATE
    if not template_path.exists():
        raise RenderError(f"Missing blueprint template: {relative(template_path)}")

    template = template_path.read_text(encoding="utf-8")
    replacements = blueprint_replacements(env, service_id, values)

    def replace(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in replacements:
            raise RenderError(f"Unknown placeholder {match.group(0)} in {relative(template_path)}")
        return replacements[key]

    return re.sub(r"\{\{([A-Za-z0-9_]+)\}\}", replace, template)

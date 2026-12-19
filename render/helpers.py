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
RENDER_DEPLOY_WORKFLOW = ROOT / ".github" / "workflows" / "render-deploy.yml"

ALLOWED_KEYS = {"name", "runtime", "plan", "image", "healthCheckPath", "publicEnvVars", "secretEnvVars"}
REQUIRED_KEYS = {"name", "image", "healthCheckPath"}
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


def validate_service(service_id: str, path: str | Path, values: dict[str, Any]) -> None:
    errors: list[str] = []
    unknown_keys = sorted(set(values) - ALLOWED_KEYS)
    if unknown_keys:
        errors.append(f"unknown key(s): {', '.join(unknown_keys)}")
    missing_keys = sorted(REQUIRED_KEYS - set(values))
    if missing_keys:
        errors.append(f"missing required key(s): {', '.join(missing_keys)}")

    name = values.get("name")
    if not (isinstance(name, str) and SERVICE_NAME_PATTERN.fullmatch(name)):
        errors.append("name must be a lowercase Render service name")

    runtime = effective_runtime(values)
    if runtime != "image":
        errors.append('runtime must be "image"')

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


def blueprint_replacements(env: str, service_id: str, values: dict[str, Any]) -> dict[str, str]:
    return {
        "source_path": f"render/values/{env}/{service_id}.yaml",
        "name": values["name"],
        "runtime": effective_runtime(values),
        "plan": effective_plan(values),
        "image": values["image"],
        "healthCheckPath": values["healthCheckPath"],
        "envVarsBlock": build_env_vars_block(values),
    }


def build_blueprint_yaml(env: str, service_id: str, values: dict[str, Any]) -> str:
    if not BLUEPRINT_TEMPLATE.exists():
        raise RenderError(f"Missing blueprint template: {relative(BLUEPRINT_TEMPLATE)}")

    template = BLUEPRINT_TEMPLATE.read_text(encoding="utf-8")
    replacements = blueprint_replacements(env, service_id, values)

    def replace(match: re.Match[str]) -> str:
        key = match.group(1)
        if key not in replacements:
            raise RenderError(f"Unknown placeholder {match.group(0)} in {relative(BLUEPRINT_TEMPLATE)}")
        return replacements[key]

    return re.sub(r"\{\{([A-Za-z0-9_]+)\}\}", replace, template)

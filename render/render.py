#!/usr/bin/env python3
"""Deterministic Render Blueprint generator and validator."""
from __future__ import annotations

import sys
from collections import Counter
from pathlib import Path

import yaml

from helpers import (
    GENERATED_BLUEPRINTS_DIR,
    VALUES_DIR,
    RenderError,
    build_blueprint_yaml,
    load_yaml,
    relative,
    validate_secret_mappings,
    validate_service,
)


def values_files_by_env() -> dict[str, dict[str, Path]]:
    if not VALUES_DIR.is_dir():
        raise RenderError(f"Missing values directory: {relative(VALUES_DIR)}")

    envs = sorted(entry.name for entry in VALUES_DIR.iterdir() if entry.is_dir())
    if not envs:
        raise RenderError(f"No environment values directories under {relative(VALUES_DIR)}")

    result: dict[str, dict[str, Path]] = {}
    for env in envs:
        files = sorted((VALUES_DIR / env).glob("*.yaml"))
        if not files:
            raise RenderError(f"No service values files under {relative(VALUES_DIR / env)}")
        result[env] = {path.stem: path for path in files}
    return result


def load_services() -> dict[str, dict[str, dict]]:
    files_by_env = values_files_by_env()
    service_sets = {env: set(services) for env, services in files_by_env.items()}
    reference_env, reference_services = next(iter(service_sets.items()))
    for env, services in service_sets.items():
        if services == reference_services:
            continue
        missing = sorted(reference_services - services)
        extra = sorted(services - reference_services)
        details = []
        if missing:
            details.append(f"missing {', '.join(missing)}")
        if extra:
            details.append(f"unexpected {', '.join(extra)}")
        raise RenderError(
            f"Service values mismatch in {env} compared with {reference_env}: {'; '.join(details)}"
        )

    loaded: dict[str, dict[str, dict]] = {}
    for env, services in files_by_env.items():
        env_loaded: dict[str, dict] = {}
        for service_id, path in services.items():
            values = load_yaml(path)
            if not isinstance(values, dict):
                raise RenderError(f"Expected a mapping in {relative(path)}")
            validate_service(service_id, path, values)
            env_loaded[service_id] = values
        name_counts = Counter(values["name"] for values in env_loaded.values())
        duplicates = [name for name, count in name_counts.items() if count > 1]
        if duplicates:
            raise RenderError(f"Duplicate Render service name(s) in {env}: {', '.join(duplicates)}")
        loaded[env] = env_loaded
    return loaded


def render_all(services: dict[str, dict[str, dict]]) -> dict[tuple[str, str], str]:
    expected: dict[tuple[str, str], str] = {}
    for env, env_services in services.items():
        for service_id, values in env_services.items():
            rendered = build_blueprint_yaml(env, service_id, values)
            try:
                parsed = yaml.safe_load(rendered)
            except yaml.YAMLError as exc:
                raise RenderError(f"Generated blueprint for {service_id} is not valid YAML: {exc}") from exc
            services_list = parsed.get("services") if isinstance(parsed, dict) else None
            if not (isinstance(services_list, list) and len(services_list) == 1):
                raise RenderError(
                    f"Generated blueprint for {service_id} must contain exactly one Render service"
                )
            expected[(env, service_id)] = rendered
    return expected


def check_mode(services: dict[str, dict[str, dict]], expected: dict[tuple[str, str], str]) -> None:
    errors: list[str] = []
    for (env, service_id), content in expected.items():
        path = GENERATED_BLUEPRINTS_DIR / env / f"{service_id}.yaml"
        if not path.exists():
            errors.append(f"missing {relative(path)} (run `python3 render/render.py`)")
        elif path.read_text(encoding="utf-8") != content:
            errors.append(f"outdated {relative(path)} (run `python3 render/render.py`)")

    for path in sorted(GENERATED_BLUEPRINTS_DIR.glob("*/*.yaml")):
        env = path.parent.name
        service_id = path.stem
        if (env, service_id) not in expected:
            errors.append(f"unexpected {relative(path)} (no matching values file)")

    if errors:
        raise RenderError("Render blueprint validation failed:\n  - " + "\n  - ".join(errors))
    print(
        f"Render blueprints are up to date ({len(expected)} across "
        f"{len(services)} environment(s))."
    )


def render_mode(services: dict[str, dict[str, dict]], expected: dict[tuple[str, str], str]) -> None:
    changed = 0
    for (env, service_id), content in expected.items():
        path = GENERATED_BLUEPRINTS_DIR / env / f"{service_id}.yaml"
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and path.read_text(encoding="utf-8") == content:
            continue
        path.write_text(content, encoding="utf-8")
        changed += 1

    for path in sorted(GENERATED_BLUEPRINTS_DIR.glob("*/*.yaml")):
        env = path.parent.name
        service_id = path.stem
        if (env, service_id) not in expected:
            path.unlink()
            changed += 1

    print(
        f"Rendered {len(expected)} Render blueprint(s) across {len(services)} "
        f"environment(s); {changed} file(s) changed."
    )


def main() -> int:
    args = sys.argv[1:]
    mode = args.pop(0) if args else "render"
    if mode not in {"render", "check"}:
        print("Usage: python3 render/render.py [render|check]", file=sys.stderr)
        return 1
    if args:
        raise RenderError(f"Unexpected arguments: {' '.join(args)}")

    services = load_services()
    validate_secret_mappings(services)
    expected = render_all(services)
    if mode == "check":
        check_mode(services, expected)
    else:
        render_mode(services, expected)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except RenderError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)

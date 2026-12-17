#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE="${1:-all}"
PROFILE="${2:-smoke}"
ENV_NAME="${3:-local}"

run_one() {
  local svc="$1"
  local script="${ROOT_DIR}/perf-tests/services/${svc}.js"
  if [[ ! -f "$script" ]]; then
    echo "Error: No k6 script found at ${script}" >&2
    exit 1
  fi

  local extra_args=()
  if [[ -n "${BASE_URL:-}" ]]; then
    extra_args+=(-e "BASE_URL=${BASE_URL}")
  fi
  if [[ -n "${PERF_BEARER_TOKEN:-}" ]]; then
    extra_args+=(-e "PERF_BEARER_TOKEN=${PERF_BEARER_TOKEN}")
  fi

  echo "=== Running k6 perf suite: service=${svc}, profile=${PROFILE}, env=${ENV_NAME} ==="
  if command -v k6 >/dev/null 2>&1; then
    k6 run \
      -e "PERF_ENV=${ENV_NAME}" \
      -e "PERF_PROFILE=${PROFILE}" \
      "${extra_args[@]}" \
      "$script"
  elif command -v docker >/dev/null 2>&1; then
    docker run --rm --network host \
      -v "${ROOT_DIR}/perf-tests:/scripts:ro" \
      grafana/k6:latest run \
      -e "PERF_ENV=${ENV_NAME}" \
      -e "PERF_PROFILE=${PROFILE}" \
      "${extra_args[@]}" \
      "/scripts/services/${svc}.js"
  else
    echo "Error: Neither 'k6' nor 'docker' was found on PATH." >&2
    exit 1
  fi
}

if [[ "$SERVICE" == "all" ]]; then
  for file in "${ROOT_DIR}"/perf-tests/services/*.js; do
    svc="$(basename "$file" .js)"
    run_one "$svc"
  done
else
  run_one "$SERVICE"
fi

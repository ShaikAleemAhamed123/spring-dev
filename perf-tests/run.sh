#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE="${1:-all}"
PROFILE="${2:-smoke}"
ENV_NAME="${3:-local}"
REPORTS_DIR="${ROOT_DIR}/perf-tests/reports"
mkdir -p "${REPORTS_DIR}"

run_one() {
  local svc="$1"
  local script="${ROOT_DIR}/perf-tests/services/${svc}.js"
  if [[ ! -f "$script" ]]; then
    echo "Error: No k6 script found at ${script}" >&2
    exit 1
  fi

  local report_base="${svc}-${PROFILE}-${ENV_NAME}"
  local html_report="${REPORTS_DIR}/${report_base}.html"
  local json_report="${REPORTS_DIR}/${report_base}.json"

  local extra_args=()
  if [[ -n "${BASE_URL:-}" ]]; then
    extra_args+=(-e "BASE_URL=${BASE_URL}")
  fi
  if [[ -n "${PERF_BEARER_TOKEN:-}" ]]; then
    extra_args+=(-e "PERF_BEARER_TOKEN=${PERF_BEARER_TOKEN}")
  fi

  echo "=== Running k6 perf suite: service=${svc}, profile=${PROFILE}, env=${ENV_NAME} ==="
  local status=0
  if command -v k6 >/dev/null 2>&1; then
    K6_WEB_DASHBOARD=true \
    K6_WEB_DASHBOARD_PERIOD=3s \
    K6_WEB_DASHBOARD_EXPORT="$html_report" \
    k6 run \
      -e "PERF_ENV=${ENV_NAME}" \
      -e "PERF_PROFILE=${PROFILE}" \
      "${extra_args[@]}" \
      --summary-export="$json_report" \
      "$script" || status=$?
  elif command -v docker >/dev/null 2>&1; then
    docker run --rm --network host \
      --user "$(id -u):$(id -g)" \
      -e "K6_WEB_DASHBOARD=true" \
      -e "K6_WEB_DASHBOARD_PERIOD=3s" \
      -e "K6_WEB_DASHBOARD_EXPORT=/reports/${report_base}.html" \
      -v "${ROOT_DIR}/perf-tests:/scripts:ro" \
      -v "${REPORTS_DIR}:/reports" \
      grafana/k6:latest run \
      -e "PERF_ENV=${ENV_NAME}" \
      -e "PERF_PROFILE=${PROFILE}" \
      "${extra_args[@]}" \
      --summary-export="/reports/${report_base}.json" \
      "/scripts/services/${svc}.js" || status=$?
  else
    echo "Error: Neither 'k6' nor 'docker' was found on PATH." >&2
    exit 1
  fi

  echo "Saved k6 reports:"
  echo "  HTML: ${html_report}"
  echo "  JSON: ${json_report}"
  return "$status"
}

if [[ "$SERVICE" == "all" ]]; then
  overall_status=0
  for file in "${ROOT_DIR}"/perf-tests/services/*.js; do
    svc="$(basename "$file" .js)"
    if ! run_one "$svc"; then
      overall_status=1
    fi
  done
  exit "$overall_status"
else
  run_one "$SERVICE"
fi

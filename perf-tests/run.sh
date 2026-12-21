#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICE="${1:-all}"
PROFILE="${2:-smoke}"
ENV_NAME="${3:-local}"
REPORTS_DIR="${ROOT_DIR}/perf-tests/reports"
HELPER_PY="${ROOT_DIR}/perf-tests/common/perf_helper.py"
CONFIG_JS="${ROOT_DIR}/perf-tests/common/config.js"
mkdir -p "${REPORTS_DIR}"

WARMUP_OK="true"
WARMUP_SECONDS=0
WARMUP_ATTEMPTS=0
WARMUP_ERROR=""

warmup_target() {
  local health_url="$1"
  local log_file="$2"

  WARMUP_OK="true"
  WARMUP_SECONDS=0
  WARMUP_ATTEMPTS=0
  WARMUP_ERROR=""

  if [[ "${SKIP_WARMUP:-0}" == "1" ]]; then
    return 0
  fi
  if ! command -v curl >/dev/null 2>&1; then
    echo "[warmup] Warning: 'curl' not found; skipping shell pre-warm (k6 setup will still poll)." | tee -a "$log_file"
    return 0
  fi

  local timeout_sec req_timeout_sec interval_sec
  if [[ "$ENV_NAME" == "perf" ]]; then
    timeout_sec="${WARMUP_TIMEOUT_SEC:-180}"
    req_timeout_sec="${WARMUP_REQ_TIMEOUT_SEC:-95}"
    interval_sec="${WARMUP_INTERVAL_SEC:-3}"
  else
    timeout_sec="${WARMUP_TIMEOUT_SEC:-45}"
    req_timeout_sec="${WARMUP_REQ_TIMEOUT_SEC:-5}"
    interval_sec="${WARMUP_INTERVAL_SEC:-2}"
  fi

  local start_ts deadline_ts now_ts elapsed attempts=0 last_status="000" last_err="" client_4xx_streak=0
  start_ts="$(date +%s)"
  deadline_ts=$((start_ts + timeout_sec))

  local tmp_body tmp_err
  tmp_body="$(mktemp)"
  tmp_err="$(mktemp)"

  local auth_header_args=()
  if [[ -n "${PERF_BEARER_TOKEN:-}" ]]; then
    auth_header_args=(-H "Authorization: Bearer ${PERF_BEARER_TOKEN}")
  fi

  echo "[warmup] Polling ${health_url} (timeout=${timeout_sec}s, per-request=${req_timeout_sec}s)..." | tee -a "$log_file"

  while true; do
    now_ts="$(date +%s)"
    if (( attempts > 0 && now_ts >= deadline_ts )); then
      break
    fi

    attempts=$((attempts + 1))
    local remaining=$((deadline_ts - now_ts))
    (( remaining < 5 )) && remaining=5
    local cur_timeout=$(( remaining < req_timeout_sec ? remaining : req_timeout_sec ))

    local curl_rc=0
    last_status="$(curl -sS -o "$tmp_body" -w "%{http_code}" --max-time "$cur_timeout" \
      -H "Accept: application/json, text/html, */*" ${auth_header_args[@]+"${auth_header_args[@]}"} \
      "$health_url" 2>"$tmp_err")" || curl_rc=$?
    last_err="$(tr '\n' ' ' < "$tmp_err" | sed 's/[[:space:]]\+/ /g; s/^ //; s/ $//')"

    if [[ "$curl_rc" -eq 0 && "$last_status" =~ ^2[0-9][0-9]$ ]]; then
      elapsed=$(( $(date +%s) - start_ts ))
      echo "[warmup] Ready: HTTP ${last_status} in ${elapsed}s (attempt #${attempts})" | tee -a "$log_file"
      rm -f "$tmp_body" "$tmp_err"
      WARMUP_OK="true"
      WARMUP_SECONDS="$elapsed"
      WARMUP_ATTEMPTS="$attempts"
      WARMUP_ERROR=""
      return 0
    fi

    local body_snippet=""
    if [[ -s "$tmp_body" ]]; then
      body_snippet="$(head -c 200 "$tmp_body" | tr '\n' ' ')"
    fi
    elapsed=$(( $(date +%s) - start_ts ))
    echo "[warmup] Attempt #${attempts} (${elapsed}s/${timeout_sec}s): HTTP ${last_status} rc=${curl_rc}${last_err:+ err=\"${last_err}\"}" | tee -a "$log_file"

    if [[ "$curl_rc" -eq 0 && "$last_status" =~ ^4[0-9][0-9]$ && "$last_status" != "408" && "$last_status" != "429" ]]; then
      client_4xx_streak=$((client_4xx_streak + 1))
      if (( client_4xx_streak >= 2 )); then
        WARMUP_OK="false"
        WARMUP_SECONDS="$elapsed"
        WARMUP_ATTEMPTS="$attempts"
        WARMUP_ERROR="Health check returned non-transient HTTP ${last_status} at ${health_url}${body_snippet:+ (body: ${body_snippet})}"
        echo "ERROR: ${WARMUP_ERROR}" | tee -a "$log_file" >&2
        rm -f "$tmp_body" "$tmp_err"
        return 1
      fi
    else
      client_4xx_streak=0
    fi

    now_ts="$(date +%s)"
    if (( now_ts >= deadline_ts )); then
      break
    fi
    local sleep_for=$(( deadline_ts - now_ts < interval_sec ? deadline_ts - now_ts : interval_sec ))
    (( sleep_for > 0 )) && sleep "$sleep_for"
  done

  elapsed=$(( $(date +%s) - start_ts ))
  WARMUP_OK="false"
  WARMUP_SECONDS="$elapsed"
  WARMUP_ATTEMPTS="$attempts"
  WARMUP_ERROR="Service warmup timed out after ${elapsed}s at ${health_url} (attempts=${attempts}, last HTTP=${last_status}${last_err:+, curl=${last_err}})"
  echo "ERROR: ${WARMUP_ERROR}" | tee -a "$log_file" >&2
  rm -f "$tmp_body" "$tmp_err"
  return 1
}

run_one() {
  local svc="$1"
  local script="${ROOT_DIR}/perf-tests/services/${svc}.js"
  if [[ ! -f "$script" ]]; then
    echo "Error: No k6 script found at ${script}" >&2
    exit 1
  fi

  local resolved target_url health_url
  resolved="$(python3 "${HELPER_PY}" resolve-target \
    --config "${CONFIG_JS}" \
    --service "${svc}" \
    --env "${ENV_NAME}" \
    --base-url "${BASE_URL:-}")"
  IFS=$'\t' read -r target_url health_url <<< "$resolved"

  local report_base="${svc}-${PROFILE}-${ENV_NAME}"
  local html_report="${REPORTS_DIR}/${report_base}.html"
  local json_report="${REPORTS_DIR}/${report_base}.json"
  local log_file="${REPORTS_DIR}/${report_base}.log"
  local meta_file="${REPORTS_DIR}/${report_base}.meta.json"
  rm -f "$html_report" "$json_report" "$log_file" "$meta_file"
  : > "$log_file"

  local extra_args=()
  if [[ -n "${BASE_URL:-}" ]]; then
    extra_args+=(-e "BASE_URL=${BASE_URL}")
  fi
  if [[ -n "${PERF_BEARER_TOKEN:-}" ]]; then
    extra_args+=(-e "PERF_BEARER_TOKEN=${PERF_BEARER_TOKEN}")
  fi

  echo "=== Running k6 perf suite: service=${svc}, profile=${PROFILE}, env=${ENV_NAME}, target=${target_url} ===" | tee -a "$log_file"

  local status=0
  if ! warmup_target "$health_url" "$log_file"; then
    status=1
  else
    local trend_stats="avg,min,med,max,p(90),p(95),p(99)"
    if command -v k6 >/dev/null 2>&1; then
      K6_WEB_DASHBOARD=true \
      K6_WEB_DASHBOARD_PERIOD=3s \
      K6_WEB_DASHBOARD_EXPORT="$html_report" \
      k6 run \
        -e "PERF_ENV=${ENV_NAME}" \
        -e "PERF_PROFILE=${PROFILE}" \
        ${extra_args[@]+"${extra_args[@]}"} \
        --summary-trend-stats="$trend_stats" \
        --summary-export="$json_report" \
        "$script" 2>&1 | tee -a "$log_file" || status=$?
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
        ${extra_args[@]+"${extra_args[@]}"} \
        --summary-trend-stats="$trend_stats" \
        --summary-export="/reports/${report_base}.json" \
        "/scripts/services/${svc}.js" 2>&1 | tee -a "$log_file" || status=$?
    else
      echo "Error: Neither 'k6' nor 'docker' was found on PATH." >&2
      exit 1
    fi
  fi

  local html_name="" json_name=""
  [[ -f "$html_report" ]] && html_name="${report_base}.html"
  [[ -f "$json_report" ]] && json_name="${report_base}.json"

  python3 "${HELPER_PY}" write-meta \
    --meta-file "$meta_file" \
    --service "$svc" \
    --profile "$PROFILE" \
    --env "$ENV_NAME" \
    --base-url "$target_url" \
    --health-url "$health_url" \
    --exit-code "$status" \
    --warmup-ok "$WARMUP_OK" \
    --warmup-seconds "$WARMUP_SECONDS" \
    --warmup-attempts "$WARMUP_ATTEMPTS" \
    --warmup-error "$WARMUP_ERROR" \
    --html-report "$html_name" \
    --json-report "$json_name" \
    --log-file "${report_base}.log"

  python3 "${HELPER_PY}" summarize \
    --reports-dir "$REPORTS_DIR" \
    --title "k6 Performance Summary" \
    --html "${REPORTS_DIR}/index.html"

  echo "Saved perf reports:"
  echo "  Summary: ${REPORTS_DIR}/index.html"
  [[ -n "$html_name" ]] && echo "  Charts:  ${html_report}"
  [[ -n "$json_name" ]] && echo "  JSON:    ${json_report}"
  echo "  Log:     ${log_file}"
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

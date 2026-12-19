#!/usr/bin/env bash

PIDS=()
cleanup() {
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT

SERVICES="$(ruby -rjson -e 'puts JSON.parse(ENV["SERVICES_JSON"]).join(" ")')"
for svc in $SERVICES; do
  if [ -f "${svc}/pom.xml" ]; then
    JAR="$(find "${svc}/target" -maxdepth 1 -name '*.jar' ! -name '*.original' | head -n1)"
    test -n "$JAR"
    SPRING_PROFILES_ACTIVE=local,test-auth java -jar "$JAR" >"/tmp/${svc}.log" 2>&1 &
    PIDS+=("$!")
  elif [ -f "${svc}/package.json" ]; then
    case "$svc" in
      fintech-ui) UI_PORT=5173 ;;
      banking-ui) UI_PORT=5174 ;;
      *) echo "Error: No local preview port configured for UI service ${svc}" >&2; exit 1 ;;
    esac
    (cd "$svc" && npx vite preview --host 127.0.0.1 --port "$UI_PORT" --strictPort) >"/tmp/${svc}.log" 2>&1 &
    PIDS+=("$!")
  fi
done

overall_status=0
failed_services=()
for svc in $SERVICES; do
  if ! BASE_URL="${BASE_URL_OVERRIDE}" ./perf-tests/run.sh "$svc" "$PROFILE" local; then
    overall_status=1
    failed_services+=("$svc")
    if [ -f "/tmp/${svc}.log" ]; then
      cp "/tmp/${svc}.log" "perf-tests/reports/${svc}-${PROFILE}-local.service.log" || true
      echo "=== Tail of /tmp/${svc}.log ==="
      tail -n 40 "/tmp/${svc}.log" || true
    fi
  fi
done

python3 perf-tests/common/perf_helper.py summarize \
  --reports-dir perf-tests/reports \
  --title "Perf Local (${PROFILE})" \
  --html perf-tests/reports/index.html \
  --markdown "${GITHUB_STEP_SUMMARY}" \
  --only "$(ruby -rjson -e 'puts JSON.parse(ENV["SERVICES_JSON"]).join(",")')" \
  --gh-annotations

if [ "$overall_status" -ne 0 ]; then
  echo "Perf suite failed for: ${failed_services[*]}" >&2
fi
exit "$overall_status"

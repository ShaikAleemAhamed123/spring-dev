#!/usr/bin/env bash

set -eo pipefail

for svc in $(ruby -rjson -e 'puts JSON.parse(ENV["UI_SERVICES"]).join(" ")'); do
  echo "=== UI bundle budget: ${svc} ==="
  (cd "$svc" && npm ci && npm run perf:budget)
done

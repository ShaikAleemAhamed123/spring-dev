#!/bin/sh
set -eu

json_escape() {
  printf '%s' "$1" | awk '
    BEGIN { ORS="" }
    {
      gsub(/\\/, "\\\\")
      gsub(/"/, "\\\"")
      gsub(/\r/, "\\r")
      if (NR > 1) printf "\\n"
      printf "%s", $0
    }'
}

cat <<EOF > /usr/share/nginx/html/env-config.js
window.__APP_CONFIG__ = {
  VITE_EXPENSE_API_BASE_URL: "$(json_escape "${VITE_EXPENSE_API_BASE_URL:-}")",
  VITE_WALLET_API_BASE_URL: "$(json_escape "${VITE_WALLET_API_BASE_URL:-}")",
  VITE_GOOGLE_CLIENT_ID: "$(json_escape "${VITE_GOOGLE_CLIENT_ID:-}")",
  VITE_FARO_COLLECTOR_URL: "$(json_escape "${VITE_FARO_COLLECTOR_URL:-}")",
  VITE_FARO_APP_NAME: "$(json_escape "${VITE_FARO_APP_NAME:-}")",
  VITE_FARO_ENV: "$(json_escape "${VITE_FARO_ENV:-}")"
};
EOF

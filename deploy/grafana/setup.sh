#!/usr/bin/env bash
# Runs inside the Grafana container, on its standard input (deploy.sh), and keeps the passwords off
# every command line. Safe to run again.
set -euo pipefail

# post <path>: sends the standard input and prints the status code.
post() {
  curl -sS -o /dev/null -w '%{http_code}' -H 'Content-Type: application/json' --data-binary @- \
    -K <(printf 'user = "admin:%s"\n' "$GF_SECURITY_ADMIN_PASSWORD") "http://127.0.0.1:3000$1"
}

# The read-only account. A new account has the Viewer role; 412 means that it exists.
status=$(printf '{"login":"viewer","name":"Viewer","password":"%s"}' "$GRAFANA_VIEWER_PASSWORD" |
  post /api/admin/users)
case $status in
  200) echo 'grafana: made the account viewer' ;;
  412) ;;
  *) echo "grafana: making the account viewer answered $status" >&2 && exit 1 ;;
esac

# A running Grafana may not notice new files.
for what in dashboards alerting; do
  status=$(post "/api/admin/provisioning/$what/reload" </dev/null)
  case $status in
    200 | 202) ;;
    *) echo "grafana: reloading $what answered $status" >&2 && exit 1 ;;
  esac
done

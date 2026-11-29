#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="${0:A:h}"
PROJECT_DIR="${SCRIPT_DIR:h}"
HEALTH_URL="http://localhost:8787/api/health"
DASHBOARD_URL="http://localhost:8787/api/dashboard"
LOG_DIR="$PROJECT_DIR/logs"
SERVER_LOG="$LOG_DIR/dashboard-server.log"

mkdir -p "$LOG_DIR"

if [[ "${ARCHIVE_FORCE:-0}" != "1" ]]; then
  [[ "$(date '+%H:%M')" == "23:59" ]] || exit 0
  second="$(date '+%S')"
  if (( 10#$second < 50 )); then
    sleep $((50 - 10#$second))
  fi
fi

if ! curl -fsS --max-time 3 "$HEALTH_URL" >/dev/null 2>&1; then
  cd "$PROJECT_DIR"
  nohup env PORT=8787 npm start >>"$SERVER_LOG" 2>&1 &
  for _ in {1..20}; do
    curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1 && break
    sleep 1
  done
fi

curl -fsS --max-time 20 "$DASHBOARD_URL" >/dev/null
printf 'Архив панели обновлён: %s\n' "$(date '+%Y-%m-%d %H:%M:%S')"

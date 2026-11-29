#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="${0:A:h}"
PROJECT_DIR="${SCRIPT_DIR:h}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
DASHBOARD_URL="http://localhost:8787/"
HEALTH_URL="http://localhost:8787/api/health"
DESKTOP_DIR="$HOME/Desktop"
LOG_DIR="$PROJECT_DIR/logs"
STAMP="$(date '+%Y-%m-%d_%H-%M-%S')"
OUTPUT="$DESKTOP_DIR/OQ-панель_$STAMP.png"
SERVER_LOG="$LOG_DIR/dashboard-server.log"
CHROME_PROFILE="${TMPDIR:-$PROJECT_DIR/.cache}/oq-dashboard-screenshot-chrome"

mkdir -p "$LOG_DIR" "$DESKTOP_DIR" "$CHROME_PROFILE"

if ! curl -fsS --max-time 3 "$HEALTH_URL" >/dev/null 2>&1; then
  cd "$PROJECT_DIR"
  nohup env PORT=8787 npm start >>"$SERVER_LOG" 2>&1 &
  for _ in {1..20}; do
    curl -fsS --max-time 2 "$HEALTH_URL" >/dev/null 2>&1 && break
    sleep 1
  done
fi

if ! curl -fsS --max-time 3 "$HEALTH_URL" >/dev/null 2>&1; then
  print -u2 "Панель недоступна: $HEALTH_URL"
  exit 1
fi

"$CHROME" \
  --headless=new \
  --disable-gpu \
  --hide-scrollbars \
  --no-first-run \
  --user-data-dir="$CHROME_PROFILE" \
  --force-device-scale-factor=1 \
  --window-size=756,413 \
  --virtual-time-budget=10000 \
  --run-all-compositor-stages-before-draw \
  --screenshot="$OUTPUT" \
  "$DASHBOARD_URL" >/dev/null 2>&1

test -s "$OUTPUT"
printf '%s\n' "$OUTPUT"

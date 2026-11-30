#!/bin/zsh
set -euo pipefail

SCRIPT_DIR="${0:A:h}"
PROJECT_DIR="${SCRIPT_DIR:h}"
PASSWORD="$(/usr/bin/security find-generic-password -a operator -s com.oq.manager-dashboard -w)"

cd "$PROJECT_DIR"
exec env PORT=8787 OQ_PASSWORD="$PASSWORD" /usr/bin/env npm start

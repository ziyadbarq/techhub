#!/usr/bin/env bash
# Switchboard lifecycle helper for the local production TechHub web app (port 3000).
# Usage: scripts/dev/switchboard-local-app.sh start|stop|restart|status
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
LOG_FILE="$REPO_DIR/local/logs/web.log"
# Anchored so it matches only the launcher process, never this script's own command line.
LAUNCHER_PATTERN='^[^ ]*node scripts/deploy/start-server.js --skip-worker'

resolve_node() {
  if [[ -x "/opt/homebrew/bin/node" ]]; then
    echo "/opt/homebrew/bin/node"
  elif [[ -x "/usr/local/bin/node" ]]; then
    echo "/usr/local/bin/node"
  elif command -v node >/dev/null 2>&1; then
    command -v node
  else
    echo "node binary not found" >&2
    exit 1
  fi
}

stop_app() {
  /usr/bin/pkill -TERM -f "$LAUNCHER_PATTERN" || true
  for _ in 1 2 3 4 5 6; do
    if ! /usr/bin/pgrep -f "$LAUNCHER_PATTERN" >/dev/null 2>&1; then
      return 0
    fi
    sleep 0.5
  done
}

start_app() {
  local node_bin
  node_bin="$(resolve_node)"
  cd "$REPO_DIR"
  mkdir -p "$(dirname "$LOG_FILE")"
  nohup "$node_bin" scripts/deploy/start-server.js --skip-worker >>"$LOG_FILE" 2>&1 </dev/null &
}

status_app() {
  if /usr/bin/pgrep -fl "$LAUNCHER_PATTERN"; then
    exit 0
  else
    echo "TechHub local app launcher is not running" >&2
    exit 1
  fi
}

rebuild_app() {
  local node_bin npm_bin
  node_bin="$(resolve_node)"
  npm_bin="$(dirname "$node_bin")/npm"
  cd "$REPO_DIR"
  "$npm_bin" run build:fast
  stop_app
  start_app
}

case "${1:-}" in
  start) start_app ;;
  stop) stop_app ;;
  restart)
    stop_app
    start_app
    ;;
  rebuild) rebuild_app ;;
  status) status_app ;;
  *)
    echo "usage: $0 start|stop|restart|rebuild|status" >&2
    exit 2
    ;;
esac

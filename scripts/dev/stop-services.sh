#!/usr/bin/env bash
# Master stop switch for techhub services
# Usage: ./scripts/dev/stop-services.sh [--force] [--debug]

set +e  # Don't exit on error - we want to try all stop methods

# Load PORT from .env.local safely (never run bare `export` which prints all env vars/secrets)
if [ -f .env.local ]; then
    PORT_LINE=$(grep -E '^PORT=' .env.local | tail -n 1 || true)
    if [ -n "$PORT_LINE" ]; then
        export "$PORT_LINE"
    fi
fi

# Parse flags
FORCE_MODE=false
DEBUG_MODE=false
for arg in "$@"; do
    case $arg in
        --force) FORCE_MODE=true ;;
        --debug) DEBUG_MODE=true ;;
    esac
done

MODE_TEXT="force"
if [ "$FORCE_MODE" = false ]; then
    MODE_TEXT="graceful"
fi

debug() {
    if [ "$DEBUG_MODE" = true ]; then
        echo "  [DEBUG] $1"
    fi
}

echo "Stopping techhub services ($MODE_TEXT shutdown)..."
echo ""

# Get PORT
APP_PORT=${PORT:-3000}
echo "Target port: $APP_PORT"
echo ""

# ========================================
# Step 1: Kill processes listening on target port (lsof)
# ========================================
echo "Step 1: Killing processes on port $APP_PORT..."

if command -v lsof &> /dev/null; then
    PORT_PIDS=$(lsof -ti :"$APP_PORT" 2>/dev/null || true)
    if [ -n "$PORT_PIDS" ]; then
        SIGNAL="-TERM"
        if [ "$FORCE_MODE" = true ]; then
            SIGNAL="-9"
        fi
        for PID in $PORT_PIDS; do
            kill "$SIGNAL" "$PID" 2>/dev/null && echo "  - Killed process on port $APP_PORT (PID: $PID)"
        done
        sleep 1
    fi
    if lsof -ti :"$APP_PORT" >/dev/null 2>&1; then
        echo "  - Port $APP_PORT still in use after initial signal"
    else
        echo "  - Port $APP_PORT is now free"
    fi
else
    echo "  - lsof not available, skipping"
fi

# ========================================
# Step 2: PM2 Stop (if PM2 is managing processes)
# ========================================
echo ""
echo "Step 2: Stopping PM2 managed processes..."

if command -v pm2 &> /dev/null; then
    PM2_LIST=$(pm2 jlist 2>/dev/null || echo "[]")

    if echo "$PM2_LIST" | grep -q "barq-web\|barq-worker"; then
        pm2 stop barq-web 2>/dev/null && echo "  - Stopped barq-web (PM2)"
        pm2 stop barq-worker 2>/dev/null && echo "  - Stopped barq-worker (PM2)"
    else
        echo "  - No PM2 managed processes found"
    fi
else
    echo "  - PM2 not installed"
fi

# ========================================
# Step 3: Kill by process pattern (backup)
# ========================================
echo ""
echo "Step 3: Killing by process name..."

# Get parent chain to avoid killing ourselves
SELF_PID=$$
PARENT_PID=$(ps -o ppid= -p $$ 2>/dev/null | tr -d ' ')
GRANDPARENT_PID=$(ps -o ppid= -p "$PARENT_PID" 2>/dev/null | tr -d ' ')

is_safe_to_kill() {
    local pid=$1
    [[ "$pid" != "$SELF_PID" ]] && [[ "$pid" != "$PARENT_PID" ]] && [[ "$pid" != "$GRANDPARENT_PID" ]]
}

# Kill next-server and standalone worker processes
for pattern in "next-server" "next dev" "next start" "src/infrastructure/services/queue/worker.ts"; do
    PIDS=$(pgrep -f "$pattern" 2>/dev/null || true)
    if [ -n "$PIDS" ]; then
        for PID in $PIDS; do
            if is_safe_to_kill "$PID"; then
                kill -9 "$PID" 2>/dev/null && echo "  - Killed $pattern (PID: $PID)"
            fi
        done
    fi
done

echo "  - Process cleanup done"

# ========================================
# Step 4: Final verification
# ========================================
echo ""
echo "Step 4: Final verification..."
sleep 1

PORT_FREE=true
if command -v lsof &> /dev/null; then
    if lsof -ti :"$APP_PORT" >/dev/null 2>&1; then
        PORT_FREE=false
    fi
elif command -v ss &> /dev/null; then
    if ss -tlnp 2>/dev/null | grep -q ":$APP_PORT "; then
        PORT_FREE=false
    fi
elif command -v netstat &> /dev/null; then
    if netstat -tlnp 2>/dev/null | grep -q ":$APP_PORT "; then
        PORT_FREE=false
    fi
fi

echo ""
if [ "$PORT_FREE" = true ]; then
    echo "SUCCESS: Port $APP_PORT is free and ready"
    exit 0
else
    echo "WARNING: Port $APP_PORT may still be in use"
    echo "Inspect with: lsof -i :$APP_PORT"
    exit 1
fi

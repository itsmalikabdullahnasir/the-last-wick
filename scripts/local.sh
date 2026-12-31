#!/usr/bin/env bash
# Rebuilds and restarts the site on :3100 (or PORT=...), and starts the game server on :8787 if needed (Git Bash on Windows).
# Only ever stops a server that belongs to this folder: other projects may be using nearby ports.
set -e
cd "$(dirname "$0")/.."
port=${PORT:-3100}
export NEXT_PUBLIC_SITE_URL="http://127.0.0.1:$port"
here=$(basename "$PWD")
pid=$(netstat -ano | grep -E "127.0.0.1:$port .*LISTENING" | awk '{print $5}' | head -1 || true)
if [ -n "$pid" ]; then
  cmd=$(powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=$pid').CommandLine")
  case "$cmd" in
    *"$here"*) taskkill //PID "$pid" //T //F > /dev/null ;;
    *) echo "Port $port is used by another program: $cmd" >&2; exit 1 ;;
  esac
fi
(cd apps/web && npx next build 2>&1 | grep -iE "error|failed to compile" || true)
(cd apps/web && npx next start -p "$port" -H 127.0.0.1 > /tmp/next.log 2>&1 &)
for _ in $(seq 1 60); do curl -s -m 3 http://127.0.0.1:$port/ | grep -q "The Last Wick" && break; sleep 0.4; done
curl -s -m 3 http://127.0.0.1:8787/health || (cd apps/realtime && WRANGLER_SEND_METRICS=false npx wrangler dev --port 8787 --ip 127.0.0.1 --var "WEB_URL:http://127.0.0.1:$port" --var "ALLOWED_ORIGINS:http://127.0.0.1:$port,http://localhost:$port" > /tmp/rt.log 2>&1 &)
echo " ready"

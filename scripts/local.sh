#!/usr/bin/env bash
# Rebuilds the site and restarts the site on :3000 (Git Bash on Windows). The game server on :8787 reloads itself.
set -e
cd "$(dirname "$0")/.."
pid=$(netstat -ano | grep -E "127.0.0.1:3000 .*LISTENING" | awk '{print $5}' | head -1 || true)
[ -n "$pid" ] && taskkill //PID "$pid" //T //F > /dev/null || true
(cd apps/web && npx next build 2>&1 | grep -iE "error|failed to compile" || true)
(cd apps/web && npx next start -p 3000 -H 127.0.0.1 > /tmp/next.log 2>&1 &)
for _ in $(seq 1 60); do curl -s -m 3 -o /dev/null http://127.0.0.1:3000/ && break; sleep 0.4; done
curl -s -m 3 http://127.0.0.1:8787/health || (cd apps/realtime && WRANGLER_SEND_METRICS=false npx wrangler dev --port 8787 --ip 127.0.0.1 > /tmp/rt.log 2>&1 &)
echo " ready"

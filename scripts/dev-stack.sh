#!/bin/sh
set -eu
pnpm --filter @copypulse/api dev &
api_pid=$!
pnpm --filter @copypulse/web dev &
web_pid=$!
collector_pid=""
if [ -f traders.json ]; then
  pnpm --filter @copypulse/collector dev -- --config ./traders.json &
  collector_pid=$!
fi
trap 'kill "$api_pid" "$web_pid" $collector_pid 2>/dev/null || true' INT TERM
wait

#!/usr/bin/env bash
# Usage: bench/bench.sh <label> <url>
# Warms up for 5s, then measures 20s with 50 concurrent connections.
set -euo pipefail
LABEL="$1"; URL="$2"
CONNECTIONS="${CONNECTIONS:-50}"; DURATION="${DURATION:-20}"
mkdir -p bench/results

echo "== warm-up: $LABEL"
npx autocannon -c "$CONNECTIONS" -d 5 "$URL" > /dev/null 2>&1

echo "== measuring: $LABEL ($CONNECTIONS connections, ${DURATION}s)"
npx autocannon -c "$CONNECTIONS" -d "$DURATION" --json "$URL" 2>/dev/null > "bench/results/$LABEL.json"

node -e '
const r = require(process.argv[1]);
console.log(`req/s avg: ${r.requests.average.toFixed(0)} | latency avg: ${r.latency.average.toFixed(1)}ms | p50: ${r.latency.p50}ms | p99: ${r.latency.p99}ms | total: ${r.requests.total} | errors: ${r.errors + r.non2xx}`);
' "$PWD/bench/results/$LABEL.json"

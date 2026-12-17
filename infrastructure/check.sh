#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "===== CONTRACTS ====="

cd "$ROOT/contracts"
forge test

echo "===== AGENT RUNTIME ====="

cd "$ROOT/apps/agent-runtime"
npm run typecheck
npm test -- --silent=true

echo "===== WEB APPLICATION ====="

cd "$ROOT/apps/web"
npm run typecheck
npm run lint
npm test -- --silent=true

echo "===== NETWORK IDENTITY ====="

bash "$ROOT/infrastructure/verify-network.sh"

echo "================================"
echo "NEXORA ENGINEERING CHECKS PASSED"
echo "================================"

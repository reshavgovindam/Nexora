#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

CONFIG="${NEXORA_NETWORK_CONFIG:-$HOME/.config/nexora/network.env}"

source "$CONFIG"

bash "$ROOT/infrastructure/verify-network.sh"

if [ "$NEXT_PUBLIC_NEXORA_RPC_URL" != "$NEXORA_RPC_URL" ]; then
  echo "Frontend and runtime RPC configuration mismatch."
  exit 1
fi

cd "$ROOT/apps/web"

exec npm run dev -- --hostname 127.0.0.1 --port 3000

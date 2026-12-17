#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

CONFIG="${NEXORA_NETWORK_CONFIG:-$HOME/.config/nexora/network.env}"

source "$CONFIG"

bash "$ROOT/infrastructure/verify-network.sh"

TOKEN_FILE="$HOME/.config/nexora/api-token"

if [ ! -s "$TOKEN_FILE" ]; then
  echo "Runtime API token missing."
  exit 1
fi

export NEXORA_API_TOKEN="$(cat "$TOKEN_FILE")"

export NEXORA_ENABLE_PAYMENTS="${NEXORA_ENABLE_PAYMENTS:-false}"

cd "$ROOT/apps/agent-runtime"

echo "NEXORA RUNTIME"
echo "Payments enabled: $NEXORA_ENABLE_PAYMENTS"

exec npm run api

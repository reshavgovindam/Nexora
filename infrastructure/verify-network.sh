#!/usr/bin/env bash

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

CONFIG="${NEXORA_NETWORK_CONFIG:-$HOME/.config/nexora/network.env}"

if [ ! -f "$CONFIG" ]; then
  echo "Network configuration missing: $CONFIG"
  exit 1
fi

source "$CONFIG"

export NEXORA_ENABLE_PAYMENTS=false

cd "$ROOT/apps/agent-runtime"

node --import tsx --input-type=module <<'JS'
import assert from "node:assert/strict";

for (const key of [
  "NEXORA_RPC_URL",
  "NEXORA_GENESIS_HASH",
  "NEXORA_DEPLOYMENT_HASH",
  "NEXORA_REGISTRY_CODE_HASH",
  "NEXORA_VAULT_CODE_HASH"
]) {
  assert.ok(process.env[key], `Missing ${key}`);
}

const { verifyChainIdentity } =
  await import("./src/settlement/chain-guard.ts");

const result = await verifyChainIdentity();

console.log(result);
console.log("NEXORA NETWORK IDENTITY VERIFIED");
JS

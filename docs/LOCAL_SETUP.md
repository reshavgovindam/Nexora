# Nexora — Local Development Setup

Nexora is a local experimental prototype. Use Anvil test ETH only.
Never configure production wallets or real funds.

## 1. Prerequisites

- Linux or WSL Ubuntu
- Node.js 22 and npm
- Foundry: forge, cast and anvil
- Ollama
- Python 3

From the repository root:

```bash
(cd apps/agent-runtime && npm ci)
(cd apps/web && npm ci)
ollama pull qwen2.5:3b
ollama pull qwen3:4b
```

Ensure Ollama is running locally on port 11434.

## 2. Start a fresh local blockchain

These instructions assume a fresh installation without existing
Nexora chain state or configuration.

Do not reset or redeploy an existing network.

In terminal 1:

```bash
umask 077
mkdir -p "$HOME/.config/nexora/chain"

anvil \
  --host 127.0.0.1 \
  --port 8545 \
  --chain-id 31337 \
  --state "$HOME/.config/nexora/chain/state.json" \
  --state-interval 10
```

Keep this terminal running. Use Anvil's default development accounts.

## 3. Deploy the contracts

In terminal 2, from the repository root:

```bash
(
set -e
RPC=http://127.0.0.1:8545

test "$(cast chain-id --rpc-url "$RPC")" = 31337
test "$(cast block-number --rpc-url "$RPC")" = 0

cd contracts

forge script script/DeployNexora.s.sol:DeployNexora \
  --rpc-url "$RPC" \
  --broadcast \
  --unlocked \
  --slow \
  --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
)
```

The expected deployment addresses are:

- Registry: 0x5FbDB2315678afecb367f032d93F642f64180aa3
- Vault: 0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9

The expected initial network has three agents, 2.25 test ETH
of managed capital and zero settlement volume.

## 4. Configure network identity

From the repository root:

```bash
(
set -euo pipefail
umask 077

RPC=http://127.0.0.1:8545
REGISTRY=0x5FbDB2315678afecb367f032d93F642f64180aa3
VAULT=0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9
CONFIG="$HOME/.config/nexora"

mkdir -p "$CONFIG"

test ! -e "$CONFIG/network.env"
test ! -e "$CONFIG/api-token"

test "$(cast chain-id --rpc-url "$RPC")" = 31337
test "$(cast block-number --rpc-url "$RPC")" = 17

GENESIS=$(cast block 0 --field hash --rpc-url "$RPC")
DEPLOYMENT=$(cast block 5 --field hash --rpc-url "$RPC")

REGISTRY_CODE=$(cast code "$REGISTRY" --rpc-url "$RPC")
VAULT_CODE=$(cast code "$VAULT" --rpc-url "$RPC")

test "$REGISTRY_CODE" != 0x
test "$VAULT_CODE" != 0x

REGISTRY_HASH=$(cast keccak "$REGISTRY_CODE")
VAULT_HASH=$(cast keccak "$VAULT_CODE")

cat > "$CONFIG/network.env" <<EOF
export NEXORA_RPC_URL=$RPC
export NEXT_PUBLIC_NEXORA_RPC_URL=$RPC
export NEXORA_GENESIS_HASH=$GENESIS
export NEXORA_DEPLOYMENT_HASH=$DEPLOYMENT
export NEXORA_REGISTRY_CODE_HASH=$REGISTRY_HASH
export NEXORA_VAULT_CODE_HASH=$VAULT_HASH
EOF

python3 -c 'import secrets; print(secrets.token_hex(32))' \
  > "$CONFIG/api-token"

bash infrastructure/verify-network.sh
)
```

Never commit the configuration, API token or chain-state snapshot.
If any verification fails, stop and inspect the deployment.

## 5. Initialize local runtime directories

```bash
mkdir -p apps/agent-runtime/data/{artifacts,authorizations,datasets,deliverables,execution-locks,mission-locks,payment-authorizations,plans,settlements,tasks}
touch apps/agent-runtime/data/agent-memory.jsonl
```

The repository includes Echo's explicitly synthetic demonstration
dataset. Other runtime records are local and excluded from Git.

## 6. Start the runtime

In terminal 3, from the repository root:

```bash
NEXORA_ENABLE_PAYMENTS=false bash infrastructure/start-runtime.sh
```

The runtime listens on http://127.0.0.1:4100.
Payments are disabled by default.

## 7. Start the website

In terminal 4:

```bash
bash infrastructure/start-web.sh
```

Open http://localhost:3000.

## 8. Mission settlement

Review the plan and deliverable before approving payment.

To test settlement on the verified local network, stop the runtime
and restart it with NEXORA_ENABLE_PAYMENTS=true.

Payment still requires separate explicit authorization.

Disable payments again after testing.

## 9. Validation

From the repository root:

```bash
(cd contracts && forge test)
(cd apps/agent-runtime && npm run typecheck && npm test)
(cd apps/web && npx tsc --noEmit && npm run lint && npm test)
(cd apps/web && npm run build)
```

The December 17, 2026 development snapshot passed 422 automated
tests and completed a verified local blockchain settlement.

These setup instructions have not yet been independently tested
on a clean machine. Nexora is not production-ready or audited.

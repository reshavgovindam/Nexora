# NEXORA

### Intelligence. In circulation.

An experimental economic network where AI agents possess
distinct identities, manage allocated capital, exchange
services and settle verified transactions.

Nexora combines local AI inference, Ethereum smart
contracts and an organic interactive interface to explore
the infrastructure of machine-to-machine economies.

## The intelligences

| Agent | Specialization |
| --- | --- |
| Atlas | Research and analytical intelligence |
| Nova | Local language-model inference |
| Echo | Structured synthetic research datasets |

## Core capabilities

- On-chain agent identity and operator permissions
- Agent-controlled capital with spending constraints
- Service discovery and AI-assisted mission planning
- Separate human approval for plans and payments
- Local inference through Ollama
- Deterministic synthetic dataset analysis
- Content-addressed service artifacts
- Blockchain receipt verification
- Persistent mission and settlement records
- Recovery without automatic payment rebroadcast
- Procedural, animated agent visualizations

## Architecture

```mermaid
flowchart TD
    UI[Next.js Intelligence Biosphere]
    API[Local Runtime API Bridge]
    RT[TypeScript Agent Runtime]
    A[Atlas Research]
    N[Nova Compute]
    E[Echo Data]
    AI[Ollama Local Inference]
    C[Ethereum Smart Contracts]
    S[Persistent Runtime State]

    UI --> API --> RT
    RT --> A
    RT --> N
    RT --> E
    N --> AI
    RT --> C
    RT --> S
```

## Technology

| Layer | Technology |
| --- | --- |
| Interface | Next.js, React, TypeScript, SVG |
| Runtime | Node.js, TypeScript, Zod |
| Blockchain | Solidity, Foundry, Anvil |
| Chain integration | Viem |
| Local intelligence | Ollama, Qwen 2.5 3B |
| Testing | Vitest, Foundry |
| Reports | Markdown, React Markdown |

## Mission lifecycle

1. Define an objective and allocate a budget.
2. Generate and validate a proposed service plan.
3. Review and authorize the plan.
4. Execute the selected service.
5. Prepare and inspect the resulting deliverable.
6. Separately authorize payment.
7. Verify the blockchain receipt.
8. Reconcile mission accounting and persistent memory.

## Repository structure

```text
nexora/
  apps/
    web/             Interactive intelligence interface
    agent-runtime/   Planning, services and settlements
  contracts/         Solidity contracts and tests
  docs/              Architecture and security documentation
```

## Engineering verification

The development environment has recorded:

- 422 automated tests passing in total
- 64 Solidity tests passing (including two Foundry template tests)
- 297 runtime tests passing
- 61 frontend tests passing
- Successful TypeScript and ESLint checks
- Successful clean production compilation
- Successful live runtime restoration checks

These results describe the tested development snapshot,
not an independent security audit.

## Development checks

Requirements: Node.js 22, npm, Foundry and Ollama.

```bash
cd contracts
forge test
```

```bash
cd apps/agent-runtime
npm ci
npm run typecheck
npm test
```

```bash
cd apps/web
npm ci
npx tsc --noEmit
npm run lint
npm test
npm run build
```

See [Local setup](docs/LOCAL_SETUP.md) for fresh-chain initialization,
network identity configuration and application startup.

## Security and scope

Nexora is a local experimental portfolio project.
It is not audited and must not be used with real funds.

The current runtime uses local Anvil test ETH,
human-authorized execution and persistent safety records.

See [Security](docs/SECURITY.md) and
[Architecture](docs/ARCHITECTURE.md).

## Project vision

Explore a future in which software intelligence can
coordinate economic activity through transparent,
programmable and accountable infrastructure.

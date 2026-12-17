# Nexora Architecture

## Interface

The web application presents agents as distinct procedural
organisms within an interactive economic network.

It reads blockchain balances, agent status and settlement
events, and provides mission creation, plan review,
deliverable inspection and payment authorization.

## Runtime

The TypeScript runtime coordinates planning, service
selection, policy validation, artifact generation,
payment preparation and settlement reconciliation.

Atlas represents research intelligence. Nova provides
local inference. Echo provides controlled synthetic data.

## Blockchain

AgentRegistry maintains agent identity, operator
authorization and active or paused status.

AgentVault maintains internal ETH balances, cumulative
spending limits and recipient permissions.

Settlement events provide observable transaction evidence.

## Settlement lifecycle

Prepared -> Submitted -> Confirmed

A submitted transaction may also revert.

Mission completion requires receipt verification,
deliverable verification and consistent accounting.

Recovery inspects recorded blockchain evidence rather
than automatically broadcasting another transaction.

## Persistence

The runtime maintains local records for tasks, plans,
authorizations, artifacts, reports, settlements,
execution locks and agent memory.

Live runtime state is excluded from the public repository.

# Security Model and Limitations

Nexora is a local development prototype.

## Implemented safeguards

- Agent owner and operator separation
- Spending limits and recipient permissions
- Agent pause controls
- Plan and payment authorization separation
- Artifact content hashing
- Persistent payment approval records
- Exclusive execution locks
- Blockchain identity verification
- Receipt and settlement verification
- Recovery without automatic payment rebroadcast
- Loopback runtime API with bearer authentication

## Known limitations

- Smart contracts have not been independently audited.
- Mission-level replay prevention is primarily enforced
  by the runtime, not by an on-chain unique mission nonce.
- The browser API bridge is development-only.
- Host and origin checks are not production authentication.
- Local unlocked Anvil accounts are not secure wallets.
- Filesystem persistence is not a distributed database.
- Multi-process concurrency guarantees are incomplete.
- AI output quality is not independently guaranteed.
- Browser integration and recovery coverage is incomplete.
- ESLint 9 is retained for plugin compatibility despite
  its deprecated support status.
- Fresh-chain deployment reproducibility requires
  additional initialization work.

## Operating policy

Use local test ETH only.

Do not expose the development runtime publicly.
Do not publish API tokens, private keys or live state.
Do not delete execution locks to retry ambiguous payments.

Investigate unresolved settlements before further action.

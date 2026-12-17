import { parseAbiItem, keccak256 } from "viem";
import { publicClient, vault, registry } from "../blockchain/client.js";

const GENESIS_HASH =
  process.env.NEXORA_GENESIS_HASH ??
  "0x3ed116dfe43a7120dddfeeff7c819c83dac510900b13464e025f42a8ea12c6e3";

const DEPLOYMENT_HASH =
  process.env.NEXORA_DEPLOYMENT_HASH ??
  "0x1285baed755bcc880fc3a4b065e42a47cdefecf06768ddf1bf0a9662c37b99b4";

const REGISTRY_CODE_HASH =
  process.env.NEXORA_REGISTRY_CODE_HASH;

const VAULT_CODE_HASH =
  process.env.NEXORA_VAULT_CODE_HASH;

export const paymentEvent = parseAbiItem(
  "event PaymentSettled(uint256 indexed senderId, uint256 indexed recipientId, address indexed operator, uint256 amount, string purpose)"
);

export async function verifyChainIdentity() {
  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Unsupported blockchain");
  }

  const genesis = await publicClient.getBlock({
    blockNumber: 0n
  });

  const deployment = await publicClient.getBlock({
    blockNumber: 5n
  });

  if (genesis.hash !== GENESIS_HASH) {
    throw new Error("Blockchain genesis mismatch");
  }

  if (deployment.hash !== DEPLOYMENT_HASH) {
    throw new Error("Deployment identity mismatch");
  }

  const code = await publicClient.getBytecode({
    address: vault.address
  });

  if (!code || code === "0x") {
    throw new Error("Vault contract unavailable");
  }

  if (REGISTRY_CODE_HASH || VAULT_CODE_HASH) {
    if (!REGISTRY_CODE_HASH || !VAULT_CODE_HASH) {
      throw new Error("Incomplete contract identity configuration");
    }

    const registryCode = await publicClient.getBytecode({
      address: registry.address
    });

    if (!registryCode || registryCode === "0x") {
      throw new Error("Registry contract unavailable");
    }

    if (keccak256(registryCode) !== REGISTRY_CODE_HASH) {
      throw new Error("Registry bytecode mismatch");
    }

    if (keccak256(code) !== VAULT_CODE_HASH) {
      throw new Error("Vault bytecode mismatch");
    }
  }

  return {
    chainId,
    genesisHash: genesis.hash,
    deploymentHash: deployment.hash
  };
}

export async function assertNotSettled(
  taskId: string,
  _serviceId: string
) {
  await verifyChainIdentity();

  const prefix = `nexora:${taskId}:`;

  const logs = await publicClient.getLogs({
    address: vault.address,
    event: paymentEvent,
    fromBlock: 5n,
    toBlock: "latest",
    strict: true
  });

  const existing = logs.find(
    log => log.args.purpose.startsWith(prefix)
  );

  if (existing) {
    throw new Error(
      `Payment already exists: ${existing.transactionHash}`
    );
  }

  return {
    checkedEvents: logs.length,
    duplicate: false
  };
}

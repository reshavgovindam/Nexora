import { parseAbi, formatEther } from "viem";
import { publicClient, vault } from "../blockchain/client.js";
import { observeAgent } from "../blockchain/observe.js";
import { prepareSettlement } from "./prepare.js";

const paymentAbi = parseAbi([
  "function executePayment(uint256 senderId, uint256 recipientId, uint256 amount, string purpose)"
]);

export async function simulateSettlement(
  taskId: string,
  artifactId: string
) {
  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Only local Anvil is supported");
  }

  const settlement = await prepareSettlement(
    taskId,
    artifactId
  );

  const agent = await observeAgent(
    settlement.senderId
  );

  if (agent.status !== "active") {
    throw new Error("Agent is paused");
  }

  const purpose =
    `nexora:${taskId}:${settlement.serviceId}:${settlement.contentHash}`;

  const args = [
    settlement.senderId,
    settlement.recipientId,
    settlement.amount,
    purpose
  ] as const;

  await publicClient.simulateContract({
    address: vault.address,
    abi: paymentAbi,
    functionName: "executePayment",
    account: agent.operator,
    args
  });

  const gas = await publicClient.estimateContractGas({
    address: vault.address,
    abi: paymentAbi,
    functionName: "executePayment",
    account: agent.operator,
    args
  });

  return {
    ...settlement,
    chainId,
    operator: agent.operator,
    vaultAddress: vault.address,
    purpose,
    estimatedGas: gas,
    amountETH: formatEther(settlement.amount),
    simulation: "successful" as const
  };
}

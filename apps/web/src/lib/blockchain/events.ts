import {
  parseAbiItem,
  type Address,
  type Hash,
} from "viem";

import { publicClient } from "./client";
import { VAULT_ADDRESS } from "./contracts";

const paymentEvent = parseAbiItem(
  "event PaymentSettled(uint256 indexed senderId, uint256 indexed recipientId, address indexed operator, uint256 amount, string purpose)"
);

export interface SettlementEvent {
  id: string;
  senderId: bigint;
  recipientId: bigint;
  operator: Address;
  amount: bigint;
  purpose: string;
  transactionHash: Hash;
  blockNumber: bigint;
  logIndex: number;
}

export async function readSettlements():
  Promise<SettlementEvent[]> {
  const chainId = await publicClient.getChainId();

  if (chainId !== 31337) {
    throw new Error("Unexpected blockchain network");
  }

  const blockNumber =
    await publicClient.getBlockNumber();

  const logs = await publicClient.getLogs({
    address: VAULT_ADDRESS,
    event: paymentEvent,
    fromBlock: BigInt(5),
    toBlock: blockNumber,
    strict: true,
  });

  return logs
    .map((log) => ({
      id: `${log.transactionHash}:${log.logIndex}`,
      senderId: log.args.senderId,
      recipientId: log.args.recipientId,
      operator: log.args.operator,
      amount: log.args.amount,
      purpose: log.args.purpose,
      transactionHash: log.transactionHash,
      blockNumber: log.blockNumber,
      logIndex: log.logIndex,
    }))
    .sort((a, b) => {
      if (a.blockNumber === b.blockNumber) {
        return b.logIndex - a.logIndex;
      }

      return a.blockNumber > b.blockNumber
        ? -1
        : 1;
    });
}

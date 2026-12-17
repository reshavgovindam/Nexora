import {
  publicClient,
  vault
} from "./client.js";

export async function isRecipientAllowed(
  senderId: bigint,
  recipientId: bigint,
  blockNumber: bigint
): Promise<boolean> {
  return publicClient.readContract({
    ...vault,
    functionName: "isRecipientAllowed",
    args: [senderId, recipientId],
    blockNumber
  });
}

import { createPublicClient, http } from "viem";
import { foundry } from "viem/chains";

export const publicClient = createPublicClient({
  chain: foundry,
  transport: http((process.env.NEXT_PUBLIC_NEXORA_RPC_URL ?? "http://127.0.0.1:8545")),
  pollingInterval: 1000,
});

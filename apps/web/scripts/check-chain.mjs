
import {
  createPublicClient,
  http,
  formatEther,
  parseAbi,
} from "viem";

import { foundry } from "viem/chains";

const client = createPublicClient({
  chain: foundry,
  transport: http((process.env.NEXORA_RPC_URL ?? "http://127.0.0.1:8545")),
});

const registry =
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";

const vault =
  "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9";

const registryAbi = parseAbi([
  "function agentCount() view returns (uint256)",
  "function getAgent(uint256) view returns ((uint256 id, string name, address owner, address operator, uint8 role, uint8 status, uint256 registeredAt))",
]);

const vaultAbi = parseAbi([
  "function getVault(uint256) view returns ((uint256 balance, uint256 spendingLimit, uint256 totalSpent))",
  "function getTotalManagedCapital() view returns (uint256)",
  "function totalSettlementVolume() view returns (uint256)",
]);

async function main() {
  console.log("\nNEXORA / BLOCKCHAIN CONNECTION\n");

  const chainId = await client.getChainId();
  const blockNumber = await client.getBlockNumber();

  if (chainId !== 31337) {
    throw new Error("Unexpected blockchain network");
  }

  console.log("Chain ID:", chainId);
  console.log("Block:", blockNumber.toString());

  const count = await client.readContract({
    address: registry,
    abi: registryAbi,
    functionName: "agentCount",
    blockNumber,
  });

  console.log("Registered agents:", count.toString());

  for (let id = 1n; id <= count; id++) {
    const agent = await client.readContract({
      address: registry,
      abi: registryAbi,
      functionName: "getAgent",
      args: [id],
      blockNumber,
    });

    const account = await client.readContract({
      address: vault,
      abi: vaultAbi,
      functionName: "getVault",
      args: [id],
      blockNumber,
    });

    console.log("\n-----------------------------");
    console.log("Agent:", agent.name);
    console.log("ID:", id.toString());
    console.log("Operator:", agent.operator);
    console.log(
      "Status:",
      agent.status === 0 ? "ACTIVE" : "PAUSED"
    );
    console.log(
      "Balance:",
      formatEther(account.balance),
      "ETH"
    );
    console.log(
      "Spending limit:",
      formatEther(account.spendingLimit),
      "ETH"
    );
    console.log(
      "Total spent:",
      formatEther(account.totalSpent),
      "ETH"
    );
    console.log(
      "Remaining budget:",
      formatEther(
        account.spendingLimit - account.totalSpent
      ),
      "ETH"
    );
  }

  const capital = await client.readContract({
    address: vault,
    abi: vaultAbi,
    functionName: "getTotalManagedCapital",
    blockNumber,
  });

  const volume = await client.readContract({
    address: vault,
    abi: vaultAbi,
    functionName: "totalSettlementVolume",
    blockNumber,
  });

  console.log("\n=============================");
  console.log("TOTAL CAPITAL:", formatEther(capital), "ETH");
  console.log("SETTLEMENT VOLUME:", formatEther(volume), "ETH");
  console.log("CONNECTION: SUCCESSFUL");
  console.log("=============================\n");
}

main().catch((error) => {
  console.error("BLOCKCHAIN CONNECTION FAILED");
  console.error(error);
  process.exitCode = 1;
});

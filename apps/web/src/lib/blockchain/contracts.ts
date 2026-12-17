import type { Abi, Address } from "viem";

import registryAbi from "./abi/AgentRegistry.json";
import vaultAbi from "./abi/AgentVault.json";

export const REGISTRY_ADDRESS: Address =
  "0x5FbDB2315678afecb367f032d93F642f64180aa3";

export const VAULT_ADDRESS: Address =
  "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9";

export const registryContract = {
  address: REGISTRY_ADDRESS,
  abi: registryAbi as Abi,
} as const;

export const vaultContract = {
  address: VAULT_ADDRESS,
  abi: vaultAbi as Abi,
} as const;

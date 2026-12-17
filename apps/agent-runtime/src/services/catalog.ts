import { parseEther } from "viem";
import type { AgentService } from "../agents/types.js";

export const services: AgentService[] = [
  {
    id: "atlas-research",
    providerId: 1n,
    name: "Research Report",
    description: "Structured research and evidence analysis",
    price: parseEther("0.025"),
    category: "research"
  },
  {
    id: "atlas-analysis",
    providerId: 1n,
    name: "Information Analysis",
    description: "Analyze and interpret information",
    price: parseEther("0.012"),
    category: "research"
  },
  {
    id: "nova-inference",
    providerId: 2n,
    name: "Compute Inference",
    description: "Computational inference resources",
    price: parseEther("0.015"),
    category: "compute"
  },
  {
    id: "nova-evaluation",
    providerId: 2n,
    name: "Model Evaluation",
    description: "Evaluate computational models",
    price: parseEther("0.030"),
    category: "compute"
  },
  {
    id: "echo-research-data",
    providerId: 3n,
    name: "Research Dataset",
    description: "Curated research information",
    price: parseEther("0.010"),
    category: "data"
  },
  {
    id: "echo-training-data",
    providerId: 3n,
    name: "Training Dataset",
    description: "Structured model training information",
    price: parseEther("0.020"),
    category: "data"
  }
];

export function discoverServices(agentId: bigint) {
  return services.filter(
    (service) => service.providerId !== agentId
  );
}

export function getService(serviceId: string) {
  return services.find(
    (service) => service.id === serviceId
  );
}

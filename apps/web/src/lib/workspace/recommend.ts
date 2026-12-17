import { classifyIntent } from "./intent";

export function recommendTask(objective: string) {
  const intent = classifyIntent(objective);

  if (
    intent === "conversation" ||
    intent === "unsupported"
  ) return null;


  const text = objective.trim().toLowerCase();

  if (text.length < 10) return null;

  const synthetic =
    /\b(synthetic|simulated|demo|demonstration|illustrative)\b/.test(text);

  const energy = /renewable energy/.test(text);

  if (synthetic && energy) {
    return {
      agentId: "1",
      coordinator: "Atlas",
      provider: "Echo",
      service: "Synthetic dataset analysis",
      cost: "0.01",
      explanation: "Analyze the built-in demonstration dataset. Not real-world statistics."
    };
  }

  if (/\b(dataset|csv|spreadsheet|live data|latest|upload|pdf|attachment)\b/.test(text)) {
    return null;
  }

  return {
    agentId: "1",
    coordinator: "Atlas",
    provider: "Nova",
    service: "Local AI reasoning",
    cost: "0.015",
    explanation: "Suggested reasoning workflow. No live web research or file analysis. The runtime must validate suitability."
  };
}

export const taskExamples = [
  {
    label: "Understand a concept",
    prompt: "Explain the advantages and limitations of decentralized AI payment infrastructure."
  },
  {
    label: "Evaluate an idea",
    prompt: "Evaluate the architectural advantages and limitations of decentralized AI agent payment infrastructure."
  },
  {
    label: "Analyze demonstration data",
    prompt: "Analyze a synthetic renewable energy dataset and compare regional adoption trends."
  }
];

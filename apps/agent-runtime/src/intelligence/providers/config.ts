export type AIProvider = "ollama" | "groq";

export const GROQ_MODEL = "openai/gpt-oss-20b";

export function resolveProvider(): AIProvider {
  const provider = process.env.NEXORA_AI_PROVIDER ?? "ollama";

  if (provider !== "ollama" && provider !== "groq") {
    throw new Error("Unsupported AI provider");
  }

  return provider;
}

export function resolveGroqModel(): string {
  const model = process.env.GROQ_MODEL ?? GROQ_MODEL;

  if (model !== GROQ_MODEL) {
    throw new Error("Unapproved cloud AI model");
  }

  return model;
}

export function requireGroqKey(): string {
  const key = process.env.GROQ_API_KEY?.trim();

  if (!key || !key.startsWith("gsk_")) {
    throw new Error("Groq API credentials unavailable");
  }

  return key;
}

import type { IntelligenceProfile } from "./profiles.js";

const approvedModels = ["qwen2.5:3b"] as const;

export type ApprovedModel =
  typeof approvedModels[number];

const modelVariables: Record<IntelligenceProfile, string> = {
  nexora: "NEXORA_CHAT_MODEL",
  atlas: "NEXORA_ATLAS_MODEL",
  nova: "NEXORA_NOVA_MODEL",
  echo: "NEXORA_ECHO_MODEL"
};

export function resolveModel(
  profile: IntelligenceProfile
): ApprovedModel {
  const variable = modelVariables[profile];

  if (!variable) {
    throw new Error("Unknown intelligence profile");
  }

  const model = process.env[variable] ?? "qwen2.5:3b";

  if (!approvedModels.some(value => value === model)) {
    throw new Error(`Unapproved model for ${profile}`);
  }

  return model as ApprovedModel;
}

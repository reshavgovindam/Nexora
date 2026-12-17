import type { IntelligenceProfile } from "./profiles.js";

type RoutingInput = {
  intent: string;
  specialist: string;
};

export function selectConversationProfile(
  interpretation: RoutingInput | null
): IntelligenceProfile {
  if (!interpretation) return "nexora";

  if (
    interpretation.intent !== "analysis" &&
    interpretation.intent !== "mission"
  ) {
    return "nexora";
  }

  switch (interpretation.specialist) {
    case "atlas":
      return "atlas";
    case "nova":
      return "nova";
    case "echo":
      return "nexora";
    default:
      return "nexora";
  }
}

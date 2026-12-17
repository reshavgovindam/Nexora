export function classifyUnsettledMission(detail: {
  task: { status: string; spentWei: string };
  settlements: readonly unknown[];
  missionState?: unknown;
}): "blocked" | "plan" | "review" | "authorized" {
  if (
    detail.task.status !== "pending" ||
    detail.task.spentWei !== "0" ||
    detail.settlements.length !== 0 ||
    !detail.missionState ||
    typeof detail.missionState !== "object"
  ) {
    return "blocked";
  }

  const state = detail.missionState as Record<string, unknown>;

  if (
    typeof state.planExists !== "boolean" ||
    typeof state.authorizationExists !== "boolean" ||
    state.executionAttempted !== false ||
    state.reportExists !== false
  ) {
    return "blocked";
  }

  if (!state.planExists) {
    return state.authorizationExists ? "blocked" : "plan";
  }

  return state.authorizationExists ? "authorized" : "review";
}

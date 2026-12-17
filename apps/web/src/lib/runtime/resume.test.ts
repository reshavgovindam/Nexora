import { describe, it, expect } from "vitest";
import { classifyUnsettledMission } from "./resume";

const state = {
  planExists: true,
  authorizationExists: false,
  executionAttempted: false,
  reportExists: false
};

const detail = {
  task: { status: "pending", spentWei: "0" },
  settlements: [],
  missionState: state
};

describe("Safe mission resumption", () => {
  it("restores an unapproved plan", () => {
    expect(classifyUnsettledMission(detail)).toBe("review");
  });

  it("allows planning for an untouched mission", () => {
    expect(classifyUnsettledMission({
      ...detail,
      missionState: { ...state, planExists: false }
    })).toBe("plan");
  });

  it("requires authorization verification", () => {
    expect(classifyUnsettledMission({
      ...detail,
      missionState: { ...state, authorizationExists: true }
    })).toBe("authorized");
  });

  it("blocks attempted execution", () => {
    expect(classifyUnsettledMission({
      ...detail,
      missionState: { ...state, executionAttempted: true }
    })).toBe("blocked");
  });

  it("blocks inconsistent report state", () => {
    expect(classifyUnsettledMission({
      ...detail,
      missionState: { ...state, reportExists: true }
    })).toBe("blocked");
  });

  it("blocks authorization without a plan", () => {
    expect(classifyUnsettledMission({
      ...detail,
      missionState: {
        ...state,
        planExists: false,
        authorizationExists: true
      }
    })).toBe("blocked");
  });

  it("blocks missing or malformed safety state", () => {
    expect(classifyUnsettledMission({
      ...detail, missionState: undefined
    })).toBe("blocked");

    expect(classifyUnsettledMission({
      ...detail,
      missionState: { ...state, executionAttempted: "false" }
    })).toBe("blocked");
  });

  it("blocks missions with settlements or recorded spending", () => {
    expect(classifyUnsettledMission({
      ...detail, settlements: [{}]
    })).toBe("blocked");

    expect(classifyUnsettledMission({
      ...detail, task: { status: "pending", spentWei: "1" }
    })).toBe("blocked");
  });
});

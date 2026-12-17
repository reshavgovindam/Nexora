import { describe, it, expect } from "vitest";

import {
  discoverDeliverableServices,
  isDeliveryImplemented,
  isSettlementImplemented
} from "../src/services/capabilities.js";

describe("Service capability registry", () => {
  it("recognizes Nova inference delivery", () => {
    expect(
      isDeliveryImplemented("nova-inference")
    ).toBe(true);
  });

  it("excludes unavailable model evaluation", () => {
    expect(
      isDeliveryImplemented("nova-evaluation")
    ).toBe(false);
  });

  it("recognizes Echo dataset delivery", () => {
    expect(
      isDeliveryImplemented("echo-research-data")
    ).toBe(true);
  });

  it("rejects unknown capabilities", () => {
    expect(
      isDeliveryImplemented("unknown-service")
    ).toBe(false);
  });

  it("discovers supported services for Atlas", () => {
    const ids = discoverDeliverableServices(1n)
      .map(service => service.id);

    expect(ids.sort()).toEqual([
      "echo-research-data",
      "nova-inference"
    ]);
  });

  it("prevents self-service discovery", () => {
    const services = discoverDeliverableServices(2n);

    expect(
      services.every(service => service.providerId !== 2n)
    ).toBe(true);
  });

  it("distinguishes delivery from settlement", () => {
    expect(
      isSettlementImplemented("nova-inference")
    ).toBe(true);

    expect(
      isSettlementImplemented("echo-research-data")
    ).toBe(true);
  });
});

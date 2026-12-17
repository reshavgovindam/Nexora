import { discoverServices } from "./catalog.js";

export type ServiceCapability = {
  deliveryImplemented: boolean;
  settlementImplemented: boolean;
};

const capabilities: Readonly<
  Record<string, ServiceCapability>
> = {
  "atlas-research": {
    deliveryImplemented: false,
    settlementImplemented: false
  },
  "atlas-analysis": {
    deliveryImplemented: false,
    settlementImplemented: false
  },
  "nova-inference": {
    deliveryImplemented: true,
    settlementImplemented: true
  },
  "nova-evaluation": {
    deliveryImplemented: false,
    settlementImplemented: false
  },
  "echo-research-data": {
    deliveryImplemented: true,
    settlementImplemented: true
  },
  "echo-training-data": {
    deliveryImplemented: false,
    settlementImplemented: false
  }
};

export function getCapability(serviceId: string) {
  return capabilities[serviceId];
}

export function isDeliveryImplemented(
  serviceId: string
) {
  return getCapability(serviceId)
    ?.deliveryImplemented === true;
}

export function isSettlementImplemented(
  serviceId: string
) {
  return getCapability(serviceId)
    ?.settlementImplemented === true;
}

export function discoverDeliverableServices(
  agentId: bigint
) {
  return discoverServices(agentId).filter(
    service => isDeliveryImplemented(service.id)
  );
}

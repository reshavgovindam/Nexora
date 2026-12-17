"use client";

import { formatEther } from "viem";

import type { ChainAgent } from "@/lib/blockchain/economy";
import type { SettlementEvent } from "@/lib/blockchain/events";

interface Props {
  settlements: SettlementEvent[];
  agents: ChainAgent[];
  loading: boolean;
  error: string | null;
}

export default function SettlementHistory({
  settlements,
  agents,
  loading,
  error,
}: Props) {
  function name(id: bigint) {
    return agents.find(
      (agent) => agent.id === id
    )?.name ?? `Agent ${id}`;
  }

  return (
    <section className="border-t border-[#29372b] p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] tracking-widest text-[#91a88a]">
            FIG.003 / ECONOMIC MEMORY
          </p>

          <h2 className="mt-2 font-sans text-3xl font-bold tracking-tight">
            Settlement archive.
          </h2>
        </div>

        <span className="border border-[#354735] px-3 py-2 text-xs text-[#d7f98b]">
          {settlements.length} SETTLEMENTS
        </span>
      </div>

      {loading && (
        <p className="text-xs text-[#91a88a]">
          SYNCHRONIZING BLOCKCHAIN EVENTS...
        </p>
      )}

      {error && (
        <p role="alert" className="break-all text-xs text-[#ef8069]">
          {error}
        </p>
      )}

      {!loading && !error && settlements.length === 0 && (
        <p className="text-xs text-[#91a88a]">
          NO SETTLEMENTS RECORDED
        </p>
      )}

      <div className="divide-y divide-[#29372b]">
        {settlements.map((event) => (
          <article
            key={event.id}
            className="grid gap-4 py-5 md:grid-cols-[1fr_1fr_160px]"
          >
            <div>
              <p className="text-[9px] tracking-widest text-[#91a88a]">
                BLOCK {event.blockNumber.toString()}
              </p>

              <p className="mt-2 text-sm">
                {name(event.senderId)}
                <span className="mx-3 text-[#d7f98b]">
                  →
                </span>
                {name(event.recipientId)}
              </p>

              <p className="mt-2 break-words text-xs text-[#91a88a]">
                {event.purpose}
              </p>
            </div>

            <div className="min-w-0">
              <p className="text-[9px] text-[#91a88a]">
                TRANSACTION HASH
              </p>

              <p className="mt-2 break-all text-[10px]">
                {event.transactionHash}
              </p>
            </div>

            <div className="md:text-right">
              <p className="text-xl text-[#d7f98b]">
                {formatEther(event.amount)} ETH
              </p>

              <p className="mt-2 text-[9px] tracking-widest text-[#91a88a]">
                CONFIRMED
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

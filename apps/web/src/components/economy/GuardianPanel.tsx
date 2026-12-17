"use client";

import { useRef, useState } from "react";

import type { ChainAgent } from "@/lib/blockchain/economy";
import { submitGuardianAction } from "@/lib/blockchain/guardian";
import { publicClient } from "@/lib/blockchain/client";

interface Props {
  agent: ChainAgent;
  connected: boolean;
}

export default function GuardianPanel({
  agent,
  connected,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [uncertain, setUncertain] = useState(false);

  const [hash, setHash] =
    useState<`0x${string}` | null>(null);

  const [confirmedBlock, setConfirmedBlock] =
    useState<bigint | null>(null);

  const [expectedStatus, setExpectedStatus] =
    useState<number | null>(null);

  const locked = useRef(false);

  const paused = agent.status === 1;

  const awaitingSync =
    expectedStatus !== null &&
    agent.status !== expectedStatus;

  async function execute() {
    if (
      locked.current ||
      busy ||
      !connected ||
      uncertain ||
      awaitingSync
    ) {
      return;
    }

    locked.current = true;
    setBusy(true);
    setMessage("Validating owner authorization...");
    setHash(null);
    setConfirmedBlock(null);

    let submittedHash: `0x${string}` | null = null;

    try {
      submittedHash = await submitGuardianAction({
        agentId: agent.id,
        owner: agent.owner,
        pause: !paused,
      });

      setHash(submittedHash);
      setMessage("Waiting for blockchain confirmation...");

      const receipt =
        await publicClient.waitForTransactionReceipt({
          hash: submittedHash,
          confirmations: 1,
        });

      if (receipt.status !== "success") {
        setMessage("Guardian transaction reverted");
        return;
      }

      setExpectedStatus(paused ? 0 : 1);
      setConfirmedBlock(receipt.blockNumber);

      setMessage(
        paused
          ? "Organism resumed successfully"
          : "Organism paused successfully"
      );
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "Guardian action failed";

      if (submittedHash) {
        setUncertain(true);
        setMessage(
          `Check transaction receipt before retrying. ${detail}`
        );
      } else {
        setMessage(detail);
      }
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4 border-t border-[#29372b] pt-5">
      <p className="text-[10px] tracking-widest text-[#91a88a]">
        FIG.005 / GUARDIAN PROTOCOL
      </p>

      <div className="space-y-3 border border-[#354735] p-4">
        <div className="flex justify-between text-xs">
          <span>ORGANISM STATUS</span>

          <span className={
            paused
              ? "text-[#ef8069]"
              : "text-[#d7f98b]"
          }>
            {paused ? "PAUSED" : "ACTIVE"}
          </span>
        </div>

        <div className="flex justify-between text-[10px]">
          <span>OUTGOING PAYMENTS</span>

          <span className={
            paused
              ? "text-[#ef8069]"
              : "text-[#d7f98b]"
          }>
            {paused ? "BLOCKED" : "ENABLED"}
          </span>
        </div>

        <div className="flex justify-between text-[10px]">
          <span>INCOMING PAYMENTS</span>
          <span className="text-[#d7f98b]">
            ENABLED
          </span>
        </div>
      </div>

      <button
        type="button"
        disabled={
          busy ||
          !connected ||
          uncertain ||
          awaitingSync
        }
        onClick={() => void execute()}
        className={`w-full border p-4 text-xs font-bold tracking-widest transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${
          paused
            ? "border-[#d7f98b] text-[#d7f98b] hover:bg-[#d7f98b] hover:text-[#0c100e]"
            : "border-[#ef8069] text-[#ef8069] hover:bg-[#ef8069] hover:text-[#0c100e]"
        }`}
      >
        {busy
          ? "PROCESSING GUARDIAN ACTION..."
          : awaitingSync
            ? "SYNCHRONIZING STATUS..."
            : paused
              ? "RESUME ORGANISM"
              : "EMERGENCY PAUSE"}
      </button>

      {message && (
        <div role="status" className="space-y-2">
          <p className="break-all text-xs text-[#91a88a]">
            {message}
          </p>

          {confirmedBlock !== null && (
            <p className="text-[10px] text-[#d7f98b]">
              CONFIRMED BLOCK {confirmedBlock.toString()}
            </p>
          )}

          {hash && (
            <p className="break-all text-[10px]">
              {hash}
            </p>
          )}
        </div>
      )}

      <p className="text-[9px] leading-relaxed text-[#91a88a]">
        OWNER-AUTHORIZED CONTROL.
        PAUSING BLOCKS NEW OUTGOING SETTLEMENTS
        WITHOUT REMOVING MANAGED CAPITAL.
        LOCAL DEVELOPMENT ONLY.
      </p>
    </section>
  );
}

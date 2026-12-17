"use client";

import { useRef, useState } from "react";
import { formatEther, parseEther } from "viem";

import type { ChainAgent } from "@/lib/blockchain/economy";

import {
  submitPayment,
  confirmPayment,
} from "@/lib/blockchain/transactions";

type PaymentStatus =
  | "idle"
  | "submitting"
  | "confirming"
  | "confirmed"
  | "failed"
  | "unknown";

interface PaymentTerminalProps {
  agent: ChainAgent;
  agents: ChainAgent[];
  connected: boolean;
}

export default function PaymentTerminal({
  agent,
  agents,
  connected,
}: PaymentTerminalProps) {
  const recipients = agents.filter(
    (candidate) => candidate.id !== agent.id
  );

  const [recipientId, setRecipientId] = useState(
    recipients[0]?.id.toString() ?? ""
  );

  const [amount, setAmount] = useState("0.01");

  const [purpose, setPurpose] = useState(
    "Compute service"
  );

  const [status, setStatus] =
    useState<PaymentStatus>("idle");

  const [hash, setHash] =
    useState<`0x${string}` | null>(null);

  const [message, setMessage] = useState("");

  const locked = useRef(false);

  const busy =
    status === "submitting" ||
    status === "confirming";

  let amountWei = BigInt(0);

  if (/^\d+(\.\d{1,18})?$/.test(amount)) {
    try {
      amountWei = parseEther(amount);
    } catch {
      amountWei = BigInt(0);
    }
  }

  const recipient = recipients.find(
    (candidate) =>
      candidate.id.toString() === recipientId
  );

  let validationError = "";

  if (!connected) {
    validationError = "Blockchain disconnected";
  } else if (agent.status !== 0) {
    validationError = "Organism is paused";
  } else if (!recipient) {
    validationError = "Select a recipient";
  } else if (amountWei <= BigInt(0)) {
    validationError = "Enter a valid ETH amount";
  } else if (amountWei > agent.balance) {
    validationError = "Insufficient capital";
  } else if (amountWei > agent.remainingBudget) {
    validationError = "Spending budget exceeded";
  } else if (
    !purpose.trim() ||
    purpose.trim().length > 120
  ) {
    validationError = "Enter a valid purpose";
  }

  async function execute() {
    if (
      locked.current ||
      busy ||
      validationError ||
      !recipient ||
      status === "unknown"
    ) {
      return;
    }

    locked.current = true;

    let submittedHash: `0x${string}` | null = null;

    setStatus("submitting");
    setMessage("Validating financial policies...");
    setHash(null);

    try {
      submittedHash = await submitPayment({
        senderId: agent.id,
        recipientId: recipient.id,
        operator: agent.operator,
        amount,
        purpose,
      });

      setHash(submittedHash);
      setStatus("confirming");
      setMessage("Waiting for blockchain confirmation...");

      const receipt = await confirmPayment(
        submittedHash
      );

      setStatus("confirmed");

      setMessage(
        `Settlement confirmed at block ${receipt.blockNumber}`
      );
    } catch (error) {
      const detail =
        error instanceof Error
          ? error.message
          : "Payment failed";

      setStatus(
        submittedHash ? "unknown" : "failed"
      );

      setMessage(
        submittedHash
          ? `Check transaction receipt before retrying. ${detail}`
          : detail
      );
    } finally {
      locked.current = false;
    }
  }

  const inputClass =
    "w-full border border-[#354735] bg-[#101710] p-3 text-xs text-[#e4eadc] outline-none focus:border-[#d7f98b] disabled:opacity-50";

  return (
    <section className="space-y-4 border-t border-[#29372b] pt-5">
      <div className="flex justify-between gap-2">
        <p className="text-[10px] tracking-widest text-[#91a88a]">
          FIG.002 / SETTLEMENT
        </p>

        <span className="text-[9px] text-[#d7f98b]">
          LOCAL TESTNET
        </span>
      </div>

      <label className="block space-y-2">
        <span className="text-[10px] text-[#91a88a]">
          RECIPIENT ORGANISM
        </span>

        <select
          value={recipientId}
          disabled={busy}
          onChange={(event) =>
            setRecipientId(event.target.value)
          }
          className={inputClass}
        >
          <option value="">Select recipient</option>

          {recipients.map((candidate) => (
            <option
              key={candidate.id.toString()}
              value={candidate.id.toString()}
            >
              {candidate.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block space-y-2">
        <span className="text-[10px] text-[#91a88a]">
          AMOUNT / ETH
        </span>

        <input
          type="text"
          inputMode="decimal"
          value={amount}
          disabled={busy}
          onChange={(event) =>
            setAmount(event.target.value)
          }
          placeholder="0.01"
          className={inputClass}
        />
      </label>

      <label className="block space-y-2">
        <span className="text-[10px] text-[#91a88a]">
          PAYMENT PURPOSE
        </span>

        <input
          type="text"
          value={purpose}
          maxLength={120}
          disabled={busy}
          onChange={(event) =>
            setPurpose(event.target.value)
          }
          className={inputClass}
        />
      </label>

      <div className="space-y-3 border border-[#354735] p-3">
        <p className="text-[10px] tracking-widest text-[#91a88a]">
          FINANCIAL POLICY
        </p>

        <p
          className={`text-xs ${
            validationError
              ? "text-[#ef8069]"
              : "text-[#d7f98b]"
          }`}
        >
          {validationError ||
            "LOCAL CHECKS PASSED"}
        </p>

        <p className="text-[10px] text-[#91a88a]">
          Recipient authorization is verified
          by the smart contract.
        </p>

        {!validationError && (
          <div className="flex justify-between gap-2 text-[10px]">
            <span>PROJECTED BUDGET</span>

            <span>
              {formatEther(
                agent.remainingBudget - amountWei
              )} ETH
            </span>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={
          busy ||
          Boolean(validationError) ||
          status === "unknown"
        }
        onClick={() => void execute()}
        className="w-full bg-[#d7f98b] p-4 text-xs font-bold tracking-widest text-[#0c100e] transition-colors hover:bg-[#e4ffb0] disabled:cursor-not-allowed disabled:opacity-30"
      >
        {status === "submitting"
          ? "VALIDATING / SUBMITTING..."
          : status === "confirming"
            ? "CONFIRMING SETTLEMENT..."
            : "EXECUTE SETTLEMENT"}
      </button>

      {message && (
        <div
          role="status"
          className="space-y-3 border border-[#354735] p-3"
        >
          <p
            className={`text-xs uppercase ${
              status === "failed" ||
              status === "unknown"
                ? "text-[#ef8069]"
                : "text-[#d7f98b]"
            }`}
          >
            {status}
          </p>

          <p className="max-h-40 overflow-auto break-all text-[11px] text-[#91a88a]">
            {message}
          </p>

          {hash && (
            <div>
              <p className="text-[9px] text-[#91a88a]">
                TRANSACTION HASH
              </p>

              <p className="mt-2 break-all text-[10px]">
                {hash}
              </p>
            </div>
          )}
        </div>
      )}

      <p className="text-[9px] leading-relaxed text-[#91a88a]">
        EXPERIMENTAL SETTLEMENT SYSTEM.
        LOCAL DEVELOPMENT ACCOUNTS ONLY.
      </p>
    </section>
  );
}

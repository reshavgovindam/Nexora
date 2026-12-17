
"use client";
import MissionControl from "@/components/MissionControl";


import { useState } from "react";
import PaymentTerminal from "./PaymentTerminal";
import SettlementHistory from "./SettlementHistory";
import EnergyTransfer from "./EnergyTransfer";
import GuardianPanel from "./GuardianPanel";
import { useSettlements } from "@/hooks/useSettlements";
import { formatEther } from "viem";
import { useChainEconomy } from "@/hooks/useChainEconomy";
import type { ChainAgent } from "@/lib/blockchain/economy";

const positions = [
  { x: 400, y: 140 },
  { x: 190, y: 410 },
  { x: 610, y: 410 },
];

const colors = [
  "#d7f98b",
  "#80c4bd",
  "#dca97d",
];

function money(wei: bigint) {
  return `${formatEther(wei)} ETH`;
}

// Generate an organic mathematical contour.
function organicPath(
  x: number,
  y: number,
  radius: number,
  layer: number,
  index: number
) {
  const points = [];

  for (let i = 0; i <= 120; i++) {
    const angle = (i / 120) * Math.PI * 2;

    const r =
      radius +
      layer * 2.2 +
      Math.sin(angle * [5, 8, 3][index] + layer * 0.32 + index) * 9 +
      Math.cos(angle * [3, 4, 7][index] + layer * 0.24) * 5;

    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;

    points.push(
      `${i === 0 ? "M" : "L"} ${px.toFixed(4)} ${py.toFixed(4)}`
    );
  }

  return points.join(" ") + " Z";
}

function Organism({
  agent,
  index,
  selected,
  onSelect,
}: {
  agent: ChainAgent;
  index: number;
  selected: boolean;
  onSelect: () => void;
}) {
  const position = positions[index];
  const color =
    agent.status === 1
      ? "#ef8069"
      : colors[index];

  const radius = 24 + Math.sqrt(Math.min(Number(formatEther(agent.balance)), 4)) * 40;

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`Inspect ${agent.name}`}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
      className="living-organism cursor-pointer outline-none"
    >
      <circle
        cx={position.x}
        cy={position.y}
        r={radius + 48}
        fill={color}
        opacity={selected ? 0.06 : 0.02}
      />

      <g className={agent.status === 0 ? "organism-contours" : ""}
        style={{ transformOrigin: `${position.x}px ${position.y}px` }}>
      {Array.from({ length: 18 }, (_, layer) => (
        <path
          key={layer}
          d={organicPath(
            position.x,
            position.y,
            radius,
            layer,
            index
          )}
          fill="none"
          stroke={color}
          strokeWidth={selected ? 1.4 : 0.8}
          opacity={0.22 + layer * 0.035}
          className="organism-filament transition-all duration-700"
        />
      ))}
      </g>

      {Array.from({ length: 36 }, (_, i) => {
        const angle = i * Math.PI / 18;
        const orbit = radius + 47;
        return (
          <circle
            key={i}
            cx={position.x + Math.cos(angle) * orbit}
            cy={position.y + Math.sin(angle) * orbit}
            r={i % 6 === 0 ? 1.8 : .7}
            fill={color}
            opacity={i % 6 === 0 ? .7 : .22}
          />
        );
      })}

      {selected && (
        <circle
          cx={position.x}
          cy={position.y}
          r={radius + 55}
          fill="none"
          stroke={color}
          strokeDasharray="3 9"
          opacity="0.5"
        />
      )}

      <text
        x={position.x}
        y={position.y - 8}
        textAnchor="middle"
        fill={color}
        fontSize="15"
        fontWeight="bold"
      >
        {agent.name.toUpperCase()}
      </text>

      <text
        x={position.x}
        y={position.y + 16}
        textAnchor="middle"
        fill="#e4eadc"
        fontSize="16"
      >
        {money(agent.balance)}
      </text>

      <text
        x={position.x}
        y={position.y + radius + 65}
        textAnchor="middle"
        fill={color}
        fontSize="10"
        letterSpacing="3"
      >
        {agent.status === 0 ? "ACTIVE" : "PAUSED"}
      </text>
    </g>
  );
}

export default function EconomyWorld() {
  const { economy, loading, error, connected } = useChainEconomy();
  const [selectedId, setSelectedId] = useState("1");
  const settlementFeed = useSettlements();

  if (loading || !economy) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0c100e] p-8 font-mono text-[#d7f98b]">
        <div role="status">
          <h1 className="mb-4 text-4xl font-bold">nexora.</h1>
          <p>{error ?? "Connecting to the network..."}</p>
        </div>
      </main>
    );
  }

  const visibleAgents = economy.agents.slice(0, positions.length);

  const selectedAgent = visibleAgents.find(
    (agent) => agent.id.toString() === selectedId
  ) ?? visibleAgents[0];

  if (!selectedAgent) {
    return (
      <main className="min-h-screen bg-[#0c100e] p-8 text-[#d7f98b]">
        No registered agents
      </main>
    );
  }

  const latestSettlement = settlementFeed.latest;

  const senderIndex = visibleAgents.findIndex(
    (agent) => agent.id === latestSettlement?.senderId
  );

  const recipientIndex = visibleAgents.findIndex(
    (agent) => agent.id === latestSettlement?.recipientId
  );

  const remainingBudget = selectedAgent.remainingBudget;

  const budgetPercent = selectedAgent.spendingLimit > BigInt(0)
    ? Number(
        remainingBudget * BigInt(10000) /
        selectedAgent.spendingLimit
      ) / 100
    : 0;

  return (
    <main className="nexora-world min-h-screen font-mono text-[#e4eadc]">

      {/* System navigation */}
      <header className="biosphere-header flex flex-wrap items-center justify-between gap-4 px-6 py-5">

        <div>
          <h1 className="font-sans text-4xl font-black tracking-tighter text-[#d7f98b]">
            nexora.
          </h1>
        </div>

        <div className="flex items-center gap-3 text-[10px] tracking-widest">
          <span className={`h-2 w-2 rounded-full ${
            connected
              ? "animate-pulse bg-[#d7f98b]"
              : "bg-[#ef8069]"
          }`} />
          {connected ? "LOCAL CHAIN / 31337" : "DISCONNECTED / STALE DATA"}
        </div>

        <span className="border border-[#354735] px-4 py-3 text-xs">
          BLOCK {economy.blockNumber.toString()}
        </span>

      </header>

      <section className="biosphere-intro">

        <div className="biosphere-intro-grid">
          <h2>Agent <em>network.</em></h2>
          <div className="biosphere-intro-copy">
            <p>Inspect agent balances, spending policies and on-chain settlements.</p>
            <a href="#missions">Create a mission <span>↘</span></a>
          </div>
        </div>

      </section>

      <nav className="biosphere-nav" aria-label="Workspace navigation">
        <a href="#network">Agents</a>
        <a href="#missions">Missions</a>
        <a href="#settlements">Settlements</a>
      </nav>

      {/* Economic metrics */}
      <section className="biosphere-metrics grid grid-cols-2 lg:grid-cols-4">

        {[
          {
            label: "NETWORK CAPITAL",
            value: money(economy.totalCapital),
          },
          {
            label: "ACTIVE AGENTS",
            value: String(economy.activeAgents),
          },
          {
            label: "SETTLEMENT VOLUME",
            value: money(economy.settlementVolume),
          },
          {
            label: "PAUSED AGENTS",
            value: String(economy.pausedAgents),
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="border-b border-r border-[#29372b] p-5 lg:border-b-0"
          >
            <p className="text-[10px] tracking-widest text-[#91a88a]">
              {metric.label}
            </p>

            <p className="mt-3 text-3xl tracking-tight text-[#d7f98b]">
              {metric.value}
            </p>
          </div>
        ))}

      </section>

      <div id="network" className="biosphere-grid grid lg:grid-cols-[minmax(0,1fr)_360px]">

        {/* Living economic network */}
        <section className="biosphere-network relative min-w-0 overflow-hidden">

          <div className="flex justify-between px-6 pt-6 text-[10px] tracking-widest text-[#91a88a]">
            <span>Agent network</span>
            <span>Chain 31337</span>
          </div>

          <svg
            viewBox="0 0 800 600"
            className="biosphere-map w-full"
            aria-label="Interactive economic network"
          >
            <defs>
              <radialGradient id="biosphere-glow">
                <stop offset="0%" stopColor="#334c2b" stopOpacity=".35" />
                <stop offset="100%" stopColor="#0b100c" stopOpacity="0" />
              </radialGradient>
              <pattern
                id="world-grid"
                width="32"
                height="32"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 32 0 L 0 0 0 32"
                  fill="none"
                  stroke="#263528"
                  strokeWidth="0.6"
                />
              </pattern>
            </defs>

            <rect
              width="800"
              height="600"
              fill="url(#world-grid)"
            />

            {[130, 190, 250].map((radius) => (
              <circle
                key={radius}
                cx="400"
                cy="300"
                r={radius}
                fill="none"
                stroke="#344b34"
                strokeDasharray="2 8"
                opacity="0.5"
              />
            ))}

            <circle cx="400" cy="300" r="290" fill="url(#biosphere-glow)" />

            {/* Network connections */}
            <path
              d="M400 140 Q90 150 190 410
                 Q400 560 610 410
                 Q710 150 400 140"
              fill="none"
              stroke="#638458"
              strokeWidth="1"
              strokeDasharray="5 9"
              opacity="0.6"
            />

            <text
              x="400"
              y="290"
              textAnchor="middle"
              fill="#91a88a"
              fontSize="10"
              letterSpacing="4"
            >
              AGENT NETWORK
            </text>

            <text
              x="400"
              y="315"
              textAnchor="middle"
              fill="#52684d"
              fontSize="9"
              letterSpacing="2"
            >
              SELECT AN AGENT
            </text>

            {latestSettlement &&
              senderIndex >= 0 &&
              recipientIndex >= 0 && (
                <EnergyTransfer
                  key={latestSettlement.id}
                  from={positions[senderIndex]}
                  to={positions[recipientIndex]}
                  amount={latestSettlement.amount}
                  color={colors[senderIndex]}
                />
              )}

            {visibleAgents.map((agent, index) => (
              <Organism
                key={agent.id.toString()}
                agent={agent}
                index={index}
                selected={agent.id === selectedAgent.id}
                onSelect={() => setSelectedId(agent.id.toString())}
              />
            ))}

          </svg>

          <div className="flex flex-wrap justify-between gap-3 px-6 pb-6 text-[10px] tracking-widest text-[#91a88a]">
            <span>Select an agent to inspect its details</span>
            <span>LOCAL TEST ETH / NO REAL ASSETS</span>
          </div>

        </section>

        {/* Agent inspector */}
        <aside className="biosphere-inspector min-w-0 space-y-6 p-6">

          <p className="text-[10px] tracking-[0.2em] text-[#91a88a]">
            AGENT DETAILS
          </p>

          <div>
            <h2 className="font-sans text-5xl font-bold tracking-tighter">
              {selectedAgent.name}.
            </h2>

            <p className="mt-2 text-xs uppercase text-[#91a88a]">
              {["Research", "Compute", "Data", "Security"][selectedAgent.role]} / {selectedAgent.id.toString()}
            </p>
          </div>

          <div className="border-y border-[#29372b] py-5">
            <p className="text-[10px] text-[#91a88a]">
              AVAILABLE CAPITAL
            </p>

            <p className="mt-2 text-4xl text-[#d7f98b]">
              {money(selectedAgent.balance)}
            </p>
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <span>REMAINING BUDGET</span>
              <span>{money(remainingBudget)}</span>
            </div>

            <div className="mt-3 h-1.5 bg-[#29372b]">
              <div
                className="h-full bg-[#d7f98b] transition-all duration-500"
                style={{
                  width: `${budgetPercent}%`,
                }}
              />
            </div>
          </div>

          {/* On-chain identity */}
          <div className="space-y-4 border-t border-[#29372b] pt-5">
            <p className="text-[10px] tracking-widest text-[#91a88a]">
              ON-CHAIN IDENTITY
            </p>

            <div>
              <p className="text-[10px] text-[#91a88a]">OWNER</p>
              <p className="mt-2 break-all text-xs">
                {selectedAgent.owner}
              </p>
            </div>

            <div>
              <p className="text-[10px] text-[#91a88a]">OPERATOR</p>
              <p className="mt-2 break-all text-xs">
                {selectedAgent.operator}
              </p>
            </div>

            <div className="flex justify-between text-xs">
              <span>TOTAL SPENT</span>
              <span>{money(selectedAgent.totalSpent)}</span>
            </div>

            <PaymentTerminal
              key={selectedAgent.id.toString()}
              agent={selectedAgent}
              agents={economy.agents}
              connected={connected}
            />

            {error && (
              <p role="alert" className="break-all text-xs text-[#ef8069]">
                {error}
              </p>
            )}
          </div>

          <GuardianPanel
            key={selectedAgent.id.toString()}
            agent={selectedAgent}
            connected={connected}
          />

        </aside>

      </div>

      <div id="missions" className="mission-region"><MissionControl /></div>
      <div id="settlements" className="settlement-region"><SettlementHistory
        settlements={settlementFeed.settlements}
        agents={economy.agents}
        loading={settlementFeed.loading}
        error={settlementFeed.error}
      /></div>

      {/* Blockchain telemetry */}
      <section className="border-t border-[#29372b] p-6">
        <h2 className="mb-5 text-xs tracking-widest">
          NETWORK TELEMETRY
        </h2>

        <div className="grid gap-4 text-xs md:grid-cols-3">
          <div>
            <p className="text-[#91a88a]">NETWORK ID</p>
            <p className="mt-2">{economy.chainId}</p>
          </div>
          <div>
            <p className="text-[#91a88a]">SNAPSHOT BLOCK</p>
            <p className="mt-2">{economy.blockNumber.toString()}</p>
          </div>
          <div>
            <p className="text-[#91a88a]">DATA SOURCE</p>
            <p className="mt-2">AGENT REGISTRY + VAULT</p>
          </div>
        </div>
      </section>

      <footer className="flex flex-wrap justify-between gap-3 border-t border-[#29372b] px-6 py-5 text-[9px] tracking-widest text-[#91a88a]">
        <span>nexora.</span>
        <span>Local test network</span>
      </footer>

    </main>
  );
}

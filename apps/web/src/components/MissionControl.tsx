"use client";
import { classifyUnsettledMission } from "../lib/runtime/resume";


import { useEffect, useState, useRef } from "react";
import { formatEther } from "viem";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  missionClient,
  type Mission,
  type PlanReview,
  type PreparedMission
} from "@/lib/runtime/client";

import styles from "./MissionControl.module.css";
import { recommendTask, taskExamples } from "@/lib/workspace/recommend";

const agents = [
  { id: "1", name: "Atlas", role: "Research intelligence", color: "#d7f98b" },
  { id: "2", name: "Nova", role: "Compute intelligence", color: "#80c4bd" },
  { id: "3", name: "Echo", role: "Data intelligence", color: "#dca97d" }
];

function eth(value: string) {
  return formatEther(BigInt(value));
}

function Organism({ color, index }: {
  color: string;
  index: number;
}) {
  const path = Array.from({ length: 121 }, (_, i) => {
    const angle = i * Math.PI / 60;
    const radius =
      27 + 4 * Math.sin(angle * 5 + index)
      + 2 * Math.cos(angle * 3);

    return `${i === 0 ? "M" : "L"}${
      (50 + radius * Math.cos(angle)).toFixed(4)
    },${(50 + radius * Math.sin(angle)).toFixed(4)}`;
  }).join(" ") + " Z";

  return (
    <svg viewBox="0 0 100 100" className={styles.organism}>
      <circle cx="50" cy="50" r="44"
        fill="none" stroke={color} opacity=".12" />
      <circle cx="50" cy="50" r="36"
        fill="none" stroke={color}
        strokeDasharray="2 5" opacity=".35" />
      <path d={path} fill={color}
        fillOpacity=".12" stroke={color} />
      <circle cx="50" cy="50" r="8"
        fill={color} opacity=".7" />
    </svg>
  );
}

export default function MissionControl({
  simple = false
}: { simple?: boolean } = {}) {
  const [agentId, setAgentId] = useState("1");
  const [objective, setObjective] = useState("");
  const [search, setSearch] = useState("");
  const recommendation = recommendTask(objective);
  const [budget, setBudget] = useState("0.05");
  const [missions, setMissions] = useState<Mission[]>([]);
  const [mission, setMission] = useState<Mission | null>(null);
  const [review, setReview] = useState<PlanReview | null>(null);
  const [prepared, setPrepared] = useState<PreparedMission | null>(null);
  const [approved, setApproved] = useState(false);
  const [report, setReport] = useState("");
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [transactionHash, setTransactionHash] = useState("");
  const [recoveryRequired, setRecoveryRequired] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const requestLock = useRef(false);


  async function refresh() {
    const result = await missionClient.list();
    setMissions(result.tasks);
  }

  useEffect(() => {
    let active = true;

    Promise.all([
      missionClient.health(),
      missionClient.list()
    ]).then(([health, result]) => {
      if (!active) return;
      setOnline(
        health.status === "online" &&
        health.mode === "mission-enabled"
      );
      setMissions(result.tasks);
    }).catch(() => {
      if (active) setOnline(false);
    });

    return () => { active = false; };
  }, []);

  async function run(
    label: string,
    action: () => Promise<void>
  ) {
    if (requestLock.current) return;
    requestLock.current = true;

    setBusy(label);
    setError("");

    try {
      await action();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Mission request failed"
      );
    } finally {
      requestLock.current = false;
      setBusy("");
    }
  }

  function createMission() {
    void run("Creating mission", async () => {
      const result = await missionClient.create(
        simple ? "1" : agentId, objective, budget
      );

      setMission(result.task);
      setBlocked(false);
      setPaymentConfirmed(false);
      setTransactionHash("");
      setRecoveryRequired(false);
      setReview(null);
      setApproved(false);
      setPrepared(null);
      setReport("");

      await refresh();
    });
  }

  function generatePlan() {
    if (!mission) return;

    void run("Generating AI plan", async () => {
      setReview(await missionClient.plan(mission.id));
    });
  }

  function approvePlan() {
    if (!mission || !review) return;

    void run("Authorizing plan", async () => {
      await missionClient.approve(
        mission.id,
        review.planHash
      );

      setApproved(true);
    });
  }

  function prepareMission() {
    if (!mission || !review || !approved) return;

    void run("Executing service", async () => {
      setBlocked(true);
      const result = await missionClient.prepare(
        mission.id,
        review.planHash
      );

      setPrepared(result);

      const delivery = await missionClient.report(
        mission.id
      );

      setReport(delivery.report);
      const detail = await missionClient.detail(mission.id);
      const safety = detail.paymentStates?.find(
        state => state.settlementId === result.settlementId
      );

      if (
        !safety ||
        safety.approvalExists ||
        safety.executionAttempted ||
        !detail.paymentsEnabled
      ) {
        setRecoveryRequired(Boolean(
          safety?.approvalExists || safety?.executionAttempted
        ));
        throw new Error("Payment unavailable. Inspect mission state.");
      }

      setBlocked(false);
      await refresh();
    });
  }


  async function restoreMission(item: Mission) {
    setMission(item);
    setReview(null);
    setApproved(false);
    setPrepared(null);
    setReport("");
    setPaymentConfirmed(false);
    setTransactionHash("");
    setRecoveryRequired(false);
    setBlocked(true);

    const detail = await missionClient.detail(item.id);
    setMission(detail.task);

    if (detail.settlements.length > 1) {
      throw new Error("Conflicting settlements. Manual inspection required.");
    }

    const settlement = detail.settlements[0];

    if (detail.task.status === "completed") {
      const result = await missionClient.report(item.id);
      setReport(result.report);
      setTransactionHash(settlement?.transactionHash ?? "");

      try {
        const historical = await missionClient.historicalPlan(item.id);
        setReview({
          plan: historical.plan,
          planHash: ""
        });
        setApproved(true);
      } catch {
        setError("Historical plan unavailable. Report preserved.");
      }

      return;
    }

    if (settlement) {
      const paymentState = detail.paymentStates?.find(
        state => state.settlementId === settlement.id
      );

      if (!paymentState) {
        throw new Error("Payment safety state unavailable.");
      }

      if (settlement.status !== "prepared") {
        setRecoveryRequired(settlement.status !== "reverted");
        setTransactionHash(settlement.transactionHash ?? "");
        return;
      }

      const [plan, authorization, delivery] = await Promise.all([
        missionClient.review(item.id),
        missionClient.authorization(item.id),
        missionClient.report(item.id)
      ]);

      if (authorization.authorization.planHash !== plan.planHash) {
        throw new Error("Stored authorization mismatch");
      }

      setReview(plan);
      setApproved(true);
      setReport(delivery.report);

      setPrepared({
        taskId: item.id,
        settlementId: settlement.id,
        artifactId: settlement.artifactId,
        contentHash: settlement.contentHash,
        amountWei: settlement.amountWei,
        recipientId: settlement.recipientId,
        planHash: plan.planHash,
        status: "awaiting-payment-approval"
      });

      if (
        paymentState.approvalExists ||
        paymentState.executionAttempted
      ) {
        setRecoveryRequired(true);
        throw new Error(
          "Payment previously authorized or attempted. Recovery required."
        );
      }

      if (!detail.paymentsEnabled) {
        throw new Error("Payment execution is disabled.");
      }

      setBlocked(false);
      return;
    }

    const resume = classifyUnsettledMission(detail);

    if (resume === "blocked") {
      throw new Error(
        "Existing unfinished mission requires state inspection before resuming."
      );
    }

    if (resume === "plan") {
      setBlocked(false);
      return;
    }

    const plan = await missionClient.review(item.id);

    if (resume === "authorized") {
      const authorization = await missionClient.authorization(item.id);

      if (authorization.authorization.planHash !== plan.planHash) {
        throw new Error("Stored authorization mismatch");
      }

      setApproved(true);
    }

    setReview(plan);
    setBlocked(false);
  }

  function inspectMission(item: Mission) {
    void run("Restoring mission", async () => {
      await restoreMission(item);
    });
  }

  function settleMission() {
    if (
      !mission || !prepared || !paymentConfirmed ||
      blocked || !report || mission.status !== "pending"
    ) return;

    void run("Authorizing settlement", async () => {
      setPaymentConfirmed(false);
      setBlocked(true);

      try {
        const result = await missionClient.pay(
          mission.id,
          prepared
        );

        setMission(result.task);
        setTransactionHash(result.transactionHash);
        setPrepared(null);
        setRecoveryRequired(false);
        await refresh();
      } catch (error) {
        setRecoveryRequired(true);
        throw error;
      }
    });
  }

  function recoverCurrentMission() {
    if (!mission) return;

    void run("Reconciling settlement", async () => {
      await missionClient.recover(mission.id);
      await restoreMission(mission);
      await refresh();
    });
  }

  const stage = mission?.status === "completed"
    ? 4 : prepared ? 3 : approved ? 2 : review ? 1 : 0;

  return (
    <section className={`${styles.shell} ${simple ? styles.simple : ""}`}>
      <header className={styles.header}>
        <span>{simple ? "YOUR AI WORKSPACE" : "NEXORA / INTELLIGENCE OPERATIONS"}</span>
        <span className={online ? styles.online : styles.offline}>
          {online ? "● RUNTIME ONLINE" : "○ RUNTIME OFFLINE"}
        </span>
      </header>

      <div className={styles.intro}>
        <div className={styles.eyebrow}>{simple ? "START SOMETHING" : "01 — MISSION CONTROL"}</div>
        <h2>{simple ? "What would you like help with?" :
      <>Give intelligence<br />a purpose<span>.</span></>}</h2>
        <p>
          {simple
            ? "Describe your task in your own words. We will suggest a supported workflow."
            : "Define an objective. Allocate capital. Direct an autonomous agent."}
        </p>
      </div>

      <div className={styles.workspace}>
        <div className={styles.composer}>
          {!simple && <>
          <div className={styles.label}>SELECT INTELLIGENCE</div>

          <div className={styles.agents}>
            {agents.map((agent, index) => (
              <button
                key={agent.id}
                type="button"
                disabled={!!busy}
                aria-pressed={agentId === agent.id}
                onClick={() => setAgentId(agent.id)}
                className={`${styles.agent} ${
                  agentId === agent.id ? styles.selected : ""
                }`}
                style={{ color: agent.color }}
              >
                <Organism color={agent.color} index={index} />
                <strong>{agent.name}</strong>
                <small>{agent.role}</small>
              </button>
            ))}
          </div>

          </>}
          <label className={styles.label} htmlFor="mission-objective">
            {simple ? "YOUR REQUEST" : "MISSION OBJECTIVE"}
          </label>

          <textarea
            id="mission-objective"
            value={objective}
            maxLength={2000}
            disabled={!!busy}
            onChange={e => setObjective(e.target.value)}
            onKeyDown={event => {
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();

                if (
                  !event.repeat &&
                  !busy &&
                  online &&
                  (!simple || recommendation) &&
                  objective.trim().length >= 10 &&
                  /^\d+(\.\d{1,18})?$/.test(budget) &&
                  Number(budget) > 0
                ) {
                  void createMission();
                }
              }
            }}
            placeholder={simple ? "Describe what you want to accomplish..." : "What should your agent accomplish?"}
          />

          <div className={styles.counter}>
            {objective.length} / 2000
          </div>

          {simple && (
            <div className={styles.suggestions}>
              <p className={styles.label}>TRY AN EXAMPLE</p>
              <div className={styles.exampleButtons}>
                {taskExamples.map(example => (
                  <button key={example.label}
                    type="button"
                    disabled={!!busy}
                    onClick={() => setObjective(example.prompt)}>
                    {example.label}
                  </button>
                ))}
              </div>

              {recommendation ? (
                <div className={styles.recommendation}>
                  <p className={styles.label}>SUGGESTED AI TEAM</p>
                  <h3>{recommendation.coordinator} + {recommendation.provider}</h3>
                  <p>{recommendation.service}</p>
                  <strong>{recommendation.cost} test ETH estimated</strong>
                  <p>{recommendation.explanation}</p>
                </div>
              ) : objective.trim().length >= 10 ? (
                <p className={styles.unsupported}>
                  This request may require capabilities not yet supported.
                  Try a reasoning or synthetic dataset example.
                </p>
              ) : null}
            </div>
          )}

          <div className={styles.capital}>
            <div>
              <label className={styles.label} htmlFor="mission-budget">
                {simple ? "TASK BUDGET" : "ALLOCATED CAPITAL"}
              </label>
              <div className={styles.budget}>
                <input
                  id="mission-budget"
                  value={budget}
                  disabled={!!busy}
                  inputMode="decimal"
                  onChange={e => setBudget(e.target.value)}
                />
                <span>{simple ? "Test ETH" : "ETH"}</span>
              </div>
            </div>

            <div>
              <div className={styles.label}>EXECUTION POLICY</div>
              <strong>Human authorization</strong>
              <small>Separate plan and payment approval</small>
            </div>
          </div>

          <button
            className={styles.primary}
            disabled={
              !!busy || !online || (simple && !recommendation) ||
              objective.trim().length < 10 ||
              !/^\d+(\.\d{1,18})?$/.test(budget) ||
              Number(budget) <= 0
            }
            onClick={createMission}
          >
            {simple ? "START TASK" : "CREATE MISSION"} <span>↗</span>
          </button>
        </div>

        <div className={styles.inspector}>
          <div className={styles.label}>{simple ? "TASK PROGRESS" : "MISSION INTELLIGENCE"}</div>

          <div className={styles.stages}>
            {(simple ? ["REVIEW", "CONFIRM", "RESULT", "PAY"] : ["PLAN", "APPROVE", "DELIVER", "SETTLE"]).map((name, i) => (
              <div key={name}
                className={
                  i < stage ? styles.completedStage :
                  i === stage && mission ? styles.currentStage : ""
                }>
                <span>{i < stage ? "✓" : "○"}</span>
                {name}
              </div>
            ))}
          </div>

          {!mission && (
            <div className={styles.empty}>
              <div className={styles.orbit}>◎</div>
              <h3>{simple ? "Your next task starts here" : "Awaiting an objective"}</h3>
              <p>{simple ? "Start a task or open previous work below." : "Create a new mission or select an existing record from your archive."}</p>
            </div>
          )}

          {mission && (
            <div className={styles.mission}>
              <div className={styles.recordHeading}>
                <div className={styles.label}>{simple ? "CURRENT TASK" : "MISSION RECORD"}</div>
                <span className={styles.recordStatus}
                  data-status={mission.status}>
                  {mission.status}
                </span>
              </div>
              <h3>{mission.objective}</h3>
              <p className={styles.identifier}>{mission.id}</p>

              <div className={styles.metricRow}>
                <div>
                  <small>BUDGET</small>
                  <strong>{eth(mission.budgetWei)} ETH</strong>
                </div>
                <div>
                  <small>SPENT</small>
                  <strong>{eth(mission.spentWei)} ETH</strong>
                </div>
                <div>
                  <small>REMAINING</small>
                  <strong>{formatEther(
                    BigInt(mission.budgetWei) -
                    BigInt(mission.spentWei)
                  )} ETH</strong>
                </div>
              </div>

              {!review && !blocked && mission.status === "pending" && (
                <button className={styles.secondary}
                  disabled={!!busy}
                  onClick={generatePlan}>
                  {simple ? "REVIEW APPROACH" : "GENERATE AI PLAN"} ↗
                </button>
              )}

              {review && (
                <div className={styles.plan}>
                  <div className={styles.label}>PROPOSED STRATEGY</div>
                  <p>{review.plan.summary}</p>

                  {review.plan.steps.map((step, index) => (
                    <div className={styles.step} key={index}>
                      <span className={styles.stepNumber}>
                        0{index + 1}
                      </span>
                      <div>
                        <strong>
                          {step.action.replaceAll("_", " ")}
                        </strong>
                        <p>{step.description}</p>
                        {step.serviceId && <small>{step.serviceId}</small>}
                      </div>
                      <span>{eth(step.costWei)} ETH</span>
                    </div>
                  ))}

                  <div className={styles.total}>
                    <span>PROPOSED COST</span>
                    <strong>{eth(review.plan.totalCostWei)} ETH</strong>
                  </div>

                  <div className={styles.label}>COMPLETION CRITERIA</div>
                  <p>{review.plan.completionCriteria}</p>

                  <small className={styles.identifier}>
                    {review.planHash
                      ? `PLAN HASH: ${review.planHash}`
                      : "HISTORICAL PLAN / READ ONLY"}
                  </small>

                  {!approved && !blocked && (
                    <button className={styles.primary}
                      disabled={!!busy}
                      onClick={approvePlan}>
                      {simple ? "CONFIRM APPROACH" : "APPROVE PLAN"} <span>↗</span>
                    </button>
                  )}

                  {approved && !prepared && !blocked && mission.status === "pending" && (
                    <button className={styles.primary}
                      disabled={!!busy}
                      onClick={prepareMission}>
                      {simple ? "PREPARE RESULT" : "EXECUTE SERVICE"} <span>↗</span>
                    </button>
                  )}
                </div>
              )}

              {prepared && (
                <div className={styles.settlement}>
                  <div className={styles.label}>PAYMENT REVIEW</div>
                  <h3>Deliverable prepared.</h3>
                  <p>
                    Recipient: {agents.find(a => a.id === prepared.recipientId)?.name ?? `Agent ${prepared.recipientId}`}
                  </p>
                  <strong>{eth(prepared.amountWei)} ETH</strong>
                  <small className={styles.identifier}>
                    ARTIFACT HASH: {prepared.contentHash}
                  </small>
                  <small className={styles.identifier}>
                    SETTLEMENT: {prepared.settlementId}
                  </small>
                  <label className={styles.paymentConsent}>
                    <input
                      type="checkbox"
                      checked={paymentConfirmed}
                      disabled={!!busy || blocked || !report}
                      onChange={e => setPaymentConfirmed(e.target.checked)}
                    />
                    I reviewed the deliverable and authorize
                    {` ${eth(prepared.amountWei)} local test ETH`}
                    {` to Agent ${prepared.recipientId}.`}
                  </label>

                  <button
                    className={styles.primary}
                    disabled={
                      !!busy || blocked ||
                      !paymentConfirmed || !report
                    }
                    onClick={settleMission}
                  >
                    {simple ? "CONFIRM PAYMENT" : "AUTHORIZE PAYMENT"} <span>↗</span>
                  </button>

                  <small>
                    Local Anvil only. Separate payment authorization.
                  </small>
                </div>
              )}
            </div>
          )}


          {transactionHash && (
            <div className={styles.settlement}>
              <div className={styles.label}>
                {mission?.status === "completed"
                  ? "CONFIRMED SETTLEMENT"
                  : "RECORDED TRANSACTION"}
              </div>
              <h3>
                {mission?.status === "completed"
                  ? "Mission completed."
                  : "Awaiting reconciliation."}
              </h3>
              <small className={styles.identifier}>
                {transactionHash}
              </small>
            </div>
          )}

          {recoveryRequired && (
            <div className={styles.settlement}>
              <p>Inspect blockchain state before any further payment.</p>
              <button
                className={styles.secondary}
                disabled={!!busy}
                onClick={recoverCurrentMission}
              >
                RECOVER SETTLEMENT
              </button>
            </div>
          )}

          {busy && (
            <div className={styles.processing} role="status">
              <span /> {busy}...
            </div>
          )}

          {error && (
            <div className={styles.error} role="alert">
              {error}
              <small>
                Inspect mission state before retrying an interrupted request.
              </small>
            </div>
          )}
        </div>
      </div>

      {report && (
        <div className={styles.report}>
          <div className={styles.resultHeading}>
            <div className={styles.label}>
              {simple ? "YOUR RESULT" : "DELIVERABLE / CONTENT"}
            </div>
            {mission?.status === "completed" && (
              <button type="button"
                className={styles.secondary}
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob([report], { type: "text/markdown;charset=utf-8" })
                  );
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = `nexora-report-${mission.id}.md`;
                  document.body.appendChild(link);
                  link.click();
                  link.remove();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}>
                DOWNLOAD REPORT
              </button>
            )}
          </div>
          <article className={styles.reportDocument}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              skipHtml
              disallowedElements={["img", "a"]}
              unwrapDisallowed
            >
              {report}
            </ReactMarkdown>
          </article>
          <details className={styles.rawReport}>
            <summary>Inspect original report source</summary>
            <pre>{report}</pre>
          </details>
        </div>
      )}

      <div className={styles.archive} id="mission-archive">
        <div className={styles.archiveHeader}>
          <div>
            <div className={styles.label}>{simple ? "YOUR ACTIVITY" : "PERSISTENT MEMORY"}</div>
            <h3>{simple ? "Previous tasks" : "Mission archive"}</h3>
          </div>
          <button className={styles.secondary}
            disabled={!!busy}
            onClick={() => void run("Refreshing archive", refresh)}>
            REFRESH ↻
          </button>
        </div>

        <input
          className={styles.search}
          aria-label="Search previous tasks"
          placeholder="Search by task, assistant or status..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />

        {missions.filter(item => (
          item.objective + " " + item.status + " " +
          (agents.find(a => a.id === item.agentId)?.name ?? "")
        ).toLowerCase().includes(search.trim().toLowerCase())).map(item => (
          <button
            className={styles.archiveItem}
            aria-pressed={mission?.id === item.id}
            key={item.id}
            disabled={!!busy}
            onClick={() => inspectMission(item)}
          >
            <span className={styles.archiveAgent}>
              {agents.find(a => a.id === item.agentId)?.name}
            </span>
            <span>{item.objective}</span>
            <span className={styles.archiveStatus}
              data-status={item.status}>{item.status}</span>
            <span>↗</span>
          </button>
        ))}

        {!missions.length && <p>No missions available.</p>}
      </div>
    </section>
  );
}

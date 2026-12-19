import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import type { Task } from "../tasks/schema.js";
import type { Artifact } from "../artifacts/schema.js";
import { verifyInference } from "./verification.js";
import { getTask } from "../tasks/store.js";
import { getArtifact } from "../artifacts/store.js";

const DEMO_TASK =
  "75d8c1c5-caf3-44ad-acc2-271c477c6af6";

const APPROVED_HASH =
  "549885d62ff5cc5d69d3205f612fd8e9cfff792a837459ae6a409fe86f992e99";

function buildLegacyComputeReport(
  task: Task,
  artifact: Artifact
) {
  if (
    task.id !== DEMO_TASK ||
    task.agentId !== "1" ||
    artifact.taskId !== task.id ||
    artifact.consumerId !== task.agentId ||
    artifact.providerId !== "2" ||
    artifact.serviceId !== "nova-inference" ||
    artifact.type !== "inference" ||
    artifact.contentHash !== APPROVED_HASH
  ) {
    throw new Error("Unreviewed compute deliverable");
  }

  const result = verifyInference(artifact.content);
  const m = result.metrics;

  return [
    "# Nexora: Architectural Evaluation",
    "",
    "## Objective",
    task.objective,
    "",
    "## Service provenance",
    `- Provider: Nova`,
    `- Model: ${result.model}`,
    `- Artifact: ${artifact.id}`,
    `- SHA-256: ${artifact.contentHash}`,
    "",
    "## Measured inference performance",
    `- Generated tokens: ${m.generatedTokens}`,
    `- Throughput: ${m.tokensPerSecond.toFixed(2)} tokens/sec`,
    `- Latency: ${(m.wallTimeMs / 1000).toFixed(2)} seconds`,
    "",
    "## Architectural advantages",
    "The registry separates agent ownership from operator authority.",
    "The vault enforces balances, cumulative spending limits and recipient permissions.",
    "On-chain settlement events provide an auditable payment history.",
    "",
    "## Artifact verification",
    "Artifacts are stored off-chain. SHA-256 verifies content integrity, not truth or provider authenticity.",
    "The runtime validates artifacts before authorized settlement.",
    "The vault does not independently verify task completion.",
    "",
    "## Settlement recovery",
    "The runtime checks transaction receipts and settlement events.",
    "Recovery reconciles existing payments without automatically broadcasting another payment.",
    "This is not automatic dispute resolution or a refund protocol.",
    "",
    "## Security limitations",
    "Smart contract vulnerabilities, compromised operators, local file tampering and concurrent execution remain risks.",
    "The local execution lock is not universal on-chain replay protection.",
    "",
    "## Scalability limitations",
    "Inference capacity, transaction throughput, fees and storage constrain scalability.",
    "Batching and alternative networks are potential future improvements, not implemented guarantees.",
    "",
    "## Conclusion",
    "Nexora demonstrates policy-controlled agent payments and local AI service delivery.",
    "Production deployment requires stronger authentication, durable orchestration and independent security review.",
    "",
    "## Review disclosure",
    "This corrected demonstration report uses a developer-reviewed template.",
    "It is not an independently generated Atlas research report.",
    "Nova's original output is retained separately.",
    ""
  ].join("\n");
}

export function buildComputeReport(
  task: Task,
  artifact: Artifact
) {
  if (task.id === DEMO_TASK) {
    return buildLegacyComputeReport(task, artifact);
  }

  if (
    artifact.taskId !== task.id ||
    artifact.consumerId !== task.agentId ||
    artifact.providerId !== "2" ||
    task.agentId === "2" ||
    artifact.serviceId !== "nova-inference" ||
    artifact.type !== "inference"
  ) {
    throw new Error("Compute artifact identity mismatch");
  }

  const result = verifyInference(artifact.content);
  const m = result.metrics;

  if (result.prompt !== missionInferencePrompt(task.objective)) {
    throw new Error("Inference objective mismatch");
  }

  return [
    "# NEXORA / AI INFERENCE REPORT",
    "",
    "## Objective",
    task.objective,
    "",
    "## Service provenance",
    "- Provider: Nova",
    `- Model: ${result.model}`,
    `- Artifact: ${artifact.id}`,
    `- SHA-256: ${artifact.contentHash}`,
    "",
    ...(result.model === "openai/gpt-oss-20b"
      ? [
          "## Cloud execution disclosure",
          "Inference was reported by the hosted Groq service.",
          "Model loading time is not available.",
          "Token counts may include reasoning tokens.",
          "Provider-reported metrics are not independently attested.",
          ""
        ]
      : []),
    "## Performance",
    `- Generated tokens: ${m.generatedTokens}`,
    `- Throughput: ${m.tokensPerSecond.toFixed(2)} tokens/sec`,
    `- Latency: ${(m.wallTimeMs / 1000).toFixed(2)} seconds`,
    "",
    "## AI-generated result",
    result.output,
    "",
    "## Verification limitations",
    "The runtime validates artifact integrity and inference metrics.",
    "AI-generated claims are not independently fact-checked.",
    "Payment does not establish factual accuracy or task quality.",
    ""
  ].join("\n");
}

export function missionInferencePrompt(objective: string) {
  return [
    "Respond to the following mission objective.",
    "Provide a structured and technically careful result.",
    "Clearly disclose assumptions and missing information.",
    "Do not invent measurements, sources or completed actions.",
    "Keep the response concise.",
    "",
    objective
  ].join("\n");
}

export async function verifyComputeReport(
  task: Task,
  artifact: Artifact
) {
  const expected = buildComputeReport(task, artifact);

  const path = resolve(
    "data", "deliverables", `${task.id}.md`
  );

  const actual = await readFile(path, "utf8");

  if (actual !== expected) {
    throw new Error("Compute report integrity mismatch");
  }

  return path;
}

export async function createComputeReport(
  taskId: string,
  artifactId: string
) {
  const task = await getTask(taskId);
  const artifact = await getArtifact(artifactId);
  const report = buildComputeReport(task, artifact);

  const directory = resolve("data", "deliverables");
  await mkdir(directory, { recursive: true });

  const path = resolve(directory, `${task.id}.md`);

  try {
    await writeFile(path, report, {
      encoding: "utf8",
      flag: "wx"
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw error;
    }
  }

  await verifyComputeReport(task, artifact);
  return path;
}

import { deliverInference } from "../services/providers/nova.js";
import { getArtifact } from "../artifacts/store.js";

async function main() {
  const taskId = process.argv[2];
  const consumer = process.argv[3];
  const prompt = process.argv.slice(4).join(" ");

  if (!taskId || !consumer || !prompt.trim()) {
    throw new Error(
      "Task ID, consumer ID and prompt required"
    );
  }

  console.log("");
  console.log("========================================");
  console.log(" NEXORA / NOVA SERVICE DELIVERY");
  console.log("========================================");
  console.log("PROVIDER: NOVA");
  console.log("CONSUMER:", consumer);
  console.log("SERVICE: AI INFERENCE");
  console.log("PROCESSING REQUEST...");

  const artifact = await deliverInference(
    taskId,
    BigInt(consumer),
    prompt
  );

  const verified = await getArtifact(artifact.id);
  const result = JSON.parse(verified.content);

  console.log("MODEL:", result.model);
  console.log("ARTIFACT:", verified.id);
  console.log("CONTENT HASH:", verified.contentHash);
  console.log("GENERATED TOKENS:", result.metrics.generatedTokens);
  console.log("THROUGHPUT:", result.metrics.tokensPerSecond.toFixed(2), "tokens/sec");
  console.log("LATENCY:", result.metrics.wallTimeMs.toFixed(2), "ms");
  console.log("");
  console.log("OUTPUT:");
  console.log(result.output);
  console.log("");
  console.log("ARTIFACT INTEGRITY: VERIFIED");
  console.log("SERVICE DELIVERY: SUCCESSFUL");
  console.log("NO PAYMENT EXECUTED");
  console.log("========================================");
}

main().catch(error => {
  console.error("DELIVERY FAILED:", error.message);
  process.exitCode = 1;
});

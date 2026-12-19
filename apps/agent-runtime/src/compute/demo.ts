import { runInference } from "./inference.js";

async function main() {
  console.log("");
  console.log("========================================");
  console.log(" NEXORA / NOVA COMPUTE ENGINE");
  console.log("========================================");

  const prompt =
    "Explain three advantages of decentralized AI agent economies in approximately 100 words.";

  for (let run = 1; run <= 2; run++) {
    console.log("");
    console.log("BENCHMARK RUN:", run);

    const result = await runInference(prompt);
    const m = result.metrics;

    console.log("MODEL:", result.model);
    console.log("WALL TIME:", m.wallTimeMs.toFixed(2), "ms");
    console.log(
      "LOAD TIME:",
      m.loadTimeMs === null
        ? "Not reported by provider"
        : m.loadTimeMs.toFixed(2) + " ms"
    );
    console.log("PROMPT TOKENS:", m.promptTokens);
    console.log("GENERATED TOKENS:", m.generatedTokens);
    console.log("GENERATION TIME:", m.generationTimeMs.toFixed(2), "ms");
    console.log("THROUGHPUT:", m.tokensPerSecond.toFixed(2), "tokens/sec");
    console.log("");
    console.log("OUTPUT:");
    console.log(result.output);
  }

  console.log("");
  console.log("COMPUTE SERVICE: SUCCESSFUL");
  console.log("NO BLOCKCHAIN PAYMENT EXECUTED");
}

main().catch(error => {
  console.error("COMPUTE FAILED:", error.message);
  process.exitCode = 1;
});

import { generateDecision } from "./ollama.js";

async function main() {
  console.log("NEXORA / AI CONNECTION TEST");

  const start = performance.now();

  const result = await generateDecision(
    "You are Atlas, a research agent. Return only JSON with action, serviceId and reason.",
    "Your budget is 0.14 ETH. You need research data. Available service: echo-research-data costing 0.01 ETH. Choose purchase_service or idle."
  );

  console.log(JSON.stringify(result, null, 2));

  console.log(
    `Inference time: ${((performance.now() - start) / 1000).toFixed(2)} seconds`
  );

  console.log("AI CONNECTION SUCCESSFUL");
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

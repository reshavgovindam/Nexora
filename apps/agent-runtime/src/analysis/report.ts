import { analyzeDataset } from "./engine.js";

export function generateReport(
  objective: string,
  input: unknown
) {
  const analysis = analyzeDataset(input);

  const rows = analysis.statistics.map(r =>
    `| ${r.region} | ${r.initialShare}% | ${r.latestShare}% | ${r.growthPercentagePoints} pp | ${r.averageShare}% |`
  ).join("\n");

  const findings = analysis.statistics.map(r =>
    `- ${r.region}: change of ${r.growthPercentagePoints} percentage points between ${r.startYear} and ${r.endYear}.`
  ).join("\n");

  return [
    "# NEXORA / ANALYTICAL REPORT",
    "",
    "## Objective",
    objective,
    "",
    "## Dataset",
    analysis.dataset,
    "",
    "WARNING: Synthetic demonstration data.",
    "These are not real-world statistics.",
    "",
    "## Dataset overview",
    `Records: ${analysis.totalRecords}`,
    `Regions: ${analysis.totalRegions}`,
    "",
    "## Regional statistics",
    "",
    "| Region | Initial | Latest | Change | Average |",
    "|---|---:|---:|---:|---:|",
    rows,
    "",
    "## Findings",
    findings,
    "",
    "## Methodology",
    "Statistics computed deterministically from supplied records.",
    "Change is expressed in percentage points.",
    "",
    "## Limitations",
    "Synthetic data cannot establish real-world energy trends.",
    ""
  ].join("\n");
}

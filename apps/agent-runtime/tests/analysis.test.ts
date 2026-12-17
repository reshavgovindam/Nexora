import { describe, it, expect } from "vitest";
import { analyzeDataset } from "../src/analysis/engine.js";
import { generateReport } from "../src/analysis/report.js";

const dataset = {
  name: "Test dataset",
  synthetic: true,
  records: [
    { region: "A", year: 2020, renewableShare: 20 },
    { region: "A", year: 2024, renewableShare: 35 },
    { region: "B", year: 2020, renewableShare: 10 },
    { region: "B", year: 2024, renewableShare: 25 }
  ]
};

describe("Nexora analytical intelligence", () => {
  it("counts dataset records", () => {
    expect(analyzeDataset(dataset).totalRecords).toBe(4);
  });

  it("identifies distinct regions", () => {
    expect(analyzeDataset(dataset).totalRegions).toBe(2);
  });

  it("calculates percentage point growth", () => {
    expect(
      analyzeDataset(dataset).statistics[0]!
        .growthPercentagePoints
    ).toBe(15);
  });

  it("calculates regional averages", () => {
    expect(
      analyzeDataset(dataset).statistics[0]!.averageShare
    ).toBe(27.5);
  });

  it("rejects invalid percentages", () => {
    expect(() => analyzeDataset({
      ...dataset,
      records: [
        { region: "A", year: 2024, renewableShare: 150 }
      ]
    })).toThrow();
  });

  it("rejects duplicate observations", () => {
    expect(() => analyzeDataset({
      ...dataset,
      records: [dataset.records[0], dataset.records[0]]
    })).toThrow();
  });

  it("generates a report with synthetic data disclosure", () => {
    const report = generateReport("Research energy", dataset);

    expect(report).toContain("Research energy");
    expect(report).toContain("Synthetic demonstration data");
    expect(report).toContain("15 pp");
  });
});

import { z } from "zod";

export const datasetSchema = z.object({
  name: z.string().min(1),
  synthetic: z.literal(true),
  records: z.array(
    z.object({
      region: z.string().min(1),
      year: z.number().int(),
      renewableShare: z.number().min(0).max(100)
    })
  ).min(1)
});

export function analyzeDataset(input: unknown) {
  const dataset = datasetSchema.parse(input);

  const regions = [
    ...new Set(dataset.records.map(r => r.region))
  ];

  const statistics = regions.map(region => {
    const records = dataset.records
      .filter(r => r.region === region)
      .sort((a, b) => a.year - b.year);

    if (new Set(records.map(r => r.year)).size !== records.length) {
      throw new Error("Duplicate regional observations");
    }

    const first = records[0]!;
    const last = records[records.length - 1]!;

    const average = records.reduce(
      (sum, r) => sum + r.renewableShare, 0
    ) / records.length;

    return {
      region,
      startYear: first.year,
      endYear: last.year,
      initialShare: first.renewableShare,
      latestShare: last.renewableShare,
      growthPercentagePoints:
        last.renewableShare - first.renewableShare,
      averageShare: Number(average.toFixed(2))
    };
  });

  return {
    dataset: dataset.name,
    synthetic: true as const,
    totalRecords: dataset.records.length,
    totalRegions: regions.length,
    statistics
  };
}

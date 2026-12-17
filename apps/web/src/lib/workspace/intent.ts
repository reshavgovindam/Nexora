export type Intent =
  | "conversation"
  | "reasoning"
  | "dataset"
  | "unsupported";

export function classifyIntent(input: string): Intent {
  const text = input.trim().toLowerCase();

  if (/\b(pdf|csv|spreadsheet|upload|uploaded|attachment|latest|live data|browse)\b/.test(text)) {
    return "unsupported";
  }

  if (
    /\b(synthetic|simulated|demo|demonstration|illustrative)\b/.test(text) &&
    /renewable energy/.test(text)
  ) {
    return "dataset";
  }

  if (/\b(dataset|statistics)\b/.test(text)) {
    return "unsupported";
  }

  if (/^(i am|i'm|my name is|call me)\s+/.test(text)) {
    return "conversation";
  }

  if (
    text.length >= 10 &&
    /\b(explain|analyze|analyse|evaluate|compare|design|develop|review|summarize|prepare|generate)\b/.test(text)
  ) {
    return "reasoning";
  }

  return "conversation";
}

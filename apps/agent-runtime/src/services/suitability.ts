export function isServiceSuitable(
  serviceId: string,
  objective: string
): boolean {
  const text = objective.toLowerCase();

  if (serviceId === "echo-research-data") {
    return (
      /\b(synthetic|simulated|demonstration|illustrative)\b/.test(text) &&
      /\brenewable energy\b/.test(text) &&
      /\b(dataset|data)\b/.test(text)
    );
  }

  if (serviceId === "nova-inference") {
    return true;
  }

  return false;
}

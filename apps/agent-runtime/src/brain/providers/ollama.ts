import { z } from "zod";

const responseSchema = z.object({
  message: z.object({
    content: z.string()
  })
});

export async function generateDecision(
  system: string,
  context: string
): Promise<unknown> {
  const response = await fetch(
    "http://127.0.0.1:11434/api/chat",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      signal: AbortSignal.timeout(120_000),

      body: JSON.stringify({
        model: "qwen2.5:3b",
        stream: false,
        format: "json",

        options: {
          temperature: 0.2,
          num_ctx: 4096,
          num_predict: 256
        },

        messages: [
          {
            role: "system",
            content: system
          },
          {
            role: "user",
            content: context
          }
        ]
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      `Ollama request failed: ${response.status}`
    );
  }

  const result = responseSchema.parse(
    await response.json()
  );

  return JSON.parse(result.message.content);
}

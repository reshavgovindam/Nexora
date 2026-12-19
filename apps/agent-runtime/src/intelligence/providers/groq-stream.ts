import { z } from "zod";
import { requestGroq } from "./groq.js";
import { resolveGroqModel } from "./config.js";

const eventSchema = z.object({
  model: z.string(),
  choices: z.array(z.object({
    index: z.literal(0),
    delta: z.object({
      content: z.string().nullish(),
      role: z.literal("assistant").optional()
    }),
    finish_reason: z.string().nullable()
  })).max(1)
});

export async function* streamGroq(
  options: Parameters<typeof requestGroq>[0]
): AsyncGenerator<string> {
  const model = resolveGroqModel();
  const response = await requestGroq(options, true);

  if (!response.body) {
    throw new Error("Missing cloud stream");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", {
    fatal: true
  });

  let buffer = "";
  let output = "";
  let pending = "";
  let finished = false;
  let completed = false;
  let truncated = false;
  let bytes = 0;

  const cancel = () => {
    void reader.cancel().catch(() => {});
  };

  options.signal.addEventListener(
    "abort", cancel, { once: true }
  );

  try {
    while (true) {
      options.signal.throwIfAborted();

      const { value, done } = await reader.read();

      options.signal.throwIfAborted();

      bytes += value?.byteLength ?? 0;

      if (bytes > 1024 * 1024) {
        throw new Error("Cloud stream exceeds byte limit");
      }

      buffer += decoder.decode(value, {
        stream: !done
      });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      if (buffer.length > 65536) {
        throw new Error("Cloud stream buffer exceeded");
      }

      if (done && buffer.trim()) {
        lines.push(buffer);
        buffer = "";
      }

      for (const raw of lines) {
        const line = raw.trim();

        if (!line) continue;

        if (completed) {
          throw new Error("Unexpected trailing stream data");
        }

        if (line.startsWith(":")) continue;

        if (!line.startsWith("data:")) {
          throw new Error("Invalid cloud stream event");
        }

        const data = line.slice(5).trim();

        if (data === "[DONE]") {
          if (!finished || !output.trim()) {
            throw new Error("Incomplete cloud inference");
          }

          completed = true;
          continue;
        }

        if (data.length > 65536) {
          throw new Error("Cloud event exceeds limit");
        }

        const event = eventSchema.parse(JSON.parse(data));

        if (event.model !== model) {
          throw new Error("Unexpected cloud model");
        }

        const choice = event.choices[0];

        if (!choice) continue;

        if (finished) {
          throw new Error("Unexpected content after completion");
        }

        const content = choice.delta.content ?? "";

        output += content;
        pending += content;

        if (
          output.length > 20000 ||
          /<\/?think>/i.test(output)
        ) {
          throw new Error("Invalid streamed output");
        }

        if (choice.finish_reason !== null) {
          if (
            !["stop", "length"].includes(
              choice.finish_reason
            )
          ) {
            throw new Error("Incomplete cloud inference");
          }

          finished = true;
          truncated = choice.finish_reason === "length";
        }

        if (pending.length > 16) {
          yield pending.slice(0, -16);
          pending = pending.slice(-16);
        }
      }

      if (done) break;
    }

    if (!completed) {
      throw new Error("Cloud stream interrupted");
    }

    options.signal.throwIfAborted();

    if (pending) yield pending;

    if (truncated) {
      yield "\n\n*Response reached the generation limit. Ask me to continue for more detail.*";
    }
  } finally {
    options.signal.removeEventListener("abort", cancel);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

"use client";

import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./NexoraChat.module.css";
import DocumentWorkspace from "./DocumentWorkspace";

type Turn = {
  role: "user" | "assistant";
  content: string;
};

export default function NexoraChat() {
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const [partial, setPartial] = useState("");

  const controller = useRef<AbortController | null>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const follow = useRef(true);

  useEffect(() => {
    return () => controller.current?.abort();
  }, []);

  useEffect(() => {
    const element = historyRef.current;
    if (element && follow.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [history, pending, partial, busy]);

  async function send() {
    const text = message.trim();
    if (!text || controller.current) return;

    const abort = new AbortController();
    controller.current = abort;
    follow.current = true;

    setBusy(true);
    setError("");
    setPending(text);
    setPartial("");

    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;

    try {
      const recent = history.slice(-12).map(turn => ({
        role: turn.role,
        content: turn.content.slice(0, 1000)
      }));

      let rememberedName: string | null = null;

      for (const turn of history) {
        if (turn.role !== "user") continue;

        if (/^forget my name[.!]?$/i.test(turn.content)) {
          rememberedName = null;
          continue;
        }

        const match = turn.content.match(
          /^(?:my name is|call me)\s+([\p{L}][\p{L}'-]*(?: [\p{L}][\p{L}'-]*){0,2})[.!]?$/iu
        );

        if (match && match[1].length <= 100) {
          rememberedName = match[1];
        }
      }

      const payload = {
        message: text,
        history: recent,
        rememberedName
      };

      while (
        recent.length &&
        new TextEncoder().encode(JSON.stringify(payload)).length > 12000
      ) {
        recent.shift();
      }

      const response = await fetch(
        "/api/runtime/conversation/stream",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          cache: "no-store",
          signal: abort.signal
        }
      );

      if (
        !response.ok ||
        !response.body ||
        !response.headers.get("content-type")
          ?.startsWith("application/x-ndjson")
      ) {
        throw new Error("Conversation unavailable");
      }

      reader = response.body.getReader();

      const decoder = new TextDecoder();
      let buffer = "";
      let output = "";
      let completed = false;

      function consume(line: string) {
        if (!line.trim()) return;
        if (completed) throw new Error("Unexpected stream data");

        const event = JSON.parse(line);

        if (
          event.type === "delta" &&
          typeof event.text === "string"
        ) {
          output += event.text;

          if (output.length > 20000) {
            throw new Error("Response too large");
          }

          setPartial(output);
        } else if (
          event.type === "done" &&
          event.settlement === false
        ) {
          completed = true;
        } else {
          throw new Error("Generation interrupted");
        }
      }

      while (true) {
        const { value, done } = await reader.read();

        buffer += decoder.decode(value, { stream: !done });

        let newline: number;

        while ((newline = buffer.indexOf("\n")) !== -1) {
          consume(buffer.slice(0, newline));
          buffer = buffer.slice(newline + 1);
        }

        if (buffer.length > 65536) {
          throw new Error("Invalid stream");
        }

        if (done) {
          consume(buffer);
          break;
        }
      }

      abort.signal.throwIfAborted();

      if (!completed || !output.trim()) {
        throw new Error("Incomplete response");
      }

      setHistory(previous => [
        ...previous,
        { role: "user", content: text },
        { role: "assistant", content: output }
      ]);

      setMessage("");

    } catch {
      setError(
        abort.signal.aborted
          ? "Generation stopped. Your message is ready to retry."
          : "Response interrupted. Please try again."
      );
    } finally {
      await reader?.cancel().catch(() => {});
      reader?.releaseLock();

      controller.current = null;
      setBusy(false);
      setPending("");
      setPartial("");
    }
  }

  function renderTurn(turn: Turn, index: number) {
    return (
      <article
        key={index}
        className={styles[turn.role]}
      >
        <small>
          {turn.role === "user" ? "YOU" : "NEXORA"}
        </small>

        {turn.role === "user" ? (
          <div className={styles.plain}>{turn.content}</div>
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              img: () => null,
              a: ({ children }) => <span>{children}</span>
            }}
          >
            {turn.content}
          </ReactMarkdown>
        )}
      </article>
    );
  }

  return (
    <section className={styles.chat}>
      <header className={styles.header}>
        <div>
          <h2>nexora.</h2>
        </div>

        <button
          disabled={busy}
          onClick={() => {
            setHistory([]);
            setMessage("");
            setError("");
            follow.current = true;
          }}
        >
          New conversation
        </button>
      </header>

      {!history.length && !busy && (
        <div className={styles.welcome}>
          <svg
            viewBox="0 0 100 100"
            className={styles.orb}
            aria-hidden="true"
          >
            {Array.from({ length: 24 }, (_, layer) => {
              const path = Array.from({ length: 121 }, (_, i) => {
                const a = i * Math.PI / 60;
                const r = (4 + layer * 1.6) *
                  (1 + .18 * Math.sin(3 * a + layer * .08)
                    + .09 * Math.cos(5 * a));

                return `${i === 0 ? "M" : "L"} ${
                  (50 + r * Math.cos(a)).toFixed(3)
                } ${(50 + r * Math.sin(a)).toFixed(3)}`;
              }).join(" ") + " Z";

              return <path key={layer} d={path}
                fill="none" stroke="currentColor"
                strokeWidth=".55" />;
            })}
          </svg>
          <h3>What are we exploring?</h3>
          <p>Ask a question or investigate a document.</p>

          <div className={styles.examples}>
            {[
              "What can you help me with?",
              "How do Atlas, Nova and Echo work?",
              "Explain programmable payments."
            ].map(example => (
              <button
                key={example}
                onClick={() => setMessage(example)}
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        ref={historyRef}
        className={styles.history}
        role="log"
        aria-label="Conversation"
        aria-live={busy ? "off" : "polite"}
        onScroll={event => {
          const element = event.currentTarget;
          follow.current =
            element.scrollHeight -
            element.scrollTop -
            element.clientHeight < 80;
        }}
      >
        {history.map(renderTurn)}

        {pending && renderTurn(
          { role: "user", content: pending },
          history.length
        )}

        {partial && renderTurn(
          { role: "assistant", content: partial },
          history.length + 1
        )}

        {busy && !partial && (
          <div className={styles.thinking} role="status">
            Thinking...
          </div>
        )}
      </div>

      {error && (
        <div className={styles.error} role="alert">
          {error}
        </div>
      )}

      <DocumentWorkspace />

      <form
        className={styles.composer}
        onSubmit={event => {
          event.preventDefault();
          void send();
        }}
      >
        <textarea
          aria-label="Message Nexora"
          placeholder="Ask anything..."
          value={message}
          maxLength={2000}
          disabled={busy}
          rows={3}
          onChange={event => setMessage(event.target.value)}
          onKeyDown={event => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();

              if (!event.repeat && !busy && message.trim()) {
                void send();
              }
            }
          }}
        />

        {busy ? (
          <button
            type="button"
            className={styles.stop}
            onClick={() => controller.current?.abort()}
          >
            Stop generation
          </button>
        ) : (
          <button type="submit" disabled={!message.trim()}>
            Send
          </button>
        )}
      </form>

      <div className={styles.footer}>
        AI-generated responses may contain errors.
        Conversation context is temporary.
      </div>
    </section>
  );
}

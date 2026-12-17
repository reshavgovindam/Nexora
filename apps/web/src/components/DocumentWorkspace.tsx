"use client";

import { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./DocumentWorkspace.module.css";

type Doc = {
  id: string;
  filename: string;
  type: string;
  sizeBytes: number;
};

type Source = {
  citation: string;
  filename: string;
  reference: string;
  text: string;
};

type Analysis = {
  answer: string;
  sources: Source[];
  grounded: boolean;
  settlement: boolean;
};

async function request(
  action: string,
  body: object,
  signal: AbortSignal
) {
  const response = await fetch(`/api/documents/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Document operation failed");
  }

  return result;
}

export default function DocumentWorkspace() {
  const [open, setOpen] = useState(false);
  const [docs, setDocs] = useState<Doc[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => controller.current?.abort();
  }, []);

  async function operation(
    label: string,
    work: (signal: AbortSignal) => Promise<void>
  ) {
    if (controller.current) return;

    const abort = new AbortController();
    controller.current = abort;
    setBusy(label);
    setError("");

    try {
      await work(abort.signal);
    } catch (err) {
      setError(abort.signal.aborted
        ? "Request stopped. Refresh to check saved documents."
        : err instanceof Error
          ? err.message
          : "Operation failed");
    } finally {
      controller.current = null;
      setBusy("");
    }
  }

  async function refresh(signal: AbortSignal) {
    const data = await request("list", {}, signal);
    const records: Doc[] = data.documents;

    setDocs(records);
    setSelected(previous => previous.filter(
      id => records.some(doc => doc.id === id)
    ));
  }

  async function upload(file: File) {
    if (
      !/\.(pdf|csv|txt)$/i.test(file.name) ||
      !file.size ||
      file.size > 10485760
    ) {
      setError("Choose a nonempty PDF, CSV or TXT up to 10 MB.");
      return;
    }

    await operation("Extracting document...", async signal => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = "";

      for (let i = 0; i < bytes.length; i += 8192) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      }

      signal.throwIfAborted();

      const data = await request("upload", {
        filename: file.name,
        content: btoa(binary)
      }, signal);

      await refresh(signal);

      setSelected(previous => [
        ...new Set([...previous, data.document.id])
      ]);

      setResult(null);
    });
  }

  async function remove(doc: Doc) {
    if (!window.confirm(`Delete "${doc.filename}"?`)) return;

    await operation("Removing document...", async signal => {
      await request("delete", { documentId: doc.id }, signal);
      setResult(null);
      await refresh(signal);
    });
  }

  async function analyze() {
    const text = question.trim();
    if (!text || !selected.length) return;

    setResult(null);

    await operation("Analyzing evidence...", async signal => {
      const data: Analysis = await request("analyze", {
        documentIds: selected,
        question: text
      }, signal);

      if (
        data.settlement !== false ||
        typeof data.answer !== "string" ||
        !Array.isArray(data.sources)
      ) throw new Error("Invalid analysis response");

      setAsked(text);
      setResult(data);
    });
  }

  function download() {
    if (!result) return;

    const sourceNames = [
      ...new Set(result.sources.map(source => source.filename))
    ];

    const safeNames = sourceNames.map(name =>
      name
        .replace(/\.[^.]+$/, "")
        .normalize("NFKC")
        .replace(/[^a-zA-Z0-9_-]+/g, "-")
        .replace(/^[-_]+|[-_]+$/g, "")
        .slice(0, 60)
        .replace(/[-_]+$/g, "")
        .toLowerCase() || "document"
    );

    const reportName =
      safeNames.length === 0
        ? "nexora-document"
        : safeNames.length <= 2
          ? safeNames.join("-")
          : "nexora-multi-document";

    const generatedAt = new Date().toISOString();

    const report = [
      "# NEXORA / Document Analysis",
      "",
      `Generated: ${generatedAt}`,
      "",
      "## Referenced Documents",
      ...(sourceNames.length
        ? sourceNames.map(name => `- ${name}`)
        : ["No cited documents"]),
      "",
      "---",
      "",
      "## Question",
      asked,
      "",
      "## Analysis",
      result.answer,
      "",
      "## Sources",
      ...result.sources.flatMap(source => [
        "",
        `### [${source.citation}] ${source.filename}`,
        source.reference,
        "",
        source.text
      ]),
      "",
      "AI-generated analysis of retrieved excerpts.",
      "Citation identifiers are checked, not factual accuracy.",
      "No financial settlement."
    ].join("\n");

    const url = URL.createObjectURL(new Blob([report], {
      type: "text/markdown;charset=utf-8"
    }));

    const link = document.createElement("a");
    link.href = url;
    link.download = `${reportName}-analysis.md`;
    link.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className={styles.workspace}>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        disabled={!!busy}
        onClick={() => {
          setOpen(!open);
          if (!open) void operation("Loading documents...", refresh);
        }}
      >
        <span>+ Documents</span>
        <span>{open ? "Close" : "Open"}</span>
      </button>

      {open && (
        <div className={styles.body}>
          <h3>Your documents</h3>
          <p>Select documents and ask questions about their contents.</p>

          <input
            ref={input}
            type="file"
            accept=".pdf,.csv,.txt"
            hidden
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />

          <div className={styles.actions}>
            <button
              type="button"
              disabled={!!busy || docs.length >= 5}
              onClick={() => input.current?.click()}
            >
              + Attach document
            </button>

            <button
              type="button"
              disabled={!!busy}
              onClick={() => void operation("Refreshing...", refresh)}
            >
              Refresh
            </button>
          </div>

          <small>PDF / CSV / TXT - 10 MB each - 5 documents</small>

          {!docs.length && <p>No documents attached yet.</p>}

          {docs.map(doc => (
            <div className={styles.document} key={doc.id}>
              <label>
                <input
                  type="checkbox"
                  checked={selected.includes(doc.id)}
                  disabled={!!busy}
                  onChange={event => {
                    const checked = event.target.checked;
                    setSelected(previous => checked
                      ? [...previous, doc.id]
                      : previous.filter(id => id !== doc.id));
                    setResult(null);
                  }}
                />
                <span>
                  <strong>{doc.filename}</strong>
                  <small>
                    {doc.type.toUpperCase()} / {Math.ceil(doc.sizeBytes / 1024)} KB
                  </small>
                </span>
              </label>

              <button
                type="button"
                disabled={!!busy}
                aria-label={`Delete ${doc.filename}`}
                onClick={() => void remove(doc)}
              >
                Remove
              </button>
            </div>
          ))}

          <form
            className={styles.question}
            onSubmit={event => {
              event.preventDefault();
              void analyze();
            }}
          >
            <textarea
              aria-label="Document question"
              placeholder="Ask about your selected documents..."
              rows={3}
              maxLength={2000}
              disabled={!!busy}
              value={question}
              onChange={event => setQuestion(event.target.value)}
              onKeyDown={event => {
                if (
                  event.key === "Enter" &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault();

                  if (
                    !busy &&
                    !event.repeat &&
                    selected.length > 0 &&
                    question.trim()
                  ) {
                    event.currentTarget.form?.requestSubmit();
                  }
                }
              }}
            />

            <div className={styles.actions}>
              <button
                type="submit"
                disabled={!!busy || !selected.length || !question.trim()}
              >
                Analyze {selected.length} selected
              </button>

              {busy && (
                <button
                  type="button"
                  onClick={() => controller.current?.abort()}
                >
                  Stop request
                </button>
              )}
            </div>
          </form>

          {busy && <p role="status">{busy}</p>}
          {error && <p role="alert" className={styles.error}>{error}</p>}

          {result && (
            <article className={styles.result}>
              <small>Analysis</small>

              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  img: () => null,
                  a: ({ children }) => <span>{children}</span>
                }}
              >
                {result.answer}
              </ReactMarkdown>

              {result.sources.map(source => (
                <details key={source.citation}>
                  <summary>
                    [{source.citation}] {source.filename} / {source.reference}
                  </summary>
                  <pre>{source.text}</pre>
                </details>
              ))}

              <p>
                <small>Retrieved excerpts may not cover the entire document. Verify important claims.</small>
              </p>

              <button type="button" onClick={download}>
                Download analysis report
              </button>
            </article>
          )}

          <small>
            Extracted text is stored locally. No financial settlement.
          </small>
        </div>
      )}
    </section>
  );
}

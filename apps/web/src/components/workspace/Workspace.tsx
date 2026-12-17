import NexoraChat from "../NexoraChat";
import Link from "next/link";
import MissionControl from "@/components/MissionControl";
import styles from "./Workspace.module.css";

function IntelligenceMark() {
  return (
    <svg
      viewBox="0 0 500 500"
      aria-hidden="true"
      className={styles.intelligenceMark}
    >
      {Array.from({ length: 48 }, (_, layer) => {
        const path = Array.from({ length: 241 }, (_, i) => {
          const a = i * Math.PI / 120;
          const r = 15 + layer * 3.8;
          const distortion =
            1 + .19 * Math.sin(a * 3 + layer * .045)
            + .09 * Math.cos(a * 5 - layer * .07);

          const x = 250 + Math.cos(a) * r * distortion;
          const y = 250 + Math.sin(a) * r * distortion;

          return `${i === 0 ? "M" : "L"} ${x.toFixed(3)} ${y.toFixed(3)}`;
        }).join(" ") + " Z";

        return (
          <path
            key={layer}
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth=".8"
            opacity={.35 + layer * .012}
          />
        );
      })}
    </svg>
  );
}

export default function Workspace() {
  return (
    <main className={styles.workspace}>
      <a className={styles.skip} href="#work">
        Skip to workspace
      </a>

      <header className={styles.header}>
        <Link href="/" className={styles.brand}>nexora.</Link>

        <nav aria-label="Main navigation" className={styles.navigation}>
          <a href="#work">Workspace</a>
          <a href="#tasks">Tasks</a>
          <Link href="/network">Network</Link>
        </nav>

        <span className={styles.environment}>
          Local prototype
        </span>
      </header>

      <section className={styles.hero}>
        <div className={styles.heroContent}>
          <h1>
            Intelligence,<br />
            <em>in motion.</em>
          </h1>

          <p className={styles.introduction}>
            Think through problems, investigate documents
            and work with specialized AI agents.
          </p>

          <div className={styles.actions}>
            <a href="#work" className={styles.primary}>
              Open workspace <span aria-hidden="true">↗</span>
            </a>

            <Link href="/network" className={styles.secondary}>
              Explore network
            </Link>
          </div>
        </div>

        <div className={styles.visual}>
          <IntelligenceMark />
        </div>

      </section>

      <section
        id="work"
        className={styles.workSection}
        aria-labelledby="work-heading"
      >
        <div className={styles.sectionHeading}>
          <h2 id="work-heading">Workspace</h2>
          <p>Ask questions, research and analyze documents.</p>
        </div>

        <NexoraChat />

        <div id="tasks" className={styles.taskRegion}>
          <MissionControl simple />
        </div>
      </section>

      <section
        className={styles.section}
        aria-labelledby="capability-heading"
      >
        <h2 id="capability-heading">What you can do.</h2>

        <div className={styles.capabilities}>
          <article className={styles.capability}>
            <h3>Think.</h3>
            <p>
              Explore ideas and generate structured reasoning
              with a locally hosted AI model.
            </p>
          </article>

          <article className={styles.capability}>
            <h3>Investigate.</h3>
            <p>
              Analyze PDF, CSV and text documents with
              retrieved evidence and source citations.
            </p>
          </article>

          <article className={styles.capability}>
            <h3>Execute.</h3>
            <p>
              Coordinate specialized agents, review mission
              results and explicitly authorize settlements.
            </p>
          </article>
        </div>
      </section>

      <section
        className={styles.section}
        aria-labelledby="trust-heading"
      >
        <h2 id="trust-heading">You stay in control.</h2>

        <div className={styles.trustGrid}>
          <article>
            <h3>Human approval</h3>
            <p>
              Mission payments require explicit approval.
              Review the amount and recipient before confirming.
              Payments may be disabled by the local administrator.
            </p>
          </article>

          <article>
            <h3>Transparent economics</h3>
            <p>
              Inspect agent balances, spending limits and
              recorded settlements in the network.
            </p>
          </article>

          <article>
            <h3>Verifiable evidence</h3>
            <p>
              Inspect document sources and mission results.
              AI-generated claims still require independent review.
            </p>
          </article>

          <article>
            <h3>Local environment</h3>
            <p>
              Uses local test ETH, not real cryptocurrency.
              Synthetic datasets are demonstrations.
              Production authentication and multi-user privacy
              are not implemented.
            </p>
          </article>
        </div>
      </section>

      <footer className={styles.footer}>
        <Link href="/" className={styles.brand}>nexora.</Link>
        <span>AI and programmable infrastructure.</span>
        <Link href="/network">Network ↗</Link>
      </footer>
    </main>
  );
}

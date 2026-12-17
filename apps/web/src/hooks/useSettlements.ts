"use client";

import { useEffect, useState } from "react";

import {
  readSettlements,
  type SettlementEvent,
} from "@/lib/blockchain/events";

export function useSettlements() {
  const [settlements, setSettlements] =
    useState<SettlementEvent[]>([]);

  const [latest, setLatest] =
    useState<SettlementEvent | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let initialized = false;

    const seen = new Set<string>();

    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      try {
        const events = await readSettlements();

        if (!mounted) return;

        const newEvents = events.filter(
          (event) => !seen.has(event.id)
        );

        if (initialized && newEvents.length > 0) {
          setLatest(newEvents[0]);
        }

        for (const event of events) {
          seen.add(event.id);
        }

        initialized = true;

        setSettlements(events);
        setError(null);
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Event synchronization failed"
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
          timer = setTimeout(refresh, 2000);
        }
      }
    }

    void refresh();

    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, []);

  return {
    settlements,
    latest,
    loading,
    error,
  };
}

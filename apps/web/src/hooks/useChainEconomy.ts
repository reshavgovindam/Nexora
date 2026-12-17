"use client";

import { useEffect, useState } from "react";

import {
  readEconomy,
  type ChainEconomy,
} from "@/lib/blockchain/economy";

export function useChainEconomy() {
  const [economy, setEconomy] =
    useState<ChainEconomy | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] =
    useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      try {
        const data = await readEconomy();

        if (mounted) {
          setEconomy(data);
          setError(null);
        }
      } catch (err) {
        if (mounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Blockchain connection failed"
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
    economy,
    loading,
    error,
    connected: economy !== null && error === null,
  };
}

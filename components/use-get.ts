"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";

export function useGet<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancel = false;
    api<T>(url)
      .then((next) => {
        if (cancel) return;
        setData(next);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancel) return;
        setError(err instanceof Error ? err.message : "Algo ha fallado");
        setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, [url, tick]);

  return {
    data,
    setData,
    error,
    loading: loading && data == null,
    reload: () => setTick((value) => value + 1),
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api-client";

/** Minimal data-fetching hook with loading/error state, refetch and local mutation. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(path));
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!path) return;
      controller.current?.abort();
      const ctrl = new AbortController();
      controller.current = ctrl;
      if (!silent) setLoading(true);
      try {
        const res = await api<T>(path, { signal: ctrl.signal });
        if (!ctrl.signal.aborted) {
          setData(res);
          setError(null);
        }
      } catch (err) {
        if (!ctrl.signal.aborted) setError(errorMessage(err));
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    },
    [path],
  );

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load]);

  return { data, error, loading, refetch: (silent = true) => load(silent), setData };
}

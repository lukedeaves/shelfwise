"use client";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Send a change to the API, then refresh the page's server data.
 *   const { call, busy, error } = useApi();
 *   const result = await call("/api/works", "POST", body);  // null on failure
 */
export function useApi() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const call = useCallback(
    async <T = Record<string, unknown>>(
      url: string,
      method: "POST" | "PATCH" | "PUT" | "DELETE",
      body?: unknown,
      { refresh = true }: { refresh?: boolean } = {},
    ): Promise<T | null> => {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(url, {
          method,
          headers: body === undefined ? undefined : { "Content-Type": "application/json" },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError((data as { error?: string }).error ?? `Something went wrong (${res.status})`);
          return null;
        }
        if (refresh) router.refresh();
        return data as T;
      } catch {
        setError("Couldn't reach Shelfwise. Check your connection.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  return { call, busy, error, setError };
}

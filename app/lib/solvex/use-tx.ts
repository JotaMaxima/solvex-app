"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TxResult } from "./types";

export type TxOutcome = { signature: string } | { error: unknown };

/** Runs one program action at a time and keeps the last signature or error per action. */
export function useTx(onDone?: () => void) {
  const [pending, setPending] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, TxOutcome>>({});
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const run = useCallback(
    async <T extends TxResult>(
      action: string,
      fn: () => Promise<T>
    ): Promise<T | null> => {
      setPending(action);
      try {
        const result = await fn();
        setOutcomes((o) => ({
          ...o,
          [action]: { signature: result.signature },
        }));
        return result;
      } catch (error) {
        setOutcomes((o) => ({ ...o, [action]: { error } }));
        return null;
      } finally {
        setPending(null);
        onDoneRef.current?.();
      }
    },
    []
  );

  const last = useCallback(
    (action: string): TxOutcome | undefined => outcomes[action],
    [outcomes]
  );

  return { run, pending, last };
}

/** Unix seconds, ticking once per second (due dates in the demo are minutes away). */
export function useNow(): bigint {
  const [now, setNow] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  useEffect(() => {
    const id = setInterval(
      () => setNow(BigInt(Math.floor(Date.now() / 1000))),
      1000
    );
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Loads an account and reloads it whenever `version` changes. */
export function useAccount<T>(
  load: (() => Promise<T | null>) | null,
  version: number
) {
  const [state, setState] = useState<{
    data: T | null;
    loading: boolean;
    error: unknown;
  }>({
    data: null,
    loading: true,
    error: null,
  });
  useEffect(() => {
    if (!load) return;
    let cancelled = false;
    load().then(
      (data) => !cancelled && setState({ data, loading: false, error: null }),
      (error) => !cancelled && setState({ data: null, loading: false, error })
    );
    return () => {
      cancelled = true;
    };
  }, [load, version]);
  return state;
}

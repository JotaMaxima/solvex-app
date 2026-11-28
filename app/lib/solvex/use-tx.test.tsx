// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useTx } from "./use-tx";

describe("useTx", () => {
  it("records the signature per action and calls onDone", async () => {
    const onDone = vi.fn();
    const { result } = renderHook(() => useTx(onDone));
    await act(() =>
      result.current.run("aportar", async () => ({ signature: "mock-tx-1" }))
    );
    expect(result.current.last("aportar")).toEqual({ signature: "mock-tx-1" });
    expect(result.current.pending).toBe(null);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it("records the error and returns null when the transaction fails", async () => {
    const { result } = renderHook(() => useTx());
    const boom = new Error("rejected");
    let out: unknown;
    await act(async () => {
      out = await result.current.run("liberar", async () => {
        throw boom;
      });
    });
    expect(out).toBe(null);
    expect(result.current.last("liberar")).toEqual({ error: boom });
  });

  it("exposes the action in flight", async () => {
    const { result } = renderHook(() => useTx());
    let resolve!: (v: { signature: string }) => void;
    let promise!: Promise<unknown>;
    act(() => {
      promise = result.current.run(
        "liberar",
        () => new Promise((r) => (resolve = r))
      );
    });
    expect(result.current.pending).toBe("liberar");
    await act(async () => {
      resolve({ signature: "s" });
      await promise;
    });
    expect(result.current.pending).toBe(null);
  });
});

"use client";

import { createSolanaRpc, type Address, type Instruction } from "@solana/kit";
import { createClient } from "@solana/kit-client-rpc";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { appConfig } from "../config";
import { useWallet } from "../wallet/context";
import { createKitSolvexClient } from "./kit-client";
import {
  createMockSolvexClient,
  createMockStore,
  MOCK_USDC_MINT,
} from "./mock-client";
import { PERSONAS } from "./personas";
import { withMockPolicyGuard } from "./policy-guard";
import type { SolvexClient } from "./types";

export type KnownItem = {
  kind: "group" | "goal" | "payee-vault" | "agreement";
  address: Address;
  label: string;
};

type SolvexContextValue = {
  mode: "mock" | "kit";
  /** Client that signs as `address`, or null when this session cannot sign as it. */
  as: (address: Address | null | undefined) => SolvexClient | null;
  /** The connected wallet in kit mode; null in mock mode. */
  walletAddress: Address | null;
  /** Bumps after every transaction so readers refetch. */
  version: number;
  bump: () => void;
  known: KnownItem[];
  remember: (item: KnownItem) => void;
  /** Who acts by default: the chosen persona (mock) or the connected wallet (kit). */
  actor: Address | null;
  setActor: (address: Address) => void;
};

const SolvexContext = createContext<SolvexContextValue | null>(null);

// One in-memory chain per browser tab, shared by every persona (mock mode).
const mockStore = createMockStore();
const KNOWN_KEY = "solvex:known";

export function SolvexProvider({ children }: { children: ReactNode }) {
  const { signer } = useWallet();
  const [version, setVersion] = useState(0);
  const [known, setKnown] = useState<KnownItem[]>([]);
  const [persona, setPersona] = useState<Address>(PERSONAS.lucia.address);

  useEffect(() => {
    if (appConfig.adapter !== "kit") return;
    try {
      // Reads browser storage once on mount; kit mode has no account index.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setKnown(JSON.parse(localStorage.getItem(KNOWN_KEY) ?? "[]"));
    } catch {
      /* ignore corrupt storage */
    }
  }, []);

  const remember = useCallback((item: KnownItem) => {
    setKnown((list) => {
      const next = [item, ...list.filter((k) => k.address !== item.address)];
      if (appConfig.adapter === "kit")
        localStorage.setItem(KNOWN_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const kitClient = useMemo(() => {
    if (appConfig.adapter !== "kit" || !signer || !appConfig.usdcMint)
      return null;
    const txClient = createClient({ url: appConfig.rpcUrl, payer: signer });
    const send = async (instructions: Instruction[]) =>
      (await txClient.sendTransaction(instructions)).context.signature;
    return createKitSolvexClient({
      rpc: createSolanaRpc(appConfig.rpcUrl),
      signer,
      mint: appConfig.usdcMint,
      send,
    });
  }, [signer]);

  const as = useCallback(
    (address: Address | null | undefined): SolvexClient | null => {
      if (!address) return null;
      if (appConfig.adapter === "mock") {
        return withMockPolicyGuard(
          createMockSolvexClient({
            signer: address,
            store: mockStore,
            mint: MOCK_USDC_MINT,
          }),
          mockStore
        );
      }
      return kitClient && kitClient.signerAddress === address
        ? kitClient
        : null;
    },
    [kitClient]
  );

  const value = useMemo<SolvexContextValue>(
    () => ({
      mode: appConfig.adapter,
      as,
      walletAddress:
        appConfig.adapter === "kit" ? (signer?.address ?? null) : null,
      version,
      bump: () => setVersion((v) => v + 1),
      known,
      remember,
      actor: appConfig.adapter === "mock" ? persona : (signer?.address ?? null),
      setActor: setPersona,
    }),
    [as, signer, version, known, remember, persona]
  );

  return (
    <SolvexContext.Provider value={value}>{children}</SolvexContext.Provider>
  );
}

export function useSolvex() {
  const ctx = useContext(SolvexContext);
  if (!ctx) throw new Error("useSolvex must be used within SolvexProvider");
  return ctx;
}

/** Any client works for reads; in mock mode the store is shared. Stable across renders. */
export function useReader(): SolvexClient | null {
  const { as, walletAddress, mode } = useSolvex();
  return useMemo(
    () => (mode === "mock" ? as(PERSONAS.lucia.address) : as(walletAddress)),
    [as, walletAddress, mode]
  );
}

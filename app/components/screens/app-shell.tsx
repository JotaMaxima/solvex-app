"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useSolvex } from "../../lib/solvex/provider";
import { TID } from "../../lib/testids";
import { ThemeToggle } from "../theme-toggle";
import { WalletButton } from "../wallet-button";

const NAV = [
  { href: "/split", label: "SolarSplit" },
  { href: "/vault", label: "SolarVault" },
  { href: "/exchange", label: "SolarExchange" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { mode } = useSolvex();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div className="flex items-center gap-6">
            <Link href="/" className="text-sm font-semibold tracking-tight">
              Solvex
            </Link>
            <nav className="flex gap-1 text-sm">
              {NAV.map((item) => {
                const active = pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="relative rounded-md px-3 py-1.5 text-foreground/70 hover:text-foreground aria-[current=page]:text-foreground"
                  >
                    {active ? (
                      <motion.span
                        layoutId="app-nav-indicator"
                        className="absolute inset-0 -z-10 rounded-md bg-accent"
                        transition={{
                          type: "spring",
                          bounce: 0,
                          visualDuration: 0.25,
                        }}
                      />
                    ) : null}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <span
              data-testid={TID.modeBadge}
              data-mode={mode}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                mode === "mock"
                  ? "bg-accent text-foreground/70"
                  : "bg-sun/20 text-sun-text"
              }`}
            >
              {mode === "mock" ? "Mock adapter" : "Devnet"}
            </span>
            <ThemeToggle />
            <WalletButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}

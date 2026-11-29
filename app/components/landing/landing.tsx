"use client";

import { useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const PRODUCTS = [
  {
    name: "SolarSplit",
    href: "/split",
    tagline: "A group pot that pays itself.",
    points: [
      "Set the members, each member's quota and the due date.",
      "When the pot is full, the program pays the recipient.",
      "Any surplus is refunded or kept as credit.",
      "Changing the recipient needs every member to agree.",
    ],
  },
  {
    name: "SolarVault",
    href: "/vault",
    tagline: "A savings goal that fills itself.",
    points: [
      "A split rule sends part of each incoming payment to the goal.",
      "Withdraw at any time, instantly.",
      "No yield is promised. The vault holds what you put in.",
    ],
  },
  {
    name: "SolarExchange",
    href: "/exchange",
    tagline: "Cross-border payments with a rule attached.",
    points: [
      "An AI agent proposes 2 to 3 routes, each with cost, amount and time.",
      "The money sits in escrow: it arrives or it is refunded.",
      "The agent can only register a route from an allow-list.",
      "Only the payee's confirmation (confirmar_entrega) moves the escrow.",
    ],
  },
] as const;

const FLOW = [
  "Lucía is paid 300 € from Spain through SolarExchange.",
  'The payment is split between the "Depto 3B" rent pool and her "Notebook" goal.',
  "At month end the full pool pays the landlord.",
] as const;

const btnPrimary =
  "inline-flex items-center justify-center rounded-lg bg-sun px-5 py-3 text-sm font-semibold text-ink transition-colors hover:bg-sun-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun";
const btnLink =
  "inline-flex items-center gap-1 text-sm font-semibold text-sun-text underline underline-offset-4 hover:no-underline";

export function Landing() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Reduced motion: nothing is touched, content stays static and visible.
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Initial states are set from JS (via from-tweens), never from CSS.
        gsap
          .timeline({ defaults: { ease: "power3.out" } })
          .from("[data-hero]", {
            autoAlpha: 0,
            y: 32,
            duration: 0.8,
            stagger: 0.12,
          })
          .from(
            "[data-hero-shape]",
            { scale: 0.85, autoAlpha: 0, duration: 1 },
            0
          );

        // Scroll reveals, one trigger per element, played once.
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.from(el, {
            autoAlpha: 0,
            y: 40,
            duration: 0.7,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 85%", once: true },
          });
        });

        // The single scroll-linked moment: the flow line fills as you read it.
        gsap.fromTo(
          "[data-flow-line]",
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            transformOrigin: "top",
            scrollTrigger: {
              trigger: "[data-flow]",
              start: "top 70%",
              end: "bottom 60%",
              scrub: true,
            },
          }
        );

        // Light parallax on the hero shape.
        gsap.to("[data-hero-shape]", {
          yPercent: -25,
          ease: "none",
          scrollTrigger: {
            trigger: "[data-hero-section]",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: root }
  );

  return (
    <div ref={root} className="min-h-screen bg-paper text-ink">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-lg font-bold tracking-tight">Solvex</span>
        <Link href="/split" className={btnPrimary}>
          Open the app
        </Link>
      </header>

      <main>
        <section
          data-hero-section
          className="relative mx-auto max-w-6xl overflow-hidden px-6 pt-12 pb-24 md:pt-24 md:pb-36"
        >
          <div
            data-hero-shape
            aria-hidden="true"
            className="absolute -right-24 top-8 h-72 w-72 rounded-full bg-sun/30 md:h-[28rem] md:w-[28rem]"
          />
          <div className="relative max-w-3xl">
            <p
              data-hero
              className="font-mono text-sm uppercase tracking-widest text-sun-text"
            >
              Programmable vaults on Solana
            </p>
            <h1
              data-hero
              className="mt-4 text-4xl font-black tracking-tight sm:text-6xl md:text-7xl"
            >
              Money that moves only when the rule is met.
            </h1>
            <p data-hero className="mt-6 max-w-2xl text-lg leading-relaxed">
              Solvex holds funds in on-chain vaults. The program releases them
              when the rule you set is true, and not before.
            </p>
            <div data-hero className="mt-8 flex flex-wrap items-center gap-4">
              <Link href="/split" className={btnPrimary}>
                Open the app
              </Link>
              <a href="#products" className={btnLink}>
                See what it does
              </a>
            </div>
          </div>
        </section>

        <section
          id="products"
          className="mx-auto max-w-6xl px-6 py-16 md:py-24"
        >
          <h2
            data-reveal
            className="text-3xl font-bold tracking-tight md:text-4xl"
          >
            Three uses, one idea.
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {PRODUCTS.map((p) => (
              <article
                key={p.name}
                data-reveal
                className="flex flex-col rounded-xl border border-ink/10 bg-white p-6"
              >
                <h3 className="text-xl font-bold">{p.name}</h3>
                <p className="mt-1 font-medium text-sun-text">{p.tagline}</p>
                <ul className="mt-4 flex-1 list-disc space-y-2 pl-5 text-sm leading-relaxed">
                  {p.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
                <Link href={p.href} className={`${btnLink} mt-6`}>
                  Open {p.name}
                </Link>
              </article>
            ))}
          </div>
        </section>

        <section data-flow className="mx-auto max-w-6xl px-6 py-16 md:py-24">
          <h2
            data-reveal
            className="text-3xl font-bold tracking-tight md:text-4xl"
          >
            How they connect.
          </h2>
          <div className="relative mt-10 max-w-2xl pl-8">
            <div
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-0 w-0.5 bg-ink/10"
            />
            <div
              data-flow-line
              aria-hidden="true"
              className="absolute top-1 bottom-1 left-0 w-0.5 bg-sun"
            />
            <ol className="space-y-8">
              {FLOW.map((step, i) => (
                <li key={step} className="text-lg leading-relaxed">
                  <span className="mr-3 font-mono text-sm tabular-nums text-sun-text">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 md:py-24">
          <p data-reveal className="max-w-2xl text-sm leading-relaxed">
            <strong>Limits.</strong> Paying out in local currency depends on a
            licensed provider. The on-chain part trusts nobody: the program
            checks the rule, not a person.
          </p>
          <div data-reveal className="mt-8">
            <Link href="/split" className={btnPrimary}>
              Open the app
            </Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-6 py-10 text-sm">
        Solvex. Funds are released only when a rule is met.
      </footer>
    </div>
  );
}

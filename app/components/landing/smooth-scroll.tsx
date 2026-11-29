"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import Lenis from "lenis";
import { usePathname } from "next/navigation";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * The single Lenis instance of the app. Mounted once in the root layout, it
 * only runs on the landing ("/") and only when the user has not asked for
 * reduced motion. App screens keep native scroll.
 */
export function SmoothScroll() {
  const pathname = usePathname();

  useGSAP(
    () => {
      if (pathname !== "/") return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      // The GSAP ticker is the only driver of the frame loop.
      const lenis = new Lenis({ autoRaf: false });
      lenis.on("scroll", ScrollTrigger.update);

      const tick = (time: number) => lenis.raf(time * 1000); // seconds -> ms
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      return () => {
        gsap.ticker.remove(tick);
        gsap.ticker.lagSmoothing(500, 33); // GSAP defaults
        lenis.destroy();
      };
    },
    { dependencies: [pathname], revertOnUpdate: true }
  );

  return null;
}

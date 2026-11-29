import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "lenis/dist/lenis.css";
import "./globals.css";
import { Providers } from "./components/providers";
import { SmoothScroll } from "./components/landing/smooth-scroll";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Solvex — programmable vaults on Solana",
  description:
    "Money that is released only when a rule is met: SolarSplit, SolarVault and SolarExchange.",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${geistMono.variable} antialiased`}>
        <SmoothScroll />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

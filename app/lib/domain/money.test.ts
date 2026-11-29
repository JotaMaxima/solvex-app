import { describe, expect, it } from "vitest";
import { formatUsdc, parseUsdc, UsdcParseError, USDC_DECIMALS } from "./money";

describe("USDC amounts (u64 base units <-> display)", () => {
  it("uses 6 decimals like the SPL USDC mint", () => {
    expect(USDC_DECIMALS).toBe(6);
  });

  it("formats base units with two decimals and thousands separators", () => {
    expect(formatUsdc(300_000_000n)).toBe("300.00");
    expect(formatUsdc(1_234_567_890n)).toBe("1,234.56");
    expect(formatUsdc(0n)).toBe("0.00");
  });

  it("keeps sub-cent precision when asked for full precision", () => {
    expect(formatUsdc(1n, { full: true })).toBe("0.000001");
    expect(formatUsdc(300_500_000n, { full: true })).toBe("300.5");
  });

  it("adds the currency suffix when asked", () => {
    expect(formatUsdc(300_000_000n, { unit: true })).toBe("300.00 USDC");
  });

  it("truncates instead of rounding up so the UI never shows money the vault lacks", () => {
    expect(formatUsdc(999_999n)).toBe("0.99");
  });

  it("parses user input into exact base units without floats", () => {
    expect(parseUsdc("300")).toBe(300_000_000n);
    expect(parseUsdc("0.1")).toBe(100_000n);
    expect(parseUsdc("1,234.5")).toBe(1_234_500_000n);
    expect(parseUsdc(" 12.000001 ")).toBe(12_000_001n);
  });

  it("round-trips any u64 amount with full precision", () => {
    for (const v of [0n, 1n, 10n ** 6n, 18_446_744_073_709_551_615n]) {
      expect(parseUsdc(formatUsdc(v, { full: true }))).toBe(v);
    }
  });

  it("rejects invalid input", () => {
    for (const bad of ["", "abc", "-1", "1.2.3", "1.0000001", "1e6"]) {
      expect(() => parseUsdc(bad), bad).toThrow(UsdcParseError);
    }
  });

  it("rejects amounts above u64::MAX", () => {
    expect(() => parseUsdc("18446744073709.551616")).toThrow(UsdcParseError);
  });
});

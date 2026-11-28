// USDC amounts live on-chain as u64 base units (6 decimals). The UI never uses
// floats for money: everything stays in bigint until it becomes a string.

export const USDC_DECIMALS = 6;
const SCALE = 10n ** BigInt(USDC_DECIMALS);
const U64_MAX = 2n ** 64n - 1n;

export class UsdcParseError extends Error {
  constructor(input: string) {
    super(`Invalid USDC amount: "${input}"`);
    this.name = "UsdcParseError";
  }
}

function groupThousands(int: bigint): string {
  return int.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * Formats base units for display.
 * - default: two decimals, truncated (never rounds up money the vault does not hold).
 * - `full`: every significant decimal, so `parseUsdc(formatUsdc(x, { full: true })) === x`.
 */
export function formatUsdc(
  amount: bigint,
  options: { full?: boolean; unit?: boolean } = {}
): string {
  const int = amount / SCALE;
  const frac = (amount % SCALE).toString().padStart(USDC_DECIMALS, "0");
  const decimals = options.full ? frac.replace(/0+$/, "") : frac.slice(0, 2);
  const text = decimals
    ? `${groupThousands(int)}.${decimals}`
    : groupThousands(int);
  return options.unit ? `${text} USDC` : text;
}

/** Parses user input ("1,234.5") into base units. Throws `UsdcParseError`. */
export function parseUsdc(input: string): bigint {
  const clean = input.trim().replaceAll(",", "");
  const match = /^(\d+)(?:\.(\d{1,6}))?$/.exec(clean);
  if (!match) throw new UsdcParseError(input);
  const [, int, frac = ""] = match;
  const value = BigInt(int) * SCALE + BigInt(frac.padEnd(USDC_DECIMALS, "0"));
  if (value > U64_MAX) throw new UsdcParseError(input);
  return value;
}

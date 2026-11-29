import { describe, expect, it } from "vitest";
import { SOLVEX_ERROR__DESTINATION_NOT_ALLOWED } from "../generated/solvex";
import { describeTxError, getTxLink, ProgramRuleError } from "./tx";

const SIG =
  "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

describe("transaction signature links", () => {
  it("links a real signature to the devnet explorer", () => {
    expect(getTxLink(SIG, "devnet")).toEqual({
      signature: SIG,
      simulated: false,
      href: `https://explorer.solana.com/tx/${SIG}?cluster=devnet`,
    });
  });

  it("marks mock signatures as simulated with no explorer link", () => {
    expect(getTxLink("mock-tx-3", "devnet")).toEqual({
      signature: "mock-tx-3",
      simulated: true,
      href: null,
    });
  });
});

describe("transaction errors", () => {
  it("explains a program rejection by its Solvex error code", () => {
    const err = new ProgramRuleError(SOLVEX_ERROR__DESTINATION_NOT_ALLOWED);
    expect(describeTxError(err)).toEqual({
      code: 6034,
      name: "DestinationNotAllowed",
      message: "Destination is not in the policy allow-list.",
    });
  });

  it("reads the custom code from a kit SolanaError context", () => {
    const err = Object.assign(new Error("custom program error"), {
      context: { code: 6034 },
    });
    expect(describeTxError(err).name).toBe("DestinationNotAllowed");
  });

  it("explains Anchor's has_one rejection (wrong signer for the role)", () => {
    const err = Object.assign(new Error("custom program error"), {
      context: { code: 2001 },
    });
    expect(describeTxError(err)).toEqual({
      code: 2001,
      name: "ConstraintHasOne",
      message:
        "This wallet does not have the role this action needs (for example, only the payee can confirm).",
    });
  });

  it("falls back to the plain message for other errors", () => {
    expect(describeTxError(new Error("User rejected the request"))).toEqual({
      code: null,
      name: null,
      message: "User rejected the request",
    });
  });
});

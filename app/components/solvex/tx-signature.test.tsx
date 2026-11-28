// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SOLVEX_ERROR__DESTINATION_NOT_ALLOWED } from "../../generated/solvex";
import { TID } from "../../lib/testids";
import { ProgramRuleError } from "../../lib/tx";
import { TxSignature } from "./tx-signature";

const SIG =
  "5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW";

describe("TxSignature", () => {
  it("shows the signature with a link to the devnet explorer", () => {
    render(<TxSignature action="aportar" signature={SIG} />);
    const box = screen.getByTestId(TID.txSignature);
    expect(box).toHaveAttribute("data-action", "aportar");
    expect(box).toHaveAttribute("data-signature", SIG);
    expect(screen.getByTestId(TID.txExplorerLink)).toHaveAttribute(
      "href",
      `https://explorer.solana.com/tx/${SIG}?cluster=devnet`
    );
  });

  it("labels mock signatures as simulated and shows no link", () => {
    render(<TxSignature action="liberar" signature="mock-tx-1" />);
    expect(screen.getByTestId(TID.txSignature)).toHaveTextContent("Simulated");
    expect(screen.queryByTestId(TID.txExplorerLink)).not.toBeInTheDocument();
  });

  it("explains a program rejection", () => {
    render(
      <TxSignature
        action="ejecutar_ruta"
        error={new ProgramRuleError(SOLVEX_ERROR__DESTINATION_NOT_ALLOWED)}
      />
    );
    const error = screen.getByTestId(TID.txError);
    expect(error).toHaveAttribute("data-error-code", "6034");
    expect(error).toHaveTextContent(
      "Destination is not in the policy allow-list."
    );
  });

  it("renders nothing before the first transaction", () => {
    const { container } = render(<TxSignature action="aportar" />);
    expect(container).toBeEmptyDOMElement();
  });
});

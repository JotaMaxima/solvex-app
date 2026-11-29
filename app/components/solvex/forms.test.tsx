// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TipoBoveda } from "../../generated/solvex";
import { PERSONAS } from "../../lib/solvex/personas";
import { TID } from "../../lib/testids";
import { ContributeForm } from "./contribute-form";
import { CreateGroupForm } from "./create-group-form";
import { GoalForm } from "./goal-form";
import { SplitRuleForm } from "./split-rule-form";

const { lucia, martin, sofia, propietario } = PERSONAS;

describe("ContributeForm", () => {
  it("sends the amount in base units", async () => {
    const onSubmit = vi.fn();
    render(<ContributeForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByTestId(TID.contributeAmount), "60.5");
    await userEvent.click(screen.getByTestId(TID.contributeSubmit));
    expect(onSubmit).toHaveBeenCalledWith(60_500_000n);
  });

  it("explains invalid amounts and does not submit", async () => {
    const onSubmit = vi.fn();
    render(<ContributeForm onSubmit={onSubmit} />);
    await userEvent.type(screen.getByTestId(TID.contributeAmount), "1.0000001");
    await userEvent.click(screen.getByTestId(TID.contributeSubmit));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter an amount in USDC"
    );
  });
});

describe("CreateGroupForm", () => {
  it("creates Depto 3B with 3 members and a 300 USDC target", async () => {
    const onSubmit = vi.fn();
    render(
      <CreateGroupForm
        onSubmit={onSubmit}
        now={() => 1_000n}
        nextId={() => 9n}
      />
    );
    const user = userEvent.setup();
    await user.type(screen.getByTestId(TID.createGroupName), "Depto 3B");
    await user.type(
      screen.getByTestId(TID.createGroupRecipient),
      propietario.address
    );
    const members = [lucia, martin, sofia];
    for (let i = 0; i < members.length; i++) {
      if (i > 0) await user.click(screen.getByTestId(TID.createGroupAddMember));
      await user.type(
        screen.getByTestId(TID.createGroupMemberWallet(i)),
        members[i].address
      );
      await user.type(screen.getByTestId(TID.createGroupMemberQuota(i)), "100");
    }
    await user.click(screen.getByTestId(TID.createGroupSubmit));
    expect(onSubmit).toHaveBeenCalledOnce();
    const params = onSubmit.mock.calls[0][0];
    expect(params).toMatchObject({
      id: 9n,
      tipo: TipoBoveda.SolarSplit,
      nombre: "Depto 3B",
      montoMeta: 300_000_000n,
      vencimiento: 1_120n,
    });
    expect(params.miembros).toHaveLength(3);
  });

  it("shows field errors instead of submitting", async () => {
    const onSubmit = vi.fn();
    render(
      <CreateGroupForm onSubmit={onSubmit} now={() => 0n} nextId={() => 1n} />
    );
    await userEvent.click(screen.getByTestId(TID.createGroupSubmit));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(
      screen.getByText("Enter a valid Solana address.", {
        selector: "#group-recipient-error",
      })
    ).toBeInTheDocument();
  });

  it("sets a repeating period from the repeat field", async () => {
    const onSubmit = vi.fn();
    render(
      <CreateGroupForm
        onSubmit={onSubmit}
        now={() => 0n}
        nextId={() => 1n}
        defaults={{
          name: "Depto 3B",
          recipient: propietario.address,
          dueInMinutes: "2",
          graceDays: "3",
          repeatDays: "",
          members: [{ wallet: lucia.address, quota: "100" }],
        }}
      />
    );
    await userEvent.type(screen.getByTestId(TID.createGroupRepeatDays), "30");
    await userEvent.click(screen.getByTestId(TID.createGroupSubmit));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ periodo: 2_592_000n });
  });

  it("stops adding members at 10", async () => {
    render(
      <CreateGroupForm onSubmit={vi.fn()} now={() => 0n} nextId={() => 1n} />
    );
    const add = screen.getByTestId(TID.createGroupAddMember);
    for (let i = 0; i < 9; i++) await userEvent.click(add);
    expect(
      screen.getByTestId(TID.createGroupMemberWallet(9))
    ).toBeInTheDocument();
    expect(add).toBeDisabled();
  });
});

describe("SplitRuleForm", () => {
  const destinations = [
    { label: "Depto 3B pool", address: martin.address },
    { label: "Notebook goal", address: sofia.address },
    { label: "My wallet", address: lucia.address },
  ];

  it("only submits once shares add up to 100%", async () => {
    const onSubmit = vi.fn();
    render(<SplitRuleForm destinations={destinations} onSubmit={onSubmit} />);
    const user = userEvent.setup();
    await user.type(screen.getByTestId(TID.splitRuleShare(0)), "40");
    await user.type(screen.getByTestId(TID.splitRuleShare(1)), "20");
    expect(screen.getByTestId(TID.splitRuleTotal)).toHaveTextContent("60%");
    await user.click(screen.getByTestId(TID.splitRuleSubmit));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId(TID.splitRuleError)).toHaveTextContent(
      "Percentages must add up to 100% (now 60%)."
    );

    await user.type(screen.getByTestId(TID.splitRuleShare(2)), "40");
    await user.click(screen.getByTestId(TID.splitRuleSubmit));
    expect(onSubmit).toHaveBeenCalledWith([
      { destino: martin.address, bps: 4_000 },
      { destino: sofia.address, bps: 2_000 },
      { destino: lucia.address, bps: 4_000 },
    ]);
  });

  it("leaves out destinations with an empty share", async () => {
    const onSubmit = vi.fn();
    render(<SplitRuleForm destinations={destinations} onSubmit={onSubmit} />);
    await userEvent.type(screen.getByTestId(TID.splitRuleShare(2)), "100");
    await userEvent.click(screen.getByTestId(TID.splitRuleSubmit));
    expect(onSubmit).toHaveBeenCalledWith([
      { destino: lucia.address, bps: 10_000 },
    ]);
  });
});

describe("GoalForm", () => {
  it("creates a SolarVault goal with name, target and date", async () => {
    const onSubmit = vi.fn();
    render(<GoalForm onSubmit={onSubmit} />);
    const user = userEvent.setup();
    await user.type(screen.getByTestId(TID.goalName), "Notebook");
    await user.type(screen.getByTestId(TID.goalTarget), "900");
    await user.type(screen.getByTestId(TID.goalDueDate), "2027-03-31");
    await user.click(screen.getByTestId(TID.goalSubmit));
    expect(onSubmit).toHaveBeenCalledWith({
      nombre: "Notebook",
      montoMeta: 900_000_000n,
      vencimiento: BigInt(Date.UTC(2027, 2, 31) / 1000),
    });
  });

  it("requires every field", async () => {
    const onSubmit = vi.fn();
    render(<GoalForm onSubmit={onSubmit} />);
    await userEvent.click(screen.getByTestId(TID.goalSubmit));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  });
});

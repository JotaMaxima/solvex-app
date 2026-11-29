// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button
      type="button"
      data-testid="counter"
      onClick={() => setCount((c) => c + 1)}
    >
      Clicked {count}
    </button>
  );
}

describe("component test setup", () => {
  it("renders React in jsdom with jest-dom matchers and user-event", async () => {
    render(<Counter />);
    const button = screen.getByTestId("counter");
    expect(button).toBeInTheDocument();
    await userEvent.click(button);
    expect(button).toHaveTextContent("Clicked 1");
  });

  it("cleans up between tests", () => {
    expect(screen.queryByTestId("counter")).not.toBeInTheDocument();
  });
});

import { describe, expect, it } from "vitest";
import idl from "../../../anchor/idl/solvex.json";
import * as constants from "./constants";

describe("constants", () => {
  it("match the program constants in the IDL", () => {
    const fromIdl = Object.fromEntries(
      idl.constants
        .filter((c) => c.type !== "bytes")
        .map((c) => [c.name, Number(c.value.replaceAll("_", ""))]),
    );
    expect({ ...constants }).toEqual(fromIdl);
  });
});

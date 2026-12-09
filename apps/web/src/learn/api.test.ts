import { describe as group, expect, it } from "vitest";
import { describe, membersOf, paramNames, shapeOf, signature } from "./api";
import { LESSONS } from "./lessons";
import { firstBreach } from "./lessons/first-breach";

const code = firstBreach.starter;

group("the editor's help with the lesson's API", () => {
  it("knows the function's parameters, even when the reader renames them", () => {
    expect(paramNames(firstBreach, code)).toEqual(["filing", "account"]);
    expect(paramNames(firstBreach, "function onFiling(f, acct) {}")).toEqual(["f", "acct"]);
    expect(paramNames(firstBreach, "function other() {}")).toEqual(["filing", "account"]);
  });

  it("describes a parameter with its shape, a field, a method, a constant and the function", () => {
    const filing = describe(firstBreach, code, "filing")!;
    expect(signature(filing)).toBe("(parameter) filing: Filing");
    expect(filing.kind === "param" && shapeOf(filing.param)).toBe(
      "interface Filing {\n  form: string;\n  filer: string;\n  filerId: string;\n  newPositions: string[];\n}",
    );
    expect(signature(describe(firstBreach, code, "filerId", "filing")!)).toBe(
      "(property) Filing.filerId: string",
    );
    expect(signature(describe(firstBreach, code, "buy", "account")!)).toBe(
      "(method) Account.buy(stock: string, usd: number): void",
    );
    expect(signature(describe(firstBreach, code, "HALVORSEN_ID")!)).toBe(
      "const HALVORSEN_ID: string",
    );
    expect(signature(describe(firstBreach, code, "onFiling")!)).toBe(
      "function onFiling(filing: Filing, account: Account): void",
    );
    // Renamed parameters still resolve.
    expect(describe(firstBreach, "function onFiling(f, a) {}", "filerId", "f")?.kind).toBe("field");
  });

  it("says nothing about names it doesn't know", () => {
    expect(describe(firstBreach, code, "stock")).toBeUndefined();
    expect(describe(firstBreach, code, "length", "filing")).toBeUndefined();
    expect(describe(firstBreach, code, "includes", "allowed")).toBeUndefined();
  });

  it("suggests a parameter's fields after its dot", () => {
    expect(membersOf(firstBreach, code, "account").map((f) => f.name)).toEqual([
      "allowed",
      "buy",
      "flag",
    ]);
    expect(membersOf(firstBreach, code, "stock")).toEqual([]);
  });

  it("matches every lesson's API to what the engine passes in", () => {
    for (const lesson of LESSONS) {
      const filing = lesson.api.params.find((p) => p.shape === "Filing");
      expect(filing?.fields?.map((f) => f.name).sort()).toEqual(
        Object.keys(lesson.events[0]!.filing).sort(),
      );
      const account = lesson.api.params.find((p) => p.shape === "Account");
      expect(account?.fields?.map((f) => f.name)).toEqual(["allowed", "buy", "flag"]);
    }
  });
});

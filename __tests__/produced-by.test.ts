import { describe, it, expect } from "vitest";
import { commandModelId, commandTargetIsHosted, producedByCommand } from "@/lib/report/produced-by";

describe("commandTargetIsHosted", () => {
  it("is false on a file database, the isolated one, and true on anything else, an unset URL included", () => {
    expect(commandTargetIsHosted("file:C:/prove/prove.db")).toBe(false);
    expect(commandTargetIsHosted("libsql://esempio.example.test")).toBe(true);
    expect(commandTargetIsHosted(undefined)).toBe(true);
    expect(commandTargetIsHosted("")).toBe(true);
  });
});

describe("producedByCommand", () => {
  it("names the session's model on a row the /deep-value command wrote", () => {
    expect(producedByCommand("claude-code:claude-fable-5-2")).toBe("claude-fable-5-2");
    expect(producedByCommand(commandModelId("claude-opus-5-6"))).toBe("claude-opus-5-6");
  });

  it("is null for an analysis the app's own calls made, and for a row without a model", () => {
    expect(producedByCommand("claude-opus-5-5")).toBeNull();
    expect(producedByCommand(null)).toBeNull();
    expect(producedByCommand(undefined)).toBeNull();
    expect(producedByCommand("")).toBeNull();
  });

  it("reads the prefix at the start only: a catalog id that merely contains it is the app's", () => {
    expect(producedByCommand("deepseek-claude-code:x")).toBeNull();
  });

  it("still says the command wrote it when the model's name is missing", () => {
    expect(producedByCommand("claude-code:")).toBe("?");
  });
});

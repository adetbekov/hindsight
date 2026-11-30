import { describe, expect, it } from "vitest";
import { matchesScope, nextScope, resolveScope } from "../src/lib/scope";

describe("resolveScope", () => {
  it("manual label wins over tag and bank default", () => {
    expect(resolveScope("split-the-bill", ["scope:work"], "personal")).toBe("personal");
    expect(resolveScope("split-the-bill", [], "none")).toBe("none");
  });
  it("scope tag wins over bank default", () => {
    expect(resolveScope("split-the-bill", ["scope:personal"])).toBe("personal");
    expect(resolveScope("yeldos-memory", ["x", "scope:work"])).toBe("work");
  });
  it("falls back to bank default, else unlabeled", () => {
    expect(resolveScope("split-the-bill", null)).toBe("work");
    expect(resolveScope("yeldos-memory", ["topic:tea"])).toBe("none");
    expect(resolveScope("other-bank", undefined)).toBe("none");
  });
});

describe("matchesScope", () => {
  it("personal/work filters hide unlabeled", () => {
    expect(matchesScope("none", "personal")).toBe(false);
    expect(matchesScope("none", "work")).toBe(false);
    expect(matchesScope("none", "all")).toBe(true);
    expect(matchesScope("work", "work")).toBe(true);
    expect(matchesScope("work", "personal")).toBe(false);
    expect(matchesScope("none", "none")).toBe(true);
    expect(matchesScope("work", "none")).toBe(false);
  });
  it("one-click cycle returns to unlabeled", () => {
    expect(nextScope(nextScope(nextScope("none")))).toBe("none");
  });
});

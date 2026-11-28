import { describe, expect, it } from "vitest";
import { buildNightDiff, nightWindowStart } from "../src/lib/night";
import { diffWords } from "../src/lib/diff";

const SINCE = "2026-11-28T00:00:00Z";

describe("buildNightDiff", () => {
  const diff = buildNightDiff({
    since: SINCE,
    created: [
      { id: "new", bankId: "demo", text: "Alex drinks green tea every morning" },
      { id: "new-then-edited", bankId: "demo", text: "Alex has two cats" },
    ],
    updated: [
      { id: "new", bankId: "demo", text: "Alex drinks green tea every morning" },
      { id: "edited", bankId: "demo", text: "Alex lives in Almaty since 2025" },
      { id: "touched", bankId: "demo", text: "Alex likes hiking" },
      { id: "old-change", bankId: "demo", text: "Alex owns a bike" },
      { id: "new-then-edited", bankId: "demo", text: "Alex has two cats" },
    ],
    history: {
      edited: [
        {
          previous_text: "Alex lives in Astana",
          changed_at: "2026-11-28T03:00:00Z",
          source_facts: [{ id: "f2", text: "Alex moved in 2025", type: "world", is_new: true }],
        },
        {
          previous_text: "Alex lives in Karaganda",
          changed_at: "2026-11-28T02:00:00Z",
          source_facts: [{ id: "f1", text: "Alex moved to Almaty", type: "world", is_new: true }],
        },
        { previous_text: "ancient", changed_at: "2026-11-20T02:00:00Z" },
      ],
      "old-change": [{ previous_text: "Alex owns a car", changed_at: "2026-11-27T22:00:00Z" }],
      "new-then-edited": [{ previous_text: "Alex has a cat", changed_at: "2026-11-28T04:00:00Z" }],
    },
  });

  it("created in window and not rewritten is added", () => {
    expect(diff.added.map((c) => c.id)).toEqual(["new"]);
    expect(diff.added[0].before).toBeNull();
  });
  it("a rewrite inside the window is a change, even for a new observation", () => {
    expect(diff.changed.find((c) => c.id === "new-then-edited")).toMatchObject({ before: "Alex has a cat", after: "Alex has two cats" });
  });
  it("changed uses the text before the window's first change and collects source facts", () => {
    expect(diff.changed.map((c) => c.id)).toEqual(["edited", "new-then-edited"]);
    expect(diff.changed[0]).toMatchObject({
      id: "edited",
      before: "Alex lives in Karaganda",
      after: "Alex lives in Almaty since 2025",
    });
    expect(diff.changed[0].sourceFacts.map((f) => f.id).sort()).toEqual(["f1", "f2"]);
  });
  it("updates without a text change in the window are skipped", () => {
    expect(diff.changed.map((c) => c.id)).not.toContain("touched");
    expect(diff.changed.map((c) => c.id)).not.toContain("old-change");
  });
  it("removed is unknown (API does not expose deletions)", () => {
    expect(diff.removed).toBeNull();
  });
});

describe("nightWindowStart", () => {
  const now = new Date("2026-11-28T12:00:00Z");
  const op = (created: string, updated: string, processed?: number, status = "completed") => ({
    operation_type: "consolidation", status, created_at: created, updated_at: updated,
    progress: processed === undefined ? null : { processed },
  });
  it("starts at the end of the run before the latest working run", () => {
    expect(
      nightWindowStart(
        [
          op("2026-11-28T03:00:00Z", "2026-11-28T03:05:00Z", 4),
          op("2026-11-27T03:00:00Z", "2026-11-27T03:04:00Z", 2),
          { operation_type: "retain", status: "completed", created_at: "2026-11-28T04:00:00Z" },
        ],
        now
      )
    ).toBe("2026-11-27T03:04:00Z");
  });
  it("an empty run does not move the window; it is never shorter than 24h", () => {
    expect(
      nightWindowStart(
        [
          op("2026-11-28T03:10:00Z", "2026-11-28T03:11:00Z"),
          op("2026-11-28T03:00:00Z", "2026-11-28T03:05:00Z", 4),
          op("2026-11-27T03:00:00Z", "2026-11-27T03:04:00Z", 2),
        ].map((o, i) => (i === 0 ? { ...o, progress: null } : o)),
        now
      )
    ).toBe("2026-11-27T03:04:00Z");
    expect(
      nightWindowStart(
        [op("2026-11-28T03:10:00Z", "2026-11-28T03:11:00Z", 0), op("2026-11-28T03:00:00Z", "2026-11-28T03:05:00Z", 4)],
        now
      )
    ).toBe("2026-11-27T12:00:00.000Z");
  });
  it("single run: from its start; none or only failed: last 24h", () => {
    expect(nightWindowStart([op("2026-11-27T03:00:00Z", "2026-11-27T03:05:00Z", 3)], now)).toBe("2026-11-27T03:00:00Z");
    expect(nightWindowStart([op("2026-11-28T03:00:00Z", "x", 3, "failed")], now)).toBe("2026-11-27T12:00:00.000Z");
    expect(nightWindowStart([], now)).toBe("2026-11-27T12:00:00.000Z");
  });
});

it("diffWords marks removed and added words", () => {
  const parts = diffWords("lives in Astana", "lives in Almaty");
  expect(parts.filter((p) => p.type === "removed").map((p) => p.text)).toEqual(["Astana"]);
  expect(parts.filter((p) => p.type === "added").map((p) => p.text)).toEqual(["Almaty"]);
});

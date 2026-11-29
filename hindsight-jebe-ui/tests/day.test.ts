import { describe, expect, it } from "vitest";
import { dailyCounts, type DayItem, factTime, groupByHour, hourCounts, shiftDate, sourceOf } from "../src/lib/day";

const item = (id: string, at: string, kind: DayItem["kind"] = "fact"): DayItem => ({
  kind, id, bankId: "demo", at, text: id, source: "прочее", scope: "none",
});

describe("groupByHour", () => {
  it("groups by local hour, sorted, and drops items outside the day", () => {
    const groups = groupByHour(
      [
        item("late", "2026-11-28T14:45:00Z"),
        item("doc", "2026-11-28T09:05:00Z", "document"),
        item("early", "2026-11-28T09:00:00Z"),
        item("yesterday", "2026-11-27T23:59:00Z"),
        item("tomorrow", "2026-11-29T00:00:00Z"),
      ],
      "2026-11-28"
    );
    expect(groups.map((g) => g.hour)).toEqual([9, 14]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["early", "doc"]);
    expect(groups[1].items.map((i) => i.id)).toEqual(["late"]);
  });
  it("empty day gives no groups", () => {
    expect(groupByHour([], "2026-11-28")).toEqual([]);
  });
});

describe("factTime", () => {
  it("prefers occurred_start, then mentioned_at", () => {
    expect(factTime({ occurred_start: "a", mentioned_at: "b" })).toBe("a");
    expect(factTime({ occurred_start: null, mentioned_at: "b" })).toBe("b");
    expect(factTime({})).toBeNull();
  });
});

describe("sourceOf", () => {
  it("reads metadata, then tags", () => {
    expect(sourceOf([], { source: "Pendant" })).toBe("pendant");
    expect(sourceOf(["source:hermes"], null)).toBe("Hermes");
    expect(sourceOf(["topic:x"], { harness: "claude-code" })).toBe("прочее");
  });
});

it("shiftDate crosses month boundaries", () => {
  expect(shiftDate("2026-11-30", 1)).toBe("2026-12-01");
  expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
});

describe("dailyCounts", () => {
  it("buckets by local day over the window and ignores dates outside it", () => {
    const days = dailyCounts(
      ["2026-11-28T09:00:00Z", "2026-11-28T23:00:00Z", "2026-11-26T01:00:00Z", "2026-11-01T00:00:00Z", null],
      "2026-11-28",
      3
    );
    expect(days).toEqual([
      { date: "2026-11-26", count: 1 },
      { date: "2026-11-27", count: 0 },
      { date: "2026-11-28", count: 2 },
    ]);
  });
});

it("hourCounts fills 24 slots from groups", () => {
  const counts = hourCounts([{ hour: 9, items: [1, 2] }, { hour: 23, items: [1] }]);
  expect(counts).toHaveLength(24);
  expect(counts[9]).toBe(2);
  expect(counts[23]).toBe(1);
  expect(counts.reduce((a, b) => a + b)).toBe(3);
});

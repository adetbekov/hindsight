import type { Scope } from "./scope";

export type Source = "Hermes" | "pendant" | "прочее";

export type DayItem = {
  kind: "fact" | "document";
  id: string;
  bankId: string;
  at: string;
  text: string;
  source: Source;
  scope: Scope;
  factType?: string | null;
};

/** Fact's place on the timeline: when it happened, else when it was said. */
export function factTime(m: { occurred_start?: string | null; mentioned_at?: string | null }): string | null {
  return m.occurred_start || m.mentioned_at || null;
}

/** Source from `metadata.source`/`metadata.harness`, then `source:*` tags, then any tag naming it. */
export function sourceOf(tags?: string[] | null, metadata?: Record<string, unknown> | null): Source {
  const hints = [metadata?.source, metadata?.harness, ...(tags ?? [])]
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.toLowerCase());
  if (hints.some((h) => h.includes("pendant"))) return "pendant";
  if (hints.some((h) => h.includes("hermes"))) return "Hermes";
  return "прочее";
}

/** Local-time day window [start, end) for a YYYY-MM-DD date. */
export function dayWindow(date: string): { start: Date; end: Date } {
  const [y, m, d] = date.split("-").map(Number);
  return { start: new Date(y, m - 1, d), end: new Date(y, m - 1, d + 1) };
}

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function shiftDate(date: string, days: number): string {
  const { start } = dayWindow(date);
  start.setDate(start.getDate() + days);
  return isoDate(start);
}

/** Items inside the day, sorted by time, grouped into non-empty local hours. */
export function groupByHour(items: DayItem[], date: string): { hour: number; items: DayItem[] }[] {
  const { start, end } = dayWindow(date);
  const inDay = items
    .filter((i) => {
      const t = new Date(i.at);
      return t >= start && t < end;
    })
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const groups = new Map<number, DayItem[]>();
  for (const item of inDay) {
    const h = new Date(item.at).getHours();
    groups.set(h, [...(groups.get(h) ?? []), item]);
  }
  return [...groups].map(([hour, items]) => ({ hour, items }));
}

/** Count per local day for the `days` days ending on `end` (oldest first), for the activity heatmap. */
export function dailyCounts(isos: (string | null | undefined)[], end: string, days: number): { date: string; count: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ date: shiftDate(end, i - days + 1), count: 0 }));
  const index = new Map(out.map((d, i) => [d.date, i]));
  for (const iso of isos) {
    const i = iso ? index.get(isoDate(new Date(iso))) : undefined;
    if (i !== undefined) out[i].count++;
  }
  return out;
}

/** Items per local hour 0–23 inside the day, for the density strip above the timeline. */
export function hourCounts(groups: { hour: number; items: unknown[] }[]): number[] {
  const out = new Array<number>(24).fill(0);
  for (const g of groups) out[g.hour] = g.items.length;
  return out;
}

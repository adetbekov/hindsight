/** One entry of `GET /memories/{id}/history` (newest first; untyped in the 1.3.0 client). */
export type HistoryEntry = {
  previous_text: string;
  changed_at: string;
  new_source_memory_ids?: string[];
  source_facts?: { id: string; text: string | null; type: string | null; is_new: boolean }[];
};

export type Obs = { id: string; bankId: string; text: string; tags?: string[] };

export type SourceFact = { id: string; text: string; isNew: boolean };

export type NightChange = {
  kind: "added" | "changed";
  id: string;
  bankId: string;
  before: string | null;
  after: string | null;
  sourceFacts: SourceFact[];
  tags?: string[];
};

/** `removed` is always null: Hindsight 1.3.0 exposes no deleted observations (no history, no list state). */
export type NightDiff = { added: NightChange[]; changed: NightChange[]; removed: null };

type Op = {
  task_type?: string;
  operation_type?: string | null;
  status: string;
  created_at: string;
  updated_at?: string | null;
  progress?: { processed?: number | null } | null;
};

const end = (o: Op) => o.updated_at ?? o.created_at;

/**
 * Start of the review window: the end of the consolidation run before the latest run that
 * actually processed facts, so that run's changes are inside. A run that found nothing
 * (no progress, or processed 0) does not move the window. No such run: its own start.
 * Never later than 24h ago: Hindsight also consolidates after every retain and curation,
 * and "since the last run" alone would shrink the night to minutes.
 */
export function nightWindowStart(ops: Op[], now: Date): string {
  const dayAgo = new Date(now.getTime() - 24 * 3600 * 1000).toISOString();
  const runs = ops
    .filter((o) => (o.operation_type ?? o.task_type) === "consolidation" && o.status === "completed")
    .sort((a, b) => Date.parse(end(b)) - Date.parse(end(a)));
  const latest = runs.find((o) => (o.progress?.processed ?? 0) > 0);
  if (!latest) return dayAgo;
  const before = runs.find((o) => Date.parse(end(o)) <= Date.parse(latest.created_at));
  const start = before ? end(before) : latest.created_at;
  return Date.parse(start) < Date.parse(dayAgo) ? start : dayAgo;
}

function sourceFactsOf(entries: HistoryEntry[]): SourceFact[] {
  const seen = new Map<string, SourceFact>();
  for (const e of entries)
    for (const f of e.source_facts ?? [])
      if (!seen.has(f.id)) seen.set(f.id, { id: f.id, text: f.text ?? "", isNew: f.is_new });
  return [...seen.values()];
}

/**
 * Changed = its text was rewritten inside the window (history entries after `since`);
 * "before" is the text just before the window's first rewrite. Added = created inside the
 * window and not rewritten since. `removed` stays null: the 1.3.0 API exposes no deleted observations.
 */
export function buildNightDiff(input: {
  since: string;
  created: Obs[];
  updated: Obs[];
  history: Record<string, HistoryEntry[]>;
}): NightDiff {
  const since = Date.parse(input.since);
  const changed: NightChange[] = [];
  for (const o of input.updated) {
    const entries = (input.history[o.id] ?? [])
      .filter((e) => Date.parse(e.changed_at) >= since)
      .sort((a, b) => Date.parse(b.changed_at) - Date.parse(a.changed_at));
    const oldest = entries[entries.length - 1];
    if (!oldest || oldest.previous_text === o.text) continue; // touched (e.g. proof count), text unchanged
    changed.push({
      kind: "changed",
      id: o.id,
      bankId: o.bankId,
      before: oldest.previous_text,
      after: o.text,
      sourceFacts: sourceFactsOf(entries),
      tags: o.tags,
    });
  }
  const changedIds = new Set(changed.map((c) => c.id));
  const added = input.created
    .filter((o) => !changedIds.has(o.id))
    .map<NightChange>((o) => ({ kind: "added", id: o.id, bankId: o.bankId, before: null, after: o.text, sourceFacts: [], tags: o.tags }));
  return { added, changed, removed: null };
}

export function nightCounts(d: NightDiff) {
  return { added: d.added.length, changed: d.changed.length, removed: d.removed };
}

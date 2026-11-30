import { api, type Memory } from "./hindsight";
import { buildNightDiff, nightWindowStart, type HistoryEntry, type NightDiff } from "./night";
import { matchesScope, parseScopeFilter, resolveScope, scopeKey, type Scope, type ScopeFilter } from "./scope";
import { readScopes } from "./scope-store";

export type Params = { bank?: string; scope: ScopeFilter; q?: string };
export type ScopedMemory = Memory & { bankId: string; scope: Scope };

export type SP = Record<string, string | string[] | undefined>;
export const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Banks the current filter covers; `missing` when `?bank=` names no existing bank. */
export async function selectBanks(bank?: string) {
  const banks = await api.listBanks();
  if (!bank) return { banks, selected: banks.map((b) => b.bank_id), missing: false };
  const found = banks.some((b) => b.bank_id === bank);
  return { banks, selected: found ? [bank] : [], missing: !found };
}

export async function withScope(bankId: string, items: Memory[], filter: ScopeFilter): Promise<ScopedMemory[]> {
  const manual = await readScopes();
  return items
    .map((m) => ({ ...m, bankId, scope: resolveScope(bankId, m.tags, manual[scopeKey(bankId, m.id)]) }))
    .filter((m) => matchesScope(m.scope, filter));
}

export type SinceChoice = "auto" | "24h" | "7d";

/** Night diff for one bank, scope-filtered, with `since` resolved from operations unless overridden. */
export async function loadNight(bankId: string, filter: ScopeFilter, choice: SinceChoice = "auto") {
  const now = new Date();
  const since =
    choice === "auto"
      ? nightWindowStart(await api.listOperations(bankId), now)
      : new Date(now.getTime() - (choice === "7d" ? 7 : 1) * 24 * 3600 * 1000).toISOString();
  const query = { type: "observation", start_date: since } as const;
  const [created, updated] = await Promise.all([
    api.listMemories(bankId, { ...query, time_field: "created_at" }),
    api.listMemories(bankId, { ...query, time_field: "updated_at" }),
  ]);
  const [c, u] = await Promise.all([withScope(bankId, created, filter), withScope(bankId, updated, filter)]);
  const history: Record<string, HistoryEntry[]> = Object.fromEntries(
    await Promise.all(u.map(async (o) => [o.id, await api.history(bankId, o.id)] as const))
  );
  const toObs = (m: ScopedMemory) => ({ id: m.id, bankId, text: m.text ?? "", tags: m.tags });
  const diff: NightDiff = buildNightDiff({ since, created: c.map(toObs), updated: u.map(toObs), history });
  // A new observation has no history yet; its evidence comes from the memory detail.
  await Promise.all(
    diff.added.map(async (a) => {
      const detail = await api.getMemory(bankId, a.id);
      a.sourceFacts = (detail.source_memories ?? []).map((f) => ({ id: f.id, text: f.text ?? "", isNew: false }));
    })
  );
  return { since, diff };
}

export function parseCommon(sp: SP): Params & { sp: SP } {
  return { sp, bank: str(sp.bank), q: str(sp.q), scope: parseScopeFilter(sp.scope) };
}

export type Scope = "personal" | "work" | "none";
/** "none" is the labeling queue (only unlabeled), reached from the «Без метки» banner. */
export type ScopeFilter = "all" | "personal" | "work" | "none";

/** Bank fallback when neither a manual label nor a `scope:*` tag says otherwise. */
export const BANK_DEFAULT_SCOPE: Record<string, Scope> = {
  "split-the-bill": "work",
};

/** Manual label → `scope:*` tag → bank default → "none". */
export function resolveScope(
  bankId: string,
  tags: string[] | undefined | null,
  manual?: Scope
): Scope {
  if (manual) return manual;
  if (tags?.includes("scope:personal")) return "personal";
  if (tags?.includes("scope:work")) return "work";
  return BANK_DEFAULT_SCOPE[bankId] ?? "none";
}

/** "Личное"/"Рабочее" never show unlabeled items. */
export function matchesScope(scope: Scope, filter: ScopeFilter): boolean {
  return filter === "all" || scope === filter;
}

export function parseScopeFilter(value: string | string[] | undefined): ScopeFilter {
  return value === "personal" || value === "work" || value === "none" ? value : "all";
}

/** One-click cycle on a badge: none → personal → work → none. */
export function nextScope(scope: Scope): Scope {
  return scope === "none" ? "personal" : scope === "personal" ? "work" : "none";
}

export const SCOPE_LABEL: Record<Scope, string> = {
  personal: "Личное",
  work: "Рабочее",
  none: "Не размечено",
};

export const scopeKey = (bankId: string, memoryId: string) => `${bankId}:${memoryId}`;

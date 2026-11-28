type Input = URLSearchParams | Record<string, string | string[] | undefined>;

/** Filters that follow the user across sections. */
export const GLOBAL_PARAMS = ["scope", "bank", "q"] as const;

/** `path?…` keeping `keep` params from `current`, then applying `patch` (null/"" removes). */
export function href(
  path: string,
  current: Input,
  patch: Record<string, string | null | undefined> = {},
  keep: readonly string[] | "all" = "all"
): string {
  const src = current instanceof URLSearchParams ? current : toSearch(current);
  const out = new URLSearchParams();
  for (const [k, v] of src) if (keep === "all" || keep.includes(k)) out.set(k, v);
  for (const [k, v] of Object.entries(patch)) v ? out.set(k, v) : out.delete(k);
  const qs = out.toString();
  return qs ? `${path}?${qs}` : path;
}

function toSearch(rec: Record<string, string | string[] | undefined>): URLSearchParams {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(rec)) {
    const first = Array.isArray(v) ? v[0] : v;
    if (first) s.set(k, first);
  }
  return s;
}

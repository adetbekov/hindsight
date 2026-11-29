import Link from "next/link";
import { ScopeButton } from "@/components/client";
import { BankNotFound, Badge, Empty, ErrorState, fmtDateTime, PageHeader, WordDiff } from "@/components/ui";
import { loadNight, parseCommon, selectBanks, str, type SinceChoice, type SP } from "@/lib/data";
import { diffWords } from "@/lib/diff";
import type { NightChange } from "@/lib/night";
import { resolveScope } from "@/lib/scope";
import { readScopes } from "@/lib/scope-store";
import { href } from "@/lib/url";

const PERIODS: [SinceChoice, string][] = [
  ["auto", "С прошлой consolidation"],
  ["24h", "24 часа"],
  ["7d", "7 дней"],
];

const KIND = {
  added: { title: "Добавлено", badge: "bg-emerald-50 text-emerald-800 ring-emerald-200", label: "Added" },
  changed: { title: "Изменено", badge: "bg-amber-50 text-amber-900 ring-amber-200", label: "Changed" },
  removed: { title: "Удалено", badge: "bg-red-50 text-red-800 ring-red-200", label: "Removed" },
} as const;

export default async function Night({ searchParams }: { searchParams: Promise<SP> }) {
  const p = parseCommon(await searchParams);
  const choice = (PERIODS.find(([c]) => c === str(p.sp.since))?.[0] ?? "auto") as SinceChoice;
  const selId = str(p.sp.sel);
  let content: React.ReactNode;
  let sub: React.ReactNode = null;
  try {
    const { selected, missing } = await selectBanks(p.bank);
    if (missing) return <BankNotFound bank={p.bank!} />;
    const nights = await Promise.all(selected.map((b) => loadNight(b, p.scope, choice)));
    const added = nights.flatMap((n) => n.diff.added);
    const changed = nights.flatMap((n) => n.diff.changed);
    const earliest = nights.map((n) => n.since).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
    sub = earliest ? `с ${fmtDateTime(earliest)}` : null;
    const all = [...added, ...changed];
    const sel = all.find((c) => `${c.bankId}:${c.id}` === selId) ?? all[0];
    const manual = await readScopes();
    const scopeOf = (c: NightChange) => resolveScope(c.bankId, c.tags, manual[`${c.bankId}:${c.id}`]);
    const group = (kind: "added" | "changed", items: NightChange[]) => (
      <section>
        <h2 className="mb-2 flex items-center justify-between text-xs font-mono font-medium uppercase tracking-wider text-muted">
          {KIND[kind].title} <span className="tabular-nums">{items.length}</span>
        </h2>
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">Ничего</p>
        ) : (
          <ul className="space-y-1.5">
            {items.map((c) => {
              const key = `${c.bankId}:${c.id}`;
              const active = sel && key === `${sel.bankId}:${sel.id}`;
              return (
                <li key={key} className={`relative rounded-xl border px-3 py-2.5 ${active ? "border-stone-400 bg-white shadow-sm" : "border-line bg-white hover:bg-stone-50"}`}>
                  <Link href={href("/night", p.sp, { sel: key })} scroll={false} aria-current={active || undefined} className="block text-sm leading-snug after:absolute after:inset-0">
                    <span className="line-clamp-2">{c.after}</span>
                  </Link>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-muted">
                    <Badge cls={KIND[kind].badge}>{KIND[kind].label}</Badge>
                    {kind === "changed" && <WordCounts c={c} />}
                    <span className="truncate">{c.bankId}</span>
                    <span className="relative z-[1] ml-auto">
                      <ScopeButton bankId={c.bankId} memoryId={c.id} scope={scopeOf(c)} />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
    content =
      all.length === 0 ? (
        <Empty text="За этот период consolidation ничего не поменял" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <div className="space-y-6">
            {group("added", added)}
            {group("changed", changed)}
            <section>
              <h2 className="mb-2 text-xs font-mono font-medium uppercase tracking-wider text-muted">{KIND.removed.title}</h2>
              <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted">API не отдаёт удалённые</p>
            </section>
          </div>
          {sel && <DiffPanel c={sel} />}
        </div>
      );
  } catch (e) {
    content = <ErrorState error={e} />;
  }
  return (
    <>
      <PageHeader title="Ночь" sub={sub}>
        <nav aria-label="Период" className="inline-flex rounded-lg bg-stone-200/60 p-0.5">
          {PERIODS.map(([c, label]) => (
            <Link
              key={c}
              href={href("/night", p.sp, { since: c === "auto" ? null : c, sel: null })}
              aria-current={c === choice || undefined}
              className={`rounded-md px-3 py-1 text-sm ${c === choice ? "bg-white font-medium shadow-sm" : "text-stone-600 hover:text-ink"}`}
            >
              {label}
            </Link>
          ))}
        </nav>
      </PageHeader>
      {content}
    </>
  );
}

function DiffPanel({ c }: { c: NightChange }) {
  const before = c.before ?? "";
  const after = c.after ?? "";
  return (
    <section aria-label="Было → стало" className="rounded-2xl border border-line bg-white p-5 lg:sticky lg:top-20 lg:self-start">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[11px] font-mono font-medium uppercase tracking-wider text-muted">Было</h3>
          <p className="min-h-16 rounded-xl bg-stone-50 p-3 text-sm leading-relaxed">
            {c.before === null ? <span className="text-muted">— не было —</span> : <WordDiff before={before} after={after} side="before" />}
          </p>
        </div>
        <div>
          <h3 className="mb-2 text-[11px] font-mono font-medium uppercase tracking-wider text-muted">Стало</h3>
          <p className="min-h-16 rounded-xl bg-stone-50 p-3 text-sm leading-relaxed">
            <WordDiff before={before} after={after} side="after" />
          </p>
        </div>
      </div>
      <h3 className="mb-2 mt-6 text-[11px] font-mono font-medium uppercase tracking-wider text-muted">Исходные факты</h3>
      {c.sourceFacts.length === 0 ? (
        <p className="text-xs text-muted">History не вернул исходные факты</p>
      ) : (
        <ul className="space-y-1.5">
          {c.sourceFacts.map((f) => (
            <li key={f.id} className="flex items-start gap-2 text-sm">
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${f.isNew ? "bg-emerald-500" : "bg-stone-300"}`} aria-hidden />
              <span>
                {f.text}
                {f.isNew && <span className="ml-1.5 text-xs text-emerald-700">новый</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link href={`/memories?type=observation&bank=${encodeURIComponent(c.bankId)}&m=${encodeURIComponent(`${c.bankId}:${c.id}`)}`} className="mt-5 inline-block text-xs text-accent hover:underline">
        Открыть в «Памяти» →
      </Link>
    </section>
  );
}

/** "+3 −1" in words, like a diffstat on a pull request. */
function WordCounts({ c }: { c: NightChange }) {
  const parts = diffWords(c.before ?? "", c.after ?? "").filter((d) => d.text.trim());
  const add = parts.filter((d) => d.type === "added").length;
  const del = parts.filter((d) => d.type === "removed").length;
  return (
    <span className="whitespace-nowrap font-mono tabular-nums" aria-label={`${add} слов добавлено, ${del} удалено`}>
      <span className="text-emerald-700">+{add}</span> <span className="text-red-700">−{del}</span>
    </span>
  );
}

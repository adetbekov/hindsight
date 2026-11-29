import Link from "next/link";
import { ScopeButton } from "@/components/client";
import { BankNotFound, Empty, ErrorState, fmtDateTime, PageHeader, Tag, WordDiff } from "@/components/ui";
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
  added: { title: "Добавлено", dot: "bg-emerald-500", label: "Added" },
  changed: { title: "Изменено", dot: "bg-amber-500", label: "Changed" },
  removed: { title: "Удалено", dot: "bg-red-500", label: "Removed" },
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
        <h2 className="label flex items-center justify-between border-b border-line bg-canvas px-5 py-2.5">
          <span>[ {KIND[kind].title} ]</span>
          <span className="tabular-nums">{String(items.length).padStart(2, "0")}</span>
        </h2>
        {items.length === 0 ? (
          <p className="bg-surface px-5 py-4 text-[13px] text-muted">Ничего</p>
        ) : (
          <ul className="divide-y divide-line">
            {items.map((c) => {
              const key = `${c.bankId}:${c.id}`;
              const active = sel && key === `${sel.bankId}:${sel.id}`;
              return (
                <li key={key} className={`relative px-5 py-4 transition-colors ${active ? "bg-inverse text-white" : "bg-surface hover:bg-canvas"}`}>
                  <Link href={href("/night", p.sp, { sel: key })} scroll={false} aria-current={active || undefined} className="block text-[14px] leading-snug after:absolute after:inset-0">
                    <span className="line-clamp-2">{c.after}</span>
                  </Link>
                  <div className={`mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] ${active ? "text-white/60" : "text-muted"}`}>
                    <Tag dot={KIND[kind].dot}>{KIND[kind].label}</Tag>
                    {kind === "changed" && <WordCounts c={c} inverse={!!active} />}
                    <span className="truncate">/ {c.bankId}</span>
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
        <div className="hairgrid grid-cols-1 lg:grid-cols-[360px_1fr]">
          <div className="flex min-w-0 flex-col divide-y divide-line bg-surface">
            {group("added", added)}
            {group("changed", changed)}
            <section>
              <h2 className="label flex items-center justify-between border-b border-line bg-canvas px-5 py-2.5">
                <span>[ {KIND.removed.title} ]</span>
                <span>—</span>
              </h2>
              <p className="bg-surface px-5 py-4 text-[13px] text-muted">API не отдаёт удалённые</p>
            </section>
          </div>
          <div className="min-w-0 bg-surface">{sel && <DiffPanel c={sel} />}</div>
        </div>
      );
  } catch (e) {
    content = <ErrorState error={e} />;
  }
  return (
    <>
      <PageHeader index="04" title="Ночь" sub={sub}>
        <nav aria-label="Период" className="flex h-9 border border-line bg-surface">
          {PERIODS.map(([c, label]) => (
            <Link
              key={c}
              href={href("/night", p.sp, { since: c === "auto" ? null : c, sel: null })}
              aria-current={c === choice || undefined}
              className={`flex items-center border-r border-line px-3.5 text-[13px] last:border-r-0 ${c === choice ? "bg-inverse text-white" : "text-ink-2 hover:bg-canvas"}`}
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
    <section aria-label="Было → стало" className="lg:sticky lg:top-[57px]">
      <div className="grid border-b border-line md:grid-cols-2">
        <div className="border-b border-line md:border-b-0 md:border-r">
          <h3 className="label border-b border-line px-6 py-2.5">[ было ]</h3>
          <p className="min-h-28 px-6 py-5 text-[17px] leading-relaxed text-ink-2">
            {c.before === null ? <span className="text-muted">— не было —</span> : <WordDiff before={before} after={after} side="before" />}
          </p>
        </div>
        <div>
          <h3 className="label border-b border-line bg-inverse px-6 py-2.5 !text-white/70">[ стало ]</h3>
          <p className="min-h-28 px-6 py-5 text-[17px] leading-relaxed text-ink">
            <WordDiff before={before} after={after} side="after" />
          </p>
        </div>
      </div>
      <h3 className="label border-b border-line px-6 py-2.5">[ исходные факты · {c.sourceFacts.length} ]</h3>
      {c.sourceFacts.length === 0 ? (
        <p className="px-6 py-4 text-[13px] text-muted">History не вернул исходные факты</p>
      ) : (
        <ul className="divide-y divide-line">
          {c.sourceFacts.map((f, i) => (
            <li key={f.id} className="flex items-start gap-4 px-6 py-3.5 text-[14px]">
              <span className="w-6 shrink-0 pt-0.5 font-mono text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</span>
              <span className="flex-1 text-ink-2">{f.text}</span>
              {f.isNew && <Tag dot="bg-emerald-500">новый</Tag>}
            </li>
          ))}
        </ul>
      )}
      <div className="border-t border-line px-6 py-4">
        <Link href={`/memories?type=observation&bank=${encodeURIComponent(c.bankId)}&m=${encodeURIComponent(`${c.bankId}:${c.id}`)}`} className="text-[13px] font-medium text-accent hover:underline">
          Открыть в «Памяти» →
        </Link>
      </div>
    </section>
  );
}

/** "+3 −1" in words, like a diffstat on a pull request. */
function WordCounts({ c, inverse }: { c: NightChange; inverse?: boolean }) {
  const parts = diffWords(c.before ?? "", c.after ?? "").filter((d) => d.text.trim());
  const add = parts.filter((d) => d.type === "added").length;
  const del = parts.filter((d) => d.type === "removed").length;
  return (
    <span className="whitespace-nowrap font-mono tabular-nums" aria-label={`${add} слов добавлено, ${del} удалено`}>
      <span className={inverse ? "text-emerald-300" : "text-emerald-700"}>+{add}</span>{" "}
      <span className={inverse ? "text-red-300" : "text-red-700"}>−{del}</span>
    </span>
  );
}

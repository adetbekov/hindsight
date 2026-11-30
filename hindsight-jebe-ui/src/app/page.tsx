import Link from "next/link";
import { ScopeStatic } from "@/components/client";
import { BankNotFound, Empty, ErrorState, fmtDateTime, PageHeader, TypeBadge } from "@/components/ui";
import { loadNight, parseCommon, selectBanks, withScope, type ScopedMemory } from "@/lib/data";
import { api } from "@/lib/hindsight";
import { matchesScope } from "@/lib/scope";
import { href } from "@/lib/url";

const RECENT = 6;
const when = (m: ScopedMemory) => Date.parse(m.mentioned_at ?? m.date ?? "0");

// Recent memories lead and the numbers shrink to a chip row (Microsoft Loop, Evernote, NotebookLM, Fireflies).
export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const p = parseCommon(await searchParams);
  try {
    const { banks, selected, missing } = await selectBanks(p.bank);
    if (missing) return <BankNotFound bank={p.bank!} />;
    let unlabeled = 0;
    const recent: ScopedMemory[] = [];
    const rows = await Promise.all(
      banks
        .filter((b) => selected.includes(b.bank_id))
        .map(async (b) => {
          // One list per bank feeds the counts, the recent cards and the unlabeled chip, all under the scope filter.
          const [all, night] = await Promise.all([
            withScope(b.bank_id, await api.listMemories(b.bank_id, { limit: 5000 }), "all"),
            loadNight(b.bank_id, p.scope),
          ]);
          const items = all.filter((m) => matchesScope(m.scope, p.scope));
          unlabeled += all.filter((m) => m.scope === "none" && m.fact_type !== "observation").length;
          recent.push(...items.filter((m) => m.fact_type !== "observation"));
          const counts: Record<string, number> = {};
          for (const m of items) counts[m.fact_type ?? ""] = (counts[m.fact_type ?? ""] ?? 0) + 1;
          return { bank: b, counts, added: night.diff.added.length, changed: night.diff.changed.length };
        })
    );
    if (rows.length === 0) return <Empty text="Банков пока нет" />;
    recent.sort((a, b) => when(b) - when(a));
    const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
    const base = "flex h-8 items-center gap-2 border px-3 font-mono text-[12px] tabular-nums";
    const chip = `${base} border-line bg-surface text-ink-2`;
    return (
      <>
        <PageHeader index="01" title="Обзор" />
        <div className="-mt-4 mb-10 flex flex-wrap gap-2">
          <span className={chip}>{sum((r) => r.counts.world ?? 0)} фактов</span>
          <span className={chip}>{sum((r) => r.counts.experience ?? 0)} опыт</span>
          <span className={chip}>{sum((r) => r.counts.observation ?? 0)} наблюдений</span>
          <Link href={href("/night", p.sp, {}, ["scope", "bank"])} className={`${chip} hover:border-ink`}>
            за ночь <span className="text-emerald-700">+{sum((r) => r.added)}</span>{" "}
            <span className="text-amber-700">~{sum((r) => r.changed)}</span>
          </Link>
          {unlabeled > 0 && p.scope !== "none" && (
            <Link
              href={href("/memories", p.sp, { scope: "none" }, ["bank"])}
              className={`${base} border-accent/40 bg-accent-soft text-accent hover:border-accent`}
            >
              {unlabeled} без метки → разметить
            </Link>
          )}
        </div>

        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-[20px] font-medium tracking-[-0.02em]">Недавно запомнено</h2>
          <Link href={href("/memories", p.sp, {}, ["scope", "bank"])} className="text-[13px] text-accent">
            Вся память →
          </Link>
        </div>
        {recent.length === 0 ? (
          <Empty text="Здесь пока ничего не запомнено" />
        ) : (
          <ul className="hairgrid sm:grid-cols-2 lg:grid-cols-3">
            {recent.slice(0, RECENT).map((m) => (
              <li key={m.bankId + m.id} className="flex min-h-40 flex-col bg-surface p-5">
                <span className="self-start">
                  <TypeBadge type={m.fact_type} />
                </span>
                <Link
                  href={href("/memories", p.sp, { m: `${m.bankId}:${m.id}`, type: m.fact_type ?? undefined }, ["scope"])}
                  className="mt-3 line-clamp-3 flex-1 text-[15px] leading-snug hover:text-accent"
                >
                  {m.text}
                </Link>
                <div className="mt-4 flex items-center justify-between gap-2 font-mono text-[11px] text-muted">
                  <span className="truncate">
                    {fmtDateTime(m.mentioned_at ?? m.date)} / {m.bankId}
                  </span>
                  <ScopeStatic scope={m.scope} />
                </div>
              </li>
            ))}
          </ul>
        )}

        <h2 className="mb-3 mt-12 text-[20px] font-medium tracking-[-0.02em]">Банки</h2>
        <div className="overflow-x-auto border border-line bg-surface">
          <table className="w-full text-left text-[14px]">
            <thead className="label border-b border-line">
              <tr>
                {["Банк", "Факты", "Опыт", "Наблюдения", "Последняя запись", "За ночь"].map((h) => (
                  <th key={h} className="whitespace-nowrap px-5 py-2.5 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.bank.bank_id} className="hover:bg-canvas">
                  <td className="px-5 py-3.5">
                    <Link href={href("/memories", p.sp, { bank: r.bank.bank_id }, ["scope"])} className="font-medium hover:text-accent">
                      {r.bank.bank_id}
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">{r.counts.world ?? 0}</td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">{r.counts.experience ?? 0}</td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">{r.counts.observation ?? 0}</td>
                  <td className="whitespace-nowrap px-5 py-3.5 font-mono text-[12px] text-ink-2">{fmtDateTime(r.bank.last_document_at)}</td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">
                    <Link href={href("/night", p.sp, { bank: r.bank.bank_id }, ["scope"])} className="hover:text-accent">
                      <span className="text-emerald-700">+{r.added}</span> <span className="text-amber-700">~{r.changed}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  } catch (e) {
    return <ErrorState error={e} />;
  }
}

import Link from "next/link";
import { BankNotFound, Empty, ErrorState, fmtDateTime, PageHeader } from "@/components/ui";
import { loadNight, parseCommon, selectBanks, withScope } from "@/lib/data";
import { api } from "@/lib/hindsight";
import { nightCounts } from "@/lib/night";
import { href } from "@/lib/url";

const TYPES = [
  ["world", "Факты"],
  ["experience", "Опыт"],
  ["observation", "Наблюдения"],
] as const;

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const p = parseCommon(await searchParams);
  try {
    const { banks, selected, missing } = await selectBanks(p.bank);
    if (missing) return <BankNotFound bank={p.bank!} />;
    const cards = await Promise.all(
      banks
        .filter((b) => selected.includes(b.bank_id))
        .map(async (b) => {
          const [stats, night] = await Promise.all([api.stats(b.bank_id), loadNight(b.bank_id, p.scope)]);
          let counts: Record<string, number> = stats.nodes_by_fact_type;
          if (p.scope !== "all") {
            // Stats can't filter by our scope labels, so count the labeled memories ourselves.
            const items = await withScope(b.bank_id, await api.listMemories(b.bank_id, { limit: 5000 }), p.scope);
            counts = {};
            for (const m of items) counts[m.fact_type ?? ""] = (counts[m.fact_type ?? ""] ?? 0) + 1;
          }
          return { bank: b, counts, night: nightCounts(night.diff) };
        })
    );
    return (
      <>
        <PageHeader title="Обзор" sub={`${cards.length} ${cards.length === 1 ? "банк" : "банка"} памяти`} />
        {cards.length === 0 ? (
          <Empty text="Банков пока нет" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {cards.map(({ bank, counts, night }) => (
              <section key={bank.bank_id} className="rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-baseline justify-between gap-2">
                  <Link href={href("/memories", p.sp, { bank: bank.bank_id }, ["scope"])} className="truncate text-[15px] font-semibold hover:underline">
                    {bank.bank_id}
                  </Link>
                  <span className="shrink-0 text-xs text-muted">запись {fmtDateTime(bank.last_document_at)}</span>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2">
                  {TYPES.map(([t, label]) => (
                    <Link
                      key={t}
                      href={href("/memories", p.sp, { bank: bank.bank_id, type: t }, ["scope"])}
                      className="rounded-xl bg-stone-50 px-3 py-2.5 transition-colors hover:bg-stone-100"
                    >
                      <dt className="text-xs text-muted">{label}</dt>
                      <dd className="mt-0.5 text-xl font-semibold tabular-nums">{counts[t] ?? 0}</dd>
                    </Link>
                  ))}
                </dl>
                <Link
                  href={href("/night", p.sp, { bank: bank.bank_id }, ["scope"])}
                  className="mt-4 flex items-center justify-between rounded-xl px-1 py-1 text-sm hover:bg-stone-50"
                >
                  <span className="text-muted">за ночь</span>
                  <span className="tabular-nums">
                    <span className="text-emerald-700">+{night.added}</span>{" "}
                    <span className="text-amber-700">~{night.changed}</span>{" "}
                    <span className="text-red-700">−{night.removed ?? "?"}</span>
                    <span className="ml-2 text-muted">→</span>
                  </span>
                </Link>
              </section>
            ))}
          </div>
        )}
      </>
    );
  } catch (e) {
    return <ErrorState error={e} />;
  }
}

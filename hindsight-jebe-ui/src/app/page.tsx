import Link from "next/link";
import { BankNotFound, Empty, ErrorState, fmtDate, fmtDateTime, PageHeader } from "@/components/ui";
import { dailyCounts, isoDate } from "@/lib/day";
import { loadNight, parseCommon, selectBanks, withScope } from "@/lib/data";
import { api } from "@/lib/hindsight";
import { nightCounts } from "@/lib/night";
import { matchesScope } from "@/lib/scope";
import { href } from "@/lib/url";

const HEAT_WEEKS = 26;
const HEAT_DAYS = HEAT_WEEKS * 7;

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
    const today = isoDate(new Date());
    let unlabeled = 0;
    const cards = await Promise.all(
      banks
        .filter((b) => selected.includes(b.bank_id))
        .map(async (b) => {
          // One list per bank feeds counts, the heatmap and the unlabeled banner, all under the scope filter.
          const [all, night] = await Promise.all([
            withScope(b.bank_id, await api.listMemories(b.bank_id, { limit: 5000 }), "all"),
            loadNight(b.bank_id, p.scope),
          ]);
          const items = all.filter((m) => matchesScope(m.scope, p.scope));
          unlabeled += all.filter((m) => m.scope === "none" && m.fact_type !== "observation").length;
          const counts: Record<string, number> = {};
          for (const m of items) counts[m.fact_type ?? ""] = (counts[m.fact_type ?? ""] ?? 0) + 1;
          const heat = dailyCounts(items.filter((m) => m.fact_type !== "observation").map((m) => m.mentioned_at ?? m.date), today, HEAT_DAYS);
          return { bank: b, counts, heat, night: nightCounts(night.diff) };
        })
    );
    return (
      <>
        <PageHeader title="Обзор" sub={`${cards.length} ${cards.length === 1 ? "банк" : "банка"} памяти`} />
        {unlabeled > 0 && p.scope !== "none" && (
          <Link
            href={href("/memories", p.sp, { scope: "none" }, ["bank"])}
            className="mb-5 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-inset ring-amber-200 transition-colors hover:bg-amber-100"
          >
            <span>
              <span className="font-semibold tabular-nums">{unlabeled}</span> без метки «личное / рабочее»
            </span>
            <span className="font-medium">Разметить →</span>
          </Link>
        )}
        {cards.length === 0 ? (
          <Empty text="Банков пока нет" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {cards.map(({ bank, counts, heat, night }) => (
              <section key={bank.bank_id} className="min-w-0 rounded-2xl border border-line bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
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
                <Heatmap days={heat} />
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

/** GitHub-style contribution grid: one cell per day, columns are weeks, darker = more memories written. */
function Heatmap({ days }: { days: { date: string; count: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const shade = (n: number) =>
    n === 0 ? "bg-stone-100" : n / max < 0.34 ? "bg-teal-200" : n / max < 0.67 ? "bg-teal-400" : "bg-teal-700";
  const total = days.reduce((s, d) => s + d.count, 0);
  const lead = (new Date(`${days[0].date}T12:00:00`).getDay() + 6) % 7; // rows are Mon..Sun
  return (
    <figure className="mt-4">
      {/* Narrow cards clip the oldest weeks, never the latest. */}
      <div className="flex justify-end overflow-hidden">
      <div className="grid auto-cols-max grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`${total} записей за ${HEAT_WEEKS} недель`}>
        {Array.from({ length: lead }, (_, i) => (
          <span key={`pad${i}`} className="size-[11px]" />
        ))}
        {days.map((d) => (
          <span key={d.date} title={`${fmtDate(d.date + "T12:00:00")}: ${d.count}`} className={`size-[11px] rounded-[2px] ${shade(d.count)}`} />
        ))}
      </div>
      </div>
      <figcaption className="mt-1.5 font-mono text-[10px] uppercase tracking-wider text-muted">{HEAT_WEEKS} недель · {total} записей</figcaption>
    </figure>
  );
}

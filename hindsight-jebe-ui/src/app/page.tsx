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
        <PageHeader index="01" title="Обзор" sub={`${cards.length} ${cards.length === 1 ? "банк" : "банка"} памяти · всё, что помнит Hermes, в одном месте`} />
        {cards.length > 0 && (
          <div className="hairgrid mb-8 grid-cols-2 md:grid-cols-4">
            {TYPES.map(([t, label]) => (
              <Stat key={t} label={label} value={cards.reduce((n, c) => n + (c.counts[t] ?? 0), 0)} />
            ))}
            <Link href={href("/night", p.sp, {}, ["scope", "bank"])} className="group bg-inverse p-5 text-white">
              <div className="label !text-white/60">[ за ночь ]</div>
              <div className="mt-6 flex items-baseline gap-3 font-mono text-[22px] tabular-nums">
                <span>+{cards.reduce((n, c) => n + c.night.added, 0)}</span>
                <span className="text-white/70">~{cards.reduce((n, c) => n + c.night.changed, 0)}</span>
                <span className="ml-auto text-sm text-white/60 transition-transform group-hover:translate-x-0.5">→</span>
              </div>
            </Link>
          </div>
        )}
        {unlabeled > 0 && p.scope !== "none" && (
          <Link
            href={href("/memories", p.sp, { scope: "none" }, ["bank"])}
            className="mb-8 flex items-center justify-between gap-4 border border-accent/30 border-l-[3px] border-l-accent bg-accent-soft px-5 py-4 transition-colors hover:bg-[#e8e3ff]"
          >
            <span className="flex flex-wrap items-baseline gap-x-3">
              <span className="label !text-accent">[ разметка ]</span>
              <span className="text-[15px] text-ink">
                <span className="font-medium tabular-nums">{unlabeled}</span> без метки «личное / рабочее»
              </span>
            </span>
            <span className="text-[13px] font-medium text-accent">Разметить →</span>
          </Link>
        )}
        {cards.length === 0 ? (
          <Empty text="Банков пока нет" />
        ) : (
          <div className="hairgrid md:grid-cols-2">
            {cards.map(({ bank, counts, heat, night }) => (
              <section key={bank.bank_id} className="flex min-w-0 flex-col bg-surface">
                <div className="flex items-start justify-between gap-3 p-6">
                  <div className="min-w-0">
                    <div className="label">[ банк ]</div>
                    <Link href={href("/memories", p.sp, { bank: bank.bank_id }, ["scope"])} className="mt-2 block truncate text-[22px] font-medium tracking-[-0.02em] hover:text-accent">
                      {bank.bank_id}
                    </Link>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="label">последняя запись</div>
                    <div className="mt-2 font-mono text-[12px] text-ink-2">{fmtDateTime(bank.last_document_at)}</div>
                  </div>
                </div>
                <dl className="grid grid-cols-3 divide-x divide-line border-y border-line">
                  {TYPES.map(([t, label]) => (
                    <Link key={t} href={href("/memories", p.sp, { bank: bank.bank_id, type: t }, ["scope"])} className="px-6 py-4 transition-colors hover:bg-canvas">
                      <dt className="label">{label}</dt>
                      <dd className="mt-2 text-[28px] font-medium leading-none tracking-[-0.02em] tabular-nums">{counts[t] ?? 0}</dd>
                    </Link>
                  ))}
                </dl>
                <div className="flex-1 p-6">
                  <Heatmap days={heat} />
                </div>
                <Link
                  href={href("/night", p.sp, { bank: bank.bank_id }, ["scope"])}
                  className="flex items-center justify-between border-t border-line px-6 py-4 transition-colors hover:bg-canvas"
                >
                  <span className="label">[ за ночь ]</span>
                  <span className="flex items-center gap-3 font-mono text-[13px] tabular-nums">
                    <span className="text-emerald-700">+{night.added}</span>
                    <span className="text-amber-700">~{night.changed}</span>
                    <span className="text-muted" title="API не отдаёт удалённые">−?</span>
                    <span className="text-muted">→</span>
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
    n === 0 ? "bg-[#ececf2]" : n / max < 0.34 ? "bg-[#c9bfff]" : n / max < 0.67 ? "bg-[#9a85ff]" : "bg-accent";
  const total = days.reduce((s, d) => s + d.count, 0);
  const lead = (new Date(`${days[0].date}T12:00:00`).getDay() + 6) % 7; // rows are Mon..Sun
  return (
    <figure>
      {/* Narrow cards clip the oldest weeks, never the latest. */}
      <div className="flex justify-end overflow-hidden">
      <div className="grid auto-cols-max grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`${total} записей за ${HEAT_WEEKS} недель`}>
        {Array.from({ length: lead }, (_, i) => (
          <span key={`pad${i}`} className="size-[11px]" />
        ))}
        {days.map((d) => (
          <span key={d.date} title={`${fmtDate(d.date + "T12:00:00")}: ${d.count}`} className={`size-[11px] ${shade(d.count)}`} />
        ))}
      </div>
      </div>
      <figcaption className="label mt-3">[ {HEAT_WEEKS} недель · {total} записей ]</figcaption>
    </figure>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-surface p-5">
      <div className="label">[ {label} ]</div>
      <div className="mt-6 text-[36px] font-medium leading-none tracking-[-0.03em] tabular-nums">{value}</div>
    </div>
  );
}

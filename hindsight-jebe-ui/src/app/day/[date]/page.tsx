import Link from "next/link";
import { notFound } from "next/navigation";
import { ScopeButton, ScopeStatic } from "@/components/client";
import { BankNotFound, Empty, ErrorState, fmtTime, PageHeader, Tag, TypeBadge } from "@/components/ui";
import { parseCommon, selectBanks, withScope, type SP } from "@/lib/data";
import { dayWindow, factTime, groupByHour, hourCounts, isoDate, shiftDate, sourceOf, type DayItem } from "@/lib/day";
import { api } from "@/lib/hindsight";
import { matchesScope, resolveScope } from "@/lib/scope";
import { href } from "@/lib/url";

const SOURCE_DOT = { Hermes: "bg-accent", pendant: "bg-orange-500", "прочее": "bg-stone-400" };

async function loadBank(bankId: string, date: string, p: ReturnType<typeof parseCommon>): Promise<DayItem[]> {
  const { start, end } = dayWindow(date);
  const win = { start_date: start.toISOString(), end_date: end.toISOString(), q: p.q };
  const [byOccurred, byMentioned, docs] = await Promise.all([
    api.listMemories(bankId, { ...win, time_field: "occurred_start" }),
    api.listMemories(bankId, { ...win, time_field: "mentioned_at" }),
    api.listDocuments(bankId, { ...win, time_field: "created_at" }),
  ]);
  // A fact with occurred_start sits at that time, even if it was mentioned today.
  // Observations are syntheses with no moment of their own; they live on «Ночь».
  const facts = await withScope(
    bankId,
    [...byOccurred, ...byMentioned.filter((m) => !m.occurred_start)].filter((m) => m.fact_type !== "observation"),
    p.scope
  );
  return [
    ...facts.map<DayItem>((m) => ({
      kind: "fact",
      id: m.id,
      bankId,
      at: factTime(m)!,
      text: m.text ?? "",
      source: sourceOf(m.tags, m.metadata),
      scope: m.scope,
      factType: m.fact_type,
    })),
    ...docs
      .map<DayItem>((d) => ({
        kind: "document",
        id: d.id,
        bankId,
        at: d.created_at!,
        text: `Запись документа · фактов: ${d.memory_unit_count ?? 0}`,
        source: sourceOf(d.tags, d.document_metadata),
        scope: resolveScope(bankId, d.tags),
      }))
      .filter((d) => d.at && matchesScope(d.scope, p.scope)),
  ];
}

export default async function Day({ params, searchParams }: { params: Promise<{ date: string }>; searchParams: Promise<SP> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(dayWindow(date).start.getTime())) notFound();
  const p = parseCommon(await searchParams);
  const today = isoDate(new Date());
  const nav = (d: string) => href(`/day/${d}`, p.sp);
  const title = dayWindow(date).start.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
  let content: React.ReactNode;
  try {
    const { selected, missing } = await selectBanks(p.bank);
    if (missing) return <BankNotFound bank={p.bank!} />;
    const groups = groupByHour((await Promise.all(selected.map((b) => loadBank(b, date, p)))).flat(), date);
    content =
      groups.length === 0 ? (
        <Empty />
      ) : (
        <>
        <HourStrip counts={hourCounts(groups)} />
        <ol className="hairgrid">
          {groups.map((g) => (
            <li key={g.hour} id={`h${g.hour}`} className="grid scroll-mt-20 grid-cols-[64px_minmax(0,1fr)] bg-surface md:grid-cols-[112px_minmax(0,1fr)]">
              <h2 className="border-r border-line p-4 font-mono text-[15px] tabular-nums text-ink md:p-5 md:text-[18px]">
                {String(g.hour).padStart(2, "0")}
                <span className="text-muted">:00</span>
              </h2>
              <ul className="divide-y divide-line">
                {g.items.map((i) => (
                  <li key={`${i.kind}:${i.bankId}:${i.id}`} className="flex flex-wrap items-start gap-x-4 gap-y-3 px-4 py-4 md:flex-nowrap md:px-5">
                    <span className="w-10 shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-muted">{fmtTime(i.at)}</span>
                    <div className="min-w-0 flex-1 basis-[70%]">
                      {i.kind === "fact" ? (
                        <Link href={href("/memories", p.sp, { m: `${i.bankId}:${i.id}`, type: i.factType ?? undefined }, ["scope", "bank"])} className="text-[15px] leading-relaxed text-ink hover:text-accent">
                          {i.text}
                        </Link>
                      ) : (
                        <p className="text-[15px] text-ink-2">{i.text}</p>
                      )}
                      <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                        <TypeBadge type={i.kind === "document" ? "document" : i.factType} />
                        <Tag dot={SOURCE_DOT[i.source]}>{i.source}</Tag>
                        <span>/ {i.bankId}</span>
                      </p>
                    </div>
                    {i.kind === "fact" ? <ScopeButton bankId={i.bankId} memoryId={i.id} scope={i.scope} /> : <ScopeStatic scope={i.scope} />}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        </>
      );
  } catch (e) {
    content = <ErrorState error={e} />;
  }
  const btn = "flex h-9 items-center border-r border-line px-3.5 text-[13px] last:border-r-0 hover:bg-canvas";
  return (
    <>
      <PageHeader index="03" title="День" sub={<span className="inline-block first-letter:uppercase">{title}</span>}>
        <nav aria-label="Дата" className="flex border border-line bg-surface">
          <Link href={nav(shiftDate(date, -1))} className={btn} aria-label="Предыдущий день">‹</Link>
          <Link href={nav(today)} className={`${btn} ${date === today ? "bg-inverse text-white hover:bg-inverse" : ""}`}>Сегодня</Link>
          <Link href={nav(shiftDate(date, 1))} className={btn} aria-label="Следующий день">›</Link>
        </nav>
      </PageHeader>
      {content}
    </>
  );
}

/** 24 bars, one per hour, height by how much happened; a bar jumps to its hour. Like a sleep-stage or screen-time strip. */
function HourStrip({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts);
  return (
    <nav aria-label="Часы дня" className="mb-8 border border-line bg-surface px-5 pb-3 pt-4">
      <div className="label mb-4">[ 24 часа · {counts.reduce((a, b) => a + b, 0)} событий ]</div>
      <div className="flex h-14 items-end gap-[3px]">
        {counts.map((n, h) =>
          n ? (
            <a key={h} href={`#h${h}`} title={`${String(h).padStart(2, "0")}:00 — ${n}`} className="group flex h-full flex-1 items-end">
              <span className="w-full bg-accent transition-colors group-hover:bg-inverse" style={{ height: `${Math.max(12, (n / max) * 100)}%` }} />
            </a>
          ) : (
            <span key={h} className="flex h-full flex-1 items-end">
              <span className="h-px w-full bg-line" />
            </span>
          )
        )}
      </div>
      <div className="mt-2 flex justify-between border-t border-line pt-2 font-mono text-[10px] text-muted">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
    </nav>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ScopeButton, ScopeStatic } from "@/components/client";
import { BankNotFound, Badge, Empty, ErrorState, fmtTime, PageHeader, TypeBadge } from "@/components/ui";
import { parseCommon, selectBanks, withScope, type SP } from "@/lib/data";
import { dayWindow, factTime, groupByHour, hourCounts, isoDate, shiftDate, sourceOf, type DayItem } from "@/lib/day";
import { api } from "@/lib/hindsight";
import { matchesScope, resolveScope } from "@/lib/scope";
import { href } from "@/lib/url";

const SOURCE_CLS = { Hermes: "bg-teal-50 text-teal-800 ring-teal-200", pendant: "bg-orange-50 text-orange-800 ring-orange-200", "прочее": "bg-stone-100 text-stone-600 ring-stone-200" };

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
        <ol className="relative space-y-6 border-l border-line pl-6">
          {groups.map((g) => (
            <li key={g.hour} id={`h${g.hour}`} className="scroll-mt-20">
              <div className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-canvas bg-stone-400" />
              <h2 className="mb-2 text-sm font-semibold tabular-nums">{String(g.hour).padStart(2, "0")}:00</h2>
              <ul className="space-y-2">
                {g.items.map((i) => (
                  <li key={`${i.kind}:${i.bankId}:${i.id}`} className="flex items-start gap-3 rounded-xl border border-line bg-white px-4 py-3">
                    <span className="w-11 shrink-0 pt-0.5 text-xs tabular-nums text-muted">{fmtTime(i.at)}</span>
                    <div className="min-w-0 flex-1">
                      {i.kind === "fact" ? (
                        <Link href={href("/memories", p.sp, { m: `${i.bankId}:${i.id}`, type: i.factType ?? undefined }, ["scope", "bank"])} className="text-sm leading-relaxed hover:underline">
                          {i.text}
                        </Link>
                      ) : (
                        <p className="text-sm text-stone-600">{i.text}</p>
                      )}
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <TypeBadge type={i.kind === "document" ? "document" : i.factType} />
                        <Badge cls={SOURCE_CLS[i.source]}>{i.source}</Badge>
                        <span>· {i.bankId}</span>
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
  const btn = "rounded-lg px-2.5 py-1 text-sm ring-1 ring-inset ring-line bg-white hover:bg-stone-50";
  return (
    <>
      <PageHeader title="День" sub={<span className="inline-block first-letter:uppercase">{title}</span>}>
        <nav aria-label="Дата" className="flex items-center gap-1.5">
          <Link href={nav(shiftDate(date, -1))} className={btn} aria-label="Предыдущий день">‹</Link>
          <Link href={nav(today)} className={`${btn} ${date === today ? "font-medium" : ""}`}>Сегодня</Link>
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
    <nav aria-label="Часы дня" className="mb-8 rounded-2xl border border-line bg-white px-4 pb-2 pt-4">
      <div className="flex h-14 items-end gap-[3px]">
        {counts.map((n, h) =>
          n ? (
            <a key={h} href={`#h${h}`} title={`${String(h).padStart(2, "0")}:00 — ${n}`} className="group flex h-full flex-1 items-end">
              <span className="w-full rounded-t-[3px] bg-teal-600 transition-colors group-hover:bg-teal-800" style={{ height: `${Math.max(12, (n / max) * 100)}%` }} />
            </a>
          ) : (
            <span key={h} className="flex h-full flex-1 items-end">
              <span className="h-[3px] w-full rounded-full bg-stone-200" />
            </span>
          )
        )}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>24</span>
      </div>
    </nav>
  );
}

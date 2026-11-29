import Link from "next/link";
import { ScopeButton, ScopePicker, StateButton, UrlDrawer } from "@/components/client";
import { BankNotFound, Empty, ErrorState, fmtDate, fmtDateTime, PageHeader, TypeBadge, WordDiff } from "@/components/ui";
import { parseCommon, selectBanks, str, withScope, type ScopedMemory } from "@/lib/data";
import { dayWindow, isoDate } from "@/lib/day";
import { api } from "@/lib/hindsight";
import { SCOPE_LABEL } from "@/lib/scope";
import { href } from "@/lib/url";

const TABS = [
  ["world", "Факты"],
  ["experience", "Опыт"],
  ["observation", "Наблюдения"],
] as const;

type SP = Record<string, string | string[] | undefined>;

const when = (m: ScopedMemory) => m.occurred_start || m.mentioned_at || m.date || null;
const dayKey = (iso: string | null) => (iso ? isoDate(new Date(iso)) : "");

export default async function Memories({ searchParams }: { searchParams: Promise<SP> }) {
  const p = parseCommon(await searchParams);
  const type = TABS.some(([t]) => t === str(p.sp.type)) ? str(p.sp.type)! : "world";
  const tag = str(p.sp.tag);
  const entity = str(p.sp.entity);
  try {
    const { selected, missing } = await selectBanks(p.bank);
    if (missing) return <BankNotFound bank={p.bank!} />;
    const lists = await Promise.all(
      selected.map(async (b) =>
        withScope(
          b,
          await api.listMemories(b, { type, q: p.q, tags: tag ? [tag] : undefined, entity_id: entity }),
          p.scope
        )
      )
    );
    const items = lists.flat().sort((a, b) => Date.parse(when(b) ?? "0") - Date.parse(when(a) ?? "0"));
    const groups = new Map<string, ScopedMemory[]>();
    for (const m of items) groups.set(dayKey(when(m)), [...(groups.get(dayKey(when(m))) ?? []), m]);

    const chips: [string, string][] = [
      ...(p.bank ? ([["bank", `банк: ${p.bank}`]] as [string, string][]) : []),
      ...(p.scope !== "all" ? ([["scope", SCOPE_LABEL[p.scope]]] as [string, string][]) : []),
      ...(tag ? ([["tag", `тег: ${tag}`]] as [string, string][]) : []),
      ...(entity ? ([["entity", `сущность: ${str(p.sp.entity_name) ?? entity}`]] as [string, string][]) : []),
      ...(p.q ? ([["q", `«${p.q}»`]] as [string, string][]) : []),
    ];

    return (
      <>
        <PageHeader index="02" title="Память" sub={`${items.length} записей · факты, опыт и наблюдения по всем банкам`} />
        <div role="tablist" className="mb-6 flex border-b border-line">
          {TABS.map(([t, label]) => (
            <Link
              key={t}
              role="tab"
              aria-selected={t === type}
              href={href("/memories", p.sp, { type: t, m: null })}
              className={`-mb-px border-b-2 px-4 py-2.5 text-[14px] transition-colors ${
                t === type ? "border-accent text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
        {chips.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-2">
            <span className="label mr-1">[ фильтры ]</span>
            {chips.map(([k, label]) => (
              <Link
                key={k}
                href={href("/memories", p.sp, { [k]: null, ...(k === "entity" ? { entity_name: null } : {}), m: null })}
                className="inline-flex h-7 items-center gap-2 border border-ink bg-inverse px-2.5 font-mono text-[11px] text-white hover:bg-black"
                aria-label={`Убрать фильтр ${label}`}
              >
                {label} <span aria-hidden className="text-white/60">✕</span>
              </Link>
            ))}
          </div>
        )}
        {items.length === 0 ? (
          <Empty text="Здесь ничего нет — попробуйте другой тип или снимите фильтры" />
        ) : (
          <div className="space-y-8">
            {[...groups].map(([day, rows]) => (
              <section key={day}>
                <h2 className="label mb-3">[ {day ? fmtDate(dayWindow(day).start.toISOString()) : "без даты"} · {rows.length} ]</h2>
                <ul className="hairgrid">
                  {rows.map((m) => (
                    <li key={`${m.bankId}:${m.id}`} className={`relative flex flex-wrap items-start gap-x-4 gap-y-3 bg-surface px-5 py-4 md:flex-nowrap transition-colors hover:bg-canvas ${m.state === "invalidated" ? "opacity-50" : ""}`}>
                      <Link
                        href={href("/memories", p.sp, { m: `${m.bankId}:${m.id}` })}
                        scroll={false}
                        className="min-w-0 flex-1 basis-[70%] after:absolute after:inset-0"
                      >
                        <p className={`text-[15px] leading-relaxed text-ink ${m.state === "invalidated" ? "line-through" : ""}`}>{m.text}</p>
                        <p className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted">
                          <TypeBadge type={m.fact_type} />
                          <span>{fmtDateTime(when(m))}</span>
                          <span>/ {m.bankId}</span>
                        </p>
                      </Link>
                      <div className="relative z-[1] pt-0.5">
                        <ScopeButton bankId={m.bankId} memoryId={m.id} scope={m.scope} />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        <Detail sp={p.sp} />
      </>
    );
  } catch (e) {
    return <ErrorState error={e} />;
  }
}

async function Detail({ sp }: { sp: SP }) {
  const m = str(sp.m);
  if (!m) return null;
  const i = m.indexOf(":");
  if (i < 1) return null;
  const bankId = m.slice(0, i);
  const id = m.slice(i + 1);
  let body: React.ReactNode;
  try {
    const memory = await api.getMemory(bankId, id);
    const [scoped] = await withScope(bankId, [memory], "all");
    const type = memory.type ?? memory.fact_type;
    const [history, entities] = await Promise.all([
      type === "observation" ? api.history(bankId, id) : Promise.resolve([]),
      api.listEntities(bankId),
    ]);
    const names = Array.isArray(memory.entities) ? memory.entities : (memory.entities ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    const entityId = (name: string) => entities.find((e) => e.canonical_name === name)?.id;
    const doc = memory.document_id ? await api.getDocument(bankId, memory.document_id).catch(() => undefined) : undefined;
    body = (
      <div className="space-y-6 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <TypeBadge type={type} />
          <span className="font-mono text-[11px] text-muted">{bankId}</span>
          {memory.state === "invalidated" && <span className="font-mono text-[11px] uppercase text-red-700">invalidated</span>}
        </div>
        <p className="text-[22px] font-medium leading-snug tracking-[-0.02em] text-ink">{memory.text}</p>
        {memory.context && <Field label="Контекст">{memory.context}</Field>}
        <Field label="Метка">
          <ScopePicker bankId={bankId} memoryId={id} scope={scoped.scope} />
        </Field>
        <dl className="hairgrid grid-cols-3 text-xs">
          <Time label="occurred_start" v={memory.occurred_start} />
          <Time label="occurred_end" v={memory.occurred_end} />
          <Time label="mentioned_at" v={memory.mentioned_at} />
        </dl>
        {names.length > 0 && (
          <Field label="Сущности">
            <div className="flex flex-wrap gap-1.5">
              {names.map((n) => {
                const eid = entityId(n);
                return eid ? (
                  <Link key={n} href={href("/memories", sp, { entity: eid, entity_name: n, bank: bankId, m: null })} className="border border-line px-2 py-0.5 font-mono text-[11px] hover:border-ink">
                    {n}
                  </Link>
                ) : (
                  <span key={n} className="border border-line px-2 py-0.5 font-mono text-[11px]">{n}</span>
                );
              })}
            </div>
          </Field>
        )}
        {(memory.tags?.length ?? 0) > 0 && (
          <Field label="Теги">
            <div className="flex flex-wrap gap-1.5">
              {memory.tags!.map((t) => (
                <Link key={t} href={href("/memories", sp, { tag: t, m: null })} className="border border-line px-2 py-0.5 font-mono text-[11px] hover:border-ink">
                  {t}
                </Link>
              ))}
            </div>
          </Field>
        )}
        {memory.document_id && (
          <Field label="Исходный документ">
            <p className="font-mono text-xs text-muted">{memory.document_id}</p>
            {doc && <p className="mt-1 text-xs text-muted">создан {fmtDateTime(doc.created_at)}</p>}
          </Field>
        )}
        {type === "observation" && (
          <Field label="История изменений">
            {history.length === 0 ? (
              <p className="text-xs text-muted">Без изменений с момента создания</p>
            ) : (
              <ol className="space-y-3">
                {history.map((h, idx) => {
                  const after = idx === 0 ? memory.text ?? "" : history[idx - 1].previous_text;
                  return (
                    <li key={h.changed_at + idx} className="border border-line p-3">
                      <p className="mb-1.5 font-mono text-[11px] text-muted">{fmtDateTime(h.changed_at)}</p>
                      <p className="leading-relaxed">
                        <WordDiff before={h.previous_text} after={after} />
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </Field>
        )}
        <div className="border-t border-line pt-4">
          {type === "observation" ? (
            <p className="text-xs text-muted">Наблюдения не курируются напрямую: они пересобираются из исходных фактов.</p>
          ) : (
            <StateButton bankId={bankId} memoryId={id} state={memory.state} />
          )}
        </div>
      </div>
    );
  } catch (e) {
    body = <ErrorState error={e} />;
  }
  return <UrlDrawer param="m" title="Память">{body}</UrlDrawer>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-2">[ {label} ]</div>
      {children}
    </div>
  );
}

function Time({ label, v }: { label: string; v?: string | null }) {
  return (
    <div className="bg-surface p-3">
      <dt className="font-mono text-[10px] text-muted">{label}</dt>
      <dd className="mt-1 font-mono text-[12px] text-ink">{fmtDateTime(v)}</dd>
    </div>
  );
}


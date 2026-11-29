import { diffWords } from "@/lib/diff";
import { ApiError } from "@/lib/hindsight";
import { RetryButton } from "./client";

const TYPE_STYLE: Record<string, { label: string; cls: string }> = {
  world: { label: "Факт", cls: "bg-sky-50 text-sky-800 ring-sky-200" },
  experience: { label: "Опыт", cls: "bg-violet-50 text-violet-800 ring-violet-200" },
  observation: { label: "Наблюдение", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  document: { label: "Запись", cls: "bg-stone-100 text-stone-700 ring-stone-200" },
};

export function Badge({ children, cls }: { children: React.ReactNode; cls: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${cls}`}>
      {children}
    </span>
  );
}

export function TypeBadge({ type }: { type?: string | null }) {
  const t = TYPE_STYLE[type ?? ""] ?? { label: type ?? "—", cls: "bg-stone-100 text-stone-700 ring-stone-200" };
  return <Badge cls={t.cls}>{t.label}</Badge>;
}

export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-serif text-[28px] leading-tight tracking-tight">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ text = "В этом банке за день ничего нет" }: { text?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-14 text-center text-sm text-muted">{text}</div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const message = error instanceof ApiError ? error.message : "Не удалось загрузить данные";
  if (!(error instanceof ApiError)) console.error(error);
  return (
    <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-6 py-10 text-center">
      <p className="text-sm font-medium text-red-900">Ошибка API</p>
      <p className="mt-1 text-sm text-red-800">{message}</p>
      <RetryButton />
    </div>
  );
}

export function BankNotFound({ bank }: { bank: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white px-6 py-14 text-center">
      <p className="text-sm font-medium">Банка «{bank}» нет</p>
      <p className="mt-1 text-sm text-muted">Выберите банк слева или «Все банки».</p>
    </div>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Загрузка" className="space-y-3">
      <div className="h-7 w-48 animate-pulse rounded-lg bg-stone-200/70" />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-stone-200/50" />
      ))}
    </div>
  );
}

export const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const fmtDateTime = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";

export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

/** Inline word diff; `side` limits it to one half for a before/after split view. */
export function WordDiff({ before, after, side }: { before: string; after: string; side?: "before" | "after" }) {
  return (
    <>
      {diffWords(before, after).map((d, k) =>
        d.type === "same" ? (
          <span key={k}>{d.text}</span>
        ) : d.type === "removed" ? (
          side === "after" ? null : (
            <del key={k} className="rounded-sm bg-red-100 text-red-900 decoration-red-400">
              {d.text}
            </del>
          )
        ) : side === "before" ? null : (
          <ins key={k} className="rounded-sm bg-emerald-100 text-emerald-900 no-underline">
            {d.text}
          </ins>
        )
      )}
    </>
  );
}

import { diffWords } from "@/lib/diff";
import { ApiError } from "@/lib/hindsight";
import { RetryButton } from "./client";

const TYPE_STYLE: Record<string, { label: string; dot: string }> = {
  world: { label: "Факт", dot: "bg-sky-500" },
  experience: { label: "Опыт", dot: "bg-amber-500" },
  observation: { label: "Наблюдение", dot: "bg-accent" },
  document: { label: "Запись", dot: "bg-stone-400" },
};

/** Square outlined tag with a colored dot, as on mem0.ai ("• BYOK"). */
export function Tag({ children, dot, className = "" }: { children: React.ReactNode; dot?: string; className?: string }) {
  return (
    <span
      className={`inline-flex h-5 shrink-0 items-center gap-1.5 border border-line bg-surface px-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-ink-2 ${className}`}
    >
      {dot && <span aria-hidden className={`size-1.5 rounded-full ${dot}`} />}
      {children}
    </span>
  );
}

export function TypeBadge({ type }: { type?: string | null }) {
  const t = TYPE_STYLE[type ?? ""] ?? { label: type ?? "—", dot: "bg-stone-400" };
  return <Tag dot={t.dot}>{t.label}</Tag>;
}

/** `[ TEXT ]` section label. */
export function Label({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`label ${className}`}>[ {children} ]</div>;
}

export function PageHeader({
  index,
  title,
  sub,
  children,
}: {
  index: string;
  title: string;
  sub?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <Label>
          {index} · {title}
        </Label>
        <h1 className="mt-3 text-[40px] font-medium leading-[1.05] tracking-[-0.03em] text-ink">{title}</h1>
        {sub && <p className="mt-2 text-[15px] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Empty({ text = "В этом банке за день ничего нет" }: { text?: string }) {
  return (
    <div className="border border-dashed border-line bg-surface/70 px-6 py-16 text-center">
      <Label>пусто</Label>
      <p className="mt-2 text-sm text-ink-2">{text}</p>
    </div>
  );
}

export function ErrorState({ error }: { error: unknown }) {
  const message = error instanceof ApiError ? error.message : "Не удалось загрузить данные";
  if (!(error instanceof ApiError)) console.error(error);
  return (
    <div role="alert" className="border border-red-200 bg-surface px-6 py-14 text-center">
      <div className="label !text-red-700">[ ошибка api ]</div>
      <p className="mt-2 text-[15px] text-ink">{message}</p>
      <RetryButton />
    </div>
  );
}

export function BankNotFound({ bank }: { bank: string }) {
  return (
    <div className="border border-line bg-surface px-6 py-16 text-center">
      <Label>404 · банк</Label>
      <p className="mt-2 text-[15px] text-ink">Банка «{bank}» нет</p>
      <p className="mt-1 text-sm text-muted">Выберите банк слева или «Все банки».</p>
    </div>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Загрузка">
      <div className="h-3 w-28 animate-pulse bg-line" />
      <div className="mt-4 h-10 w-64 animate-pulse bg-line" />
      <div className="hairgrid mt-8">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="h-16 animate-pulse bg-surface" />
        ))}
      </div>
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
            <del key={k} className="bg-[#fdecea] text-[#a12a1f] decoration-[#e0807a]">
              {d.text}
            </del>
          )
        ) : side === "before" ? null : (
          <ins key={k} className="bg-[#e3f6ea] text-[#0f6b34] no-underline">
            {d.text}
          </ins>
        )
      )}
    </>
  );
}

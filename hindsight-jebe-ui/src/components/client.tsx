"use client";

import * as Dialog from "@radix-ui/react-dialog";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { setMemoryState, setScope } from "@/app/actions";
import { nextScope, SCOPE_LABEL, type Scope } from "@/lib/scope";
import { GLOBAL_PARAMS, href } from "@/lib/url";

export function RetryButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      onClick={() => start(() => router.refresh())}
      disabled={pending}
      className="mt-5 h-8 bg-inverse px-4 text-[13px] font-medium text-white hover:bg-black disabled:opacity-50"
    >
      {pending ? "Повторяю…" : "Повторить"}
    </button>
  );
}

const SCOPE_CLS: Record<Scope, string> = {
  personal: "border border-line bg-surface text-ink-2",
  work: "border border-line bg-surface text-ink-2",
  none: "border border-dashed border-stone-300 bg-surface text-muted",
};

const SCOPE_DOT: Record<Scope, string> = { personal: "bg-rose-500", work: "bg-emerald-500", none: "bg-stone-300" };

/**
 * Unlabeled: an inline "Личное | Рабочее" pick, like an uncategorized transaction in a budgeting app.
 * Labeled: a badge; one click cycles personal → work → none.
 */
export function ScopeButton({ bankId, memoryId, scope }: { bankId: string; memoryId: string; scope: Scope }) {
  const [pending, start] = useTransition();
  const set = (s: Scope) => (e: React.MouseEvent) => {
    e.stopPropagation();
    start(() => setScope(bankId, memoryId, s));
  };
  if (scope === "none")
    return (
      <span role="group" aria-label="Нужна метка" className={`inline-flex h-6 shrink-0 items-stretch border border-dashed border-accent/50 bg-accent-soft font-mono text-[10px] uppercase tracking-[0.06em] text-accent ${pending ? "opacity-50" : ""}`}>
        <button type="button" disabled={pending} onClick={set("personal")} className="px-2 hover:bg-accent hover:text-white">
          Личное
        </button>
        <span aria-hidden className="w-px bg-accent/30" />
        <button type="button" disabled={pending} onClick={set("work")} className="px-2 hover:bg-accent hover:text-white">
          Рабочее
        </button>
      </span>
    );
  const next = nextScope(scope);
  return (
    <button
      type="button"
      title={`Сменить на «${SCOPE_LABEL[next]}»`}
      aria-label={`Метка: ${SCOPE_LABEL[scope]}. Сменить на «${SCOPE_LABEL[next]}»`}
      disabled={pending}
      onClick={set(next)}
      className={`inline-flex h-6 shrink-0 items-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-[0.06em] transition-colors hover:border-ink disabled:opacity-50 ${SCOPE_CLS[scope]}`}
    >
      <span aria-hidden className={`size-1.5 rounded-full ${SCOPE_DOT[scope]}`} />
      {SCOPE_LABEL[scope]}
    </button>
  );
}

export function ScopeStatic({ scope }: { scope: Scope }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-[0.06em] ${SCOPE_CLS[scope]}`}>
      <span aria-hidden className={`size-1.5 rounded-full ${SCOPE_DOT[scope]}`} />
      {SCOPE_LABEL[scope]}
    </span>
  );
}

export function ScopePicker({ bankId, memoryId, scope }: { bankId: string; memoryId: string; scope: Scope }) {
  const [pending, start] = useTransition();
  return (
    <div role="radiogroup" aria-label="Метка" className="inline-flex border border-line bg-surface">
      {(["personal", "work", "none"] as Scope[]).map((s) => (
        <button
          key={s}
          role="radio"
          aria-checked={s === scope}
          disabled={pending}
          onClick={() => start(() => setScope(bankId, memoryId, s))}
          className={`h-8 border-r border-line px-3 text-[13px] transition-colors last:border-r-0 ${
            s === scope ? "bg-inverse text-white" : "text-ink-2 hover:bg-canvas"
          }`}
        >
          {SCOPE_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

export function StateButton({ bankId, memoryId, state }: { bankId: string; memoryId: string; state?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const invalid = state === "invalidated";
  return (
    <div className="flex items-center gap-3">
      <button
        disabled={pending}
        onClick={() => start(async () => setError(await setMemoryState(bankId, memoryId, invalid ? "valid" : "invalidated")))}
        className={`h-8 border px-4 text-[13px] disabled:opacity-50 ${
          invalid ? "border-ink bg-inverse text-white hover:bg-black" : "border-red-300 bg-surface text-red-700 hover:bg-red-50"
        }`}
      >
        {pending ? "…" : invalid ? "Вернуть (revert)" : "Invalidate"}
      </button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </div>
  );
}

/** Right-side drawer whose open state lives in the URL param `param`. */
export function UrlDrawer({ param, title, children }: { param: string; title: string; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <Dialog.Root
      open={sp.has(param)}
      onOpenChange={(open) => !open && router.push(href(pathname, sp, { [param]: null }), { scroll: false })}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-inverse/25" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col overflow-y-auto border-l border-line bg-surface focus:outline-none">
          <div className="sticky top-0 flex h-14 items-center justify-between border-b border-line bg-surface px-6">
            <Dialog.Title className="label">[ {title} ]</Dialog.Title>
            <Dialog.Close className="grid size-8 place-items-center border border-line text-sm text-ink-2 hover:border-ink" aria-label="Закрыть">
              ✕
            </Dialog.Close>
          </div>
          <div className="px-6 py-6">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const SECTIONS = [
  { path: "/", label: "Обзор" },
  { path: "/memories", label: "Память" },
  { path: "/day", label: "День" },
  { path: "/night", label: "Ночь" },
];

export function Sidebar({ banks }: { banks: { bank_id: string; fact_count?: number }[] | null }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const bank = sp.get("bank");
  const section = SECTIONS.find((s) => (s.path === "/" ? pathname === "/" : pathname.startsWith(s.path)))?.path ?? "/";
  const total = banks?.reduce((n, b) => n + (b.fact_count ?? 0), 0) ?? 0;
  const bankHref = (b: string | null) => href(pathname, sp, { bank: b });
  const row = "flex h-9 items-center justify-between px-3 text-[14px] transition-colors";
  const on = "bg-inverse text-white";
  const off = "text-ink-2 hover:bg-canvas";
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-surface md:flex">
      <div className="flex h-[57px] items-center gap-2 border-b border-line px-5">
        <span aria-hidden className="grid size-5 place-items-center bg-inverse font-mono text-[11px] text-white">h</span>
        <span className="text-[15px] font-medium tracking-[-0.02em]">hindsight</span>
        <span className="label ml-auto">память</span>
      </div>
      <nav aria-label="Разделы" className="flex flex-col border-b border-line py-3">
        {SECTIONS.map((s, i) => (
          <Link
            key={s.path}
            href={href(s.path, sp, {}, GLOBAL_PARAMS)}
            aria-current={s.path === section ? "page" : undefined}
            className={`${row} mx-3 ${s.path === section ? on : off}`}
          >
            <span>{s.label}</span>
            <span className={`font-mono text-[10px] ${s.path === section ? "text-white/60" : "text-muted"}`}>0{i + 1}</span>
          </Link>
        ))}
      </nav>
      <div className="py-4">
        <div className="label mb-2 px-6">[ банки ]</div>
        <div className="flex flex-col">
          <Link href={bankHref(null)} className={`${row} mx-3 ${!bank ? on : off}`}>
            <span>Все банки</span>
            <span className={`font-mono text-[11px] ${!bank ? "text-white/70" : "text-muted"}`}>{banks ? total : "—"}</span>
          </Link>
          {banks?.map((b) => (
            <Link key={b.bank_id} href={bankHref(b.bank_id)} className={`${row} mx-3 ${bank === b.bank_id ? on : off}`}>
              <span className="truncate">{b.bank_id}</span>
              <span className={`font-mono text-[11px] ${bank === b.bank_id ? "text-white/70" : "text-muted"}`}>{b.fact_count ?? 0}</span>
            </Link>
          ))}
          {!banks && <p className="px-6 py-1.5 text-xs text-red-700">API недоступен</p>}
        </div>
      </div>
    </aside>
  );
}

export function TopBar({ banks }: { banks: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const scope = sp.get("scope") ?? "all";
  const bank = sp.get("bank") ?? "";
  return (
    <header className="sticky top-0 z-10 flex min-h-[57px] flex-wrap items-center gap-3 border-b border-line bg-surface/90 px-5 py-2.5 backdrop-blur md:px-6">
      <nav aria-label="Разделы" className="flex w-full gap-1 md:hidden">
        {SECTIONS.map((s) => (
          <Link key={s.path} href={href(s.path, sp, {}, GLOBAL_PARAMS)} className="px-2.5 py-1 text-sm text-ink-2 hover:bg-canvas">
            {s.label}
          </Link>
        ))}
      </nav>
      <form
        className="min-w-56 flex-1"
        onSubmit={(e) => {
          e.preventDefault();
          const q = new FormData(e.currentTarget).get("q")?.toString().trim();
          router.push(href(pathname, sp, { q }));
        }}
      >
        <input
          key={sp.get("q") ?? ""}
          name="q"
          type="search"
          defaultValue={sp.get("q") ?? ""}
          placeholder="Поиск по памяти"
          aria-label="Поиск"
          className="h-9 w-full max-w-md border border-line bg-surface px-3 text-sm outline-none placeholder:text-muted focus:border-ink"
        />
      </form>
      <div role="radiogroup" aria-label="Личное или рабочее" className="inline-flex h-9 border border-line bg-surface">
        {[
          ["all", "Все"],
          ["personal", "Личное"],
          ["work", "Рабочее"],
        ].map(([v, label]) => (
          <Link
            key={v}
            role="radio"
            aria-checked={scope === v}
            href={href(pathname, sp, { scope: v === "all" ? null : v })}
            className={`flex items-center border-r border-line px-3.5 text-[13px] transition-colors last:border-r-0 ${
              scope === v ? "bg-inverse text-white" : "text-ink-2 hover:bg-canvas"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>
      <select
        aria-label="Банк"
        value={bank}
        onChange={(e) => router.push(href(pathname, sp, { bank: e.target.value }))}
        className="h-9 border border-line bg-surface px-2.5 text-[13px]"
      >
        <option value="">Все банки</option>
        {bank && !banks.includes(bank) && <option value={bank}>{bank}</option>}
        {banks.map((b) => (
          <option key={b} value={b}>
            {b}
          </option>
        ))}
      </select>
    </header>
  );
}

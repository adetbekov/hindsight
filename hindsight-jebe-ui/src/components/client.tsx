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
      className="mt-4 rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-red-900 ring-1 ring-red-200 hover:bg-red-100 disabled:opacity-50"
    >
      {pending ? "Повторяю…" : "Повторить"}
    </button>
  );
}

const SCOPE_CLS: Record<Scope, string> = {
  personal: "bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-200",
  work: "bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-200",
  none: "bg-white text-stone-500 border border-dashed border-stone-300",
};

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
      <span role="group" aria-label="Нужна метка" className={`inline-flex shrink-0 items-center overflow-hidden rounded-full bg-amber-50 text-[11px] font-medium text-amber-900 ring-1 ring-inset ring-amber-200 ${pending ? "opacity-50" : ""}`}>
        <button type="button" disabled={pending} onClick={set("personal")} className="px-2 py-0.5 hover:bg-rose-100 hover:text-rose-900">
          Личное
        </button>
        <span aria-hidden className="h-3 w-px bg-amber-200" />
        <button type="button" disabled={pending} onClick={set("work")} className="px-2 py-0.5 hover:bg-emerald-100 hover:text-emerald-900">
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
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium transition-opacity hover:opacity-80 disabled:opacity-50 ${SCOPE_CLS[scope]}`}
    >
      {SCOPE_LABEL[scope]}
    </button>
  );
}

export function ScopeStatic({ scope }: { scope: Scope }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${SCOPE_CLS[scope]}`}>
      {SCOPE_LABEL[scope]}
    </span>
  );
}

export function ScopePicker({ bankId, memoryId, scope }: { bankId: string; memoryId: string; scope: Scope }) {
  const [pending, start] = useTransition();
  return (
    <div role="radiogroup" aria-label="Метка" className="inline-flex rounded-lg bg-stone-100 p-0.5">
      {(["personal", "work", "none"] as Scope[]).map((s) => (
        <button
          key={s}
          role="radio"
          aria-checked={s === scope}
          disabled={pending}
          onClick={() => start(() => setScope(bankId, memoryId, s))}
          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
            s === scope ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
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
        className={`rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset disabled:opacity-50 ${
          invalid ? "bg-white text-ink ring-line hover:bg-stone-50" : "bg-white text-red-800 ring-red-200 hover:bg-red-50"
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
        <Dialog.Overlay className="fixed inset-0 z-40 bg-stone-900/20" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[480px] flex-col overflow-y-auto border-l border-line bg-white shadow-2xl focus:outline-none">
          <div className="sticky top-0 flex items-center justify-between border-b border-line bg-white/90 px-6 py-4 backdrop-blur">
            <Dialog.Title className="text-sm font-semibold">{title}</Dialog.Title>
            <Dialog.Close className="rounded-md px-2 py-1 text-sm text-muted hover:bg-stone-100 hover:text-ink" aria-label="Закрыть">
              ✕
            </Dialog.Close>
          </div>
          <div className="px-6 py-5">{children}</div>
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
  const row = "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm transition-colors";
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 border-r border-line bg-white/60 px-3 py-5 md:flex">
      <div className="px-2.5 text-[15px] font-semibold tracking-tight">
        Hindsight <span className="text-muted">· память</span>
      </div>
      <nav aria-label="Разделы" className="flex flex-col gap-0.5">
        {SECTIONS.map((s) => (
          <Link
            key={s.path}
            href={href(s.path, sp, {}, GLOBAL_PARAMS)}
            aria-current={s.path === section ? "page" : undefined}
            className={`${row} ${s.path === section ? "bg-stone-100 font-medium text-ink" : "text-stone-600 hover:bg-stone-50"}`}
          >
            {s.label}
          </Link>
        ))}
      </nav>
      <div>
        <div className="mb-1 px-2.5 text-[11px] font-mono font-medium uppercase tracking-wider text-muted">Банки</div>
        <div className="flex flex-col gap-0.5">
          <Link href={bankHref(null)} className={`${row} ${!bank ? "bg-stone-100 font-medium" : "text-stone-600 hover:bg-stone-50"}`}>
            <span>Все банки</span>
            <span className="text-xs text-muted">{banks ? total : "—"}</span>
          </Link>
          {banks?.map((b) => (
            <Link
              key={b.bank_id}
              href={bankHref(b.bank_id)}
              className={`${row} ${bank === b.bank_id ? "bg-stone-100 font-medium" : "text-stone-600 hover:bg-stone-50"}`}
            >
              <span className="truncate">{b.bank_id}</span>
              <span className="text-xs text-muted">{b.fact_count ?? 0}</span>
            </Link>
          ))}
          {!banks && <p className="px-2.5 py-1.5 text-xs text-red-700">API недоступен</p>}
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
    <header className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-canvas/85 px-6 py-3 backdrop-blur">
      <nav aria-label="Разделы" className="flex w-full gap-1 md:hidden">
        {SECTIONS.map((s) => (
          <Link key={s.path} href={href(s.path, sp, {}, GLOBAL_PARAMS)} className="rounded-md px-2.5 py-1 text-sm text-stone-600 hover:bg-stone-100">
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
          className="w-full max-w-md rounded-lg border border-line bg-white px-3 py-1.5 text-sm outline-none placeholder:text-stone-400 focus:border-stone-400"
        />
      </form>
      <div role="radiogroup" aria-label="Личное или рабочее" className="inline-flex rounded-lg bg-stone-200/60 p-0.5">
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
            className={`rounded-md px-3 py-1 text-sm transition-colors ${
              scope === v ? "bg-white font-medium text-ink shadow-sm" : "text-stone-600 hover:text-ink"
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
        className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-sm"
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

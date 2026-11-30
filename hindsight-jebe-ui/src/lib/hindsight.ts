// Server-only: imported from server components and server actions, never from "use client" files,
// so HINDSIGHT_API_URL and the key stay out of the browser bundle.
import { createClient, createConfig, sdk } from "@vectorize-io/hindsight-client";
import type { HistoryEntry } from "./night";

const apiKey = process.env.HINDSIGHT_API_KEY;
const client = createClient(
  createConfig({
    baseUrl: process.env.HINDSIGHT_API_URL || "http://localhost:8888",
    headers: {
      "User-Agent": "hindsight-jebe-ui",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
  })
);

/** What the browser may see about a failed call: status only, never the API host. */
export class ApiError extends Error {
  constructor(public status: number | null) {
    super(status ? `Hindsight API ответил ${status}` : "Hindsight API недоступен");
  }
}

type Result<T> = { data?: T; error?: unknown; response?: Response };

async function call<T>(p: Promise<Result<T>>): Promise<T> {
  let r: Result<T>;
  try {
    r = await p;
  } catch {
    throw new ApiError(null);
  }
  if (!r.response?.ok || r.error !== undefined) throw new ApiError(r.response?.status ?? null);
  return r.data as T;
}

const bank = (bank_id: string) => ({ client, path: { bank_id } });

export type Memory = {
  id: string;
  text?: string;
  context?: string;
  date?: string;
  fact_type?: string | null;
  document_id?: string | null;
  mentioned_at?: string | null;
  occurred_start?: string | null;
  occurred_end?: string | null;
  entities?: string | string[];
  tags?: string[];
  metadata?: Record<string, unknown>;
  state?: string;
  updated_at?: string | null;
};

export type ListQuery = NonNullable<Parameters<typeof sdk.listMemories>[0]["query"]>;

// shortcut: lists read one page (500; 5000 for overview counts) and history is fetched per item;
// fine for banks of hundreds of memories, add paging when a bank grows past that.
export const api = {
  listBanks: () =>
    call(sdk.listBanks({ client, query: { limit: 500 } })).then((r) =>
      r.banks.sort((a, b) => a.bank_id.localeCompare(b.bank_id))
    ),
  stats: (id: string) => call(sdk.getAgentStats(bank(id))),
  listMemories: (id: string, query: ListQuery) =>
    call(sdk.listMemories({ ...bank(id), query: { limit: 500, ...query } })).then((r) => r.items as Memory[]),
  getMemory: (id: string, memory_id: string) =>
    call(sdk.getMemory({ client, path: { bank_id: id, memory_id } })) as Promise<
      Memory & { type?: string; entities?: string[]; source_memories?: { id: string; text?: string | null }[] }
    >,
  history: (id: string, memory_id: string) =>
    call(sdk.getObservationHistory({ client, path: { bank_id: id, memory_id } })) as Promise<HistoryEntry[]>,
  updateState: (id: string, memory_id: string, state: "valid" | "invalidated") =>
    call(sdk.updateMemory({ client, path: { bank_id: id, memory_id }, body: { state } })),
  listDocuments: (id: string, query: NonNullable<Parameters<typeof sdk.listDocuments>[0]["query"]>) =>
    call(sdk.listDocuments({ ...bank(id), query: { limit: 500, ...query } })).then((r) => r.items),
  getDocument: (id: string, document_id: string) =>
    call(sdk.getDocument({ client, path: { bank_id: id, document_id } })) as Promise<{ id: string; created_at?: string }>,
  listOperations: (id: string) =>
    call(sdk.listOperations({ ...bank(id), query: { type: "consolidation", status: "completed", limit: 20 } })).then(
      (r) => r.operations
    ),
  listEntities: (id: string) =>
    call(sdk.listEntities({ ...bank(id), query: { limit: 500 } })).then((r) => r.items),
};

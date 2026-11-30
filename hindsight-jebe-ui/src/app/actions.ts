"use server";

import { revalidatePath } from "next/cache";
import { api, ApiError } from "@/lib/hindsight";
import { scopeKey, type Scope } from "@/lib/scope";
import { writeScope } from "@/lib/scope-store";

const SCOPES: Scope[] = ["personal", "work", "none"];

export async function setScope(bankId: string, memoryId: string, scope: Scope) {
  if (!SCOPES.includes(scope) || !bankId || !memoryId) throw new Error("bad scope label");
  await writeScope(scopeKey(bankId, memoryId), scope);
  revalidatePath("/", "layout");
}

/** Returns an error message for the button to show, or null on success. */
export async function setMemoryState(bankId: string, memoryId: string, state: "valid" | "invalidated") {
  if (state !== "valid" && state !== "invalidated") return "Неизвестное состояние";
  try {
    await api.updateState(bankId, memoryId, state);
  } catch (e) {
    return e instanceof ApiError ? e.message : "Не удалось сохранить";
  }
  revalidatePath("/", "layout");
  return null;
}

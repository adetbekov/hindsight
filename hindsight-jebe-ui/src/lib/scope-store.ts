import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Scope } from "./scope";

// shortcut: one JSON file, whole-file rewrite per label; fine for one user, move to SQLite if labels reach ~10k.
const file = () => path.join(process.env.DATA_DIR || "./data", "scopes.json");

export async function readScopes(): Promise<Record<string, Scope>> {
  try {
    return JSON.parse(await readFile(file(), "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw e;
  }
}

let queue: Promise<unknown> = Promise.resolve();

/** Serialized read-modify-write with atomic rename, so concurrent clicks never lose a label. */
export function writeScope(key: string, scope: Scope): Promise<void> {
  const run = queue.then(async () => {
    const all = await readScopes();
    all[key] = scope;
    const target = file();
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(`${target}.tmp`, JSON.stringify(all, null, 1));
    await rename(`${target}.tmp`, target);
  });
  queue = run.catch(() => {});
  return run;
}

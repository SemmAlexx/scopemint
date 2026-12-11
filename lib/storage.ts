import { openDB, IDBPDatabase } from "idb";
import { newWorkspace, validateWorkspace, Workspace, Refusal } from "./domain";
let opening: Promise<IDBPDatabase> | null = null;
function db() {
  return (opening ??= openDB("scopemint-v1", 1, {
    upgrade(d) {
      d.createObjectStore("workspace");
    },
    blocking() {
      opening?.then((d) => d.close());
      opening = null;
    },
    terminated() {
      opening = null;
    },
  }));
}
export async function loadWorkspace(): Promise<Workspace> {
  const d = await db();
  const stored = await d.get("workspace", "main");
  return stored ? validateWorkspace(stored) : newWorkspace();
}
export async function commitWorkspace(
  expected: number,
  change: (w: Workspace) => void,
): Promise<Workspace> {
  const d = await db(),
    tx = d.transaction("workspace", "readwrite", { durability: "strict" });
  try {
    const current = await tx.store.get("main");
    const w = current ? validateWorkspace(current) : newWorkspace();
    if (w.rev !== expected)
      throw new Refusal(
        "This workspace changed in another tab. Reload before saving; your current draft is retained.",
      );
    change(w);
    w.rev++;
    validateWorkspace(w);
    await tx.store.put(w, "main");
    await tx.done;
    return w;
  } catch (e) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    throw e;
  }
}
export async function replaceWorkspace(expected: number, incoming: Workspace) {
  const clean = validateWorkspace(incoming);
  return commitWorkspace(expected, (w) => {
    w.nextSequence = clean.nextSequence;
    w.profile = structuredClone(clean.profile);
    w.records = structuredClone(clean.records);
  });
}

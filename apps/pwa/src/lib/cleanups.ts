import { itemTitle, run, type ItemKind } from "./items";
import type { Db } from "./supabase";

/** One operation done by Claude over MCP (event-cleanup); readable by admins only. */
export interface Cleanup {
  id: string;
  kind: "merge" | "approve" | "reject";
  item_type: ItemKind;
  item_id: string;
  rationale: string;
  before: { item: Record<string, unknown>; merged?: Record<string, unknown> };
  created_at: string;
  undone_at: string | null;
}

export async function fetchCleanups(db: Db): Promise<Cleanup[]> {
  return run<Cleanup[]>(
    db
      .from("cleanup_actions")
      .select("id, kind, item_type, item_id, rationale, before, created_at, undone_at")
      .order("created_at", { ascending: false })
      .limit(100),
  );
}

export async function undoCleanup(db: Db, id: string): Promise<void> {
  const { error } = await db.rpc("admin_undo_cleanup", { p_id: id });
  if (error) throw new Error(error.message);
}

/** "Połączono „Bal” z „Bal jesienny”". */
export function cleanupLabel(c: Cleanup): string {
  const title = `„${itemTitle(c.item_type, c.before.item)}”`;
  if (c.kind === "merge") return `Połączono „${itemTitle("event", c.before.merged ?? {})}” z ${title}`;
  return `${c.kind === "approve" ? "Zatwierdzono" : "Odrzucono"} ${title}`;
}

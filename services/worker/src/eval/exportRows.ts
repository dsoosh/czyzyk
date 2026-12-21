import { ITEM_TYPES, type ItemType } from "@czyzyk/shared";
import type pg from "pg";
import { ITEM_DATA_SQL } from "../extraction/batch.js";
import type { ExportRows } from "./sample.js";

const TABLES: Record<ItemType, string> = {
  event: "events",
  bring_item: "bring_items",
  payment: "payments",
  action_required: "action_required",
  closure: "closures",
  fact: "facts",
};

export interface ExportFilter {
  /** Messages sent on or after (inclusive) … */
  since: Date;
  /** … and before (exclusive). */
  until: Date;
  /** Only groups whose name contains this (case-insensitive); default: all tracked groups. */
  group?: string;
  /** Only this group (by id). */
  groupId?: string;
}

/**
 * Reads what the export needs, inside a READ ONLY transaction: a bug here cannot change data.
 * Only processed, active messages with text: their production result is known.
 */
export async function loadExportRows(client: pg.ClientBase, filter: ExportFilter): Promise<ExportRows> {
  await client.query("begin transaction read only");
  try {
    const { rows: groups } = await client.query<{ id: string }>(
      `select id from public.wa_groups
        where tracked and ($1::text is null or coalesce(display_name, wa_name) ilike '%' || $1 || '%')
          and ($2::uuid is null or id = $2)`,
      [filter.group ?? null, filter.groupId ?? null],
    );
    const groupIds = groups.map((g) => g.id);
    // Three days before the period: context for its first messages.
    const { rows: messages } = await client.query(
      `select id, group_id, author, sent_at, text, triage from public.messages
        where group_id = any($1::uuid[]) and status = 'active' and processed_at is not null and btrim(text) <> ''
          and sent_at >= $2::timestamptz - interval '3 days' and sent_at < $3
        order by sent_at, id`,
      [groupIds, filter.since, filter.until],
    );
    const { rows: changes } = await client.query(
      `select item_type, item_id, op, changes, source_message_ids::text[] as source_message_ids, created_at
         from public.item_changes
        where created_at < $1::timestamptz + interval '1 day'
        order by created_at, id`,
      [filter.until],
    );
    const items: ExportRows["items"] = [];
    for (const type of ITEM_TYPES) {
      const { rows: meta } = await client.query<{ id: string; group_id: string | null; created_at: Date; children: string[] }>(
        `select id, group_id, created_at, ${type === "closure" || type === "fact" ? "'{}'::text[]" : "audience"} as children
           from public.${TABLES[type]}
          where (group_id = any($1::uuid[]) or group_id is null) and created_at < $2`,
        [groupIds, filter.until],
      );
      if (meta.length === 0) continue;
      const { rows: data } = await client.query<{ id: string; data: Record<string, unknown> }>(`${ITEM_DATA_SQL[type]} where t.id = any($1::uuid[])`, [
        meta.map((m) => m.id),
      ]);
      const dataById = new Map(data.map((d) => [d.id, d.data]));
      for (const m of meta) items.push({ id: m.id, type, group_id: m.group_id, created_at: m.created_at, data: dataById.get(m.id) ?? {}, children: m.children });
    }
    const { rows: children } = await client.query(
      "select group_id, name, aliases from public.children where group_id = any($1::uuid[]) order by name",
      [groupIds],
    );
    const { rows: roles } = await client.query("select author_key, role from public.contact_roles");
    // Candidates are only messages inside the period; earlier ones serve as context.
    return {
      messages: messages.map((m) => ({ ...m, candidate: m.sent_at >= filter.since })),
      changes,
      items,
      children,
      roles,
    };
  } finally {
    await client.query("rollback");
  }
}

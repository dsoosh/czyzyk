import { normalizeAuthor, type ContactRole, type ItemType } from "@czyzyk/shared";
import { Pseudonymizer } from "./pseudonymize.js";
import { KEY_FIELDS, type EvalCase, type EvalMessage, type ExpectedOperation, type ReferenceOperation } from "./score.js";
import { seededRandom, shuffle } from "./stats.js";

/**
 * Builds evaluation candidates from database rows (pure, so it is tested without a database).
 * Labels come from the item history (item_changes): what the extraction did with each message
 * in production. They are drafts – production may have been wrong – until a person checks them.
 */

export interface MessageRow {
  id: string;
  group_id: string;
  author: string;
  sent_at: Date;
  text: string;
  /** Which triage step skipped the message, or null when it was analysed. */
  triage: string | null;
  /** false: only context (sent before the export period), never sampled. */
  candidate?: boolean;
}

export interface ChangeRow {
  item_type: ItemType;
  item_id: string;
  op: "create" | "update" | "cancel";
  /** create: the data; update: {field: {from, to}}; cancel: null. */
  changes: unknown;
  source_message_ids: string[];
  created_at: Date;
}

export interface ItemRow {
  id: string;
  type: ItemType;
  group_id: string | null;
  created_at: Date;
  /** Current data in the extraction shape (used for items older than the history). */
  data: Record<string, unknown>;
  children: string[];
}

export interface ChildRow {
  group_id: string;
  name: string;
  aliases: string[];
}

export interface RoleRow {
  author_key: string;
  role: ContactRole;
}

export interface ExportRows {
  messages: MessageRow[];
  changes: ChangeRow[];
  items: ItemRow[];
  children: ChildRow[];
  roles: RoleRow[];
}

export interface SampleOptions {
  perStratum: number;
  seed: number;
  /** Earlier messages given as context (default 10, within 3 days). */
  contextSize?: number;
  /** Most existing items per case (default 30). */
  maxItems?: number;
  /** Pseudonymise (default true). */
  pseudonymize?: boolean;
}

export const STRATA = [
  "event",
  "bring_item",
  "payment",
  "action_required",
  "closure",
  "fact",
  "multi",
  "update",
  "cancel",
  "none-triage",
  "none-analyzed",
] as const;
export type Stratum = (typeof STRATA)[number];

/** The changes a message caused, decided by the strongest signal. */
export function stratumOf(message: MessageRow, changes: readonly ChangeRow[]): Stratum {
  if (changes.length === 0) return message.triage ? "none-triage" : "none-analyzed";
  if (changes.some((c) => c.op === "cancel")) return "cancel";
  if (changes.some((c) => c.op === "update")) return "update";
  const types = new Set(changes.map((c) => c.item_type));
  return types.size > 1 ? "multi" : [...types][0]!;
}

const DAY_MS = 86_400_000;
const warsawDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Warsaw" });

/** An item as it was just before `at`: the create data plus earlier updates; null if absent or cancelled. */
export function itemStateAt(item: ItemRow, history: readonly ChangeRow[], at: Date): Record<string, unknown> | null {
  const own = history.filter((c) => c.item_id === item.id).sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
  const created = own.find((c) => c.op === "create");
  if (!created) return item.created_at < at ? { ...item.data } : null;
  if (created.created_at >= at) return null;
  let data = { ...(created.changes as Record<string, unknown>) };
  for (const c of own) {
    if (c.created_at >= at || c === created) continue;
    if (c.op === "cancel") return null;
    if (c.op === "update" && c.changes && typeof c.changes === "object") {
      for (const [k, v] of Object.entries(c.changes as Record<string, { to?: unknown }>)) data = { ...data, [k]: v?.to };
    }
  }
  return data;
}

/** Whether an item still matters on `day` (YYYY-MM-DD), like the worker's item filters. */
function relevantOn(type: ItemType, data: Record<string, unknown>, day: string): boolean {
  const d = (v: unknown) => (typeof v === "string" ? v.slice(0, 10) : null);
  switch (type) {
    case "event":
      return (d(data.end) ?? d(data.start) ?? day) >= day || !!data.repeat;
    case "closure":
      return (d(data.date_to) ?? day) >= day;
    case "fact":
      return true;
    default:
      return d(data.due_date) === null || d(data.due_date)! >= day;
  }
}

const TEXT_FIELDS = ["title", "location", "meeting_point", "description", "question", "reason", "label", "value"];

/** Copy of item data with free text pseudonymised and links to events turned into aliases. */
function cleanData(data: Record<string, unknown>, p: Pseudonymizer | null, aliasOf: (id: string) => string | null): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k === "suggestions") continue;
    if (k === "event") out[k] = typeof v === "string" ? aliasOf(v) : null;
    else if (p && typeof v === "string" && TEXT_FIELDS.includes(k)) out[k] = p.text(v);
    else out[k] = v;
  }
  return out;
}

function keyFields(type: ItemType, data: Record<string, unknown>): Record<string, unknown> | undefined {
  const fields = Object.fromEntries(KEY_FIELDS[type].filter((k) => data[k] !== undefined && data[k] !== null).map((k) => [k, data[k]]));
  return Object.keys(fields).length ? fields : undefined;
}

/** Picks up to `perStratum` messages per stratum, reproducibly for a seed. */
export function sampleMessages(rows: ExportRows, { perStratum, seed }: Pick<SampleOptions, "perStratum" | "seed">): Map<Stratum, MessageRow[]> {
  const byMessage = changesByMessage(rows.changes);
  const strata = new Map<Stratum, MessageRow[]>();
  for (const m of [...rows.messages].filter((m) => m.candidate !== false).sort((a, b) => a.id.localeCompare(b.id))) {
    const s = stratumOf(m, byMessage.get(m.id) ?? []);
    strata.set(s, [...(strata.get(s) ?? []), m]);
  }
  const random = seededRandom(seed);
  const picked = new Map<Stratum, MessageRow[]>();
  const taken = new Set<string>();
  for (const s of STRATA) {
    const out: MessageRow[] = [];
    for (const m of shuffle(strata.get(s) ?? [], random)) {
      if (out.length >= perStratum) break;
      if (taken.has(m.id)) continue;
      // Messages handled in the same call form one case: do not pick them twice.
      for (const id of batchOf(m, byMessage)) taken.add(id);
      out.push(m);
    }
    if (out.length) picked.set(s, out);
  }
  return picked;
}

function changesByMessage(changes: readonly ChangeRow[]): Map<string, ChangeRow[]> {
  const map = new Map<string, ChangeRow[]>();
  for (const c of changes) for (const id of c.source_message_ids) map.set(id, [...(map.get(id) ?? []), c]);
  return map;
}

/** The message and the others named as sources by the same changes (they were analysed together). */
function batchOf(m: MessageRow, byMessage: Map<string, ChangeRow[]>): string[] {
  return [...new Set([m.id, ...(byMessage.get(m.id) ?? []).flatMap((c) => c.source_message_ids)])];
}

export function buildCases(rows: ExportRows, options: SampleOptions): EvalCase[] {
  const p = options.pseudonymize === false ? null : pseudonymizerFor(rows);
  const cases: EvalCase[] = [];
  for (const [stratum, messages] of sampleMessages(rows, options)) {
    messages.forEach((target, n) => cases.push(caseFrom(rows, target, `${stratum}-${n + 1}`, stratum, options, p)));
  }
  return cases;
}

/**
 * The case for one message (an admin's "add to tests" in the chat): same construction as the
 * export, without pseudonymisation – the case stays in the database next to the messages.
 */
export function caseForMessage(rows: ExportRows, messageId: string, options: Pick<SampleOptions, "contextSize" | "maxItems"> = {}): EvalCase | null {
  const target = rows.messages.find((m) => m.id === messageId);
  if (!target) return null;
  const stratum = stratumOf(target, changesByMessage(rows.changes).get(target.id) ?? []);
  return caseFrom(rows, target, stratum, stratum, options, null);
}

/** Every name known before any text is rewritten, so early mentions are replaced too. */
function pseudonymizerFor(rows: ExportRows): Pseudonymizer {
  const p = new Pseudonymizer(rows.roles);
  for (const c of rows.children) for (const n of [c.name, ...c.aliases]) p.name(n);
  for (const m of rows.messages) p.registerAuthor(m.author);
  return p;
}

function caseFrom(
  rows: ExportRows,
  target: MessageRow,
  id: string,
  stratum: Stratum,
  { contextSize = 10, maxItems = 30 }: Pick<SampleOptions, "contextSize" | "maxItems">,
  p: Pseudonymizer | null,
): EvalCase {
  const byMessage = changesByMessage(rows.changes);
  const messagesById = new Map(rows.messages.map((m) => [m.id, m]));
  const author = (a: string) => (p ? p.author(a) : a);
  const text = (t: string) => (p ? p.text(t) : t);
  const childName = (n: string) => (p ? p.name(n) : n);
  const toEval = (m: MessageRow): EvalMessage => ({ author: author(m.author), sent_at: m.sent_at.toISOString(), text: text(m.text) });

  const batch = batchOf(target, byMessage)
    .map((id) => messagesById.get(id))
    .filter((m): m is MessageRow => !!m && m.group_id === target.group_id)
    .sort((a, b) => a.sent_at.getTime() - b.sent_at.getTime())
    .slice(0, 5);
  const first = batch[0]!;
  const context = rows.messages
    .filter((m) => m.group_id === target.group_id && m.sent_at < first.sent_at && first.sent_at.getTime() - m.sent_at.getTime() <= 3 * DAY_MS)
    .sort((a, b) => a.sent_at.getTime() - b.sent_at.getTime())
    .slice(-contextSize);

  const ownChanges = [...new Set(batch.flatMap((m) => byMessage.get(m.id) ?? []))].sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
  const cited = new Set(ownChanges.filter((c) => c.op !== "create").map((c) => c.item_id));
  const day = warsawDay(first.sent_at);
  const existing = rows.items
    .filter((i) => i.group_id === target.group_id || i.group_id === null)
    .map((i) => ({ item: i, data: itemStateAt(i, rows.changes, first.sent_at) }))
    .filter((x): x is { item: ItemRow; data: Record<string, unknown> } => x.data !== null)
    .filter((x) => cited.has(x.item.id) || relevantOn(x.item.type, x.data, day))
    .sort((a, b) => Number(cited.has(b.item.id)) - Number(cited.has(a.item.id)) || b.item.created_at.getTime() - a.item.created_at.getTime())
    .slice(0, maxItems)
    .sort((a, b) => a.item.created_at.getTime() - b.item.created_at.getTime());
  const aliasById = new Map(existing.map((x, i) => [x.item.id, `E${i + 1}`]));
  const aliasOf = (id: string) => aliasById.get(id) ?? null;
  const itemById = new Map(rows.items.map((i) => [i.id, i]));

  const expected: ExpectedOperation[] = [];
  const reference: ReferenceOperation[] = [];
  for (const c of ownChanges) {
    const type = c.item_type;
    const children = (itemById.get(c.item_id)?.children ?? []).map(childName);
    if (c.op === "create") {
      const data = cleanData((c.changes ?? {}) as Record<string, unknown>, p, aliasOf);
      const fields = keyFields(type, data);
      expected.push({ op: "create", type, ...(fields ? { fields } : {}), ...(children.length ? { children } : {}) });
      reference.push({ op: "create", type, data, ...(children.length ? { children } : {}) });
      continue;
    }
    const alias = aliasOf(c.item_id);
    if (!alias) continue; // the item is not in the case (should not happen: cited items are kept)
    if (c.op === "cancel") {
      expected.push({ op: "cancel", type, target: alias });
      reference.push({ op: "cancel", type, target: alias });
    } else {
      const to = Object.fromEntries(Object.entries((c.changes ?? {}) as Record<string, { to?: unknown }>).map(([k, v]) => [k, v?.to]));
      const data = cleanData(to, p, aliasOf);
      const fields = keyFields(type, data);
      expected.push({ op: "update", type, target: alias, ...(fields ? { fields } : {}) });
      reference.push({ op: "update", type, target: alias, data });
    }
  }

  const groupChildren = rows.children.filter((c) => c.group_id === target.group_id);
  const authors = [...new Set([...context, ...batch].map((m) => m.author))];
  const roles = authors.flatMap((a) => {
    const role = rows.roles.find((r) => r.author_key === normalizeAuthor(a))?.role ?? null;
    return role ? [{ author: author(a), role }] : [];
  });

  return {
    id,
    review: "draft",
    stratum,
    note: "Szkic z historii zmian w produkcji: sprawdź oczekiwane operacje, dopisz „contains” dla tekstów, usuń zbędne pola, potem zatwierdź.",
    ...(groupChildren.length ? { children: groupChildren.map((c) => ({ name: childName(c.name), aliases: c.aliases.map(childName), group: null })) } : {}),
    ...(roles.length ? { roles } : {}),
    ...(existing.length
      ? {
          items: existing.map((x) => ({
            type: x.item.type,
            data: cleanData(x.data, p, aliasOf),
            ...(x.item.children.length ? { children: x.item.children.map(childName) } : {}),
          })),
        }
      : {}),
    ...(context.length ? { context: context.map(toEval) } : {}),
    messages: batch.map(toEval),
    expected,
    ...(reference.length ? { reference } : {}),
  };
}

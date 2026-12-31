import type { ActionSuggestion } from "@czyzyk/shared/extraction";
import { fetchChildren, type Child } from "./children";
import { addDays, startOfWarsawDay } from "./dates";
import { withOccurrences } from "./recurrence";
import { lastDay } from "./spans";
import type { Db } from "./supabase";

export type ItemKind = "event" | "bring_item" | "payment" | "action_required" | "closure" | "fact";

export const ITEM_TABLES: Record<ItemKind, string> = {
  event: "events",
  // Views with the caller's family "done" marks (families).
  bring_item: "family_bring_items",
  payment: "family_payments",
  action_required: "family_action_required",
  closure: "closures",
  fact: "facts",
};

interface Provenance {
  id: string;
  group_id: string | null;
  source_message_ids: string[];
  confidence: number | null;
  rationale: string | null;
  status: "active" | "needs_review" | "cancelled";
  /** Children the item is assigned to (events, bring items, payments, actions). */
  child_ids?: string[];
  /** Other groups of a shared item (join): their children are shown too. */
  extra_group_ids?: string[];
}

export interface DropOff {
  place: string;
  from: string | null;
  until: string | null;
}

export interface ScheduleStep {
  time: string;
  end?: string | null;
  label: string;
}

/** "Baza od 8:30 do 8:45", "biblioteka na dworcu do 9:20" (event-plan). */
export function dropOffLabel(d: DropOff): string {
  const hour = (t: string) => t.replace(/^0(\d)/, "$1");
  return [d.place, d.from ? `od ${hour(d.from)}` : null, d.until ? `do ${hour(d.until)}` : null].filter(Boolean).join(" ");
}

/**
 * The plan for the day shown on the event page: the saved schedule, or, when the analysis gave
 * none, one built from the drop-offs, start and end (at least two points, else empty).
 */
export function eventPlanSteps(
  e: Pick<EventItem, "schedule" | "drop_offs" | "starts_at" | "ends_at" | "all_day">,
  timeOf: (instant: string) => string,
): ScheduleStep[] {
  if (e.schedule?.length) return e.schedule;
  const steps: ScheduleStep[] = [];
  for (const d of e.drop_offs ?? []) {
    const time = d.from ?? d.until;
    if (time) steps.push({ time, end: d.from && d.until ? d.until : null, label: `przyprowadzenie: ${d.place}` });
  }
  if (!e.all_day) {
    steps.push({ time: timeOf(e.starts_at), end: null, label: "początek" });
    if (e.ends_at) steps.push({ time: timeOf(e.ends_at), end: null, label: "koniec" });
  }
  return steps.length >= 2 ? steps.sort((a, b) => a.time.localeCompare(b.time)) : [];
}

export interface EventItem extends Provenance {
  title: string;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  location: string | null;
  /** Where children are brought or picked up, when not the kindergarten (event-location). */
  meeting_point?: string | null;
  /** Where and until when a child can be brought (event-plan). */
  drop_offs?: DropOff[];
  /** The plan for the day (event-plan). */
  schedule?: ScheduleStep[];
  /** A routine class during kindergarten hours (English, Spanish): not in the calendar or lists. */
  in_hours?: boolean;
  /** Recurring events (recurring-events): ISO weekdays, 1 = Monday; null for one-off events. */
  repeat_weekdays?: number[] | null;
  repeat_until?: string | null;
  /** The event this one was joined to while cleaning up duplicates (event-cleanup). */
  merged_into?: string | null;
  /** Set on an occurrence of a recurring event (lib/recurrence). */
  occurrence_day?: string;
}
export interface BringItem extends Provenance {
  event_id: string | null;
  description: string;
  due_date: string | null;
  packed_by: string | null;
  packed_at: string | null;
}
export interface Payment extends Provenance {
  /** The event it pays for, e.g. a trip (event-plan). */
  event_id?: string | null;
  description: string;
  amount_pln: number | string | null;
  due_date: string | null;
  paid_by: string | null;
  paid_at: string | null;
}
export interface ActionRequired extends Provenance {
  question: string;
  due_date: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  /** Actions proposed by extraction (action-suggestions); empty for older items. */
  suggested_actions: ActionSuggestion[];
  /** Label of the action that closed the item ("Tak, zapisujemy"), if any. */
  resolution: string | null;
  /** A sign-up for a class or a survey (event-plan); null for other actions. */
  kind?: "signup" | "survey" | null;
}

export const ACTION_KIND_LABELS = { signup: "Zapisy", survey: "Ankieta" } as const;

/** Routine classes during kindergarten hours stay out of the calendar and lists. */
const notRoutine = (e: EventItem) => !e.in_hours;
export interface Closure extends Provenance {
  date_from: string;
  date_to: string;
  reason: string | null;
}
export interface Group {
  id: string;
  wa_name: string;
  display_name: string | null;
  tracked: boolean;
  /** Visible to every family, not only to families whose children attend it (families). */
  shared?: boolean;
}

const PROVENANCE = "id, group_id, source_message_ids, confidence, rationale, status";
/** Items a group can join (events, bring items, payments, actions); closures have no extra groups. */
const SHARED = `${PROVENANCE}, extra_group_ids`;
export const EVENT_COLUMNS = `${SHARED}, child_ids, title, starts_at, ends_at, all_day, location, meeting_point, drop_offs, schedule, in_hours, repeat_weekdays, repeat_until, merged_into`;
export const BRING_COLUMNS = `${SHARED}, child_ids, event_id, description, due_date, packed_by, packed_at`;
export const PAYMENT_COLUMNS = `${SHARED}, child_ids, event_id, description, amount_pln, due_date, paid_by, paid_at`;
export const ACTION_COLUMNS = `${SHARED}, child_ids, question, due_date, resolved_by, resolved_at, suggested_actions, resolution, kind`;
export const CLOSURE_COLUMNS = `${PROVENANCE}, date_from, date_to, reason`;

export async function run<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data as T;
}

/** Display names of groups; items without a group belong to the whole kindergarten. */
export async function fetchGroupNames(db: Db): Promise<Map<string, string>> {
  const groups = await run<Group[]>(db.from("wa_groups").select("id, wa_name, display_name, tracked"));
  return new Map(groups.map((g) => [g.id, g.display_name ?? g.wa_name]));
}

/** First names of family members by profile id. */
export async function fetchPeople(db: Db): Promise<Map<string, string>> {
  const rows = await run<{ id: string; email: string; display_name: string | null }[]>(
    db.from("profiles").select("id, email, display_name"),
  );
  return new Map(rows.map((p) => [p.id, (p.display_name?.trim() || p.email.split("@")[0]!).split(/\s+/)[0]!]));
}

export function groupLabel(names: Map<string, string>, groupId: string | null): string {
  return groupId ? (names.get(groupId) ?? "grupa") : "całe przedszkole";
}

/** The item's group and the groups that joined it (a shared trip of two groups: "Wilki, Sowy"). */
export function itemGroupsLabel(names: Map<string, string>, item: { group_id: string | null; extra_group_ids?: string[] | null }): string {
  if (!item.group_id) return groupLabel(names, null);
  return [item.group_id, ...(item.extra_group_ids ?? [])].map((id) => groupLabel(names, id)).join(", ");
}

export interface TodayData {
  /** Due today: packed in the morning. */
  bringToday: BringItem[];
  /** Due tomorrow to 7 days ahead, by date. */
  bringWeek: BringItem[];
  events: EventItem[];
  payments: Payment[];
  actions: ActionRequired[];
  closures: Closure[];
  groups: Map<string, string>;
  people: Map<string, string>;
  children: Child[];
}

/** Everything the home screen shows; only active items (needs_review stays hidden). */
export async function fetchToday(db: Db, today: string): Promise<TodayData> {
  const [bring, oneOff, recurring, payments, actions, closures, groups, people, children] = await Promise.all([
    run<BringItem[]>(
      db
        .from(ITEM_TABLES.bring_item)
        .select(BRING_COLUMNS)
        .eq("status", "active")
        .gte("due_date", today)
        .lte("due_date", addDays(today, 7))
        .order("due_date")
        .order("description"),
    ),
    run<EventItem[]>(
      db
        .from("events")
        .select(EVENT_COLUMNS)
        .eq("status", "active")
        .is("repeat_weekdays", null)
        .gte("starts_at", startOfWarsawDay(today).toISOString())
        .lt("starts_at", startOfWarsawDay(addDays(today, 8)).toISOString())
        .order("starts_at"),
    ),
    fetchRecurring(db, addDays(today, 7)),
    run<Payment[]>(
      db
        .from(ITEM_TABLES.payment)
        .select(PAYMENT_COLUMNS)
        .eq("status", "active")
        .is("paid_at", null)
        .not("due_date", "is", null)
        .lte("due_date", addDays(today, 14))
        .order("due_date"),
    ),
    run<ActionRequired[]>(
      db.from(ITEM_TABLES.action_required).select(ACTION_COLUMNS).eq("status", "active").is("resolved_at", null).order("due_date"),
    ),
    run<Closure[]>(
      db
        .from("closures")
        .select(CLOSURE_COLUMNS)
        .eq("status", "active")
        .gte("date_to", today)
        .lte("date_from", addDays(today, 7))
        .order("date_from"),
    ),
    fetchGroupNames(db),
    fetchPeople(db),
    fetchChildren(db),
  ]);
  return {
    bringToday: bring.filter((b) => b.due_date === today),
    bringWeek: bring.filter((b) => b.due_date !== today),
    events: withOccurrences(oneOff.filter(notRoutine), recurring.filter(notRoutine), closures, today, addDays(today, 7)),
    payments,
    actions,
    closures,
    groups,
    people,
    children,
  };
}

export interface CalendarData {
  events: EventItem[];
  closures: Closure[];
  groups: Map<string, string>;
  /** Routine classes during kindergarten hours (shown apart, collapsed). */
  routine: EventItem[];
}

/** Active events and closures between two days (inclusive). */
/** How far back the calendar looks for an event of several days that is still on. */
const MAX_SPAN_DAYS = 31;

export async function fetchCalendar(db: Db, fromDay: string, toDay: string): Promise<CalendarData> {
  const [oneOff, recurring, closures, groups] = await Promise.all([
    run<EventItem[]>(
      db
        .from("events")
        .select(EVENT_COLUMNS)
        .eq("status", "active")
        .is("repeat_weekdays", null)
        // Also events of several days that started earlier and are still on (school-calendar).
        .gte("starts_at", startOfWarsawDay(addDays(fromDay, -MAX_SPAN_DAYS)).toISOString())
        .lt("starts_at", startOfWarsawDay(addDays(toDay, 1)).toISOString())
        .order("starts_at")
        .limit(500),
    ),
    fetchRecurring(db, toDay),
    run<Closure[]>(
      db
        .from("closures")
        .select(CLOSURE_COLUMNS)
        .eq("status", "active")
        .gte("date_to", fromDay)
        .lte("date_from", toDay)
        .order("date_from"),
    ),
    fetchGroupNames(db),
  ]);
  const current = oneOff.filter((e) => lastDay(e) >= fromDay && notRoutine(e));
  return {
    events: withOccurrences(current, recurring.filter(notRoutine), closures, fromDay, toDay),
    closures,
    groups,
    routine: recurring.filter((e) => !notRoutine(e)),
  };
}

/** Active recurring events that start by `toDay` (lib/recurrence expands and trims them). */
function fetchRecurring(db: Db, toDay: string): Promise<EventItem[]> {
  return run<EventItem[]>(
    db
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("status", "active")
      .not("repeat_weekdays", "is", null)
      .lt("starts_at", startOfWarsawDay(addDays(toDay, 1)).toISOString())
      .limit(200),
  );
}

/** Removes an event for good (event-deletion); admins only, enforced by the database. */
export async function deleteEvent(db: Db, id: string): Promise<void> {
  const { error } = await db.rpc("admin_delete_event", { p_id: id });
  if (error) throw new Error(error.message);
}

export async function fetchEvent(db: Db, id: string) {
  const [event, bring, payments, groups] = await Promise.all([
    run<EventItem | null>(db.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle()),
    run<BringItem[]>(db.from(ITEM_TABLES.bring_item).select(BRING_COLUMNS).eq("event_id", id).eq("status", "active").order("due_date")),
    run<Payment[]>(db.from(ITEM_TABLES.payment).select(PAYMENT_COLUMNS).eq("event_id", id).eq("status", "active").order("due_date")),
    fetchGroupNames(db),
  ]);
  // Null also when the family does not see the other event.
  const mergedInto = event?.merged_into
    ? await run<{ id: string; title: string } | null>(db.from("events").select("id, title").eq("id", event.merged_into).maybeSingle())
    : null;
  return { event, bring, payments, groups, mergedInto };
}

export interface ContextMessage {
  id: string;
  group_id: string;
  author: string;
  sent_at: string;
  text: string;
  has_attachment: boolean;
  status: string;
  /** Which triage step skipped the message (message-triage); null once analysed. */
  triage?: "rules" | "model" | null;
  /** When the message went through the analysis (or was skipped); null while it waits. */
  processed_at?: string | null;
}

/** One entry of an item's history (item-history). */
export interface ItemChange {
  id: string;
  op: "create" | "update" | "cancel";
  /** create: the data; update: {field: {from, to}}; cancel: null. */
  changes: Record<string, unknown> | null;
  source_message_ids: string[];
  rationale: string | null;
  created_at: string;
}

export interface SourceData {
  item: (Provenance & Record<string, unknown>) | null;
  /** Conversation around the newest source message. */
  messages: ContextMessage[];
  history: ItemChange[];
  /** Every source message of the item and of its history, oldest first. */
  sources: ContextMessage[];
}

const SOURCE_COLUMNS = "id, group_id, author, sent_at, text, has_attachment, status";

export async function fetchSource(db: Db, kind: ItemKind, id: string, before: number): Promise<SourceData> {
  const [item, history] = await Promise.all([
    run<(Provenance & Record<string, unknown>) | null>(db.from(ITEM_TABLES[kind]).select("*").eq("id", id).maybeSingle()),
    run<ItemChange[]>(
      db
        .from("item_changes")
        .select("id, op, changes, source_message_ids, rationale, created_at")
        .eq("item_type", kind)
        .eq("item_id", id)
        .order("created_at", { ascending: true }),
    ),
  ]);
  if (!item) return { item, messages: [], history: [], sources: [] };
  const ids = [...new Set([...(item.source_message_ids ?? []), ...history.flatMap((h) => h.source_message_ids)])];
  if (ids.length === 0) return { item, messages: [], history, sources: [] };
  const sources = await run<ContextMessage[]>(db.from("messages").select(SOURCE_COLUMNS).in("id", ids).order("sent_at", { ascending: true }));
  // The conversation around the newest source: that is where the current state comes from.
  const newest = sources.at(-1)?.id ?? ids[0]!;
  const messages = await run<ContextMessage[]>(db.rpc("message_context", { p_message_id: newest, p_before: before, p_after: 10 }));
  return { item, messages, history, sources };
}

/** A document from a WhatsApp photo (document-import): the image or only the text read on the phone. */
export interface MessageDocument {
  id: string;
  message_id: string;
  screening: "image" | "text_only" | null;
  doc_text: string | null;
  description: string | null;
}

/** A change of the event or of one of its things to bring, for the event history. */
export interface EventChange extends ItemChange {
  item_type: "event" | "bring_item";
  item_id: string;
}

export interface EventHistory {
  changes: EventChange[];
  /** Every message behind the event and its things to bring, oldest first. */
  messages: ContextMessage[];
  documents: MessageDocument[];
  /** Descriptions of the things to bring, for change labels. */
  bringNames: Record<string, string>;
}

/** Full history of an event (event-history): its changes, messages and documents. */
export async function fetchEventHistory(db: Db, eventId: string): Promise<EventHistory> {
  const CHANGE_COLUMNS = "id, item_type, item_id, op, changes, source_message_ids, rationale, created_at";
  const [event, bring] = await Promise.all([
    run<{ source_message_ids: string[] } | null>(db.from("events").select("source_message_ids").eq("id", eventId).maybeSingle()),
    run<{ id: string; description: string; source_message_ids: string[] }[]>(
      db.from(ITEM_TABLES.bring_item).select("id, description, source_message_ids").eq("event_id", eventId),
    ),
  ]);
  const bringIds = bring.map((b) => b.id);
  const [eventChanges, bringChanges] = await Promise.all([
    run<EventChange[]>(db.from("item_changes").select(CHANGE_COLUMNS).eq("item_type", "event").eq("item_id", eventId)),
    bringIds.length
      ? run<EventChange[]>(db.from("item_changes").select(CHANGE_COLUMNS).eq("item_type", "bring_item").in("item_id", bringIds))
      : Promise.resolve<EventChange[]>([]),
  ]);
  const changes = [...eventChanges, ...bringChanges].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const ids = [
    ...new Set([
      ...(event?.source_message_ids ?? []),
      ...bring.flatMap((b) => b.source_message_ids),
      ...changes.flatMap((c) => c.source_message_ids),
    ]),
  ];
  const bringNames = Object.fromEntries(bring.map((b) => [b.id, b.description]));
  if (ids.length === 0) return { changes, messages: [], documents: [], bringNames };
  const [messages, documents] = await Promise.all([
    run<ContextMessage[]>(db.from("messages").select(SOURCE_COLUMNS).in("id", ids).order("sent_at", { ascending: true })),
    run<MessageDocument[]>(
      db.from("attachments").select("id, message_id, screening, doc_text, description").in("message_id", ids).eq("doc_status", "ready"),
    ),
  ]);
  return { changes, messages, documents, bringNames };
}

/** A document image as a data URL; null when there is none (only text kept, or not checked yet). */
export async function fetchDocumentImage(db: Db, attachmentId: string): Promise<string | null> {
  const rows = await run<{ mime: string; data: string }[]>(db.rpc("attachment_image", { p_attachment_id: attachmentId }));
  const row = rows[0];
  return row ? `data:${row.mime};base64,${row.data}` : null;
}

export function confidenceLabel(confidence: number | null): string {
  if (confidence == null) return "nieznana";
  if (confidence >= 0.85) return "wysoka";
  if (confidence >= 0.7) return "średnia";
  return "niska";
}

export function formatAmount(amount: number | string | null): string {
  if (amount == null) return "";
  return `${Number(amount).toLocaleString("pl-PL", { minimumFractionDigits: 0, maximumFractionDigits: 2 })} zł`;
}

export function itemTitle(kind: ItemKind, item: Record<string, unknown>): string {
  const field = { event: "title", bring_item: "description", payment: "description", action_required: "question", closure: "reason", fact: "label" }[kind];
  return String(item[field] ?? (kind === "closure" ? "Dzień wolny" : ""));
}

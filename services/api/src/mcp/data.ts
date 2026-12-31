import type { ItemType } from "@czyzyk/shared";
import type pg from "pg";

export type Db = Pick<pg.Pool, "query">;

const MAX_EVENTS = 300;
const MAX_MESSAGES = 20;
const MAX_TEXT = 4000;

/** Phone numbers never leave the API: an unsaved WhatsApp author is one. Dates are too short to match. */
export function hideNumbers(text: string): string {
  return text.replace(/\+?\d(?:[\s-]?\d){8,}/g, "[numer]");
}

const local = (column: string, allDay: string) =>
  `case when ${allDay} then to_char(${column} at time zone 'Europe/Warsaw', 'YYYY-MM-DD')
        else to_char(${column} at time zone 'Europe/Warsaw', 'YYYY-MM-DD"T"HH24:MI') end`;

const GROUPS = `array(select coalesce(g.display_name, g.wa_name) from public.wa_groups g
                       where g.id = any(array[e.group_id] || e.extra_group_ids) order by 1)`;

export interface EventRow {
  id: string;
  title: string;
  start: string;
  end: string | null;
  all_day: boolean;
  location: string | null;
  meeting_point: string | null;
  whole_kindergarten: boolean;
  groups: string[];
  /** Children the event is for; empty: the whole group. */
  children: string[];
  recurring: boolean;
  /** ISO weekdays of a recurring event (1 = Monday), else null; `start` is its first occurrence. */
  weekdays: number[] | null;
  /** Last day of a recurring event; null: no end. */
  repeat_until: string | null;
  routine: boolean;
  reviewed_by_admin: boolean;
  bring: string[];
  payments: string[];
}

/** Active events that start between two Warsaw days (inclusive), and recurring ones still running then; one family's private events are left out. */
export async function listEvents(db: Db, from: string, to: string): Promise<EventRow[]> {
  const { rows } = await db.query<EventRow>(
    `select e.id, e.title, ${local("e.starts_at", "e.all_day")} as start, ${local("e.ends_at", "e.all_day")} as end,
            e.all_day, e.location, e.meeting_point, e.group_id is null as whole_kindergarten, ${GROUPS} as groups,
            e.audience as children, e.repeat_weekdays is not null as recurring,
            case when e.repeat_weekdays is not null then array(select distinct d from unnest(e.repeat_weekdays) d order by d) end as weekdays,
            to_char(e.repeat_until, 'YYYY-MM-DD') as repeat_until, e.in_hours as routine,
            e.reviewed_at is not null as reviewed_by_admin,
            array(select b.description from public.bring_items b
                   where b.event_id = e.id and b.status = 'active' and b.family_id is null order by 1) as bring,
            array(select p.description from public.payments p
                   where p.event_id = e.id and p.status = 'active' and p.family_id is null order by 1) as payments
       from public.events e
      where e.status = 'active' and e.family_id is null
        and (e.starts_at at time zone 'Europe/Warsaw')::date <= $2::date
        and ((e.starts_at at time zone 'Europe/Warsaw')::date >= $1::date
             or (e.repeat_weekdays is not null and coalesce(e.repeat_until, $1::date) >= $1::date))
      order by e.starts_at, e.created_at
      limit ${MAX_EVENTS}`,
    [from, to],
  );
  return rows;
}

/** Word stems, so "wycieczka" and "wycieczki" match. */
const stems = (text: string | null) =>
  new Set(
    (text ?? "")
      .toLocaleLowerCase("pl-PL")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length > 2)
      .map((w) => w.slice(0, 5)),
  );

function overlap(a: string | null, b: string | null): number {
  const x = stems(a);
  const y = stems(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / Math.max(1, Math.min(x.size, y.size));
}

export interface Candidate {
  day: string;
  same_title: boolean;
  same_place: boolean;
  a: EventRow;
  b: EventRow;
}

/** One-off events of the same day, or series on the same weekdays at the same time. */
function sameTime(a: EventRow, b: EventRow): boolean {
  if (a.recurring !== b.recurring || a.routine !== b.routine) return false;
  if (!a.recurring) return a.start.slice(0, 10) === b.start.slice(0, 10);
  return a.start.slice(10) === b.start.slice(10) && a.weekdays?.join() === b.weekdays?.join();
}

/** Pairs worth a look: events at the same time with a similar title or place. */
export function duplicateCandidates(events: EventRow[]): Candidate[] {
  const pairs: Candidate[] = [];
  events.forEach((a, i) => {
    for (const b of events.slice(i + 1)) {
      if (!sameTime(a, b)) continue;
      const same_title = overlap(a.title, b.title) >= 0.5;
      const same_place = overlap(a.location, b.location) >= 0.5;
      if (same_title || same_place) pairs.push({ day: a.start.slice(0, 10), same_title, same_place, a, b });
    }
  });
  return pairs;
}

/** What waits in "Przegląd". review_queue is for the admin's own session, hence the direct query. */
export async function listReview(db: Db) {
  const part = (type: ItemType, table: string, data: string, owner: boolean) =>
    `select '${type}' as type, e.id, ${data} as data, e.confidence, e.rationale, e.pending_patch as proposal,
            e.reviewed_at is null and e.pending_patch is null as can_decide,
            (select coalesce(g.display_name, g.wa_name) from public.wa_groups g where g.id = e.group_id) as "group", e.updated_at
       from public.${table} e
      where (e.status = 'needs_review' or e.pending_patch is not null) ${owner ? "and e.family_id is null" : ""}`;
  const { rows } = await db.query(
    `select type, id, data, confidence, rationale, proposal, can_decide, "group" from (
       ${[
         part("event", "events", `jsonb_build_object('title', e.title, 'start', ${local("e.starts_at", "e.all_day")}, 'end', ${local("e.ends_at", "e.all_day")}, 'location', e.location)`, true),
         part("bring_item", "bring_items", "jsonb_build_object('description', e.description, 'due_date', e.due_date)", true),
         part("payment", "payments", "jsonb_build_object('description', e.description, 'amount_pln', e.amount_pln, 'due_date', e.due_date)", true),
         part("action_required", "action_required", "jsonb_build_object('question', e.question, 'due_date', e.due_date)", false),
         part("closure", "closures", "jsonb_build_object('date_from', e.date_from, 'date_to', e.date_to, 'reason', e.reason)", false),
         part("fact", "facts", "jsonb_build_object('category', e.category, 'label', e.label, 'value', e.value)", false),
       ].join("\n union all \n")}
     ) q order by updated_at limit 100`,
  );
  return rows;
}

const TABLE: Record<ItemType, string> = {
  event: "events",
  bring_item: "bring_items",
  payment: "payments",
  action_required: "action_required",
  closure: "closures",
  fact: "facts",
};

/** The newest messages one item came from, oldest first, with the text read from their documents. */
export async function listSources(db: Db, type: ItemType, id: string) {
  const { rows } = await db.query(
    `select * from (
       select m.sent_at, m.author, coalesce(g.display_name, g.wa_name) as "group", left(m.text, ${MAX_TEXT}) as text,
              array(select left(a.doc_text, ${MAX_TEXT}) from public.attachments a
                     where a.message_id = m.id and a.doc_status = 'ready' and a.doc_text is not null) as documents
         from public.${TABLE[type]} t
         join public.messages m on m.id = any(t.source_message_ids)
         left join public.wa_groups g on g.id = m.group_id
        where t.id = $1
        order by m.sent_at desc limit ${MAX_MESSAGES}) q
      order by sent_at`,
    [id],
  );
  return rows.map((r) => ({
    ...r,
    author: hideNumbers(r.author),
    text: hideNumbers(r.text ?? ""),
    documents: r.documents.map(hideNumbers),
  }));
}

export async function listCleanups(db: Db, limit: number) {
  const { rows } = await db.query(
    `select a.id, a.kind, a.item_type, a.item_id, a.merged_id, a.rationale, a.created_at, a.undone_at,
            coalesce(a.before #>> '{item,title}', a.before #>> '{item,description}', a.before #>> '{item,question}',
                     a.before #>> '{item,reason}', a.before #>> '{item,label}') as title,
            a.before #>> '{merged,title}' as merged_title
       from public.cleanup_actions a order by a.created_at desc limit $1`,
    [limit],
  );
  return rows;
}

export async function mergeEvents(db: Db, actor: string, keep: string, merge: string, rationale: string): Promise<string> {
  const { rows } = await db.query("select public.cleanup_merge_events($1, $2, $3, $4) as id", [actor, keep, merge, rationale]);
  return rows[0].id;
}

export async function reviewItem(db: Db, actor: string, type: ItemType, id: string, decision: string, rationale: string): Promise<string> {
  const { rows } = await db.query("select public.cleanup_review_item($1, $2, $3, $4, $5) as id", [actor, type, id, decision, rationale]);
  return rows[0].id;
}

export async function undoCleanup(db: Db, actor: string, id: string): Promise<void> {
  await db.query("select public.cleanup_undo($1, $2)", [actor, id]);
}

import type pg from "pg";
import type { Logger } from "pino";
import { andOthers, truncate } from "./format.js";
import { sendToUsers, type DeliverySummary, type PushSender } from "./send.js";

export interface AdminAlertDeps {
  db: pg.Pool;
  sender: PushSender;
  logger: Logger;
}

export type AdminAlertSetting = "alert_admin_review" | "alert_admin_access" | "alert_admin_device";

/** Admins who keep the given alert on (admin-alerts); an admin without settings has it on. */
export async function adminsWith(db: Pick<pg.Pool, "query">, setting: AdminAlertSetting): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    `select p.id from public.profiles p left join public.push_settings s on s.user_id = p.id
      where p.role = 'admin' and coalesce(s.${setting}, true)`,
  );
  return rows.map((r) => r.id);
}

/** How many item names an alert lists before "i N innych". */
const REVIEW_NAMES = 3;

/** "15.10" in Europe/Warsaw; `col` is a date or timestamptz column. */
const day = (col: string) => `to_char(${col}, 'FMDD.MM')`;
const localDay = (col: string) => day(`${col} at time zone 'Europe/Warsaw'`);

/** Every item in the review queue (the review_queue view without its admin filter) with a short label. */
const REVIEW_QUEUE = `
  select id, pending_patch, updated_at, title || ' (' || ${localDay("starts_at")} || ')' as label
    from public.events where status = 'needs_review' or pending_patch is not null
  union all
  select id, pending_patch, updated_at, description || coalesce(' (na ' || ${day("due_date")} || ')', '')
    from public.bring_items where status = 'needs_review' or pending_patch is not null
  union all
  select id, pending_patch, updated_at, description
    from public.payments where status = 'needs_review' or pending_patch is not null
  union all
  select id, pending_patch, updated_at, question
    from public.action_required where status = 'needs_review' or pending_patch is not null
  union all
  select id, pending_patch, updated_at,
         'dzień wolny ' || ${day("date_from")} || case when date_to > date_from then '–' || ${day("date_to")} else '' end
    from public.closures where status = 'needs_review' or pending_patch is not null
  union all
  select id, pending_patch, updated_at, label
    from public.facts where status = 'needs_review' or pending_patch is not null`;

/**
 * Announces new items in the review queue to the admins (admin-alerts): one push per check listing
 * what is new. An uncertain item is announced once; a proposal for a reviewed item once per its content.
 * Items are claimed in push_alerts_sent before sending.
 */
export async function runReviewAlerts(deps: AdminAlertDeps): Promise<DeliverySummary & { items: number }> {
  const { rows } = await deps.db.query<{ label: string; proposal: boolean }>(
    `with queue as (${REVIEW_QUEUE}),
     claimed as (
       insert into public.push_alerts_sent (kind, item_id, ref)
       select 'review', id, case when pending_patch is not null then md5(pending_patch::text) else 'needs_review' end from queue
       on conflict do nothing
       returning item_id, ref
     )
     select q.label, c.ref <> 'needs_review' as proposal
       from claimed c join queue q on q.id = c.item_id
      order by q.updated_at, q.label`,
  );
  const empty: DeliverySummary = { users: 0, sent: 0, removed: 0, failed: 0 };
  if (rows.length === 0) return { ...empty, items: 0 };

  const names = rows.slice(0, REVIEW_NAMES).map((r) => (r.proposal ? `zmiana: ${r.label}` : r.label));
  const rest = rows.length - names.length;
  const body = `Do przejrzenia: ${names.join("; ")}${rest > 0 ? ` ${andOthers(rest)}` : ""}`;
  const result = await sendToUsers(
    deps.db,
    deps.sender,
    await adminsWith(deps.db, "alert_admin_review"),
    { title: "Czyżyk", body: truncate(body), url: "/admin/przeglad", tag: "review" },
    deps.logger,
  );
  return { ...result, items: rows.length };
}

/**
 * Tells the admins that a source phone stopped connecting (admin-alerts): an active device silent
 * for longer than `silentHours`. Once per silence: the claim is keyed by its last contact.
 */
export async function runSilentDevices(
  deps: AdminAlertDeps & { silentHours: number },
  now: Date,
): Promise<DeliverySummary & { devices: number }> {
  const { rows } = await deps.db.query<{ id: string; name: string; hours: number; last: string }>(
    `with silent as (
       select id, name, last_seen_at from public.devices
        where revoked_at is null and last_seen_at is not null
          and last_seen_at < $1::timestamptz - make_interval(hours => $2)
     ),
     claimed as (
       insert into public.push_alerts_sent (kind, item_id, ref)
       select 'device_silent', id, to_char(last_seen_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') from silent
       on conflict do nothing
       returning item_id
     )
     select s.id, s.name, floor(extract(epoch from ($1::timestamptz - s.last_seen_at)) / 3600)::int as hours,
            to_char(s.last_seen_at at time zone 'Europe/Warsaw', 'FMDD.MM FMHH24:MI') as last
       from silent s join claimed c on c.item_id = s.id
      order by s.name`,
    [now, deps.silentHours],
  );
  let summary: DeliverySummary = { users: 0, sent: 0, removed: 0, failed: 0 };
  if (rows.length === 0) return { ...summary, devices: 0 };

  const adminIds = await adminsWith(deps.db, "alert_admin_device");
  for (const d of rows) {
    const result = await sendToUsers(
      deps.db,
      deps.sender,
      adminIds,
      {
        title: "Czyżyk",
        body: truncate(`Telefon „${d.name}” nie łączy się od ${d.hours} godz. (ostatnio ${d.last}).`),
        url: "/admin/urzadzenia",
        tag: `device-${d.id}`,
      },
      deps.logger,
    );
    summary = {
      users: result.users,
      sent: summary.sent + result.sent,
      removed: summary.removed + result.removed,
      failed: summary.failed + result.failed,
    };
  }
  return { ...summary, devices: rows.length };
}

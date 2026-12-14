-- Push alerts for the operator (admin-alerts): new items in the review queue and a source phone that
-- stopped connecting, next to access requests. Each kind can be switched off by the admin.

alter table public.push_settings add column alert_admin_review boolean not null default true;
alter table public.push_settings add column alert_admin_access boolean not null default true;
alter table public.push_settings add column alert_admin_device boolean not null default true;

-- 'review': an item in the review queue, ref 'needs_review' or md5 of its pending_patch (a new
-- proposal is announced again). 'device_silent': a device, ref its last_seen_at (once per silence).
alter table public.push_alerts_sent drop constraint push_alerts_sent_kind_check;
alter table public.push_alerts_sent add constraint push_alerts_sent_kind_check
  check (kind in ('closure', 'action_required', 'payment_due', 'event_new', 'event_changed', 'bring_item_new',
                  'review', 'device_silent'));

-- Items already waiting count as announced, so the first check does not send the backlog.
do $$
declare
  t text;
begin
  foreach t in array array['events', 'bring_items', 'payments', 'action_required', 'closures', 'facts']
  loop
    execute format(
      'insert into public.push_alerts_sent (kind, item_id, ref)
       select ''review'', id, case when pending_patch is not null then md5(pending_patch::text) else ''needs_review'' end
         from public.%I
        where status = ''needs_review'' or pending_patch is not null
       on conflict do nothing',
      t
    );
  end loop;
end
$$;

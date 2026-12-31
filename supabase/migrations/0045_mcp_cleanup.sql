-- Cleaning up over MCP (mcp-access, event-cleanup): Claude connects to the API as an OAuth client,
-- merges duplicate events and settles unsure items. Every write is logged with the state before
-- and after, so it can be undone. The limits live here, because message texts are untrusted and
-- may try to steer the model.

-- ---------------------------------------------------------------------------
-- OAuth client tokens reach nothing directly (mcp-access). Supabase issues an OAuth client the
-- user's own token with an extra client_id claim, so without this it would carry every right of
-- the admin. The API checks such tokens itself and calls the functions below as the table owner.
-- ---------------------------------------------------------------------------

create function public.is_oauth_client() returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'client_id', '') <> ''
$$;

revoke execute on function public.is_oauth_client() from public, anon;
grant execute on function public.is_oauth_client() to authenticated, service_role;

create or replace function public.is_family() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not public.is_oauth_client() and exists (select 1 from public.profiles where id = auth.uid())
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not public.is_oauth_client() and exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.my_family() returns uuid
language sql stable security definer
set search_path = ''
as $$
  select family_id from public.profiles where id = auth.uid() and not public.is_oauth_client()
$$;

create or replace function public.my_access_request() returns text
language sql stable security definer
set search_path = ''
as $$
  select r.status from public.access_requests r where r.user_id = auth.uid() and not public.is_oauth_client()
$$;

create or replace function public.decline_family_invite(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not public.is_family() then
    raise exception 'Brak dostępu.' using errcode = '42501';
  end if;
  delete from public.family_invites
   where id = p_id and email = (select email from public.profiles where id = auth.uid());
  if not found then
    raise exception 'Nie ma takiego zaproszenia.' using errcode = 'P0002';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Merged events and the cleanup log
-- ---------------------------------------------------------------------------

alter table public.events add column merged_into uuid references public.events (id) on delete set null;

create table public.cleanup_actions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('merge', 'approve', 'reject')),
  item_type text not null check (item_type in ('event', 'bring_item', 'payment', 'action_required', 'closure', 'fact')),
  -- merge: the event that stays; otherwise the reviewed item.
  item_id uuid not null,
  -- merge: the event joined to it.
  merged_id uuid,
  rationale text not null check (char_length(btrim(rationale)) between 1 and 500),
  -- {"item": row, "merged": row} as they were, and as the action left them.
  before jsonb not null,
  after jsonb not null,
  moved_bring_ids uuid[] not null default '{}',
  moved_payment_ids uuid[] not null default '{}',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  undone_by uuid references public.profiles (id) on delete set null,
  undone_at timestamptz
);
create index cleanup_actions_created_idx on public.cleanup_actions (created_at desc);

alter table public.cleanup_actions enable row level security;
create policy admin_read on public.cleanup_actions for select to authenticated using ((select public.is_admin()));
revoke all on public.cleanup_actions from anon;
revoke insert, update, delete, truncate on public.cleanup_actions from authenticated;

-- Second lock for OAuth client tokens: no table is readable whatever its other policies say.
-- supabase/tests/mcp-access.test.ts fails when a later table lacks this policy.
do $$
declare
  t text;
begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity loop
    execute format(
      'create policy no_oauth_clients on public.%I as restrictive for all to authenticated using (not (select public.is_oauth_client()))', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Writes. Called by the API as the table owner; not executable by the API roles.
-- ---------------------------------------------------------------------------

-- Checks the actor and the daily limit, one cleanup at a time.
create function public.cleanup_begin(p_actor uuid, p_rationale text) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'Brak uprawnień administratora.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_rationale, ''))) not between 1 and 500 then
    raise exception 'Podaj uzasadnienie (do 500 znaków).' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('czyzyk.cleanup'));
  if (select count(*) from public.cleanup_actions
       where (created_at at time zone 'Europe/Warsaw')::date = (now() at time zone 'Europe/Warsaw')::date) >= 30 then
    raise exception 'Osiągnięto dzienny limit porządków (30).' using errcode = '22023';
  end if;
end;
$$;

-- Whether the row still is as the action left it. Timestamps and the children computed from the
-- audience change on their own (refresh_item_children), so they do not count.
create function public.cleanup_unchanged(p_row jsonb, p_after jsonb) returns boolean
language sql immutable
set search_path = ''
as $$
  select p_row is not null and not exists (
    select 1 from jsonb_each(p_after) a
     where a.key not in ('updated_at', 'child_ids')
       and not (a.key = 'audience' and p_after ->> 'legacy_audience' = 'true')
       and p_row -> a.key is distinct from a.value)
$$;

create function public.cleanup_merge_events(p_actor uuid, p_keep uuid, p_merge uuid, p_rationale text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  k public.events;
  m public.events;
  v_before jsonb;
  v_after jsonb;
  v_keep_groups uuid[];
  v_merge_groups uuid[];
  v_same_groups boolean;
  v_audience text[];
  v_changes jsonb := '{}';
  v_bring uuid[];
  v_payments uuid[];
  v_id uuid;
begin
  perform public.cleanup_begin(p_actor, p_rationale);
  if p_keep = p_merge then
    raise exception 'To jest to samo wydarzenie.' using errcode = '22023';
  end if;
  perform 1 from public.events where id in (p_keep, p_merge) order by id for update;
  select * into k from public.events where id = p_keep;
  select * into m from public.events where id = p_merge;
  if k.id is null or m.id is null then
    raise exception 'Nie ma takiego wydarzenia.' using errcode = 'P0002';
  end if;
  if k.status <> 'active' or m.status <> 'active' then
    raise exception 'Oba wydarzenia muszą być aktywne.' using errcode = '22023';
  end if;
  if k.repeat_weekdays is not null or m.repeat_weekdays is not null then
    raise exception 'Wydarzeń cyklicznych nie można scalać.' using errcode = '22023';
  end if;
  if k.family_id is not null or m.family_id is not null then
    raise exception 'Prywatnych wydarzeń rodziny nie można scalać.' using errcode = '22023';
  end if;
  if (k.starts_at at time zone 'Europe/Warsaw')::date <> (m.starts_at at time zone 'Europe/Warsaw')::date then
    raise exception 'Wydarzenia są w różnych dniach.' using errcode = '22023';
  end if;
  if k.in_hours <> m.in_hours then
    raise exception 'Jedno z wydarzeń to stałe zajęcia w godzinach przedszkola.' using errcode = '22023';
  end if;
  if m.reviewed_at is not null or m.pending_patch is not null then
    raise exception 'Dołączane wydarzenie ocenił już administrator.' using errcode = '22023';
  end if;
  -- The one that stays must reach everybody the other one reached.
  if m.group_id is null and k.group_id is not null then
    raise exception 'Zostaw wydarzenie całego przedszkola, a dołącz do niego wydarzenie grupy.' using errcode = '22023';
  end if;

  v_keep_groups := array(select distinct g from unnest(array[k.group_id] || k.extra_group_ids) g order by g);
  v_merge_groups := array(select distinct g from unnest(array[m.group_id] || m.extra_group_ids) g order by g);
  v_same_groups := v_keep_groups = v_merge_groups;
  if cardinality(k.audience) = 0 and cardinality(m.audience) = 0 then
    v_audience := '{}';
  elsif cardinality(k.audience) > 0 and cardinality(m.audience) > 0 then
    v_audience := array(
      select min(btrim(a)) from unnest(k.audience || m.audience) a where btrim(a) <> '' group by lower(btrim(a)) order by 1);
  elsif v_same_groups then
    v_audience := '{}';
  else
    -- Either everyone in the other group would see it, or some families would lose it.
    raise exception 'Jedno wydarzenie jest dla całej grupy, a drugie dla wybranych dzieci innej grupy. To decyzja administratora.' using errcode = '22023';
  end if;

  v_before := jsonb_build_object('item', to_jsonb(k), 'merged', to_jsonb(m));

  -- Only empty fields are filled, and nothing in an event the admin has already reviewed.
  if k.reviewed_at is null then
    if k.location is null and m.location is not null then
      v_changes := v_changes || jsonb_build_object('location', jsonb_build_object('from', null, 'to', m.location));
      k.location := m.location;
    end if;
    if k.meeting_point is null and m.meeting_point is not null then
      v_changes := v_changes || jsonb_build_object('meeting_point', jsonb_build_object('from', null, 'to', m.meeting_point));
      k.meeting_point := m.meeting_point;
    end if;
    if k.ends_at is null and m.ends_at >= k.starts_at and k.all_day = m.all_day then
      v_changes := v_changes || jsonb_build_object('end', jsonb_build_object('from', null, 'to',
        to_char(m.ends_at at time zone 'Europe/Warsaw', case when m.all_day then 'YYYY-MM-DD' else 'YYYY-MM-DD"T"HH24:MI' end)));
      k.ends_at := m.ends_at;
    end if;
    if k.drop_offs = '[]'::jsonb and m.drop_offs <> '[]'::jsonb then
      v_changes := v_changes || jsonb_build_object('drop_offs', jsonb_build_object('from', k.drop_offs, 'to', m.drop_offs));
      k.drop_offs := m.drop_offs;
    end if;
    if k.schedule = '[]'::jsonb and m.schedule <> '[]'::jsonb then
      v_changes := v_changes || jsonb_build_object('schedule', jsonb_build_object('from', k.schedule, 'to', m.schedule));
      k.schedule := m.schedule;
    end if;
  end if;

  update public.events set
    location = k.location, meeting_point = k.meeting_point, ends_at = k.ends_at, drop_offs = k.drop_offs, schedule = k.schedule,
    extra_group_ids = case when k.group_id is null then k.extra_group_ids
                           else array(select distinct g from unnest(k.extra_group_ids || m.group_id || m.extra_group_ids) g
                                       where g is not null and g <> k.group_id) end,
    audience = v_audience,
    legacy_audience = false,
    source_message_ids = array(select distinct unnest(k.source_message_ids || m.source_message_ids))
   where id = k.id;
  update public.events set status = 'cancelled', merged_into = k.id where id = m.id;

  with moved as (update public.bring_items set event_id = k.id where event_id = m.id returning id)
  select coalesce(array_agg(id), '{}') into v_bring from moved;
  with moved as (update public.payments set event_id = k.id where event_id = m.id returning id)
  select coalesce(array_agg(id), '{}') into v_payments from moved;
  perform public.refresh_item_children();

  -- Families read this history, so it carries no rationale written from other groups' messages.
  insert into public.item_changes (item_type, item_id, op, changes, source_message_ids, rationale) values
    ('event', k.id, 'update', v_changes, m.source_message_ids, 'Połączono z takim samym wydarzeniem.'),
    ('event', m.id, 'update', '{}', '{}', 'Dołączono do takiego samego wydarzenia.');

  select jsonb_build_object('item', (select to_jsonb(e) from public.events e where e.id = k.id),
                            'merged', (select to_jsonb(e) from public.events e where e.id = m.id)) into v_after;
  insert into public.cleanup_actions (kind, item_type, item_id, merged_id, rationale, before, after, moved_bring_ids, moved_payment_ids, created_by)
    values ('merge', 'event', k.id, m.id, btrim(p_rationale), v_before, v_after, v_bring, v_payments, p_actor)
    returning id into v_id;
  return v_id;
end;
$$;

create function public.cleanup_table(p_type text) returns text
language sql immutable
set search_path = ''
as $$
  select case p_type
    when 'event' then 'events' when 'bring_item' then 'bring_items' when 'payment' then 'payments'
    when 'action_required' then 'action_required' when 'closure' then 'closures' when 'fact' then 'facts' end
$$;

-- Settles an item the analysis was unsure about. reviewed_at stays empty: this is not the admin's
-- judgement, so later messages may still update the item.
create function public.cleanup_review_item(p_actor uuid, p_type text, p_id uuid, p_decision text, p_rationale text) returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_table text := public.cleanup_table(p_type);
  v_before jsonb;
  v_after jsonb;
  v_id uuid;
begin
  perform public.cleanup_begin(p_actor, p_rationale);
  if v_table is null or p_decision is null or p_decision not in ('approve', 'reject') then
    raise exception 'Nieznany typ elementu albo decyzja.' using errcode = '22023';
  end if;
  execute format('select to_jsonb(t) from public.%I t where id = $1 for update', v_table) into v_before using p_id;
  if v_before is null then
    raise exception 'Nie ma takiego elementu.' using errcode = 'P0002';
  end if;
  if v_before ->> 'reviewed_at' is not null or v_before ->> 'pending_patch' is not null then
    raise exception 'Tę sprawę ocenił już administrator.' using errcode = '22023';
  end if;
  if v_before ->> 'status' <> 'needs_review' then
    raise exception 'Ta sprawa nie czeka na przegląd.' using errcode = '22023';
  end if;
  execute format('update public.%I t set status = $2 where id = $1 returning to_jsonb(t)', v_table)
    into v_after using p_id, case p_decision when 'approve' then 'active' else 'cancelled' end;
  insert into public.cleanup_actions (kind, item_type, item_id, rationale, before, after, created_by)
    values (p_decision, p_type, p_id, btrim(p_rationale), jsonb_build_object('item', v_before), jsonb_build_object('item', v_after), p_actor)
    returning id into v_id;
  return v_id;
end;
$$;

-- Restores the state before the action, or refuses when anything it touched changed since.
create function public.cleanup_undo(p_actor uuid, p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  a public.cleanup_actions;
  v_table text;
  v_item jsonb;
  v_merged jsonb;
  b public.events;
  c_changed constant text := 'Od tego czasu coś się tu zmieniło, więc nie można już tego cofnąć automatycznie.';
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin') then
    raise exception 'Brak uprawnień administratora.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('czyzyk.cleanup'));
  select * into a from public.cleanup_actions where id = p_id for update;
  if a.id is null then
    raise exception 'Nie ma takiej operacji.' using errcode = 'P0002';
  end if;
  if a.undone_at is not null then
    raise exception 'Ta operacja jest już cofnięta.' using errcode = '22023';
  end if;

  if a.kind = 'merge' then
    perform 1 from public.events where id in (a.item_id, a.merged_id) order by id for update;
    select to_jsonb(e) into v_item from public.events e where e.id = a.item_id;
    select to_jsonb(e) into v_merged from public.events e where e.id = a.merged_id;
    if not public.cleanup_unchanged(v_item, a.after -> 'item') or not public.cleanup_unchanged(v_merged, a.after -> 'merged')
       or (select count(*) from public.bring_items where id = any(a.moved_bring_ids) and event_id = a.item_id) <> cardinality(a.moved_bring_ids)
       or (select count(*) from public.payments where id = any(a.moved_payment_ids) and event_id = a.item_id) <> cardinality(a.moved_payment_ids) then
      raise exception '%', c_changed using errcode = '22023';
    end if;
    b := jsonb_populate_record(null::public.events, a.before -> 'item');
    update public.events set
      location = b.location, meeting_point = b.meeting_point, ends_at = b.ends_at, drop_offs = b.drop_offs, schedule = b.schedule,
      extra_group_ids = b.extra_group_ids, audience = b.audience, child_ids = b.child_ids, legacy_audience = b.legacy_audience,
      source_message_ids = b.source_message_ids
     where id = a.item_id;
    update public.events set status = 'active', merged_into = null where id = a.merged_id;
    update public.bring_items set event_id = a.merged_id where id = any(a.moved_bring_ids);
    update public.payments set event_id = a.merged_id where id = any(a.moved_payment_ids);
    perform public.refresh_item_children();
    insert into public.item_changes (item_type, item_id, op, changes, rationale) values
      ('event', a.item_id, 'update', '{}', 'Cofnięto połączenie wydarzeń.'),
      ('event', a.merged_id, 'update', '{}', 'Cofnięto połączenie wydarzeń.');
  else
    v_table := public.cleanup_table(a.item_type);
    execute format('select to_jsonb(t) from public.%I t where id = $1 for update', v_table) into v_item using a.item_id;
    if not public.cleanup_unchanged(v_item, a.after -> 'item') then
      raise exception '%', c_changed using errcode = '22023';
    end if;
    execute format('update public.%I set status = ''needs_review'' where id = $1', v_table) using a.item_id;
  end if;
  update public.cleanup_actions set undone_by = p_actor, undone_at = now() where id = a.id;
end;
$$;

-- "Cofnij" in the admin panel.
create function public.admin_undo_cleanup(p_id uuid) returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  perform public.cleanup_undo(auth.uid(), p_id);
end;
$$;

revoke execute on function public.cleanup_begin(uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.cleanup_unchanged(jsonb, jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.cleanup_table(text) from public, anon, authenticated, service_role;
revoke execute on function public.cleanup_merge_events(uuid, uuid, uuid, text) from public, anon, authenticated, service_role;
revoke execute on function public.cleanup_review_item(uuid, text, uuid, text, text) from public, anon, authenticated, service_role;
revoke execute on function public.cleanup_undo(uuid, uuid) from public, anon, authenticated, service_role;
revoke execute on function public.admin_undo_cleanup(uuid) from public, anon;
grant execute on function public.admin_undo_cleanup(uuid) to authenticated;

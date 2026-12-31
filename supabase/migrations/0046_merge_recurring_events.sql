-- Merging recurring events (mcp-porzadki): the same weekly classes announced in two groups are two
-- identical series. cleanup_merge_events now joins them; everything else is as in 0045.

create or replace function public.cleanup_merge_events(p_actor uuid, p_keep uuid, p_merge uuid, p_rationale text) returns uuid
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
  if (k.repeat_weekdays is null) <> (m.repeat_weekdays is null) then
    raise exception 'Nie można scalić wydarzenia cyklicznego z jednorazowym.' using errcode = '22023';
  end if;
  -- Any difference in the series would add or drop occurrences for somebody.
  if k.repeat_weekdays is not null and (
       array(select distinct d from unnest(k.repeat_weekdays) d order by d)
         <> array(select distinct d from unnest(m.repeat_weekdays) d order by d)
       or k.repeat_until is distinct from m.repeat_until
       or k.starts_at <> m.starts_at or k.all_day <> m.all_day) then
    raise exception 'Zajęcia cykliczne mają inny początek, dni, godzinę albo koniec. To decyzja administratora.' using errcode = '22023';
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

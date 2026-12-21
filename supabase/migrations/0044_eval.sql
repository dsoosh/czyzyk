-- Extraction evaluation in the admin panel (extraction-eval): test cases collected from the
-- chat, evaluation runs done by the worker and the model's answers. Cases hold message content,
-- so like the LLM call log only admins read them; writes go through admin RPCs and the worker.

create table public.eval_cases (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- building: the worker is making the draft from source_message_id; failed: it could not.
  status text not null default 'building' check (status in ('building', 'draft', 'gold', 'failed')),
  -- The case in the evaluation set format (services/worker/eval/cases.json), without "id".
  data jsonb check (data is null or jsonb_typeof(data) = 'object'),
  error text,
  source_message_id uuid references public.messages (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status in ('building', 'failed') or data is not null)
);
create index eval_cases_building_idx on public.eval_cases (created_at) where status = 'building';

create table public.eval_runs (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  runs integer not null check (runs between 1 and 10),
  include_drafts boolean not null default false,
  judge boolean not null default false,
  case_count integer not null check (case_count > 0),
  total_calls integer not null,
  done_calls integer not null default 0,
  model text,
  prompt_hash text,
  -- Report computed by the worker (services/worker/src/eval/report.ts) and the comparison with
  -- the previous finished run.
  report jsonb,
  error text,
  requested_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
-- One run at a time: model calls cost money.
create unique index eval_runs_one_active on public.eval_runs ((true)) where status in ('queued', 'running');

create table public.eval_results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.eval_runs (id) on delete cascade,
  case_id uuid references public.eval_cases (id) on delete cascade,
  run_no integer not null,
  operations jsonb not null default '[]',
  error text,
  usage jsonb,
  -- Judge verdict for this answer (median scores, spread, reasons), when the run had a judge.
  judge jsonb,
  duration_ms integer,
  created_at timestamptz not null default now()
);
create index eval_results_run_idx on public.eval_results (run_id, case_id, run_no);

alter table public.eval_cases enable row level security;
alter table public.eval_runs enable row level security;
alter table public.eval_results enable row level security;
create policy admin_read on public.eval_cases for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.eval_runs for select to authenticated using ((select public.is_admin()));
create policy admin_read on public.eval_results for select to authenticated using ((select public.is_admin()));
revoke all on public.eval_cases, public.eval_runs, public.eval_results from anon;
revoke insert, update, delete, truncate on public.eval_cases, public.eval_runs, public.eval_results from authenticated;

-- Most model calls in one run (cases × runs).
create function public.eval_max_calls() returns integer language sql immutable set search_path = '' as $$ select 300 $$;

-- Adds a message from the chat to the tests; the worker builds the draft. Idempotent per message.
create function public.admin_add_eval_case(p_message_id uuid)
returns public.eval_cases
language plpgsql security definer
set search_path = ''
as $$
declare
  v_message public.messages;
  v_row public.eval_cases;
begin
  perform public.assert_admin();
  select * into v_message from public.messages where id = p_message_id and status = 'active';
  if v_message.id is null then
    raise exception 'Nie ma takiej wiadomości.' using errcode = 'P0002';
  end if;
  select * into v_row from public.eval_cases where source_message_id = p_message_id and status <> 'failed' limit 1;
  if v_row.id is not null then
    return v_row;
  end if;
  insert into public.eval_cases (name, source_message_id, created_by)
    values (
      coalesce(nullif(left(regexp_replace(btrim(v_message.text), '\s+', ' ', 'g'), 60), ''), 'Wiadomość z ' || to_char(v_message.sent_at at time zone 'Europe/Warsaw', 'DD.MM.YYYY')),
      p_message_id,
      auth.uid())
  returning * into v_row;
  return v_row;
end;
$$;

-- Saves a case edited by the admin: name, data and status (draft or gold).
create function public.admin_save_eval_case(p_id uuid, p_name text, p_data jsonb, p_status text)
returns public.eval_cases
language plpgsql security definer
set search_path = ''
as $$
declare
  v_row public.eval_cases;
begin
  perform public.assert_admin();
  if p_status not in ('draft', 'gold') then
    raise exception 'Nieznany status przypadku.' using errcode = '22023';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception 'Nazwa przypadku musi mieć od 1 do 120 znaków.' using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object'
     or jsonb_typeof(p_data -> 'messages') is distinct from 'array' or jsonb_array_length(p_data -> 'messages') = 0
     or jsonb_typeof(p_data -> 'expected') is distinct from 'array' then
    raise exception 'Przypadek musi mieć co najmniej jedną wiadomość i listę oczekiwanych operacji.' using errcode = '22023';
  end if;
  update public.eval_cases
     set name = btrim(p_name), data = p_data - 'id', status = p_status, error = null, updated_at = now()
   where id = p_id and status <> 'building'
  returning * into v_row;
  if v_row.id is null then
    raise exception 'Nie ma takiego przypadku albo jeszcze się buduje.' using errcode = 'P0002';
  end if;
  return v_row;
end;
$$;

create function public.admin_delete_eval_case(p_id uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  delete from public.eval_cases where id = p_id;
end;
$$;

-- Queues an evaluation run of the gold cases (and drafts, when asked).
create function public.admin_start_eval_run(p_runs integer, p_include_drafts boolean, p_judge boolean)
returns public.eval_runs
language plpgsql security definer
set search_path = ''
as $$
declare
  v_cases integer;
  v_row public.eval_runs;
begin
  perform public.assert_admin();
  if p_runs is null or p_runs not between 1 and 10 then
    raise exception 'Liczba przebiegów musi być od 1 do 10.' using errcode = '22023';
  end if;
  if exists (select 1 from public.eval_runs where status in ('queued', 'running')) then
    raise exception 'Inne uruchomienie czeka lub trwa.' using errcode = '55000';
  end if;
  select count(*) into v_cases from public.eval_cases
   where status = 'gold' or (coalesce(p_include_drafts, false) and status = 'draft');
  if v_cases = 0 then
    raise exception 'Brak przypadków do uruchomienia.' using errcode = 'P0002';
  end if;
  if v_cases * p_runs > public.eval_max_calls() then
    raise exception 'Za dużo wywołań modelu: % (limit %). Zmniejsz liczbę przebiegów.', v_cases * p_runs, public.eval_max_calls() using errcode = '22023';
  end if;
  insert into public.eval_runs (runs, include_drafts, judge, case_count, total_calls, requested_by)
    values (p_runs, coalesce(p_include_drafts, false), coalesce(p_judge, false), v_cases, v_cases * p_runs, auth.uid())
  returning * into v_row;
  return v_row;
end;
$$;

revoke execute on function public.admin_add_eval_case(uuid), public.admin_save_eval_case(uuid, text, jsonb, text),
  public.admin_delete_eval_case(uuid), public.admin_start_eval_run(integer, boolean, boolean) from public, anon;
grant execute on function public.admin_add_eval_case(uuid), public.admin_save_eval_case(uuid, text, jsonb, text),
  public.admin_delete_eval_case(uuid), public.admin_start_eval_run(integer, boolean, boolean) to authenticated;

-- Kodevane portal agent: run once in Supabase -> SQL editor.
-- Everything is reached with the server key only; the browser never talks to the database.

create extension if not exists pgcrypto;

-- Demo switches, one row.
create table if not exists public.pa_settings (
  id int primary key default 1 check (id = 1),
  -- "classic" or "redesign": the redesign renames buttons, fields and columns to test the agent
  layout text not null default 'classic' check (layout in ('classic', 'redesign')),
  updated_at timestamptz not null default now()
);
insert into public.pa_settings (id) values (1) on conflict do nothing;

-- Stock levels inside the demo portal.
create table if not exists public.pa_stock (
  sku text primary key check (sku ~ '^[A-Z]{2}-[0-9]{3}$'),
  name text not null,
  qty int not null check (qty between 0 and 100000),
  reorder_level int not null check (reorder_level >= 0),
  reorder_qty int not null check (reorder_qty > 0),
  updated_at timestamptz not null default now(),
  updated_by text not null default 'seed'
);

insert into public.pa_stock (sku, name, qty, reorder_level, reorder_qty) values
  ('CB-104', 'Kraft shipping box, medium', 420, 300, 600),
  ('CB-118', 'Kraft shipping box, large', 180, 200, 400),
  ('TP-201', 'Packing tape, 48mm', 95, 120, 240),
  ('BW-310', 'Bubble wrap roll, 50m', 64, 40, 80),
  ('LB-422', 'Thermal shipping labels, 500', 210, 150, 300),
  ('MP-515', 'Mailer pouch, padded', 38, 60, 150),
  ('GL-630', 'Nitrile gloves, box of 100', 140, 80, 160),
  ('PL-702', 'Pallet wrap, 23 micron', 22, 30, 60)
on conflict (sku) do nothing;

-- One row per agent run.
create table if not exists public.pa_runs (
  id uuid primary key default gen_random_uuid(),
  trigger text not null check (trigger in ('schedule', 'manual', 'approval')),
  status text not null default 'queued' check (status in ('queued', 'running', 'succeeded', 'failed', 'awaiting_approval')),
  layout text,
  orders_count int,
  healed_count int not null default 0,
  sheet_rows int,
  error text,
  output jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index if not exists pa_runs_created_idx on public.pa_runs (created_at desc);
-- Only one run may be queued or running at a time; a second "Run now" gets a unique violation instead of a parallel run.
create unique index if not exists pa_runs_one_active on public.pa_runs ((true)) where status in ('queued', 'running');

-- Every step of a run, with its screenshot.
create table if not exists public.pa_steps (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.pa_runs (id) on delete cascade,
  idx int not null,
  name text not null,
  status text not null check (status in ('ok', 'healed', 'retried', 'failed', 'skipped')),
  detail text,
  screenshot text,
  ms int,
  created_at timestamptz not null default now()
);
create index if not exists pa_steps_run_idx on public.pa_steps (run_id, idx);

-- Sensitive actions wait here for a person.
create table if not exists public.pa_approvals (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.pa_runs (id) on delete cascade,
  action text not null check (action in ('restock')),
  -- [{ sku, name, qty, reorder_level, add }]
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'done', 'failed')),
  decided_at timestamptz,
  executed_run_id uuid references public.pa_runs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists pa_approvals_status_idx on public.pa_approvals (status, created_at desc);

-- Fixed-window rate limits (shared by every serverless instance).
create table if not exists public.rate_limits (
  key text primary key,
  count int not null default 0,
  reset_at timestamptz not null
);
create index if not exists rate_limits_reset_idx on public.rate_limits (reset_at);

create or replace function public.hit_rate_limit(p_key text, p_window_seconds int, p_max int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  insert into public.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update
    set count = case when r.reset_at < now() then 1 else r.count + 1 end,
        reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_window_seconds) else r.reset_at end
  returning count into v_count;
  return v_count <= p_max;
end;
$$;
revoke all on function public.hit_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, int, int) to service_role;

alter table public.pa_settings enable row level security;
alter table public.pa_stock enable row level security;
alter table public.pa_runs enable row level security;
alter table public.pa_steps enable row level security;
alter table public.pa_approvals enable row level security;
alter table public.rate_limits enable row level security;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Public bucket for step screenshots (the demo portal only shows fictional data).
-- Only JPEGs up to 500 KB; nothing can be listed or uploaded without the server key (no storage policies).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('run-shots', 'run-shots', true, 512000, array['image/jpeg'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Eros dashboard: tabellen en beveiliging
-- Draai dit één keer in Supabase: SQL Editor > New query > plakken > Run.
-- Alleen e-mailadressen in public.toegang kunnen data lezen of wijzigen.

-- Wie mag erin
create table if not exists public.toegang (
  email text primary key
);
alter table public.toegang enable row level security;
-- Geen policies: deze tabel is via de site onzichtbaar en onwijzigbaar.

create or replace function public.is_eigenaar()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.toegang
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_eigenaar() from public, anon;
grant execute on function public.is_eigenaar() to authenticated;

-- Bijwerktijd automatisch bijhouden
create or replace function public.zet_bijgewerkt()
returns trigger language plpgsql as $$
begin
  new.bijgewerkt = now();
  return new;
end;
$$;

-- Tabellen
create table if not exists public.projecten (
  id text primary key default gen_random_uuid()::text,
  nr integer,
  naam text not null,
  rol text,
  status text default 'Actief',
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

create table if not exists public.poorten (
  id text primary key default gen_random_uuid()::text,
  project text references public.projecten(id) on delete set null,
  nr integer,
  naam text not null,
  deadline date,
  criterium text,
  status text default 'Open',
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

create table if not exists public.taken (
  id text primary key default gen_random_uuid()::text,
  project text references public.projecten(id) on delete set null,
  werkstroom text,
  taak text not null,
  eigenaar text,
  deadline date,
  poort text,
  status text default 'Te doen',
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

create table if not exists public.kpis (
  id text primary key default gen_random_uuid()::text,
  project text references public.projecten(id) on delete set null,
  nr integer,
  kpi text not null,
  doel double precision,
  huidig double precision default 0,
  eenheid text,
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

create table if not exists public.kpihistorie (
  id text primary key default gen_random_uuid()::text,
  kpi text,
  "kpiNaam" text,
  waarde double precision,
  datum date,
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

create table if not exists public.risicos (
  id text primary key default gen_random_uuid()::text,
  project text references public.projecten(id) on delete set null,
  nr integer,
  risico text not null,
  kans text,
  impact text,
  maatregel text,
  status text default 'Open',
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

create table if not exists public.besluiten (
  id text primary key default gen_random_uuid()::text,
  project text references public.projecten(id) on delete set null,
  datum date,
  besluit text not null,
  wie text,
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);

-- Beveiliging per tabel: alleen de eigenaar, niemand anders
do $$
declare t text;
begin
  foreach t in array array['projecten','poorten','taken','kpis','kpihistorie','risicos','besluiten'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists eigenaar on public.%I', t);
    execute format('create policy eigenaar on public.%I for all to authenticated using (public.is_eigenaar()) with check (public.is_eigenaar())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop trigger if exists bijgewerkt on public.%I', t);
    execute format('create trigger bijgewerkt before update on public.%I for each row execute function public.zet_bijgewerkt()', t);
  end loop;
end $$;

revoke all on public.toegang from anon, authenticated;

-- Eros: sleutel voor het versleutelde document (Totaaloverzicht).
-- Draai dit één keer in Supabase: SQL Editor > New query > plakken > Run.
-- De geheime sleutel wordt door Eros zelf aangemaakt (tab Document > sleutel aanmaken)
-- en is daarna alleen leesbaar voor de eigenaar.

create table if not exists public.sleutels (
  naam text primary key,
  waarde jsonb not null,
  aangemaakt timestamptz default now(),
  bijgewerkt timestamptz default now()
);
alter table public.sleutels enable row level security;
drop policy if exists eigenaar on public.sleutels;
create policy eigenaar on public.sleutels for all to authenticated
  using (public.is_eigenaar()) with check (public.is_eigenaar());
revoke all on public.sleutels from anon;
grant select, insert, update, delete on public.sleutels to authenticated;
drop trigger if exists bijgewerkt on public.sleutels;
create trigger bijgewerkt before update on public.sleutels
  for each row execute function public.zet_bijgewerkt();

notify pgrst, 'reload schema';

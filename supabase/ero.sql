-- Eros: de "ero" (voortgang) voor widget en wekelijkse melding.
-- Draai dit één keer in Supabase: SQL Editor > New query > plakken > Run.

-- 1. Bijhouden wanneer een taak klaar is (voor "deze week afgerond")
alter table public.taken add column if not exists klaar_op timestamptz;
update public.taken set klaar_op = bijgewerkt where status = 'Klaar' and klaar_op is null;

create or replace function public.zet_klaar_op()
returns trigger language plpgsql as $$
begin
  if new.status = 'Klaar' then
    if tg_op = 'INSERT' or old.status is distinct from 'Klaar' then
      new.klaar_op = now();
    elsif new.klaar_op is null then
      new.klaar_op = old.klaar_op;
    end if;
  else
    new.klaar_op = null;
  end if;
  return new;
end;
$$;
drop trigger if exists klaar_op on public.taken;
create trigger klaar_op before insert or update on public.taken
  for each row execute function public.zet_klaar_op();

-- 2. De ero en de status in één antwoord
create or replace function public.ero_status()
returns json
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  resultaat json;
begin
  if not public.is_eigenaar() then
    raise exception 'geen toegang';
  end if;

  with t as (select * from public.taken)
  select json_build_object(
    'ero', case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where status = 'Klaar') / count(*)) end,
    'bezigPct', case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where status = 'Bezig') / count(*)) end,
    'klaar', count(*) filter (where status = 'Klaar'),
    'totaal', count(*),
    'bezig', count(*) filter (where status = 'Bezig'),
    'telaat', count(*) filter (where coalesce(status, '') <> 'Klaar' and deadline < current_date),
    'klaarDezeWeek', count(*) filter (where klaar_op >= now() - interval '7 days'),
    'dezeWeekDeadline', count(*) filter (where coalesce(status, '') <> 'Klaar' and deadline between current_date and current_date + 7),
    'poortenGehaald', (select count(*) from public.poorten where status = 'Gehaald'),
    'poortenTotaal', (select count(*) from public.poorten),
    'volgendePoort', (
      select json_build_object('naam', naam, 'datum', deadline, 'dagen', deadline - current_date)
      from public.poorten where coalesce(status, 'Open') <> 'Gehaald'
      order by deadline nulls last limit 1
    ),
    'risicoHoog', (select count(*) from public.risicos where coalesce(status, 'Open') <> 'Beheerst' and impact = 'Hoog'),
    'projecten', (
      select coalesce(json_agg(json_build_object(
        'naam', p.naam,
        'ero', (select case when count(*) = 0 then 0 else round(100.0 * count(*) filter (where x.status = 'Klaar') / count(*)) end
                from public.taken x where x.project = p.id)
      ) order by p.nr), '[]'::json)
      from public.projecten p
    ),
    'eerstvolgend', (
      select coalesce(json_agg(json_build_object('taak', taak, 'deadline', deadline) order by deadline), '[]'::json)
      from (select taak, deadline from public.taken
            where coalesce(status, '') <> 'Klaar' and deadline is not null
            order by deadline limit 3) e
    ),
    'tijd', now()
  ) into resultaat
  from t;

  return resultaat;
end;
$$;
revoke all on function public.ero_status() from public, anon;
grant execute on function public.ero_status() to authenticated;

notify pgrst, 'reload schema';

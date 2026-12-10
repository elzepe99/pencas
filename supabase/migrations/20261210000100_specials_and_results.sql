-- ════════════════════════════════════════════════════════════════════════
-- 1) Campeón y goleador cierran al empezar la fase de grupos, no la fase previa.
-- 2) Se guarda cuándo se cargó cada resultado, para avisar aunque se actualice tarde.
-- ════════════════════════════════════════════════════════════════════════

-- starts_at = primer kickoff sin contar las fases previas. Mientras solo haya fases previas queda en null (abierto).
-- Igual que isPreliminaryPhase en src/lib/domain/lock.ts. Los triggers de matches ya llaman a esta función.
create or replace function public.tournament_start(p_tournament uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select min(m.kickoff_at)
  from public.matches m join public.phases p on p.id = m.phase_id
  where m.tournament_id = p_tournament and m.status <> 'cancelled' and p.name not ilike 'fase previa%'
$$;
revoke execute on function public.tournament_start(uuid) from public, anon, authenticated;

create or replace function public.refresh_tournament_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.tournaments t
  set starts_at = public.tournament_start(t.id)
  where t.id in (select tournament_id from changed_rows)
    and t.starts_at is distinct from public.tournament_start(t.id);
  return null;
end $$;

update public.tournaments t set starts_at = public.tournament_start(t.id)
where t.starts_at is distinct from public.tournament_start(t.id);

-- Los partidos que ya tenían resultado quedan en null: no se avisan de nuevo.
alter table public.matches add column result_at timestamptz;

create or replace function public.matches_result_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status <> 'finished' or new.home_goals_90 is null then
    new.result_at := null;
  elsif tg_op = 'INSERT' then
    new.result_at := now();
  elsif old.status = 'finished' and old.home_goals_90 is not null then
    new.result_at := old.result_at; -- una corrección no es un resultado nuevo
  else
    new.result_at := now();
  end if;
  return new;
end $$;

create trigger matches_result_at before insert or update on public.matches
  for each row execute function public.matches_result_at();

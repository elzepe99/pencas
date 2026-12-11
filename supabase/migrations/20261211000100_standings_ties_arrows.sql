-- Tabla: empates compartidos y flechas que no mienten.
--
-- Antes: row_number() (dos empatados quedaban 1 y 2 por orden alfabético) y prev_rank = el puesto antes de
-- cada recálculo. Como se recalcula una vez por partido actualizado, y también cuando alguien se suma al grupo,
-- las flechas mostraban subidas y bajadas que no existían.
--
-- Ahora: rank() (los empatados comparten el puesto: 1, 1, 3) y prev_rank = el puesto que tenía cada uno antes
-- del último día con resultados (día de Uruguay, sin campeón ni goleador). Da lo mismo recalcular una o diez
-- veces. Null si todavía no hubo un día anterior.
-- Espejo de computeStandings en src/lib/domain/standings.ts.
create or replace function public.recalc_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  g public.groups%rowtype;
  tr public.tournament_results%rowtype;
  last_day date;
  has_prev boolean;
begin
  select * into g from public.groups where id = p_group;
  if not found then return; end if;
  select * into tr from public.tournament_results where tournament_id = g.tournament_id;

  select max((mt.kickoff_at at time zone 'America/Montevideo')::date) into last_day
  from public.matches mt
  where mt.tournament_id = g.tournament_id and mt.status = 'finished' and mt.home_goals_90 is not null;

  select exists (
    select 1 from public.matches mt
    where mt.tournament_id = g.tournament_id and mt.status = 'finished' and mt.home_goals_90 is not null
      and (mt.kickoff_at at time zone 'America/Montevideo')::date < last_day
  ) into has_prev;

  with members as (
    select m.user_id, p.name
    from public.memberships m join public.profiles p on p.id = m.user_id
    where m.group_id = p_group
  ), hits as (
    select pr.user_id,
      (pr.home_goals = mt.home_goals_90 and pr.away_goals = mt.away_goals_90) as exact,
      (not (pr.home_goals = mt.home_goals_90 and pr.away_goals = mt.away_goals_90)
        and sign(pr.home_goals - pr.away_goals) = sign(mt.home_goals_90 - mt.away_goals_90)) as outcome,
      coalesce((mt.kickoff_at at time zone 'America/Montevideo')::date < last_day, false) as before_last_day
    from public.predictions pr
    join public.matches mt on mt.id = pr.match_id
    where mt.tournament_id = g.tournament_id and mt.status = 'finished' and mt.home_goals_90 is not null
      and pr.user_id in (select user_id from members)
  ), match_pts as (
    select user_id,
      count(*) filter (where exact) as exact_hits,
      count(*) filter (where outcome) as outcome_hits,
      count(*) filter (where exact and before_last_day) as prev_exact,
      count(*) filter (where outcome and before_last_day) as prev_outcome
    from hits
    group by user_id
  ), sp as (
    select s.user_id,
      (tr.champion_team_id is not null and s.champion_team_id = tr.champion_team_id) as champion_hit,
      (cardinality(coalesce(tr.top_scorer_names, '{}')) > 0
        and public.normalize_name(s.scorer_name) <> ''
        and public.normalize_name(s.scorer_name) in (select public.normalize_name(x) from unnest(tr.top_scorer_names) x)) as scorer_hit
    from public.special_predictions s
    where s.tournament_id = g.tournament_id
  ), scored as (
    select mb.user_id,
      coalesce(mp.exact_hits, 0)::int as exact_hits,
      coalesce(mp.outcome_hits, 0)::int as outcome_hits,
      coalesce(mp.prev_exact, 0)::int as prev_exact,
      coalesce(mp.prev_outcome, 0)::int as prev_outcome,
      coalesce(sp.champion_hit, false) as champion_hit,
      coalesce(sp.scorer_hit, false) as scorer_hit
    from members mb
    left join match_pts mp on mp.user_id = mb.user_id
    left join sp on sp.user_id = mb.user_id
  ), totals as (
    select *,
      (exact_hits * g.pts_exact + outcome_hits * g.pts_outcome
        + case when champion_hit then g.pts_champion else 0 end
        + case when scorer_hit then g.pts_scorer else 0 end)::int as points,
      (prev_exact * g.pts_exact + prev_outcome * g.pts_outcome)::int as prev_points
    from scored
  ), ranked as (
    select *,
      rank() over (order by points desc, exact_hits desc, outcome_hits desc)::int as new_rank,
      rank() over (order by prev_points desc, prev_exact desc, prev_outcome desc)::int as old_rank
    from totals
  )
  insert into public.group_standings as gs (group_id, user_id, points, exact_hits, outcome_hits, champion_hit, scorer_hit, rank, prev_rank)
  select p_group, user_id, points, exact_hits, outcome_hits, champion_hit, scorer_hit, new_rank, case when has_prev then old_rank end
  from ranked
  on conflict (group_id, user_id) do update set
    points = excluded.points,
    exact_hits = excluded.exact_hits,
    outcome_hits = excluded.outcome_hits,
    champion_hit = excluded.champion_hit,
    scorer_hit = excluded.scorer_hit,
    rank = excluded.rank,
    prev_rank = excluded.prev_rank;
end $$;

-- Las tablas que ya existen pasan al criterio nuevo.
do $$
declare gid uuid;
begin
  for gid in select id from public.groups loop
    perform public.recalc_group(gid);
  end loop;
end $$;

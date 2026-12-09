-- ════════════════════════════════════════════════════════════════════════
-- Lógica en la base: helpers de permisos, alta de usuarios, pronósticos con
-- cierre por hora del servidor, recálculo de tablas y auditoría.
-- ════════════════════════════════════════════════════════════════════════

-- ─── Helpers de permisos (security definer para no recursar en RLS) ───
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function public.is_group_member(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where group_id = p_group and user_id = auth.uid())
$$;

create or replace function public.is_group_admin(p_group uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where group_id = p_group and user_id = auth.uid() and role = 'admin')
$$;

-- ¿El usuario actual comparte algún grupo de ese torneo con p_user?
create or replace function public.shares_group(p_user uuid, p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships a
    join public.memberships b on b.group_id = a.group_id
    join public.groups g on g.id = a.group_id
    where a.user_id = auth.uid() and b.user_id = p_user and g.tournament_id = p_tournament
  )
$$;

-- Cierre: hasta el kickoff, con la hora del servidor. Mismo criterio que isPredictionOpen() en TS.
create or replace function public.match_is_open(p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.matches
    where id = p_match and status = 'scheduled' and home_team_id is not null and away_team_id is not null
      and kickoff_at is not null and now() < kickoff_at
  )
$$;

create or replace function public.specials_open(p_tournament uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select now() < coalesce(starts_at, 'infinity'::timestamptz) from public.tournaments where id = p_tournament), false)
$$;

-- Los pronósticos de los demás se ven recién cuando el partido cierra, y solo entre compañeros de grupo.
create or replace function public.can_see_prediction(p_user uuid, p_match uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_user = auth.uid() or exists (
    select 1 from public.matches m
    where m.id = p_match
      and (m.status in ('live', 'finished') or (m.kickoff_at is not null and now() >= m.kickoff_at))
      and public.shares_group(p_user, m.tournament_id)
  )
$$;

-- ─── Alta de usuarios: crea el perfil al registrarse (Google o usuario/contraseña) ───
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  display_name text := nullif(trim(coalesce(meta ->> 'name', meta ->> 'full_name', '')), '');
begin
  insert into public.profiles (id, name, email, username, avatar_url, auth_provider, onboarded)
  values (
    new.id,
    left(coalesce(display_name, split_part(coalesce(new.email, ''), '@', 1)), 40),
    new.email,
    nullif(lower(meta ->> 'username'), ''),
    meta ->> 'avatar_url',
    provider,
    -- Con usuario/contraseña el nombre se pide en el registro; con Google lo confirmamos en el primer login.
    display_name is not null and provider = 'email'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nadie se cambia el rol a sí mismo, y solo un admin global cambia roles.
-- auth.uid() null = service role / migraciones: permitido.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    if not public.is_admin() then
      raise exception 'Solo un admin global puede cambiar roles' using errcode = '42501';
    end if;
    if new.id = auth.uid() then
      raise exception 'No podés cambiar tu propio rol' using errcode = '42501';
    end if;
  end if;
  if new.email is distinct from old.email and auth.uid() is not null then
    new.email := old.email; -- el email lo maneja Supabase Auth
  end if;
  return new;
end $$;

create trigger profiles_protect before update on public.profiles
  for each row execute function public.protect_profile();

-- ─── Grupos: quien crea queda como admin del grupo ───
create or replace function public.groups_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  new.invite_code := upper(new.invite_code);
  return new;
end $$;

create trigger groups_before_insert before insert on public.groups
  for each row execute function public.groups_before_insert();

create or replace function public.groups_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.created_by is not null then
    insert into public.memberships (group_id, user_id, role) values (new.id, new.created_by, 'admin')
    on conflict (group_id, user_id) do update set role = 'admin';
    perform public.recalc_group(new.id);
  end if;
  return new;
end $$;

-- El torneo de un grupo no cambia después de creado.
create or replace function public.groups_before_update() returns trigger
language plpgsql as $$
begin
  if new.tournament_id <> old.tournament_id then
    raise exception 'El torneo no se puede cambiar después de crear el grupo' using errcode = '42501';
  end if;
  new.invite_code := upper(new.invite_code);
  return new;
end $$;

create trigger groups_before_update before update on public.groups
  for each row execute function public.groups_before_update();

-- No se puede quitar al último admin de un grupo (salvo que se borre el grupo entero).
create or replace function public.memberships_keep_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin'
     and exists (select 1 from public.groups where id = old.group_id)
     and not exists (select 1 from public.memberships where group_id = old.group_id and role = 'admin' and user_id <> old.user_id) then
    raise exception 'El grupo tiene que tener al menos un admin' using errcode = '42501';
  end if;
  return old;
end $$;

create trigger memberships_keep_admin before delete on public.memberships
  for each row execute function public.memberships_keep_admin();

-- ─── Recálculo de tablas (espejo de computeStandings en TS) ───
-- Orden: puntos > exactos > aciertos de ganador > alfabético.
create or replace function public.recalc_group(p_group uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  g public.groups%rowtype;
  tr public.tournament_results%rowtype;
begin
  select * into g from public.groups where id = p_group;
  if not found then return; end if;
  select * into tr from public.tournament_results where tournament_id = g.tournament_id;

  with members as (
    select m.user_id, p.name
    from public.memberships m join public.profiles p on p.id = m.user_id
    where m.group_id = p_group
  ), match_pts as (
    select pr.user_id,
      count(*) filter (where pr.home_goals = mt.home_goals_90 and pr.away_goals = mt.away_goals_90) as exact_hits,
      count(*) filter (where not (pr.home_goals = mt.home_goals_90 and pr.away_goals = mt.away_goals_90)
                        and sign(pr.home_goals - pr.away_goals) = sign(mt.home_goals_90 - mt.away_goals_90)) as outcome_hits
    from public.predictions pr
    join public.matches mt on mt.id = pr.match_id
    where mt.tournament_id = g.tournament_id and mt.status = 'finished' and mt.home_goals_90 is not null
      and pr.user_id in (select user_id from members)
    group by pr.user_id
  ), sp as (
    select s.user_id,
      (tr.champion_team_id is not null and s.champion_team_id = tr.champion_team_id) as champion_hit,
      (cardinality(coalesce(tr.top_scorer_names, '{}')) > 0
        and public.normalize_name(s.scorer_name) <> ''
        and public.normalize_name(s.scorer_name) in (select public.normalize_name(x) from unnest(tr.top_scorer_names) x)) as scorer_hit
    from public.special_predictions s
    where s.tournament_id = g.tournament_id
  ), scored as (
    select mb.user_id, mb.name,
      coalesce(mp.exact_hits, 0)::int as exact_hits,
      coalesce(mp.outcome_hits, 0)::int as outcome_hits,
      coalesce(sp.champion_hit, false) as champion_hit,
      coalesce(sp.scorer_hit, false) as scorer_hit
    from members mb
    left join match_pts mp on mp.user_id = mb.user_id
    left join sp on sp.user_id = mb.user_id
  ), totals as (
    select *, (exact_hits * g.pts_exact + outcome_hits * g.pts_outcome
      + case when champion_hit then g.pts_champion else 0 end
      + case when scorer_hit then g.pts_scorer else 0 end)::int as points
    from scored
  ), ranked as (
    select *, row_number() over (
      order by points desc, exact_hits desc, outcome_hits desc, public.normalize_name(name), user_id
    )::int as new_rank
    from totals
  )
  insert into public.group_standings as gs (group_id, user_id, points, exact_hits, outcome_hits, champion_hit, scorer_hit, rank, prev_rank)
  select p_group, user_id, points, exact_hits, outcome_hits, champion_hit, scorer_hit, new_rank, null
  from ranked
  on conflict (group_id, user_id) do update set
    points = excluded.points,
    exact_hits = excluded.exact_hits,
    outcome_hits = excluded.outcome_hits,
    champion_hit = excluded.champion_hit,
    scorer_hit = excluded.scorer_hit,
    prev_rank = case when gs.rank is distinct from excluded.rank then gs.rank else gs.prev_rank end,
    rank = excluded.rank;
end $$;

create or replace function public.recalc_tournament(p_tournament uuid) returns void
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  for gid in select id from public.groups where tournament_id = p_tournament loop
    perform public.recalc_group(gid);
  end loop;
end $$;

create trigger groups_after_insert after insert on public.groups
  for each row execute function public.groups_after_insert();

-- Cambió el puntaje del grupo → recalcular
create or replace function public.groups_after_scoring() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.recalc_group(new.id);
  return new;
end $$;

create trigger groups_after_scoring after update of pts_exact, pts_outcome, pts_champion, pts_scorer on public.groups
  for each row
  when (old.pts_exact is distinct from new.pts_exact or old.pts_outcome is distinct from new.pts_outcome
     or old.pts_champion is distinct from new.pts_champion or old.pts_scorer is distinct from new.pts_scorer)
  execute function public.groups_after_scoring();

-- Terminó o se corrigió un partido → recalcular los grupos del torneo (una vez por sentencia)
create or replace function public.matches_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  for tid in
    select distinct n.tournament_id
    from new_rows n join old_rows o on o.id = n.id
    where (n.status = 'finished' or o.status = 'finished')
      and (n.status is distinct from o.status
        or n.home_goals_90 is distinct from o.home_goals_90
        or n.away_goals_90 is distinct from o.away_goals_90)
  loop
    perform public.recalc_tournament(tid);
  end loop;
  return null;
end $$;

create trigger matches_after_update after update on public.matches
  referencing new table as new_rows old table as old_rows
  for each statement execute function public.matches_after_update();

create or replace function public.matches_after_delete() returns trigger
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  for tid in select distinct tournament_id from old_rows where status = 'finished' loop
    perform public.recalc_tournament(tid);
  end loop;
  return null;
end $$;

create trigger matches_after_delete after delete on public.matches
  referencing old table as old_rows
  for each statement execute function public.matches_after_delete();

-- starts_at del torneo = primer kickoff (cierra campeón y goleador)
create or replace function public.refresh_tournament_start() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.tournaments t
  set starts_at = (select min(kickoff_at) from public.matches m where m.tournament_id = t.id and m.status <> 'cancelled')
  where t.id in (select tournament_id from changed_rows)
    and t.starts_at is distinct from (select min(kickoff_at) from public.matches m where m.tournament_id = t.id and m.status <> 'cancelled');
  return null;
end $$;

create trigger matches_start_ins after insert on public.matches
  referencing new table as changed_rows for each statement execute function public.refresh_tournament_start();
create trigger matches_start_upd after update on public.matches
  referencing new table as changed_rows for each statement execute function public.refresh_tournament_start();
create trigger matches_start_del after delete on public.matches
  referencing old table as changed_rows for each statement execute function public.refresh_tournament_start();

-- Campeón / goleador cargados → recalcular
create or replace function public.results_after_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.recalc_tournament(coalesce(new.tournament_id, old.tournament_id));
  return null;
end $$;

create trigger tournament_results_recalc after insert or update or delete on public.tournament_results
  for each row execute function public.results_after_change();

-- Alguien se fue o lo quitaron → recalcular posiciones del resto
create or replace function public.memberships_after_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.groups where id = old.group_id) then
    perform public.recalc_group(old.group_id);
  end if;
  return null;
end $$;

create trigger memberships_after_delete after delete on public.memberships
  for each row execute function public.memberships_after_delete();

-- ─── Auditoría de cambios manuales (auth.uid() presente = cambio desde la app, no la sync) ───
create or replace function public.audit_manual_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    return null;
  end if;
  -- Cambios derivados (primer kickoff, marca de sync) no son ediciones del admin.
  if tg_op = 'UPDATE' and (to_jsonb(new) - 'updated_at' - 'starts_at' - 'last_fixture_sync_at')
                        = (to_jsonb(old) - 'updated_at' - 'starts_at' - 'last_fixture_sync_at') then
    return null;
  end if;
  insert into public.audit_log (actor_id, entity, entity_id, before, after)
  values (
    auth.uid(), tg_table_name,
    coalesce((to_jsonb(new) ->> 'id')::uuid, (to_jsonb(old) ->> 'id')::uuid),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return null;
end $$;

create trigger audit_matches after insert or update or delete on public.matches
  for each row execute function public.audit_manual_change();
create trigger audit_tournaments after insert or update or delete on public.tournaments
  for each row execute function public.audit_manual_change();
create trigger audit_results after insert or update or delete on public.tournament_results
  for each row execute function public.audit_manual_change();
create trigger audit_profile_role after update of role on public.profiles
  for each row when (old.role is distinct from new.role) execute function public.audit_manual_change();

-- ─── RPCs que usa la app ───

-- Guardado en lote. Cada ítem: {"match_id": uuid, "home": int, "away": int}.
-- Devuelve el estado por partido: saved | closed | invalid. El cierre se valida con now() del servidor.
create or replace function public.save_predictions(p_items jsonb)
returns table (match_id uuid, status text)
language plpgsql security invoker set search_path = public as $$
declare
  it jsonb;
  mid uuid;
  h int;
  a int;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión' using errcode = '42501';
  end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    mid := (it ->> 'match_id')::uuid;
    h := (it ->> 'home')::int;
    a := (it ->> 'away')::int;
    if h is null or a is null or h not between 0 and 30 or a not between 0 and 30 then
      match_id := mid; status := 'invalid'; return next; continue;
    end if;
    if not public.match_is_open(mid) then
      match_id := mid; status := 'closed'; return next; continue;
    end if;
    insert into public.predictions as p (user_id, match_id, home_goals, away_goals)
    values (auth.uid(), mid, h, a)
    on conflict on constraint predictions_user_id_match_id_key do update set home_goals = excluded.home_goals, away_goals = excluded.away_goals;
    match_id := mid; status := 'saved'; return next;
  end loop;
end $$;

create or replace function public.save_special(p_tournament uuid, p_champion uuid, p_scorer text)
returns void
language plpgsql security invoker set search_path = public as $$
begin
  if not public.specials_open(p_tournament) then
    raise exception 'Campeón y goleador ya cerraron' using errcode = '42501';
  end if;
  insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name)
  values (auth.uid(), p_tournament, p_champion, nullif(trim(p_scorer), ''))
  on conflict (user_id, tournament_id) do update
    set champion_team_id = excluded.champion_team_id, scorer_name = excluded.scorer_name;
end $$;

-- Unirse con código o link. Devuelve el id del grupo.
create or replace function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid;
begin
  if auth.uid() is null then
    raise exception 'Necesitás iniciar sesión' using errcode = '42501';
  end if;
  select id into gid from public.groups where invite_code = upper(trim(p_code));
  if gid is null then
    raise exception 'No encontramos un grupo con ese código' using errcode = 'P0002';
  end if;
  insert into public.memberships (group_id, user_id, role) values (gid, auth.uid(), 'player')
  on conflict (group_id, user_id) do nothing;
  perform public.recalc_group(gid);
  return gid;
end $$;

-- Datos mínimos de un grupo a partir del código (para la pantalla de invitación, antes de unirse).
create or replace function public.preview_invite(p_code text)
returns table (group_id uuid, group_name text, tournament_name text, tournament_season text, members bigint)
language sql stable security definer set search_path = public as $$
  select g.id, g.name, t.name, t.season, (select count(*) from public.memberships m where m.group_id = g.id)
  from public.groups g join public.tournaments t on t.id = g.tournament_id
  where g.invite_code = upper(trim(p_code))
$$;

create or replace function public.regenerate_invite_code(p_group uuid) returns text
language plpgsql security definer set search_path = public as $$
declare code text;
begin
  if not (public.is_group_admin(p_group) or public.is_admin()) then
    raise exception 'Solo el admin del grupo puede regenerar el código' using errcode = '42501';
  end if;
  loop
    code := public.gen_invite_code();
    exit when not exists (select 1 from public.groups where invite_code = code);
  end loop;
  update public.groups set invite_code = code where id = p_group;
  return code;
end $$;

-- Para la sync: suma requests del día de forma atómica y devuelve el total.
create or replace function public.bump_api_usage(p_count int) returns int
language sql security definer set search_path = public as $$
  insert into public.api_usage (day, requests) values ((now() at time zone 'America/Montevideo')::date, p_count)
  on conflict (day) do update set requests = public.api_usage.requests + excluded.requests
  returning requests
$$;

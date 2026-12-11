-- Pruebas de reglas en la base (corre después de migraciones + seed). Cualquier falla aborta.
\set ON_ERROR_STOP on
set client_min_messages = notice;
\pset tuples_only on
\pset format unaligned

create or replace function pg_temp.login(p_username text) returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', (select id::text from public.profiles where username = p_username), false);
  execute 'set role authenticated';
end $$;
create or replace function pg_temp.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'FALLÓ: %', msg; end if;
  raise notice 'ok · %', msg;
end $$;
create or replace function pg_temp.mid(k text) returns uuid language sql as $$
  select m.id from public.matches m
  join public.teams h on h.id = m.home_team_id join public.teams a on a.id = m.away_team_id
  where h.short_name || '-' || a.short_name || '-' || coalesce(m.leg, '') = k
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ─── Seed ───
select pg_temp.ok((select count(*) from public.profiles) = 9, 'seed: 9 usuarios con perfil');
select pg_temp.ok((select role from public.profiles where username = 'leo') = 'admin', 'seed: Leo es admin global');
select pg_temp.ok((select count(*) from public.tournaments) = 3, 'seed: 3 torneos');
select pg_temp.ok((select starts_at = (select min(kickoff_at) from public.matches m where m.tournament_id = t.id) from public.tournaments t where name = 'Copa Libertadores'), 'starts_at = primer kickoff');
select pg_temp.ok((select count(*) from public.group_standings) = (select count(*) from public.memberships), 'una fila de tabla por miembro');
select pg_temp.ok((select count(*) from public.group_standings where prev_rank is not null) > 0, 'hay movimiento en las tablas (prev_rank)');
select pg_temp.ok((select count(*) from public.memberships m join public.groups g on g.id = m.group_id where m.role = 'admin' and m.user_id = g.created_by) = 4, 'el creador queda admin de cada grupo');

-- Puntos de La familia (5/2) recalculados a mano para Leo: exacto o1 (2-0) + ganador o3 (1-1 vs 3-1? no) ...
select pg_temp.ok((
  select gs.points = (gs.exact_hits * 5 + gs.outcome_hits * 2)
  from public.group_standings gs join public.groups g on g.id = gs.group_id join public.profiles p on p.id = gs.user_id
  where g.name = 'La familia' and p.username = 'leo'), 'puntos = exactos×5 + ganador×2 en La familia');

-- ─── Cierre de campeón sin fases previas, y cuándo se cargó cada resultado ───
do $$
declare t uuid; previa uuid; grupos uuid; m uuid; k timestamptz := now() + interval '60 days'; r timestamptz;
begin
  insert into public.tournaments (name, season) values ('Copa de prueba', 'X') returning id into t;
  insert into public.phases (tournament_id, name) values (t, 'Fase previa 1') returning id into previa;
  insert into public.phases (tournament_id, name) values (t, 'Fase de grupos') returning id into grupos;
  insert into public.matches (tournament_id, phase_id, kickoff_at) values (t, previa, now() - interval '1 day') returning id into m;
  perform pg_temp.ok((select starts_at is null from public.tournaments where id = t) and public.specials_open(t), 'con la fase previa empezada, campeón sigue abierto');
  insert into public.matches (tournament_id, phase_id, kickoff_at) values (t, grupos, k);
  perform pg_temp.ok((select starts_at = k from public.tournaments where id = t), 'campeón cierra con el primer partido de grupos');
  update public.matches set kickoff_at = now() - interval '1 minute' where tournament_id = t and phase_id = grupos;
  perform pg_temp.ok(not public.specials_open(t), 'campeón cerrado al empezar los grupos');

  perform pg_temp.ok((select result_at is null from public.matches where id = m), 'sin resultado no hay result_at');
  update public.matches set status = 'finished', home_goals_90 = 1, away_goals_90 = 0 where id = m;
  select result_at into r from public.matches where id = m;
  perform pg_temp.ok(r is not null, 'al cargar el resultado se guarda cuándo');
  alter table public.matches disable trigger matches_result_at;
  update public.matches set result_at = now() - interval '2 days' where id = m;
  alter table public.matches enable trigger matches_result_at;
  update public.matches set home_goals_90 = 2 where id = m;
  perform pg_temp.ok((select result_at < now() - interval '1 day' from public.matches where id = m), 'corregir un resultado no lo vuelve a avisar');
  delete from public.tournaments where id = t;
end $$;

-- ─── Tabla: empates compartidos y flechas estables (espejo de computeStandings) ───
do $$
declare
  t uuid; ph uuid; g uuid; s1 uuid; d1 uuid; d2 uuid;
  sofia uuid := (select id from public.profiles where username = 'sofia');
  carlos uuid := (select id from public.profiles where username = 'carlos');
  lucia uuid := (select id from public.profiles where username = 'lucia');
  tomas uuid := (select id from public.profiles where username = 'tomas');
  snap text;
begin
  insert into public.tournaments (name, season) values ('Copa tabla', 'X') returning id into t;
  insert into public.phases (tournament_id, name) values (t, 'Fase de grupos') returning id into ph;
  -- Un partido el sábado y dos el domingo (hora de Uruguay)
  insert into public.matches (tournament_id, phase_id, kickoff_at) values (t, ph, '2027-04-10 20:00+00') returning id into s1;
  insert into public.matches (tournament_id, phase_id, kickoff_at) values (t, ph, '2027-04-11 20:00+00') returning id into d1;
  insert into public.matches (tournament_id, phase_id, kickoff_at) values (t, ph, '2027-04-11 22:00+00') returning id into d2;
  insert into public.groups (tournament_id, name, created_by) values (t, 'Tabla', sofia) returning id into g;
  insert into public.memberships (group_id, user_id, role) values (g, carlos, 'player'), (g, lucia, 'player');
  perform public.recalc_group(g);
  perform pg_temp.ok((select bool_and(rank = 1 and prev_rank is null) from public.group_standings where group_id = g), 'tabla: sin resultados todos comparten el 1.º y no hay flechas');

  insert into public.predictions (user_id, match_id, home_goals, away_goals) values
    (sofia, s1, 1, 0), (lucia, d1, 0, 2), (lucia, d2, 1, 1);
  update public.matches set status = 'finished', home_goals_90 = 1, away_goals_90 = 0 where id = s1;
  perform pg_temp.ok((select string_agg(rank::text || '/' || coalesce(prev_rank::text, '-'), ' ' order by user_id = sofia desc, user_id = carlos desc)
      from public.group_standings where group_id = g) = '1/- 2/- 2/-', 'tabla: empatados comparten el puesto (1, 2, 2) y el primer día no hay flechas');

  -- Cada partido se actualiza por separado, como hace la sync
  update public.matches set status = 'finished', home_goals_90 = 0, away_goals_90 = 2 where id = d1;
  update public.matches set status = 'finished', home_goals_90 = 1, away_goals_90 = 1 where id = d2;
  select string_agg(rank::text || '/' || coalesce(prev_rank::text, '-'), ' ' order by user_id = lucia desc, user_id = sofia desc) into snap
    from public.group_standings where group_id = g;
  perform pg_temp.ok(snap = '1/2 2/1 3/2', 'tabla: las flechas comparan con antes del último día (Lucía sube, Sofía baja, Carlos baja)');

  perform public.recalc_group(g);
  perform pg_temp.ok((select string_agg(rank::text || '/' || coalesce(prev_rank::text, '-'), ' ' order by user_id = lucia desc, user_id = sofia desc)
      from public.group_standings where group_id = g) = snap, 'tabla: recalcular otra vez no cambia las flechas');

  perform public.join_group((select invite_code from public.groups where id = g)) from (select set_config('request.jwt.claim.sub', tomas::text, true)) x;
  perform pg_temp.ok((select string_agg(rank::text || '/' || coalesce(prev_rank::text, '-'), ' ' order by user_id = lucia desc, user_id = sofia desc)
      from public.group_standings where group_id = g and user_id <> tomas) = snap, 'tabla: sumarse al grupo no mueve las flechas de los demás');
  perform pg_temp.ok((select rank = 3 and prev_rank = 2 from public.group_standings where group_id = g and user_id = tomas), 'tabla: el nuevo comparte el puesto de quien tiene su mismo puntaje');
  perform set_config('request.jwt.claim.sub', '', true);
  delete from public.tournaments where id = t;
end $$;

-- ─── Jugador común (Carlos) ───
select pg_temp.login('carlos');
select pg_temp.ok((select status from public.save_predictions(jsonb_build_array(jsonb_build_object('match_id', pg_temp.mid('PEÑ-FLA-Ida'), 'home', 2, 'away', 1)))) = 'saved', 'pronóstico antes del kickoff: guardado');
select pg_temp.ok((select status from public.save_predictions(jsonb_build_array(jsonb_build_object('match_id', pg_temp.mid('BOC-BOT-Ida'), 'home', 2, 'away', 1)))) = 'closed', 'pronóstico de partido en vivo: cerrado');
select pg_temp.ok((select status from public.save_predictions(jsonb_build_array(jsonb_build_object('match_id', pg_temp.mid('PEÑ-FLA-Ida'), 'home', 40, 'away', 1)))) = 'invalid', 'goles fuera de rango: inválido');
do $$ begin
  begin
    insert into public.predictions (user_id, match_id, home_goals, away_goals)
    values (auth.uid(), pg_temp.mid('PEÑ-LDU-Vuelta'), 1, 0);
    raise exception 'FALLÓ: insertó pronóstico en partido terminado';
  exception when insufficient_privilege then raise notice 'ok · RLS bloquea pronóstico directo después del kickoff';
  end;
end $$;
select pg_temp.ok((select count(*) from public.predictions p join public.profiles u on u.id = p.user_id where u.username = 'leo' and p.match_id = pg_temp.mid('PEÑ-FLA-Ida')) = 0, 'no ve el pronóstico de Leo antes del kickoff');
select pg_temp.ok((select count(*) from public.predictions p join public.profiles u on u.id = p.user_id where u.username = 'leo' and p.match_id = pg_temp.mid('PEÑ-LDU-Vuelta')) = 1, 've el pronóstico de Leo después del cierre (comparten grupo)');
select pg_temp.ok((select count(*) from public.predictions p join public.profiles u on u.id = p.user_id where u.username = 'mama') = 0, 'no ve pronósticos de alguien sin grupo en común');
do $$ declare n int; begin
  update public.matches set home_goals_90 = 9 where id = pg_temp.mid('PEÑ-LDU-Vuelta');
  get diagnostics n = row_count;
  perform pg_temp.ok(n = 0, 'jugador no puede corregir resultados');
end $$;
do $$ begin
  begin
    insert into public.tournaments (name, season) values ('Truchada', '2027');
    raise exception 'FALLÓ: jugador creó un torneo';
  exception when insufficient_privilege then raise notice 'ok · jugador no crea torneos';
  end;
end $$;
do $$ begin
  begin
    update public.profiles set role = 'admin' where id = auth.uid();
    raise exception 'FALLÓ: jugador se hizo admin';
  exception when insufficient_privilege then raise notice 'ok · nadie se da admin a sí mismo';
  end;
end $$;
do $$ begin
  begin
    perform email from public.profiles limit 1;
    raise exception 'FALLÓ: el email de otros es visible';
  exception when insufficient_privilege then raise notice 'ok · el email no se expone por la API';
  end;
end $$;
do $$ begin
  begin
    perform public.save_special((select id from public.tournaments where name = 'Copa Libertadores'), null, 'Pedro');
    raise exception 'FALLÓ: guardó especiales con el torneo empezado';
  exception when insufficient_privilege then raise notice 'ok · especiales cerrados al empezar el torneo';
  end;
end $$;
select public.save_special((select id from public.tournaments where name = 'Campeonato Uruguayo'), (select id from public.teams where short_name = 'NAC'), 'Nicolás López');
select pg_temp.ok((select count(*) from public.special_predictions s join public.tournaments t on t.id = s.tournament_id where s.user_id = auth.uid() and t.name = 'Campeonato Uruguayo') = 1, 'especiales abiertos antes del primer partido');
select pg_temp.ok((select count(*) from public.groups) = 1, 'Carlos solo ve sus grupos');

-- Admin de grupo cambia el puntaje → recalcula
do $$ declare before_pts int; after_pts int; begin
  select gs.points into before_pts from public.group_standings gs join public.groups g on g.id = gs.group_id where g.name = 'Amigos del trabajo' and gs.user_id = auth.uid();
  update public.groups set pts_exact = 10 where name = 'Amigos del trabajo';
  select gs.points into after_pts from public.group_standings gs join public.groups g on g.id = gs.group_id where g.name = 'Amigos del trabajo' and gs.user_id = auth.uid();
  perform pg_temp.ok(after_pts >= before_pts, 'cambio de puntaje recalcula la tabla');
end $$;
do $$ begin
  begin
    delete from public.memberships where user_id = auth.uid();
    raise exception 'FALLÓ: el único admin se fue del grupo';
  exception when insufficient_privilege then raise notice 'ok · el grupo no se queda sin admin';
  end;
end $$;

-- ─── Papá se une con código y no puede editar ───
select pg_temp.login('papa');
select pg_temp.ok(public.join_group('amig-24') is not null, 'unirse con código (sin importar mayúsculas)');
select pg_temp.ok((select count(*) from public.group_standings gs join public.groups g on g.id = gs.group_id where g.name = 'Amigos del trabajo' and gs.user_id = auth.uid()) = 1, 'el nuevo miembro aparece en la tabla');
do $$ declare n int; begin
  update public.groups set pts_exact = 1 where name = 'Amigos del trabajo';
  get diagnostics n = row_count;
  perform pg_temp.ok(n = 0, 'un jugador no edita el puntaje del grupo');
end $$;
do $$ begin
  begin
    perform public.regenerate_invite_code((select id from public.groups where name = 'Amigos del trabajo'));
    raise exception 'FALLÓ: jugador regeneró el código';
  exception when insufficient_privilege then raise notice 'ok · solo el admin regenera el código';
  end;
end $$;

-- ─── Admin global corrige un resultado ───
select pg_temp.login('leo');
update public.matches set home_goals_90 = 2, away_goals_90 = 1, manual_override = true, updated_by = auth.uid() where id = pg_temp.mid('PEÑ-LDU-Vuelta');
select pg_temp.ok((select count(*) from public.audit_log where entity = 'matches') >= 1, 'corrección manual queda en audit_log');
select pg_temp.ok((select manual_override from public.matches where id = pg_temp.mid('PEÑ-LDU-Vuelta')), 'flag no pisar con la API');
update public.profiles set role = 'admin' where username = 'carlos';
select pg_temp.ok((select role from public.profiles where username = 'carlos') = 'admin', 'admin global da rol de admin');
update public.profiles set role = 'player' where username = 'carlos';
insert into public.tournament_results (tournament_id, champion_team_id, top_scorer_names)
values ((select id from public.tournaments where name = 'Copa Libertadores'), (select id from public.teams where short_name = 'PEÑ'), array['maxi silvera']);
select pg_temp.ok((select bool_or(champion_hit and scorer_hit) from public.group_standings gs join public.profiles p on p.id = gs.user_id where p.username = 'leo'), 'campeón y goleador suman al cargar el resultado del torneo');
delete from public.groups where name = 'La familia';
select pg_temp.ok((select count(*) from public.memberships m left join public.groups g on g.id = m.group_id where g.id is null) = 0, 'borrar un grupo borra sus integrantes y tabla');
reset role;
select pg_temp.ok(public.bump_api_usage(3) = 3 and public.bump_api_usage(2) = 5, 'contador diario de la API');

-- ─── Notificaciones push ───
select pg_temp.login('carlos');
select public.save_push_subscription('https://push.example/carlos-1', repeat('k', 40), repeat('a', 16), 'test');
select pg_temp.ok((select count(*) from public.push_subscriptions) = 1, 'push: cada uno ve su suscripción');
do $$ begin
  begin
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), 'https://push.example/x', repeat('k', 40), repeat('a', 16));
    raise exception 'FALLÓ: insert directo en push_subscriptions';
  exception when insufficient_privilege then raise notice 'ok · push: el alta es solo por save_push_subscription()';
  end;
  begin
    perform count(*) from public.notification_log;
    raise exception 'FALLÓ: jugador leyó notification_log';
  exception when insufficient_privilege then raise notice 'ok · push: el log de avisos es solo del servidor';
  end;
end $$;
select pg_temp.login('sofia');
select pg_temp.ok((select count(*) from public.push_subscriptions) = 0, 'push: no se ven suscripciones ajenas');
delete from public.push_subscriptions where endpoint = 'https://push.example/carlos-1';
select pg_temp.ok((select count(*) from public.push_subscriptions where endpoint = 'https://push.example/carlos-1') = 0, 'push: no se pueden borrar ajenas (invisibles)');
-- Mismo navegador, otra cuenta: el endpoint pasa al usuario actual
select public.save_push_subscription('https://push.example/carlos-1', repeat('k', 40), repeat('a', 16), 'test');
reset role;
select pg_temp.ok((select p.username from public.push_subscriptions s join public.profiles p on p.id = s.user_id where s.endpoint = 'https://push.example/carlos-1') = 'sofia', 'push: el endpoint queda con la última cuenta que lo activó');
select pg_temp.ok((select count(*) from public.push_subscriptions) = 1, 'push: sin duplicados por endpoint');
select pg_temp.login('sofia');
delete from public.push_subscriptions where endpoint = 'https://push.example/carlos-1';
reset role;
select pg_temp.ok((select count(*) from public.push_subscriptions) = 0, 'push: cada uno borra su suscripción');
select set_config('request.jwt.claim.sub', '', false);
set role authenticated;
do $$ begin
  begin
    perform public.save_push_subscription('https://push.example/anon', repeat('k', 40), repeat('a', 16), null);
    raise exception 'FALLÓ: suscripción sin sesión';
  exception when insufficient_privilege then raise notice 'ok · push: sin sesión no se puede suscribir';
  end;
end $$;
-- ─── Borrar un torneo ───
select pg_temp.login('carlos');
delete from public.tournaments where name = 'Copa Sudamericana';
reset role;
select pg_temp.ok(exists (select 1 from public.tournaments where name = 'Copa Sudamericana'), 'un jugador no puede borrar un torneo');
select pg_temp.login('leo');
delete from public.tournaments where name = 'Copa Sudamericana';
reset role;
select pg_temp.ok(not exists (select 1 from public.tournaments where name = 'Copa Sudamericana')
  and not exists (select 1 from public.matches m left join public.tournaments t on t.id = m.tournament_id where t.id is null)
  and exists (select 1 from public.matches), 'el admin borra un torneo con sus partidos y no toca los demás');
\echo '✔ Todas las pruebas SQL pasaron'

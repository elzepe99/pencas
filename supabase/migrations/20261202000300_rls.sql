-- ════════════════════════════════════════════════════════════════════════
-- Row Level Security. Los permisos se validan acá, nunca solo en la UI.
-- (Espejo en TS: src/lib/domain/permissions.ts)
-- ════════════════════════════════════════════════════════════════════════

alter table public.profiles enable row level security;
alter table public.tournaments enable row level security;
alter table public.phases enable row level security;
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.predictions enable row level security;
alter table public.special_predictions enable row level security;
alter table public.tournament_results enable row level security;
alter table public.groups enable row level security;
alter table public.memberships enable row level security;
alter table public.group_standings enable row level security;
alter table public.sync_runs enable row level security;
alter table public.api_usage enable row level security;
alter table public.audit_log enable row level security;
alter table public.app_settings enable row level security;

-- Nada para anónimos.
revoke all on all tables in schema public from anon;

-- ─── profiles: todos ven nombres; el email no se expone a otros jugadores ───
revoke select on public.profiles from authenticated;
grant select (id, name, username, avatar_url, role, auth_provider, theme, notify_before_close, notify_results, onboarded, created_at, updated_at)
  on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (name, theme, notify_before_close, notify_results, onboarded, role) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- ─── Catálogo de torneos: lectura para todos, escritura solo admin global ───
create policy tournaments_select on public.tournaments for select to authenticated using (true);
create policy tournaments_write on public.tournaments for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy phases_select on public.phases for select to authenticated using (true);
create policy phases_write on public.phases for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy teams_select on public.teams for select to authenticated using (true);
create policy teams_write on public.teams for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy matches_select on public.matches for select to authenticated using (true);
create policy matches_write on public.matches for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy results_select on public.tournament_results for select to authenticated using (true);
create policy results_write on public.tournament_results for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ─── Pronósticos: propios siempre; ajenos al cerrar y si comparten grupo. Escribir solo antes del kickoff ───
create policy predictions_select on public.predictions for select to authenticated
  using (public.can_see_prediction(user_id, match_id));
create policy predictions_insert on public.predictions for insert to authenticated
  with check (user_id = auth.uid() and public.match_is_open(match_id));
create policy predictions_update on public.predictions for update to authenticated
  using (user_id = auth.uid() and public.match_is_open(match_id))
  with check (user_id = auth.uid() and public.match_is_open(match_id));
create policy predictions_delete on public.predictions for delete to authenticated
  using (user_id = auth.uid() and public.match_is_open(match_id));

create policy specials_select on public.special_predictions for select to authenticated
  using (user_id = auth.uid() or (not public.specials_open(tournament_id) and public.shares_group(user_id, tournament_id)));
create policy specials_insert on public.special_predictions for insert to authenticated
  with check (user_id = auth.uid() and public.specials_open(tournament_id));
create policy specials_update on public.special_predictions for update to authenticated
  using (user_id = auth.uid() and public.specials_open(tournament_id))
  with check (user_id = auth.uid() and public.specials_open(tournament_id));

-- ─── Grupos ───
create policy groups_select on public.groups for select to authenticated
  using (public.is_group_member(id) or public.is_admin());
create policy groups_insert on public.groups for insert to authenticated
  with check (auth.uid() is not null);
create policy groups_update on public.groups for update to authenticated
  using (public.is_group_admin(id) or public.is_admin())
  with check (public.is_group_admin(id) or public.is_admin());
create policy groups_delete on public.groups for delete to authenticated
  using (public.is_group_admin(id) or public.is_admin());

-- Altas solo por join_group() o al crear el grupo. Bajas: admin del grupo, admin global o uno mismo.
create policy memberships_select on public.memberships for select to authenticated
  using (public.is_group_member(group_id) or public.is_admin());
create policy memberships_delete on public.memberships for delete to authenticated
  using (user_id = auth.uid() or public.is_group_admin(group_id) or public.is_admin());

create policy standings_select on public.group_standings for select to authenticated
  using (public.is_group_member(group_id) or public.is_admin());

-- ─── Operación: solo lectura para admin global; escribe la sync con service role ───
create policy sync_runs_select on public.sync_runs for select to authenticated using (public.is_admin());
create policy api_usage_select on public.api_usage for select to authenticated using (public.is_admin());
create policy audit_select on public.audit_log for select to authenticated using (public.is_admin());
create policy settings_select on public.app_settings for select to authenticated using (public.is_admin());

-- Funciones internas: no se llaman desde el cliente.
revoke execute on function public.recalc_group(uuid) from public, anon, authenticated;
revoke execute on function public.recalc_tournament(uuid) from public, anon, authenticated;
revoke execute on function public.bump_api_usage(int) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

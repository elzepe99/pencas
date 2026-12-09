-- ════════════════════════════════════════════════════════════════════════
-- Seed de ejemplo · GENERADO por scripts/gen-seed.ts (no editar a mano)
-- 3 torneos, equipos y partidos FICTICIOS (ids de API 900000+ / 9000000+),
-- usuarios de ejemplo y Leo como admin global.
-- Contraseña de todos los usuarios de ejemplo: penca-2027 (cambiala).
-- Los horarios son relativos a now(): siempre hay partidos en vivo, abiertos y terminados.
-- ════════════════════════════════════════════════════════════════════════

insert into public.app_settings (key, value) values ('demo_anchor', to_jsonb(now())) on conflict (key) do update set value = excluded.value;

-- Usuarios (Supabase Auth + perfil vía trigger handle_new_user)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'd2a0e63d-a551-4583-ab01-c8174dbc9645', 'authenticated', 'authenticated', 'leo@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Leo","username":"leo"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('15bead5d-784d-4cb6-aa0c-cc5b04cd6e54', 'd2a0e63d-a551-4583-ab01-c8174dbc9645', 'd2a0e63d-a551-4583-ab01-c8174dbc9645', '{"sub":"d2a0e63d-a551-4583-ab01-c8174dbc9645","email":"leo@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '596d6028-3a77-4768-a306-9f7b10168c41', 'authenticated', 'authenticated', 'carlos@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Carlos M.","username":"carlos"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('7ce497c9-45db-4cde-a55f-f213a3c38cdf', '596d6028-3a77-4768-a306-9f7b10168c41', '596d6028-3a77-4768-a306-9f7b10168c41', '{"sub":"596d6028-3a77-4768-a306-9f7b10168c41","email":"carlos@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'ddb46b61-77ca-432e-a198-8168afcd9f2f', 'authenticated', 'authenticated', 'sofia@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Sofía L.","username":"sofia"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('03199854-7a1f-471e-a7c9-b0cd60e8f96e', 'ddb46b61-77ca-432e-a198-8168afcd9f2f', 'ddb46b61-77ca-432e-a198-8168afcd9f2f', '{"sub":"ddb46b61-77ca-432e-a198-8168afcd9f2f","email":"sofia@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'c05f9813-2c13-4dcb-aa55-a9d04751269f', 'authenticated', 'authenticated', 'tomas@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Tomás R.","username":"tomas"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('f0820210-f064-4913-ad80-82ae2281dd5a', 'c05f9813-2c13-4dcb-aa55-a9d04751269f', 'c05f9813-2c13-4dcb-aa55-a9d04751269f', '{"sub":"c05f9813-2c13-4dcb-aa55-a9d04751269f","email":"tomas@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'authenticated', 'authenticated', 'lucia@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Lucía P.","username":"lucia"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('a9fc853f-ebcc-4620-a2f1-e58772aba8c7', '207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '{"sub":"207cfd2f-f000-4485-a5ea-fc8e9da8b9d1","email":"lucia@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '532882e2-bc4a-4626-a62c-48f4067f5729', 'authenticated', 'authenticated', 'mama@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Mamá","username":"mama"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('b1a76e90-02a2-4445-a2b0-4471a93a7738', '532882e2-bc4a-4626-a62c-48f4067f5729', '532882e2-bc4a-4626-a62c-48f4067f5729', '{"sub":"532882e2-bc4a-4626-a62c-48f4067f5729","email":"mama@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '6ba99162-d873-43d8-a22e-4c34ea26191a', 'authenticated', 'authenticated', 'papa@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Papá","username":"papa"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('a9f76344-81c9-42ad-aca8-ce4884d9a125', '6ba99162-d873-43d8-a22e-4c34ea26191a', '6ba99162-d873-43d8-a22e-4c34ea26191a', '{"sub":"6ba99162-d873-43d8-a22e-4c34ea26191a","email":"papa@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', '621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'authenticated', 'authenticated', 'nico@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Nico G.","username":"nico"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('0c8add1f-ec47-4fbf-a74f-7fa216924510', '621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '{"sub":"621ae8e4-98fd-44bc-a5fb-80d4448ccf36","email":"nico@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
values ('00000000-0000-0000-0000-000000000000', 'b0855594-af38-4eab-acc0-ea2e19dd6839', 'authenticated', 'authenticated', 'ramiro@usuarios.penca.local', extensions.crypt('penca-2027', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"name":"Ramiro S.","username":"ramiro"}', now(), now(), '', '', '', '');
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('df7f4a07-ac2c-4c3f-ab2b-1581cc5cd8f9', 'b0855594-af38-4eab-acc0-ea2e19dd6839', 'b0855594-af38-4eab-acc0-ea2e19dd6839', '{"sub":"b0855594-af38-4eab-acc0-ea2e19dd6839","email":"ramiro@usuarios.penca.local","email_verified":true}', 'email', now(), now(), now());
update public.profiles set role = 'admin' where id = 'd2a0e63d-a551-4583-ab01-c8174dbc9645';

-- Equipos
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('76059e2d-8ccb-4ae2-a4d7-b0341c599e65', 'Peñarol', 'PEÑ', 900001, '#f2c230', '#111111');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('612d6de1-58e3-431b-afd4-a9effe2c1b99', 'Nacional', 'NAC', 900002, '#f4f4f4', '#1b3a8c');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('bcfc8d02-a77e-48f5-a440-f09fb08a1020', 'River Plate', 'RIV', 900003, '#f4f4f4', '#c41d27');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('7a3a3c86-c94a-403c-a67f-630f608bcda9', 'Boca Juniors', 'BOC', 900004, '#123a8c', '#f2c230');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('5d263203-9b8f-40f0-aabb-adfd9f269181', 'Flamengo', 'FLA', 900005, '#c8102e', '#111111');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('34fd3e8a-a0b3-4c0e-a4ee-800c0062f8ce', 'Palmeiras', 'PAL', 900006, '#0b6b3a', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('a71486b3-15ca-4fd9-a6bd-ff7cd0bb1520', 'Racing', 'RAC', 900007, '#6cb4e4', '#0b2340');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('a0dadce8-1415-4257-a9fe-309ad239e22a', 'LDU Quito', 'LDU', 900008, '#f4f4f4', '#1b2a6b');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('d697469c-9ed5-4b8a-a95e-15d2b8934e73', 'Botafogo', 'BOT', 900009, '#111111', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('b5ddd6e0-0181-4139-a257-185a46eac31f', 'Estudiantes', 'EST', 900010, '#c41d27', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('f6f86f1c-af28-46ac-a7bc-c098eded1ac3', 'Olimpia', 'OLI', 900011, '#f4f4f4', '#111111');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('7dbd5c9d-024f-4d85-a113-802a355f0daf', 'Colo-Colo', 'COL', 900012, '#f4f4f4', '#111111');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('b54a681b-a1b3-450e-a234-428f38c913c8', 'Defensor Sporting', 'DEF', 900013, '#5b2a86', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('aee1b275-6432-406f-a35b-247f7101b908', 'Liverpool', 'LIV', 900014, '#111111', '#4a8af0');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('24c1bf9a-2523-47e6-a5ae-aac919dccd83', 'Danubio', 'DAN', 900015, '#f4f4f4', '#111111');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('1279ba4f-3975-41a7-acf7-a331b5e9e182', 'Wanderers', 'MW', 900016, '#111111', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('a7f889fd-ef14-4e30-adfb-76446314aa49', 'Cerro', 'CER', 900017, '#6cb4e4', '#c41d27');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('a3aa4ec6-4dd7-419c-abb6-16ef16f98b6e', 'Boston River', 'BR', 900018, '#0b6b3a', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('289abad5-10be-4f60-a50a-0fc749f03acb', 'Lanús', 'LAN', 900019, '#7a1f3d', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('e5ecbabc-cefd-40bc-a4e2-65f9c8be57c8', 'Cruzeiro', 'CRU', 900020, '#1b3a8c', '#ffffff');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('4eb322c5-e334-410d-a227-b1a50fd4d8fd', 'Corinthians', 'COR', 900021, '#f4f4f4', '#111111');
insert into public.teams (id, name, short_name, api_team_id, color_primary, color_secondary) values ('e3c67366-2c6c-4195-a3bc-d321e8337134', 'U. Católica', 'UC', 900022, '#f4f4f4', '#1b4fb8');

-- Torneos y fases
insert into public.tournaments (id, name, season, kind, status, source, api_league_id, api_season, has_champion, has_scorer, accent_color, scorer_suggestions, last_fixture_sync_at)
values ('e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Copa Libertadores', '2027', 'club', 'live', 'api', 13, 2027, true, true, '#c99a2e', array['Maxi Silvera', 'Pedro', 'Miguel Borja', 'Edinson Cavani', 'Germán Cano']::text[], now());
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('53d46210-a0c7-44b2-afa7-ede7bfc5a75b', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Fase de grupos', 10, 'Group Stage');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('422fd903-d50d-44df-ab9c-593ff3cfb66c', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Octavos', 30, 'Round of 16');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('903009e1-22b3-4bb3-ac78-18e4b112617b', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Cuartos', 40, 'Quarter-finals');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('8397c1b2-5415-409a-aaa5-671afd50d086', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Semis', 50, 'Semi-finals');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('cf1be793-e6a3-4e4f-af23-8912b5fa2c91', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Final', 60, 'Final');
insert into public.tournaments (id, name, season, kind, status, source, api_league_id, api_season, has_champion, has_scorer, accent_color, scorer_suggestions, last_fixture_sync_at)
values ('094a5b65-da8d-475d-aedf-152d2569246f', 'Copa Sudamericana', '2027', 'club', 'live', 'api', 11, 2027, true, true, '#2f9e62', array['Facundo Torres', 'Luciano Rodríguez', 'Gabriel Barbosa']::text[], now());
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('f2cfce6f-d9d3-4595-a3dd-08d64956f2a5', '094a5b65-da8d-475d-aedf-152d2569246f', 'Fase de grupos', 10, 'Group Stage');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('a484a46a-76db-484d-a1bc-88531f21b31f', '094a5b65-da8d-475d-aedf-152d2569246f', 'Playoffs', 20, 'Knockout Round Play-offs');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('5d2171e0-9e9f-4b86-a841-043fd3790f2c', '094a5b65-da8d-475d-aedf-152d2569246f', 'Octavos', 30, 'Round of 16');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('1226b476-014f-4c3a-a7be-10ad15a4b166', '094a5b65-da8d-475d-aedf-152d2569246f', 'Cuartos', 40, 'Quarter-finals');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('bb72b738-1858-43e5-a41c-5dfa138f1632', '094a5b65-da8d-475d-aedf-152d2569246f', 'Semis', 50, 'Semi-finals');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('5a49f728-53de-4247-a382-913ab0de681c', '094a5b65-da8d-475d-aedf-152d2569246f', 'Final', 60, 'Final');
insert into public.tournaments (id, name, season, kind, status, source, api_league_id, api_season, has_champion, has_scorer, accent_color, scorer_suggestions, last_fixture_sync_at)
values ('b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'Campeonato Uruguayo', 'Apertura 2027', 'club', 'upcoming', 'api', 268, 2027, true, true, '#4a80f0', array['Maxi Silvera', 'Matías Arezo', 'Nicolás López']::text[], now());
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('c96550ab-fc33-4c74-a042-8b566ed79c65', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'Apertura · Fecha 1', 101, 'Apertura - 1');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('b2bd73c0-c0c4-43ba-a1b6-64a998b3dd21', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'Apertura · Fecha 2', 102, 'Apertura - 2');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('1d93aa7a-4026-4a73-af6f-96b964dedf5b', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'Apertura · Fecha 3', 103, 'Apertura - 3');
insert into public.phases (id, tournament_id, name, sort_order, api_round) values ('1f6705f2-28d7-4c46-a520-38bead12a048', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'Apertura · Fecha 4', 104, 'Apertura - 4');

-- Partidos (los dos últimos octavos de Libertadores entran 'en vivo' y se cierran al final, para que la tabla tenga movimiento)
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('fb69bbae-7c00-4abc-afb7-455056cdee8a', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '422fd903-d50d-44df-ab9c-593ff3cfb66c', '76059e2d-8ccb-4ae2-a4d7-b0341c599e65', 'a0dadce8-1415-4257-a9fe-309ad239e22a', null, 'Vuelta', now() + interval '-20160 minutes', 'finished', 2, 0, null, 9000001, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('d2768e56-08f4-4b77-ae42-bb3e4860afc4', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '422fd903-d50d-44df-ab9c-593ff3cfb66c', '5d263203-9b8f-40f0-aabb-adfd9f269181', 'b5ddd6e0-0181-4139-a257-185a46eac31f', null, 'Vuelta', now() + interval '-20310 minutes', 'finished', 1, 1, null, 9000002, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '422fd903-d50d-44df-ab9c-593ff3cfb66c', '612d6de1-58e3-431b-afd4-a9effe2c1b99', 'f6f86f1c-af28-46ac-a7bc-c098eded1ac3', null, 'Vuelta', now() + interval '-18720 minutes', 'live', 3, 1, null, 9000003, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '422fd903-d50d-44df-ab9c-593ff3cfb66c', 'bcfc8d02-a77e-48f5-a440-f09fb08a1020', '7dbd5c9d-024f-4d85-a113-802a355f0daf', null, 'Vuelta', now() + interval '-18870 minutes', 'live', 0, 0, null, 9000004, true);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('e580e2bc-1740-493f-a358-1db8f93c365a', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '903009e1-22b3-4bb3-ac78-18e4b112617b', '7a3a3c86-c94a-403c-a67f-630f608bcda9', 'd697469c-9ed5-4b8a-a95e-15d2b8934e73', null, 'Ida', now() + interval '-63 minutes', 'live', 1, 0, 63, 9000005, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '903009e1-22b3-4bb3-ac78-18e4b112617b', '76059e2d-8ccb-4ae2-a4d7-b0341c599e65', '5d263203-9b8f-40f0-aabb-adfd9f269181', null, 'Ida', now() + interval '135 minutes', 'scheduled', null, null, null, 9000006, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('0824b255-8af8-4297-acbf-193125a0ce27', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '903009e1-22b3-4bb3-ac78-18e4b112617b', 'bcfc8d02-a77e-48f5-a440-f09fb08a1020', '34fd3e8a-a0b3-4c0e-a4ee-800c0062f8ce', null, 'Ida', now() + interval '285 minutes', 'scheduled', null, null, null, 9000007, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('58996783-4eb4-451b-a36e-ee621e88b739', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '903009e1-22b3-4bb3-ac78-18e4b112617b', '612d6de1-58e3-431b-afd4-a9effe2c1b99', 'a71486b3-15ca-4fd9-a6bd-ff7cd0bb1520', null, 'Ida', now() + interval '1560 minutes', 'scheduled', null, null, null, 9000008, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('f5b985e7-8c1e-46f8-a45d-97f329bab2a6', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '903009e1-22b3-4bb3-ac78-18e4b112617b', '34fd3e8a-a0b3-4c0e-a4ee-800c0062f8ce', 'bcfc8d02-a77e-48f5-a440-f09fb08a1020', null, 'Vuelta', now() + interval '10080 minutes', 'scheduled', null, null, null, 9000009, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('19e3d098-5d24-402c-ab39-ec1056c75986', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '903009e1-22b3-4bb3-ac78-18e4b112617b', '5d263203-9b8f-40f0-aabb-adfd9f269181', '76059e2d-8ccb-4ae2-a4d7-b0341c599e65', null, 'Vuelta', now() + interval '10230 minutes', 'scheduled', null, null, null, 9000010, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('1ccad7d0-f1c8-42d8-acf6-c4db3620b1c7', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '8397c1b2-5415-409a-aaa5-671afd50d086', null, null, 'Ganador PEÑ/FLA vs ganador RIV/PAL', 'Ida', now() + interval '30240 minutes', 'scheduled', null, null, null, 9000011, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('7a236a0f-c27a-4ba8-a580-b50d107c4c7d', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '8397c1b2-5415-409a-aaa5-671afd50d086', null, null, 'Ganador BOC/BOT vs ganador NAC/RAC', 'Ida', now() + interval '31680 minutes', 'scheduled', null, null, null, 9000012, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('3113eedb-04ee-4223-a803-6481c6859c15', '094a5b65-da8d-475d-aedf-152d2569246f', 'a484a46a-76db-484d-a1bc-88531f21b31f', 'b54a681b-a1b3-450e-a234-428f38c913c8', 'a7f889fd-ef14-4e30-adfb-76446314aa49', null, 'Vuelta', now() + interval '-18660 minutes', 'finished', 2, 1, null, 9000013, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('1dbb8af1-6a54-4c5c-ad42-921aac2a2429', '094a5b65-da8d-475d-aedf-152d2569246f', 'a484a46a-76db-484d-a1bc-88531f21b31f', '289abad5-10be-4f60-a50a-0fc749f03acb', 'a3aa4ec6-4dd7-419c-abb6-16ef16f98b6e', null, 'Vuelta', now() + interval '-18510 minutes', 'finished', 1, 0, null, 9000014, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('37bbd031-930a-4f3f-a5f1-8c9c8870a74f', '094a5b65-da8d-475d-aedf-152d2569246f', '5d2171e0-9e9f-4b86-a841-043fd3790f2c', 'aee1b275-6432-406f-a35b-247f7101b908', 'e5ecbabc-cefd-40bc-a4e2-65f9c8be57c8', null, 'Ida', now() + interval '1500 minutes', 'scheduled', null, null, null, 9000015, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('f7dff269-4879-4d29-a49b-c48eafbf8708', '094a5b65-da8d-475d-aedf-152d2569246f', '5d2171e0-9e9f-4b86-a841-043fd3790f2c', 'b54a681b-a1b3-450e-a234-428f38c913c8', '289abad5-10be-4f60-a50a-0fc749f03acb', null, 'Ida', now() + interval '1650 minutes', 'scheduled', null, null, null, 9000016, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('7fc5f55a-5654-4b9f-a137-4b7a3a7558de', '094a5b65-da8d-475d-aedf-152d2569246f', '5d2171e0-9e9f-4b86-a841-043fd3790f2c', '4eb322c5-e334-410d-a227-b1a50fd4d8fd', 'e3c67366-2c6c-4195-a3bc-d321e8337134', null, 'Ida', now() + interval '3060 minutes', 'scheduled', null, null, null, 9000017, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('4dcaf6db-28ed-4155-a8f1-9475fe0a3782', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'c96550ab-fc33-4c74-a042-8b566ed79c65', '76059e2d-8ccb-4ae2-a4d7-b0341c599e65', 'b54a681b-a1b3-450e-a234-428f38c913c8', null, null, now() + interval '17280 minutes', 'scheduled', null, null, null, 9000018, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('3a6573fc-d36a-4fdb-afb2-9a94e9b40eee', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'c96550ab-fc33-4c74-a042-8b566ed79c65', '24c1bf9a-2523-47e6-a5ae-aac919dccd83', '1279ba4f-3975-41a7-acf7-a331b5e9e182', null, null, now() + interval '17430 minutes', 'scheduled', null, null, null, 9000019, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('ad78e989-96ba-4a2d-a041-7e55aeec43cb', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'c96550ab-fc33-4c74-a042-8b566ed79c65', '612d6de1-58e3-431b-afd4-a9effe2c1b99', 'aee1b275-6432-406f-a35b-247f7101b908', null, null, now() + interval '18780 minutes', 'scheduled', null, null, null, 9000020, false);
insert into public.matches (id, tournament_id, phase_id, home_team_id, away_team_id, placeholder_label, leg, kickoff_at, status, home_goals_90, away_goals_90, elapsed, api_fixture_id, manual_override)
values ('c325be37-61bf-43cd-aa62-fdae0e209de7', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'c96550ab-fc33-4c74-a042-8b566ed79c65', 'a7f889fd-ef14-4e30-adfb-76446314aa49', 'a3aa4ec6-4dd7-419c-abb6-16ef16f98b6e', null, null, now() + interval '18930 minutes', 'scheduled', null, null, null, 9000021, false);

-- Grupos (el trigger agrega al creador como admin) y miembros
insert into public.groups (id, tournament_id, name, prize_description, invite_code, pts_exact, pts_outcome, pts_champion, pts_scorer, created_by)
values ('a4f8246c-ff2f-457a-a0dd-46558a11ba8a', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'Amigos del trabajo', 'El último de la tabla paga el asado.', 'AMIG-24', 3, 1, 10, 5, '596d6028-3a77-4768-a306-9f7b10168c41');
insert into public.memberships (group_id, user_id, role) values ('a4f8246c-ff2f-457a-a0dd-46558a11ba8a', 'ddb46b61-77ca-432e-a198-8168afcd9f2f', 'player');
insert into public.memberships (group_id, user_id, role) values ('a4f8246c-ff2f-457a-a0dd-46558a11ba8a', 'd2a0e63d-a551-4583-ab01-c8174dbc9645', 'player');
insert into public.memberships (group_id, user_id, role) values ('a4f8246c-ff2f-457a-a0dd-46558a11ba8a', 'c05f9813-2c13-4dcb-aa55-a9d04751269f', 'player');
insert into public.memberships (group_id, user_id, role) values ('a4f8246c-ff2f-457a-a0dd-46558a11ba8a', '207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'player');
insert into public.groups (id, tournament_id, name, prize_description, invite_code, pts_exact, pts_outcome, pts_champion, pts_scorer, created_by)
values ('17a40a4d-e130-4282-ad2b-df293fee64d5', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'La familia', 'El ganador elige restaurante y los demás invitan.', 'FAMI-28', 5, 2, 10, 5, 'd2a0e63d-a551-4583-ab01-c8174dbc9645');
insert into public.memberships (group_id, user_id, role) values ('17a40a4d-e130-4282-ad2b-df293fee64d5', '532882e2-bc4a-4626-a62c-48f4067f5729', 'player');
insert into public.memberships (group_id, user_id, role) values ('17a40a4d-e130-4282-ad2b-df293fee64d5', '6ba99162-d873-43d8-a22e-4c34ea26191a', 'player');
insert into public.groups (id, tournament_id, name, prize_description, invite_code, pts_exact, pts_outcome, pts_champion, pts_scorer, created_by)
values ('2f8ae8f8-b060-4ed7-a26d-5a97d5af255a', 'b728b0a4-45c8-4de6-a1e4-120562d35cf4', 'Los del fútbol 5', 'Pozo entre todos: 70 % al primero y 30 % al segundo.', 'FUTB-57', 3, 1, 8, 5, 'd2a0e63d-a551-4583-ab01-c8174dbc9645');
insert into public.memberships (group_id, user_id, role) values ('2f8ae8f8-b060-4ed7-a26d-5a97d5af255a', '621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'player');
insert into public.memberships (group_id, user_id, role) values ('2f8ae8f8-b060-4ed7-a26d-5a97d5af255a', 'c05f9813-2c13-4dcb-aa55-a9d04751269f', 'player');
insert into public.groups (id, tournament_id, name, prize_description, invite_code, pts_exact, pts_outcome, pts_champion, pts_scorer, created_by)
values ('e1034ded-64c8-4be5-a5bd-45bffcc32e9e', '094a5b65-da8d-475d-aedf-152d2569246f', 'Liga universitaria', null, 'UNIV-27', 3, 1, 10, 5, 'b0855594-af38-4eab-acc0-ea2e19dd6839');
insert into public.memberships (group_id, user_id, role) values ('e1034ded-64c8-4be5-a5bd-45bffcc32e9e', 'd2a0e63d-a551-4583-ab01-c8174dbc9645', 'player');
insert into public.memberships (group_id, user_id, role) values ('e1034ded-64c8-4be5-a5bd-45bffcc32e9e', '207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'player');
insert into public.memberships (group_id, user_id, role) values ('e1034ded-64c8-4be5-a5bd-45bffcc32e9e', 'ddb46b61-77ca-432e-a198-8168afcd9f2f', 'player');

-- Pronósticos
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'e580e2bc-1740-493f-a358-1db8f93c365a', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 1, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', '4dcaf6db-28ed-4155-a8f1-9475fe0a3782', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 1, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', '3113eedb-04ee-4223-a803-6481c6859c15', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', 'e580e2bc-1740-493f-a358-1db8f93c365a', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', '0824b255-8af8-4297-acbf-193125a0ce27', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', '58996783-4eb4-451b-a36e-ee621e88b739', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 1, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('596d6028-3a77-4768-a306-9f7b10168c41', '7fc5f55a-5654-4b9f-a137-4b7a3a7558de', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 0, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', 'e580e2bc-1740-493f-a358-1db8f93c365a', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', '0824b255-8af8-4297-acbf-193125a0ce27', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', '58996783-4eb4-451b-a36e-ee621e88b739', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', '7fc5f55a-5654-4b9f-a137-4b7a3a7558de', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', 'e580e2bc-1740-493f-a358-1db8f93c365a', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', '0824b255-8af8-4297-acbf-193125a0ce27', 1, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', '58996783-4eb4-451b-a36e-ee621e88b739', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', '3113eedb-04ee-4223-a803-6481c6859c15', 3, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('c05f9813-2c13-4dcb-aa55-a9d04751269f', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'e580e2bc-1740-493f-a358-1db8f93c365a', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '0824b255-8af8-4297-acbf-193125a0ce27', 0, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '58996783-4eb4-451b-a36e-ee621e88b739', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '3113eedb-04ee-4223-a803-6481c6859c15', 1, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 3, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 1, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('207cfd2f-f000-4485-a5ea-fc8e9da8b9d1', '7fc5f55a-5654-4b9f-a137-4b7a3a7558de', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 0, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'e580e2bc-1740-493f-a358-1db8f93c365a', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', '0824b255-8af8-4297-acbf-193125a0ce27', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', '58996783-4eb4-451b-a36e-ee621e88b739', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', '3113eedb-04ee-4223-a803-6481c6859c15', 3, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', 'e580e2bc-1740-493f-a358-1db8f93c365a', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', '0824b255-8af8-4297-acbf-193125a0ce27', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 1, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('6ba99162-d873-43d8-a22e-4c34ea26191a', '7fc5f55a-5654-4b9f-a137-4b7a3a7558de', 0, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 3, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 0, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 3, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'e580e2bc-1740-493f-a358-1db8f93c365a', 0, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '58996783-4eb4-451b-a36e-ee621e88b739', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '3113eedb-04ee-4223-a803-6481c6859c15', 3, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 1, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 3, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('621ae8e4-98fd-44bc-a5fb-80d4448ccf36', '7fc5f55a-5654-4b9f-a137-4b7a3a7558de', 1, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', 'fb69bbae-7c00-4abc-afb7-455056cdee8a', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', 'd2768e56-08f4-4b77-ae42-bb3e4860afc4', 2, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038', 3, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '95da223e-6b3a-4a04-a00f-ca07d2d2ca61', 0, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', 'e580e2bc-1740-493f-a358-1db8f93c365a', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', 'fa41f2c9-a607-4e8c-a2d2-4ad4bac8b13c', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '0824b255-8af8-4297-acbf-193125a0ce27', 1, 2);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '58996783-4eb4-451b-a36e-ee621e88b739', 0, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '3113eedb-04ee-4223-a803-6481c6859c15', 2, 1);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '1dbb8af1-6a54-4c5c-ad42-921aac2a2429', 1, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '37bbd031-930a-4f3f-a5f1-8c9c8870a74f', 2, 0);
insert into public.predictions (user_id, match_id, home_goals, away_goals) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', 'f7dff269-4879-4d29-a49b-c48eafbf8708', 0, 2);

-- Campeón y goleador
insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '76059e2d-8ccb-4ae2-a4d7-b0341c599e65', 'Maxi Silvera');
insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values ('596d6028-3a77-4768-a306-9f7b10168c41', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '5d263203-9b8f-40f0-aabb-adfd9f269181', 'Pedro');
insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values ('ddb46b61-77ca-432e-a198-8168afcd9f2f', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', 'bcfc8d02-a77e-48f5-a440-f09fb08a1020', 'Miguel Borja');
insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values ('532882e2-bc4a-4626-a62c-48f4067f5729', 'e8d479e7-0cc1-4bac-acb3-d16761b50ef1', '76059e2d-8ccb-4ae2-a4d7-b0341c599e65', 'Maxi Silvera');
insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values ('d2a0e63d-a551-4583-ab01-c8174dbc9645', '094a5b65-da8d-475d-aedf-152d2569246f', 'b54a681b-a1b3-450e-a234-428f38c913c8', 'Facundo Torres');
insert into public.special_predictions (user_id, tournament_id, champion_team_id, scorer_name) values ('b0855594-af38-4eab-acc0-ea2e19dd6839', '094a5b65-da8d-475d-aedf-152d2569246f', 'e5ecbabc-cefd-40bc-a4e2-65f9c8be57c8', 'Gabriel Barbosa');

-- Tablas: primer cálculo, después terminan los dos octavos pendientes (genera prev_rank)
do $$ begin perform public.recalc_tournament(id) from public.tournaments; end $$;
update public.matches set status = 'finished', elapsed = null where id = 'a6ef26c6-a30d-477f-a747-8aaa3d8fa038';
update public.matches set status = 'finished', elapsed = null where id = '95da223e-6b3a-4a04-a00f-ca07d2d2ca61';

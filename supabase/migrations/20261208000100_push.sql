-- ════════════════════════════════════════════════════════════════════════
-- Notificaciones push (Web Push). Una suscripción por navegador/dispositivo.
-- Los avisos los decide y manda el cron (src/lib/push) con service role.
-- ════════════════════════════════════════════════════════════════════════

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Avisos ya mandados (para no repetirlos entre corridas del cron)
create table public.notification_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('before_close', 'result')),
  match_id uuid not null references public.matches (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, match_id)
);
create index notification_log_match_idx on public.notification_log (match_id);

create trigger push_subscriptions_updated_at before update on public.push_subscriptions for each row execute function public.set_updated_at();
create trigger notification_log_updated_at before update on public.notification_log for each row execute function public.set_updated_at();

-- ─── RLS: cada uno ve y borra sus suscripciones; el log es solo del servidor ───
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;
revoke all on public.push_subscriptions, public.notification_log from anon;
revoke all on public.notification_log from authenticated;
revoke insert, update on public.push_subscriptions from authenticated;

create policy push_subs_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_subs_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- Alta o reasignación: si el mismo navegador pasa a otra cuenta, el endpoint queda con el usuario actual
-- (tener el endpoint prueba que es su navegador). Por eso va con security definer y no por RLS.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sin sesión' using errcode = '42501'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end $$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

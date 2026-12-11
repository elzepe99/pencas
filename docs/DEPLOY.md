# Deploy: Vercel + Supabase

Arquitectura en producción:

```
GitHub (código) ──push a main──▶ Vercel (Next.js: pantallas, server actions, /api/sync)
                                    │  ▲
                     lee/escribe    │  │ POST /api/sync cada 5 min (pg_cron + pg_net)
                                    ▼  │
                                 Supabase (Postgres + Auth + RLS)
                                    
/api/sync ──▶ avisos push
Admin → Actualizar ──▶ Highlightly (respaldo: ESPN) ──▶ tabla matches ──▶ recálculo de tablas
```

Todo entra en los planes gratis: Vercel Hobby (uso no comercial) y Supabase Free. El cron lo dispara Supabase y no Vercel, porque en el plan gratis los cron de Vercel corren como mucho una vez por día.

> El repo es público: nunca subas `.env.local` ni `supabase/.env` (ya están en `.gitignore`). Las claves van en el panel de Vercel y de Supabase.

## 1. Supabase

1. En [supabase.com](https://supabase.com) creá un proyecto, región **East US (Ohio)** (`us-east-2`), al lado de las funciones de Vercel. Guardá la contraseña de la base.
2. Aplicá las migraciones desde esta carpeta (no hace falta Docker):
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref-del-proyecto>   # el ref está en la URL del panel
   npx supabase db push
   ```
   `db push` aplica solo `supabase/migrations/`. **No corras `seed.sql` en producción**: crea usuarios de ejemplo con una contraseña que está publicada en este repo.
3. **Authentication → URL Configuration**:
   - Site URL: `https://<tu-app>.vercel.app`
   - Redirect URLs: `https://<tu-app>.vercel.app/auth/callback`
4. **Authentication → Providers → Google**: activalo con el client ID y secret de Google (ver abajo).
5. **Authentication → Rate limits**: dejá el de login en ~20 cada 5 min (lo mismo que `supabase/config.jsonc` en local).
6. Copiá de **Project Settings → API**: la URL, la `anon` key y la `service_role` key.

### Google OAuth

En Google Cloud Console, en tu ID de cliente OAuth, sumá como URI de redirección autorizado `https://<ref-del-proyecto>.supabase.co/auth/v1/callback`.

## 2. Vercel

1. En [vercel.com](https://vercel.com) → **Add New → Project** → importá `elzepe99/pencas`. Framework: Next.js (lo detecta solo).
2. La región de las funciones la fija `vercel.json`: `cle1` (Cleveland), al lado de la base. Si creás la base en otra región, cambiala ahí.
3. **Settings → Environment Variables** (Production):

   | Variable | Valor |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto de Supabase |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key (o, con el nombre nuevo, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key, secreta (o `SUPABASE_SECRET_KEY`) |
   | `NEXT_PUBLIC_SITE_URL` | `https://<tu-app>.vercel.app` |
   | `PENCA_BOOTSTRAP_ADMIN_EMAIL` | tu email de Google: entrás y quedás admin global |
   | `HIGHLIGHTLY_API_KEY` | la clave de tu cuenta gratis de Highlightly (solo servidor) |
   | `API_FOOTBALL_KEY` | opcional: solo se usa con `FOOTBALL_PROVIDER=api-football` |
   | `API_FOOTBALL_DAILY_LIMIT` | `90` |
   | `CRON_SECRET` | un texto largo al azar, por ejemplo `openssl rand -hex 32` |
   | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | generá claves **nuevas** con `npx web-push generate-vapid-keys` (no las de `.env.local`) |
   | `VAPID_SUBJECT` | `mailto:<tu email>` |

   No pongas `PENCA_DEMO` en producción. Si falta alguna variable de Supabase, la app no cae en demo: `/login` muestra "La app no está configurada".
   Las variables `NEXT_PUBLIC_*` se fijan al momento del build: si las agregás o cambiás, hacé **Deployments → Redeploy**.
4. **Deploy**. Desde ahí, cada push a `main` publica solo, y cada rama o PR tiene su URL de preview.

## 3. Cron de la sync (cada 5 min)

En Supabase → **SQL Editor**, una sola vez (cambiá los dos valores entre `<>`):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- La URL y el secreto quedan cifrados en Vault, no en el código.
select vault.create_secret('https://<tu-app>.vercel.app', 'penca_app_url');
select vault.create_secret('<el mismo CRON_SECRET de Vercel>', 'penca_cron_secret');

select cron.schedule('penca-sync', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'penca_app_url') || '/api/sync',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'penca_cron_secret')
    ),
    timeout_milliseconds := 60000
  );
$$);
```

Cómo verificarlo:

```sql
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
select status_code, content::text from net._http_response order by created desc limit 5;  -- 200 = ok, 401 = el secreto no coincide
```

En el panel **Admin** de la app también vas a ver las últimas sincronizaciones. Para pausarla: `select cron.unschedule('penca-sync');`

## 4. Primer arranque

1. Entrá con Google usando el email de `PENCA_BOOTSTRAP_ADMIN_EMAIL`: quedás como admin global.
2. **Admin → Nuevo torneo → Desde la API**: buscá Libertadores, Sudamericana y Uruguayo. Se importa el fixture completo.
3. Creá tus grupos y mandá los links de invitación.
4. En **Perfil**, activá las notificaciones en tu teléfono y tocá **Enviar prueba**. En iPhone primero agregá la app a la pantalla de inicio.

## Costos y límites a vigilar

- **Partidos y resultados**: salen de Highlightly (plan gratis, 100 consultas por día), a pedido del admin. Si falla, ESPN completa los resultados que falten; si fallan las dos, se carga a mano. Ver el README.
- **Supabase Free**: 500 MB de base, de sobra para una penca. Como el cron la usa cada 5 min, el proyecto no se pausa por inactividad.
- **Vercel Hobby**: solo para uso no comercial. Si la penca cobra entrada o tiene sponsors, pasá a Pro.

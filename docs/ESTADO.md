# Estado de la penca

Última actualización: 11 dic 2026.

## En producción

- **App:** https://pencas-two.vercel.app (Vercel, región `cle1`). Se publica sola con cada push a `main` en `github.com/elzepe99/pencas`.
- **Base:** Supabase, proyecto `wmhifdmktwofptkcmqbc` en la organización **pencaDB** (us-east-2). Migraciones aplicadas con `npx supabase db push --remote`. Pasos completos en [`DEPLOY.md`](DEPLOY.md).
- **Ingreso:** con Google, o con usuario y contraseña (probado, anda).
- **Admin:** tu cuenta de Google es admin. Se hizo por SQL; `PENCA_BOOTSTRAP_ADMIN_EMAIL` no está en Vercel.
- **Partidos:** salen de Highlightly (plan gratis, 100 consultas por día). Si Highlightly falla, se usa ESPN, pero solo para completar resultados. Se actualizan **solo** cuando el admin toca *Actualizar*: no pagamos una API y no se juega por plata.
- **Cron:** `penca-sync` en Supabase llama a `/api/sync` cada 5 min y devuelve 200. Solo manda avisos push; no consulta partidos.
- **Avisos push:** las claves VAPID están en Vercel y el servidor manda los avisos.

Últimos cambios (9 dic 2026): navegación más rápida entre pantallas; registro sin Google; cierre del campeón en grupos y avisos tardíos.

## Pendientes

- [ ] **Probar un aviso en un celular de verdad**, en Android y en iPhone con la app instalada en la pantalla de inicio. El envío se probó solo del lado del servidor.
- [ ] **Ver si `HIGHLIGHTLY_API_KEY` está en Vercel.** El 9 dic estaba en `.env.local` y faltaba en Vercel. Sin ella, la app usa siempre ESPN y no se pueden importar torneos nuevos.
- [ ] **Temporada 2027:** cuando Highlightly o ESPN la publiquen, tocar *Actualizar* en Admin. El 9 dic todavía no estaba.
- [ ] **Decidir si la mudanza a San Pablo vale la pena.** Hay que crear otro proyecto de Supabase en `sa-east-1` y mover la app junto con la base. Si se hace, conviene antes de cargar torneos e invitar gente. Primero vemos si la navegación más rápida alcanza.
- [ ] **Prueba completa con Supabase local** (`supabase start` + Google OAuth) en una máquina con Docker. El SQL se validó con `npm run db:check`, pero no contra Supabase completo.

## Para más adelante

- Resultados en vivo o automáticos: "después vemos". Requieren más consultas a la API de las que da el plan gratis.
- Si algún día se juega por plata o por premios, revisar las condiciones de Highlightly: no permiten usar sus datos para apuestas.

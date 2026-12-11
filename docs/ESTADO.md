# Estado de la penca

Última actualización: 11 dic 2026.

## En producción

- **App:** https://pencas-two.vercel.app (Vercel, región `cle1`). Se publica sola con cada push a `main` en `github.com/elzepe99/pencas`.
- **Base:** Supabase, proyecto `wmhifdmktwofptkcmqbc` en la organización **pencaDB** (us-east-2). Migraciones aplicadas con `npx supabase db push --remote`. Pasos completos en [`DEPLOY.md`](DEPLOY.md).
- **Ingreso:** con Google, o con usuario y contraseña (probado, anda).
- **Admin:** tu cuenta de Google es admin. Se hizo por SQL; `PENCA_BOOTSTRAP_ADMIN_EMAIL` no está en Vercel.
- **Partidos:** salen de Highlightly (plan gratis, 100 consultas por día). Si Highlightly falla, se usa ESPN, pero solo para completar resultados. Se actualizan **solo** cuando el admin toca *Actualizar*: no pagamos una API y no se juega por plata.
- **Cron:** `penca-sync` en Supabase llama a `/api/sync` cada 5 min y devuelve 200. Solo manda avisos push; no consulta partidos.
- **Avisos push:** andan. Probados en un celular el 11 dic 2026.

Últimos cambios (9 dic 2026): navegación más rápida entre pantallas; registro sin Google; cierre del campeón en grupos y avisos tardíos.

## Pendientes

- [ ] **Temporada 2027:** cuando Highlightly o ESPN la publiquen, tocar *Actualizar* en Admin. El 11 dic ESPN todavía no tenía partidos de 2027 de la Libertadores, la Sudamericana ni el Uruguayo.
- [ ] **Prueba completa con Supabase local** (`supabase start` + Google OAuth) en una máquina con Docker. El SQL se validó con `npm run db:check`, pero no contra Supabase completo.

## Hecho

- [x] Aviso push probado en un celular de verdad (11 dic 2026).
- [x] `HIGHLIGHTLY_API_KEY` cargada en Vercel.
- [x] Mudanza a San Pablo: **descartada** (11 dic 2026). La app y la base quedan en Estados Unidos.

## Para más adelante

- Resultados en vivo o automáticos: "después vemos". Requieren más consultas a la API de las que da el plan gratis.
- Si algún día se juega por plata o por premios, revisar las condiciones de Highlightly: no permiten usar sus datos para apuestas.

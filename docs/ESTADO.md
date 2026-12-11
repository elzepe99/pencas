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

Últimos cambios (11 dic 2026, arreglos de la auditoría):
- Avisos en iPhone: el contacto de los avisos ya no puede terminar en `.local`, porque Apple lo rechazaba. Si `VAPID_SUBJECT` está mal, se usa la dirección de la app.
- Link de invitación: si `NEXT_PUBLIC_SITE_URL` falta o no es pública, se usa la dirección de producción que da Vercel.
- *Actualizar* ya no pisa un resultado cargado a mano cuando la fuente viene atrasada. Al marcar un partido como *Final*, «No pisar con la API» se prende solo.
- Los pronósticos sin guardar quedan en el teléfono (7 días) aunque cambies de pantalla.
- Partido sin horario: dice «Horario a confirmar», no «Cerrado».
- Tabla: los empatados en todo comparten el puesto (1, 1, 3). Las flechas comparan con antes del último día con partidos y no se mueven cuando alguien se suma al grupo (migración `20261211000100_standings_ties_arrows.sql`).
- Fases largas (96 partidos en la fase de grupos de las copas): los días ya jugados quedan plegados detrás de un botón.
- En el celular, la barra de abajo ya no se corre con las pestañas largas del Uruguayo.

Cambios anteriores (9 dic 2026): navegación más rápida entre pantallas; registro sin Google; cierre del campeón en grupos y avisos tardíos.

## Pendientes

- [ ] **Temporada 2027:** cuando Highlightly o ESPN la publiquen, tocar *Actualizar* en Admin. El 11 dic ESPN todavía no tenía partidos de 2027 de la Libertadores, la Sudamericana ni el Uruguayo.
- [ ] **Copias de seguridad:** Supabase Free no guarda backups. `npm run db:backup` guarda una copia probada en tu carpeta Documentos, en `penca-copias`. Cómo restaurarla: [`BACKUP.md`](BACKUP.md). Hacer otra antes del 3 feb, cuando ya estén el fixture y los grupos. Durante los torneos, una por semana.
- [ ] **Aviso en un iPhone:** probarlo después de publicar. En iPhone primero hay que agregar la app a la pantalla de inicio.
- [ ] **Prueba completa con Supabase local** (`supabase start` + Google OAuth) en una máquina con Docker. El SQL se validó con `npm run db:check`, pero no contra Supabase completo.

## Hecho

- [x] Primera copia de la base (11 dic 2026), con `npm run db:backup`. Tiene 3 cuentas y 1 torneo.
- [x] Aviso push probado en un celular de verdad (11 dic 2026).
- [x] `HIGHLIGHTLY_API_KEY` cargada en Vercel.
- [x] Mudanza a San Pablo: **descartada** (11 dic 2026). La app y la base quedan en Estados Unidos.

## Ojo

- Las pruebas locales usan la misma clave de Highlightly que producción. El 9 dic unas descargas de prueba gastaron las 100 consultas del día y *Actualizar* falló en producción. Para probar, usá datos guardados.

## Para más adelante

- Resultados en vivo o automáticos: "después vemos". Requieren más consultas a la API de las que da el plan gratis.
- Si algún día se juega por plata o por premios, revisar las condiciones de Highlightly: no permiten usar sus datos para apuestas.

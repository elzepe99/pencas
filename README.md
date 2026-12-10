# Penca · pronósticos de fútbol multi-torneo

App para pronosticar Copa Libertadores, Copa Sudamericana y Campeonato Uruguayo con grupos privados. Next.js (App Router, TypeScript) + Supabase (Postgres, Auth, RLS). Mobile-first, instalable como PWA.

- Spec (fuente de verdad): [`docs/spec.md`](docs/spec.md)
- Dirección visual y skills aplicadas: [`docs/UI-NOTES.md`](docs/UI-NOTES.md)
- Contraste medido de los tokens: [`docs/contrast-report.txt`](docs/contrast-report.txt)
- Deploy a producción (Vercel + Supabase + cron): [`docs/DEPLOY.md`](docs/DEPLOY.md)

## Correrlo local (Supabase + Next)

Necesitás Node 20+ y Docker (para Supabase local).

```bash
npm install
npx supabase start                 # levanta Postgres, Auth y API; aplica migraciones + seed
cp .env.example .env.local         # pegá URL, anon key y service role que muestra `npx supabase status`
npm run dev                        # http://localhost:3000
```

Entrás con **usuario `leo` / contraseña `penca-2027`** (admin global del seed). Hay más usuarios de ejemplo (`carlos`, `sofia`, `tomas`, `lucia`, `mama`, `papa`, `nico`, `ramiro`) con la misma contraseña. Cambiala apenas entres.

Para resetear la base con el seed: `npx supabase db reset`.

### Modo demo (sin Docker ni Supabase)

```bash
npm install && npm run dev:demo
```

Datos en memoria (se reinician con el server; en producción solo se activa con `PENCA_DEMO=1`), entrás como Leo y desde **Perfil → Demo** podés ver la app como un jugador común. Sirve para mirar la UI y probar flujos; la sync corre en modo mock.

## Google OAuth

1. En [Google Cloud Console](https://console.cloud.google.com/) → APIs y servicios → Credenciales → **Crear ID de cliente OAuth** (tipo *Aplicación web*).
2. **URI de redirección autorizado**: `http://127.0.0.1:54321/auth/v1/callback` (en producción: `https://<tu-proyecto>.supabase.co/auth/v1/callback`).
3. Creá `supabase/.env` con:
   ```
   SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=...
   SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET=...
   ```
   y reiniciá: `npx supabase stop && npx supabase start`. El proveedor ya está habilitado en `supabase/config.jsonc` (con `skip_nonce_check` para local).
4. Para que tu cuenta de Google quede como admin global, poné tu email en `PENCA_BOOTSTRAP_ADMIN_EMAIL` en `.env.local` antes de entrar por primera vez.

En el primer login con Google se pide solo el nombre para mostrar.

## De dónde salen los partidos

De **[Highlightly](https://highlightly.net/football-api/)** (plan gratis, 100 consultas por día), con **ESPN de respaldo**. Hace falta `HIGHLIGHTLY_API_KEY` en el servidor.

- **Solo a pedido del admin.** Admin → *Actualizar todos los torneos*, o *Actualizar* en uno. El resultado queda en la base y todos leen de ahí. El cron no consulta ninguna de las dos (solo manda los avisos push).
- **Cuánto gasta:** 2 o 3 consultas por torneo, más una por cada partido que terminó desde la última vez (hasta 25 por torneo).
- **Cuándo entra ESPN:** si Highlightly falla, rechaza la clave o se queda sin consultas. Solo completa los partidos que no tienen resultado: no crea partidos, no cambia horarios y no pisa resultados. El panel avisa cuándo se usó, y la próxima actualización con Highlightly corrige lo que haga falta.
- **Para importar un torneo nuevo** hace falta Highlightly: los ids de las dos fuentes son distintos.
- **Aviso en Inicio y Partidos:** todos ven hace cuánto se actualizó. Al admin le aparece un botón si faltan resultados, si se juega dentro de 48 h y los horarios tienen más de un día, o si hay partidos sin hora confirmada.
- **Borrar un torneo:** desde su panel, solo si ningún grupo lo juega.
- **Cuándo actualizar:** antes de cada fecha (el cierre de pronósticos usa el horario guardado, así que un cambio de horario tiene que estar cargado) y al terminar los partidos.
- **Resultado a los 90':** se calcula con el minuto de cada gol, sin alargue ni tanda. Si los goles no cierran con el marcador, el partido queda sin resultado y el panel pide cargarlo a mano.
- **Local y visitante al revés:** pasa en algunos partidos de Highlightly. Se corrige solo con el detalle de goles cuando el partido termina.
- **Hora sin confirmar:** Highlightly no lo marca, pone toda la fecha a la misma hora. Esos partidos quedan «A confirmar» y no se pueden pronosticar hasta tener horario (a menos de una semana se confía en el que haya).
- **Abandonados:** no suman puntos; el admin puede cargar el resultado a mano.
- **Condiciones de uso:** Highlightly no permite usar sus datos para apuestas. Los términos de Disney/ESPN no permiten el acceso automatizado: el respaldo es a riesgo propio y puede cortarse sin aviso.
- Para sumar otra competición: `HIGHLIGHTLY_LEAGUES` en `src/lib/sync/highlightly.ts` (con su id de ESPN, que sale de `ESPN_LEAGUES`).
- Para probar en local con datos reales: `npm run dev:demo:real` (gasta consultas de verdad).

`FOOTBALL_PROVIDER` elige la fuente: `highlightly` (default), `espn`, `api-football` o `mock`. No la cambies con torneos ya importados: los ids son distintos en cada una.

## API-Football (opcional, paga)

Requiere `FOOTBALL_PROVIDER=api-football`. El plan gratis solo da las temporadas 2022–2024.


1. Creá una cuenta en [api-football.com](https://www.api-football.com/) (dashboard de api-sports) y copiá tu key.
2. En `.env.local`: `API_FOOTBALL_KEY=tu-key` (solo servidor, nunca va al cliente).
3. **Confirmá IDs y temporadas antes de usar datos reales** (no se pudieron verificar sin key):
   ```bash
   curl -H "x-apisports-key: $API_FOOTBALL_KEY" "https://v3.football.api-sports.io/leagues?search=libertadores"
   curl -H "x-apisports-key: $API_FOOTBALL_KEY" "https://v3.football.api-sports.io/leagues?country=uruguay"
   ```
   Esperados según el spec: Libertadores **13**, Sudamericana **11**, Uruguay **268**, temporada **2027**. Revisá también que el plan gratis devuelva fixtures de esa temporada (`/fixtures?league=13&season=2027`).
4. Los torneos del seed son de ejemplo (equipos y fixtures ficticios, ids 900000+ / 9000000+). Para pasar a datos reales: en **Admin → Nuevo torneo → Desde la API** buscás la competición y se importa el fixture; o borrás los datos de ejemplo:
   ```sql
   delete from matches where api_fixture_id >= 9000000;
   delete from teams where api_team_id >= 900000;
   ```

Con `FOOTBALL_PROVIDER=mock` (necesario para sincronizar los torneos del seed) la sync usa los JSON de `src/lib/sync/mocks/` (forma real de la API) y no gasta requests.

### Sync automática (cron)

La sync decide sola qué pedir en cada corrida: un request con **todos** los partidos en vivo (desde 10 min antes del kickoff, cada vez que corre) y el fixture completo de cada torneo **cada 2 h** si no tiene partidos en curso. Lleva un contador diario y frena en `API_FOOTBALL_DAILY_LIMIT` (90 de 100); desde ahí el admin carga a mano y ve el aviso en el panel. Partidos con "no pisar con la API" no se tocan.

Corré cada 5 minutos una de estas:

```bash
npm run sync                                     # script (lee .env.local)
curl -X POST -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/sync
```

Ejemplo de crontab: `*/5 * * * * cd /ruta/penca && npm run sync >> sync.log 2>&1`. En producción, `pg_cron` + `pg_net` de Supabase llamando a `/api/sync` (el cron gratis de Vercel corre como mucho una vez por día): ver [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Notificaciones push

Dos avisos, según lo que cada uno elija en **Perfil → Notificaciones**:

- **Antes del cierre**: si un partido de un torneo donde estás en un grupo arranca en menos de 1 h y no lo pronosticaste ("Te faltan 2 pronósticos…").
- **Resultados**: cuando termina un partido, con tu acierto ("Pusiste 2–1: ¡resultado exacto!"). Si terminan más de 3 juntos, va un solo resumen.

Los decide y los manda la misma corrida del cron de la sync (`/api/sync` o `npm run sync`), cada 5 min. Cada aviso se manda una sola vez (`notification_log`); las suscripciones vencidas (404/410) se borran solas.

1. Generá las claves VAPID una sola vez: `npx web-push generate-vapid-keys`
2. En `.env.local`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (solo servidor) y `VAPID_SUBJECT` (`mailto:` tuyo). Sin claves, la app anda igual y no manda avisos.
3. Cada persona las activa por dispositivo en Perfil → **Activar en este dispositivo** (y puede **Enviar prueba**).

En iPhone/iPad el push solo funciona con la app agregada a la pantalla de inicio (iOS 16.4+); Perfil lo explica. El service worker (`public/sw.js`) además muestra una página "Estás sin conexión"; no cachea datos de la app.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` / `dev:demo` | Servidor de desarrollo (con Supabase / en memoria) |
| `npm run check` | typecheck + lint + tests + build |
| `npm test` | Vitest: puntos, cierre por kickoff, desempates, permisos, override vs sync, mapeo de API-Football, plan de requests, avisos push |
| `npm run db:check` | Aplica migraciones + seed en Postgres en WASM (PGlite, sin Docker ni Postgres instalado; anda en Windows) y corre las pruebas de RLS/reglas (`scripts/sql/rls-tests.sql`) |
| `npm run db:check:pg` | Lo mismo contra un Postgres local descartable (Linux, necesita los binarios de Postgres 15+) |
| `npm run sync` | Sync desde la terminal (con Highlightly o ESPN, `-- --tournament <id>`) |
| `npx tsx scripts/gen-seed.ts` | Regenera `supabase/seed.sql` y los mocks desde `src/lib/demo/dataset.ts` |
| `npx tsx scripts/gen-tokens.ts` | Regenera `src/app/tokens.css` y mide contraste (falla si un par no llega) |

## Estructura

```
supabase/migrations/   esquema, lógica (RPCs, triggers de recálculo, auditoría) y RLS
supabase/seed.sql      generado: 3 torneos, equipos, partidos, 9 usuarios, 4 grupos, Leo admin
src/lib/domain/        reglas puras + tests (puntos, cierre, desempates, permisos, invitaciones)
src/lib/sync/          clientes Highlightly, ESPN (respaldo) y API-Football, mapeo, planificador de requests, runner, mocks
src/lib/push/          qué avisar en cada corrida (puro + tests), envío Web Push, stores
src/lib/data/          acceso a datos: Supabase (RLS) o demo en memoria, misma interfaz
src/app/               pantallas (App Router), server actions, /api/sync, manifest PWA
```

## Decisiones

Cosas que el spec no cerraba y resolví así (cambiables):

- **Tabla `profiles` en vez de `users`**: en Supabase `auth.users` ya existe; `public.profiles` tiene las columnas del spec. La contraseña la guarda Supabase Auth (bcrypt), no hay `password_hash` propio.
- **Usuario/contraseña sobre Supabase Auth**: Supabase exige email, así que el usuario `leo` se guarda como `leo@usuarios.penca.local` (interno, nunca se muestra). Sin recuperación por email en la v1: el admin global resetea desde Admin → Usuarios.
- **Rate limit de login**: el de Supabase Auth por IP (20 cada 5 min, `config.jsonc`) + 5 intentos cada 10 min por usuario en el servidor.
- **Email privado**: los jugadores no pueden leer el email de otros (permisos por columna); el admin lo ve vía service role.
- **Visibilidad de pronósticos ajenos**: al cerrar el partido y solo entre gente que comparte un grupo de ese torneo. El admin global tampoco ve pronósticos antes del kickoff.
- **Recálculo**: triggers en Postgres (una vez por sentencia) al terminar/corregir un partido, cambiar el puntaje, cargar campeón/goleador o salir alguien del grupo. `prev_rank` guarda la posición anterior cuando cambia (flechas de la tabla).
- **Goleador**: el admin carga los candidatos con goles, asistencias y minutos; se resuelve el desempate y se guardan todos los empatados. Los nombres se comparan sin tildes ni mayúsculas.
- **Sugerencias de goleador** por torneo (`tournaments.scorer_suggestions`) + campo libre "Otro jugador".
- **Estados API → internos**: `AWD`/`WO`/`ABD`/`CANC` quedan como suspendidos (no puntúan solos); el admin puede cargarlos a mano.
- **Ida/vuelta**: la API no lo informa; se deduce por orden de fecha de los dos partidos del mismo cruce.
- **No se puede dejar un grupo sin admin**; el torneo de un grupo no se cambia después de crearlo.
- **Partidos agregados a mano** quedan con "no pisar con la API" activado.
- **Hora**: todo se guarda en UTC y se muestra en hora de Montevideo.
- **Notificaciones**: Web Push estándar con VAPID (sin Firebase). Los avisos salen del cron por ventanas de tiempo, no por eventos: una corrida perdida o un resultado cargado a mano se avisan igual en la siguiente. Una suscripción por navegador; si otra cuenta la activa en el mismo navegador, pasa a esa cuenta.

## Pendiente

- Probar el push en un teléfono real (Android y iPhone instalado). Se verificó el envío del servidor contra un servicio de push falso (VAPID, cifrado aes128gcm, 410 borra la suscripción) y el service worker en el navegador, pero el navegador de prueba bloquea las notificaciones.
- Temporada 2027: ni Highlightly ni ESPN la publicaron todavía (probado el 9 dic 2026). Cuando aparezca, alcanza con tocar *Actualizar*.
- Correr `supabase start` + el flujo completo de Google OAuth en una máquina con Docker: el SQL se validó con `npm run db:check` (Postgres con un stub de `auth`), no contra el stack completo de Supabase.
- Deploy (Vercel + Supabase cloud): pasos en [`docs/DEPLOY.md`](docs/DEPLOY.md).

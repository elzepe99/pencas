# Penca multi-torneo — spec técnico

Dec 2, 2026 · @Leo

## Resumen

Penca pasa de ser solo para el Mundial a una app de pronósticos para varios torneos (en la v1: Copa Libertadores, Copa Sudamericana y Campeonato Uruguayo; después se suman otros desde el panel admin), con grupos privados por torneo y dos niveles de admin. Se usa desde cualquier lado: web responsive (mobile first), instalable como PWA.

- Un admin global crea torneos; los partidos se sincronizan desde una API de fútbol y se pueden corregir a mano.
- Cualquier jugador crea grupos para un torneo, invita por link o código y define el puntaje.
- Todos (admins incluidos) pronostican resultados a los 90', más campeón y goleador.
- Diseño de referencia: página **Penca Multi-torneo** del proyecto de diseño.

## Roles y permisos

Hay un rol global (`user.role`) y un rol por grupo (`membership.role`). Un admin global también juega.

| Acción | Jugador | Admin de grupo | Admin global |
| --- | --- | --- | --- |
| Pronosticar partidos, campeón y goleador | Sí | Sí | Sí |
| Crear un grupo (queda como su admin) | Sí | Sí | Sí |
| Unirse con link o código | Sí | Sí | Sí |
| Editar puntaje, quitar miembros, regenerar código, borrar grupo | No | Su grupo | Cualquier grupo |
| Crear y editar torneos, fases y partidos | No | No | Sí |
| Cargar o corregir resultados a mano, forzar sync | No | No | Sí |
| Dar o quitar rol de admin global | No | No | Sí |

El primer usuario (Leo) se crea como admin global por seed o variable de entorno. Validar permisos en el servidor (RLS o middleware), nunca solo en la UI.

## Reglas del juego

Un pronóstico por usuario y partido, válido para todos sus grupos de ese torneo; cada grupo lo puntúa con su propia configuración.

- **Qué se pronostica:** goles de local y visitante a los 90'. En eliminatorias también; alargue y penales no cuentan.
- **Cierre:** se puede crear o cambiar hasta el inicio del partido (`kickoff_at`, validado en el servidor con la hora del servidor).
- **Visibilidad:** los pronósticos de los demás se ven recién cuando el partido cierra.
- **Especiales:** campeón y goleador por torneo (activables al crear el torneo). Cierran al empezar el primer partido del torneo (sin contar las fases previas) y se suman al final. Desempate del goleador: goles, después asistencias, después menos minutos por gol; si sigue el empate, valen todos los empatados.
- **Puntaje por grupo** (default entre paréntesis): resultado exacto (3), ganador o empate sin exacto (1), campeón (10), goleador (5). No es acumulativo: exacto da solo los puntos de exacto.
- **Recálculo:** las tablas se recalculan al terminar un partido, al corregir un resultado o al cambiar el puntaje de un grupo.
- **Desempate en la tabla:** más exactos, después más aciertos de ganador, después orden alfabético.

Puntos de un pronóstico en un grupo:

```latex
\text{pts} = \begin{cases} \text{exact} & \text{si } p = r \\ \text{outcome} & \text{si } \operatorname{sign}(p_h - p_a) = \operatorname{sign}(r_h - r_a) \\ 0 & \text{si no} \end{cases}
```

## Modelo de datos

Postgres. Claves UUID, `created_at`/`updated_at` en todas las tablas.

| Tabla | Campos principales | Notas |
| --- | --- | --- |
| users | id, name, email, username, password\_hash?, avatar\_url, role (`player`/`admin`), auth\_provider, theme (light/dark, default light) | password\_hash solo si entra con usuario y contraseña |
| tournaments | id, name, season, kind (`club`/`national`), status (`upcoming`/`live`/`finished`), source (`api`/`manual`), api\_league\_id, api\_season, has\_champion, has\_scorer, starts\_at | starts\_at = primer kickoff, cierra especiales |
| phases | id, tournament\_id, name, order, api\_round | Fase de grupos, Octavos, Fecha 1… |
| teams | id, name, short\_name, logo\_url, api\_team\_id | compartidos entre torneos |
| matches | id, tournament\_id, phase\_id, home\_team\_id?, away\_team\_id?, placeholder\_label, leg, kickoff\_at, status (`scheduled`/`live`/`finished`/`postponed`/`cancelled`), home\_goals\_90, away\_goals\_90, api\_fixture\_id, manual\_override, updated\_by | equipos null mientras el cruce no esté definido |
| predictions | id, user\_id, match\_id, home\_goals, away\_goals | único (user\_id, match\_id); rechazar si now() ≥ kickoff\_at |
| special\_predictions | id, user\_id, tournament\_id, champion\_team\_id, scorer\_name | único (user\_id, tournament\_id) |
| tournament\_results | tournament\_id, champion\_team\_id, top\_scorer\_name | lo carga el admin al cerrar |
| groups | id, tournament\_id, name, prize\_description, invite\_code, pts\_exact, pts\_outcome, pts\_champion, pts\_scorer, created\_by | invite\_code único, regenerable |
| memberships | group\_id, user\_id, role (`admin`/`player`), joined\_at | PK (group\_id, user\_id) |
| group\_standings | group\_id, user\_id, points, exact\_hits, outcome\_hits, rank, prev\_rank | tabla materializada, se recalcula |
| sync\_runs | id, tournament\_id, started\_at, finished\_at, status, changes, error | historial de sincronización |
| audit\_log | id, actor\_id, entity, entity\_id, before, after | cambios manuales del admin |

## Datos de partidos: API + carga manual

Recomendación: API-Football como fuente principal, con corrección manual del admin. Cubre Libertadores, Sudamericana y Uruguayo con el mismo esquema; football-data.org es más simple pero su plan gratis cubre unas 12 competiciones, casi todas europeas.

| Proveedor | Plan gratis | Plan pago | Nota |
| --- | --- | --- | --- |
| [API-Football](https://www.api-football.com/pricing) | 100 requests/día, todas las ligas y endpoints | Pro 7.500/día a USD 19/mes | Alcanza para prototipo; Pro para producción |
| [football-data.org](https://www.thestatsapi.com/blog/football-data-org-free-tier-limits-2026) | 12 competiciones, 10 req/min, resultados con demora | Desde EUR 12/mes | Plan B si se queda en ligas grandes |

**Torneos de la v1** (IDs de API-Football a confirmar con `GET /leagues?search=`):

| Torneo | ID esperado | Formato |
| --- | --- | --- |
| CONMEBOL Libertadores | 13 | Fases previas, grupos, eliminatorias ida y vuelta, final única |
| CONMEBOL Sudamericana | 11 | Igual que Libertadores, con playoffs contra terceros de Libertadores |
| Primera División de Uruguay | 268 | Apertura, Intermedio y Clausura por fechas; definición con finales |

**Riesgo a validar primero:** API-Football dice que el plan gratis cubre temporadas recientes, sin precisar cuáles. Antes de construir la sync, probar con la API key gratis que devuelva fixtures de la temporada en curso para los 3 torneos. Si no los devuelve, pasar al Pro desde el arranque.

**Sincronización (job programado por torneo con `source = api`):**

1. Al crear el torneo: importar fases (`rounds`), equipos y fixture completo (`fixtures?league=&season=`, un request trae todo).
2. Cada 2 h sin partidos en curso: refrescar fixture (horarios cambiados, cruces nuevos de la fase siguiente).
3. Desde 10 min antes del kickoff hasta el final: cada 5 min, todos los partidos en vivo del torneo en un solo request (fixtures?ids=).
4. Por partido: mapear por `api_fixture_id`; guardar goles a los 90' (`score.fulltime`, no `extratime` ni `penalty`); pasar a `finished` con estado FT/AET/PEN.
5. Si `manual_override = true`, la sync no toca ese partido.
6. Al pasar un partido a `finished` o cambiar su resultado: recalcular `group_standings` de los grupos del torneo.
7. Registrar cada corrida en `sync_runs`; si falla 3 veces seguidas, mostrar alerta en el panel admin.

**Carga manual:** torneos con `source = manual` (o partidos sueltos) se crean y cierran desde el panel admin. Todo cambio manual queda en `audit_log`.

Presupuesto con el plan gratis (100 requests/día, decisión v1): unos 12 por día de refresco de fixture por torneo (36 con los 3) y unos 25 por cada franja de partidos en vivo. El polling en vivo es uno solo para todos los torneos, así un martes con Libertadores y Sudamericana a la vez no duplica el consumo. Guardar el contador diario y frenar la sync al llegar a 90; desde ahí el admin carga a mano y se avisa en el panel. Si se juntan muchos torneos o franjas, pasar al Pro (USD 19/mes, precio visto el 2 dic 2026).

## Autenticación

Google SSO como método principal; usuario y contraseña como alternativa para quien no tenga o no quiera usar Google. La implementación la decide y la hace Claude Code.

- Usar el auth del proveedor elegido (Supabase Auth o Auth.js), no armar auth a mano.
- Usuario/contraseña: hash con bcrypt o argon2, mínimo 8 caracteres, rate limit en login, sin recuperación por email en la v1 (el admin global puede resetear).
- Links de invitación: `/i/<codigo>`. Si no hay sesión, guardar el código, pasar por login y sumar al grupo al volver.
- Sesiones con cookie httpOnly; en el primer login pedir solo el nombre para mostrar.

## Pantallas

**Estilo visual:** tema claro por defecto, con opción de oscuro en Perfil, guardada en `users.theme` (y en localStorage antes del login). El color principal es el azul (`#2563eb` en claro, `#4a80f0` en oscuro); los colores de cada torneo se usan solo como acento (puntos, bordes). Los colores van como tokens CSS (`--bg`, `--surface`, `--text`, `--primary`…) con un set por tema, y todo texto respeta un contraste mínimo de 4.5:1 en los dos temas. Tipografía: Space Grotesk.

Todas están en la página **Penca Multi-torneo** del diseño (en Perfil hay un switch de demo para ver la app como jugador o como admin).

| Pantalla | Quién | Qué hace |
| --- | --- | --- |
| Login | Todos | Google o usuario y contraseña |
| Inicio | Todos | Selector de torneo, fase actual, partidos en vivo, próximos a pronosticar, campeón/goleador, mis grupos del torneo |
| Partidos | Todos | Por torneo y fase; muchos partidos con carga rápida y un solo botón "Guardar N pronósticos"; resultado y acierto en los finalizados |
| Campeón y goleador | Todos | Elegir antes del inicio del torneo; después solo lectura |
| Grupos | Todos | Crear grupo, unirse con código o link, lista por torneo |
| Detalle de grupo | Miembros | Invitación, premio, puntaje del grupo, tabla |
| Ajustes de grupo | Admin de grupo | Premio, puntaje, miembros, regenerar código, borrar |
| Perfil | Todos | Notificaciones, cerrar sesión |
| Admin | Admin global | Resumen, torneos, usuarios |
| Admin de torneo | Admin global | Fuente y sync, partidos por fase, editar resultado, no pisar con la API, agregar partido |
| Nuevo torneo | Admin global | Nombre, temporada, tipo, fuente (API o manual), especiales |
| Usuarios y roles | Admin global | Dar o quitar admin global |

## Stack sugerido y notas para Claude Code

Confirmado: Next.js (App Router) + Supabase (Postgres, Auth con Google, Row Level Security, cron con `pg_cron` o Edge Functions), deploy en Vercel. Es gratis para empezar y resuelve auth, base y jobs sin servidor propio.

1. Validar la API key gratis contra los 3 torneos (ver riesgo en Datos de partidos). Crear el esquema y las políticas RLS; seed con Leo como admin global y los 3 torneos de la v1.
2. Auth: Google + usuario/contraseña; flujo de link de invitación.
3. Grupos: crear, unirse, ajustes, tabla.
4. Pronósticos: guardado en lote, validación de cierre en el servidor, especiales.
5. Admin: torneos, partidos, edición manual, usuarios.
6. Sync con API-Football + recálculo de tablas (función SQL o job), con tests del cálculo de puntos.
7. PWA (manifest + íconos) y notificaciones push como último paso.

Reglas para la implementación:

- La hora de cierre se valida siempre con la hora del servidor.
- La API key de fútbol vive solo en el servidor (variable de entorno), nunca en el cliente.
- Los escudos vienen de `logo` de la API; si falta, usar el escudo genérico con sigla del diseño.
- Tests mínimos: cálculo de puntos, cierre por kickoff, permisos por rol, override manual vs sync.

## Decisiones tomadas

- **Varios grupos, un pronóstico:** sí. El pronóstico es por usuario y partido y vale para todos sus grupos del torneo.
- **Pozo o premio:** solo un texto libre en el grupo (`prize_description`), lo escribe el admin del grupo. La app no maneja plata.
- **API:** plan gratis de API-Football para la v1 (100 requests/día); la sync se ajusta a ese límite.
- **Desempate del goleador:** goles; si empatan, asistencias; si siguen empatados, menos minutos por gol. Si persiste el empate, valen todos los empatados.
- **Stack:** Next.js + Supabase, confirmado.

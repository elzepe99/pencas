# Copias de seguridad de la base

Supabase gratis **no guarda copias** de la base. Si un día se borra algo por error, una actualización pisa resultados o se pierde el proyecto, sin una copia no hay forma de recuperarlo. Por eso:

- Hacé una copia **antes de que empiece la Libertadores** (3 de febrero de 2027).
- Durante los torneos, hacé una por semana o después de cada fecha.

## Hacer una copia

1. Abrí PowerShell en la carpeta del proyecto (la que tiene `package.json`).
2. Escribí esto y apretá Enter:

   ```powershell
   npm run db:backup
   ```

3. Tarda unos segundos. Al final dice **✔ Copia lista y probada** y en qué carpeta quedó.

Cada copia es una carpeta con la fecha y la hora, dentro de **Documentos\penca-copias**. Por ejemplo: `Documentos\penca-copias\2026-12-11_15-30`. Adentro hay un `LEEME.txt` que dice de cuándo es y qué tiene.

**Qué guarda:** todo lo de la penca (torneos, partidos, grupos, pronósticos, posiciones, avisos) y las cuentas: emails, contraseñas (cifradas) y los ingresos con Google. Con eso, después de restaurar cada uno entra con su misma cuenta.

**Qué no guarda:** la configuración de los paneles de Supabase, Vercel y Google. Esa está explicada en [`DEPLOY.md`](DEPLOY.md).

**Se prueba sola:** cada copia se restaura en una base de prueba en tu compu y se compara fila por fila con la original. La base de verdad no se toca. Si la prueba falla, dice **✘** y explica qué pasó: en ese caso no la des por buena.

> **Cuidado:** la copia tiene datos personales (emails y contraseñas cifradas). No la compartas, no la mandes por chat y no la subas a GitHub: el repo es público. Por eso se guarda fuera del proyecto. Para tener otra copia fuera de la compu, podés copiar la carpeta a un pendrive o a tu Google Drive.

Las copias viejas se pueden borrar. Dejá por lo menos las últimas tres.

### Si algo sale mal

- **"Supabase no te reconoce en esta compu"**: escribí `npx supabase login`. Se abre el navegador, entrás a Supabase y listo. Después repetí `npm run db:backup`.
- **Cualquier otro error**: pedile ayuda a Claude y pasale este archivo.

## Restaurar una copia

Restaurar vuelve **toda** la penca a como estaba en la copia. Se pierde todo lo que pasó después: pronósticos, resultados y cuentas nuevas. Si no estás seguro, pedile ayuda a Claude con este archivo abierto.

### En el mismo proyecto (lo más común)

1. En PowerShell, en la carpeta del proyecto, escribí:

   ```powershell
   npm run db:restore
   ```

   Te muestra las copias que tenés (la más nueva primero) y el comando para restaurar la más nueva.
2. Copiá ese comando, cambiá la carpeta si querés otra copia y apretá Enter. Queda así:

   ```powershell
   npm run db:restore -- "<carpeta de la copia>"
   ```

3. Antes de tocar nada, te muestra cuántas cosas hay hoy y cuántas hay en la copia, y qué cuentas se van a borrar.
4. Si está bien, escribí `RESTAURAR` y apretá Enter. Cualquier otra cosa cancela.
5. Primero guarda una copia de cómo está hoy (en una carpeta que termina en `_antes-de-restaurar`), por si te arrepentís. Después restaura.
6. Al final dice **✔ Listo**. Entrá a la app y fijate que esté todo bien.

**Si te arrepentís:** restaurá la copia `_antes-de-restaurar` de la misma manera.

**Qué pasa con las cuentas:**

- Las que están en la copia quedan como hoy, con su contraseña de hoy.
- Las que se crearon después de la copia **se borran**: esas personas se tienen que registrar de nuevo.
- Las que se borraron después de la copia vuelven.

**Si algo falla en el medio, no se cambia nada:** el paso que cambia la base se hace todo junto. Podés corregir el problema y volver a correr el comando.

### En un proyecto nuevo de Supabase (si se perdió el proyecto)

1. Creá el proyecto nuevo como dice [`DEPLOY.md`](DEPLOY.md), paso 1 (región East US, Ohio).
2. Enlazá esta carpeta con el proyecto nuevo y creá las tablas:

   ```powershell
   npx supabase link --project-ref <ref-del-proyecto-nuevo>
   ```

   ```powershell
   npx supabase db push
   ```

3. Restaurá la copia como en la sección anterior (`npm run db:restore -- "<carpeta>"`).
4. Rehacé lo que no está en la base, siguiendo `DEPLOY.md`:
   - En Supabase: las URL de Authentication, el ingreso con Google y el límite de intentos.
   - En Google Cloud: la nueva dirección de redirección (`https://<ref-nuevo>.supabase.co/auth/v1/callback`).
   - El cron de los avisos (paso 3 de `DEPLOY.md`, con el mismo `CRON_SECRET` que está en Vercel).
   - En Vercel: la URL y las claves del proyecto nuevo, y después **Redeploy**.
5. Todos vuelven a entrar: con Google, como siempre; con usuario y contraseña, con la misma contraseña de antes.

Desde que enlazás el proyecto nuevo, `npm run db:backup` copia ese proyecto.

### Probar una copia sin tocar nada

```powershell
npm run db:restore -- "<carpeta de la copia>" --prueba
```

La restaura en una base de prueba en tu compu y te dice si anda.

### Sin Node (último recurso)

Los archivos `restaurar-1-de-N.sql`, `restaurar-2-de-N.sql`, etc. de la carpeta de la copia se pueden pegar en el **SQL Editor** de Supabase, uno por uno y en orden. Las primeras partes solo cargan los datos en una tabla de paso. La última es la única que cambia la base, y lo hace en un solo paso. Así no se guarda antes una copia de cómo está hoy.

---

## Cómo funciona (para quien mantenga esto)

**Por qué no `supabase db dump`:** corre `pg_dump` adentro de Docker. En esta compu no hay Docker, y falla con `DockerRunError: docker: command not found (podman also not found)`. Se descartaron también:

- **`pg_dump` de PostgreSQL:** hay que bajar e instalar los programas de PostgreSQL (unos 300 MB) y guardar la contraseña de la base en la compu.
- **Node con la `service_role` key:** la API de Supabase no muestra el esquema `auth`, así que no hay forma de sacar las contraseñas cifradas. Sin eso, nadie podría entrar con usuario y contraseña después de restaurar. Además, esa clave no está en esta compu.

**Cómo lo hace:** con `supabase db query --remote --read-only` (la CLI que ya está en `node_modules`) y la sesión de `npx supabase login`. Usa el API de gestión de Supabase: no hace falta la contraseña de la base ni guardar claves nuevas. La consulta corre como `supabase_read_only_user`, y la CLI solo deja pasar `SELECT`, `WITH`, `VALUES`, `TABLE`, `SHOW` y `EXPLAIN`.

- **Una sola consulta** trae todas las tablas, así los datos son de un mismo instante.
- **Cada fila** viaja como el texto JSON que arma Postgres (`to_json(fila)::text`). No pasa por números de JavaScript, así que no se pierde precisión en `bigint` ni en `numeric`.
- **Qué entra:** todas las tablas de `public`, `auth.users` y `auth.identities`. También el historial de migraciones con su SQL (`supabase_migrations.schema_migrations`), la definición de `cron.job` y los **nombres** de los secretos de Vault (no sus valores), y cómo son las columnas de las dos tablas de `auth`, para armar la base de prueba.
- **Qué no entra:** sesiones y refresh tokens (después de restaurar se vuelve a iniciar sesión), `storage` (la app no lo usa y está vacío), los registros de `cron` y `net`, y los valores de Vault (`CRON_SECRET` está en Vercel).
- **Dónde va:** a `Documentos\penca-copias\<fecha>_<hora>`, nunca adentro del repo (el script se niega). Ahí van `copia.json`, `LEEME.txt` y `restaurar-*.sql`.

**Restauración:** la arma `buildRestoreParts` en `scripts/backup/lib.mjs`.

- **Partes 1 a N-1:** cargan los datos en `penca_restore.chunks`. Cada parte pesa menos de 1 MB, porque el API de gestión rechaza pedidos grandes: 3 MB pasa y 8 MB da `413`.
- **Parte N:** es un solo `DO` (una sola sentencia, así que es atómica):
  1. Chequea que estén todas las partes y todas las tablas.
  2. Vacía las tablas de `public` con `truncate`.
  3. Borra las cuentas que no están en la copia (con cascada).
  4. Pone `set local session_replication_role = replica`, para que no corran triggers ni chequeos de claves foráneas fila por fila, y carga todo. Las cuentas e identidades se cargan con `on conflict do nothing`.
  5. Vuelve a `origin` y chequea: las cantidades de cada tabla, que estén todas las cuentas de la copia y todas las claves foráneas.
  6. Borra `penca_restore`.

  Si algo falla, no queda nada aplicado.
- **Permisos:** en Supabase, `postgres` puede hacer `set session_replication_role` porque es miembro de `supabase_privileged_role`, y `supautils.privileged_role_allowed_configs` incluye esa opción. También tiene `INSERT` y `DELETE` sobre `auth.users`. Todo esto se miró en producción con consultas de solo lectura, el 11 de diciembre de 2026.

**Prueba de cada copia:** la hace `verifyBackup`.

1. Arma en PGlite el stub de Supabase, las tablas de `auth` con las mismas columnas que producción (incluidas las generadas, como `confirmed_at`) y el esquema de la app, con las migraciones guardadas en la copia.
2. Corre los `restaurar-*.sql` y compara como `jsonb`, fila por fila, contra la copia.
3. La desordena: borra filas, borra una cuenta de la copia y agrega una cuenta nueva.
4. Restaura de nuevo y vuelve a comparar.

**Prueba completa sin Supabase:**

```powershell
npm run db:backup -- --prueba
```

Con los datos de `supabase/seed.sql`:

1. Copia y prueba la copia.
2. Cambia la base: alguien se registra, se borran pronósticos, se pisa un resultado y se borra una cuenta.
3. Restaura por el mismo camino que `npm run db:restore`.
4. Hace una copia nueva y comprueba que da idéntica a la primera.

**Qué se probó el 11 de diciembre de 2026:**

- Las tablas de `auth` con las columnas reales de producción.
- Datos con comillas, `$$`, emojis y saltos de línea.
- 30.000 filas: salen 16 partes, todas de menos de 1 MB.
- Una fila borrada a propósito en una parte: la prueba falla.
- La última parte sola: no hace nada.
- Sin el modo réplica: la prueba falla.
- Una última parte que falla: la base queda igual.
- Una base sin el esquema: avisa y no hace nada.

**Lo que nunca se probó:** escribir en un Supabase de verdad, porque las pruebas no escriben en producción. El SQL corrió en PGlite (que es Postgres 19; producción es Postgres 17). Para probarlo de punta a punta: creá un proyecto de Supabase descartable, corré `npx supabase link` y `db push`, y restaurá una copia ahí.

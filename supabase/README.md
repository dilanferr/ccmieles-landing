# Scripts SQL de Supabase (`supabase/`)

Esta carpeta guarda los scripts que crean y ajustan la base de datos del sitio y
del panel (Supabase / PostgreSQL). **No hay migraciones automáticas**: cada
script se copia y se pega a mano en el **SQL Editor** de Supabase Studio (rol
`postgres`). Lo que hay hoy en producción es la suma de los scripts que se
corrieron, más tablas que se crearon a mano antes de que existieran estos
archivos.

> ⚠️ **Antes de correr un script en producción, busca su estado en la tabla de abajo.**
> Hay scripts antiguos que, si se vuelven a correr en la base actual, **reabren
> en silencio** el acceso a las fichas de miembros, la tesorería, los servicios
> y las peticiones de oración: el script termina sin error y nada avisa. Para
> "restaurar" o "reparar" la base, **nunca corras todos los scripts de nuevo**
> ni en orden alfabético.

## Reglas de oro

1. **Proyecto correcto.** El `<ref>` de la URL de Studio
   (`supabase.com/dashboard/project/<ref>`) debe ser el mismo de
   `NEXT_PUBLIC_SUPABASE_URL` en Vercel → Settings → Environment Variables
   (Production). Rol del editor: `postgres`.
2. **Copia el script COMPLETO** y pégalo en una pestaña nueva del SQL Editor.
   Nunca corras sólo una parte: varios scripts dependen de su orden interno (por
   ejemplo, `reparacion-2026-12.sql` cierra una función *antes* de agregar la
   columna que la habría abierto).
3. **Que no haya texto seleccionado.** Si hay algo seleccionado en el editor,
   Studio corre **sólo la selección**. Antes de presionar Run, haz clic en el
   editor sin seleccionar nada (o selecciona todo).
4. **Un error = no se aplicó nada.** El editor corre todo el texto como una sola
   transacción: si aparece un error en vez de los resultados, se revierte
   entero, incluso lo que iba antes del error. Corrige la causa y vuelve a
   correr el script completo (no "sólo lo que faltó"). Si el script trae
   diagnóstico, todas las filas deben salir ✅ (ℹ️ sólo informa); si una sale
   ❌, copia su texto completo.
5. **Lee el encabezado.** Dice qué hace, qué requiere y si se puede volver a
   correr. Si empieza con ⚠️ OBSOLETO o ⚠️ NO LO VUELVAS A CORRER, no lo corras
   en producción.
6. **Nada a mano si hay un script.** No agregues columnas, políticas ni
   funciones desde Table Editor cuando un script lo hace: el script las crea en
   el orden correcto, con sus permisos y sus pruebas. Ejemplo real: agregar a
   mano la columna `referrer` a `page_views` mientras seguía la función antigua
   de estadísticas habría dejado leer, sin sesión, las estadísticas de las
   peticiones de oración. Si algo falta en producción, vuelve a correr el script
   que lo crea.
7. **Scripts re-ejecutables** (para quien escribe uno nuevo):
   - `create table if not exists` no agrega columnas a una tabla que ya existe
     (así quedó `page_views` sin `referrer`): cada columna va además en su
     propio `add column if not exists`.
   - `drop policy if exists` antes de cada `create policy`; `drop constraint if
     exists` antes de `add constraint`; `create or replace function`;
     `on conflict do nothing` en los datos iniciales.
   - Si reemplazas una política, borra también la de **nombre antiguo**: las
     políticas permisivas se suman con OR, y una antigua que siga viva anula a
     la nueva.
   - Nunca `using (true)` en tablas internas: usa `public.mi_rol()`.
   - Si el script nuevo deja obsoleto a uno anterior, pon el aviso ⚠️ al inicio
     del anterior y actualiza este README (tabla de estado, orden de instalación
     y «Nunca en la base actual»).
8. **La base real no coincide del todo con estos archivos.** Varias tablas de
   producción se crearon a mano, con otros tipos de `id` y otras columnas. Antes
   de escribir un script, revisa las columnas reales (Table Editor o
   `information_schema.columns`).

## Por qué un script antiguo reabre el acceso

Postgres combina las políticas RLS permisivas con **OR**: basta una que diga
`using (true)` para que pase cualquier cuenta con sesión, aunque en la misma
tabla exista otra política estricta.

Los scripts antiguos crearon políticas `using (true)` con nombres propios (por
ejemplo `miembros_admin`). Después, `rbac-roles.sql` y
`security-hardening-rls.sql` crearon políticas por rol con **otros nombres**
(por ejemplo `miembros_rol`) y borraron las antiguas por su nombre. Si vuelves a
correr el script antiguo, éste borra y recrea **sólo sus propios nombres**:
`miembros_admin` vuelve a existir junto a `miembros_rol`, y gana la permisiva.

"Cualquier cuenta con sesión" es literal: de cualquier rol y aunque esté
desactivada, porque `using (true)` no consulta `mi_rol()` ni `activo`. Y
hasta el 26-dic-2026, con el registro abierto de Supabase Auth encendido,
cualquier persona podía crearse una cuenta.

## Estado de cada script

- **VIGENTE**: es la definición actual de lo que crea. Se puede volver a correr.
- **HISTÓRICO-SEGURO**: sólo agrega columnas con `add column if not exists`; si
  ya están, volver a correrlo no cambia nada.
- **OBSOLETO/PELIGROSO**: lo reemplazó otro script. **No se vuelve a correr en
  la base actual**; sólo sirve en una instalación desde cero, en el orden
  indicado más abajo.

| Script | Estado | Qué hace | ¿Volver a correrlo en producción? |
|---|---|---|---|
| `admin-tablas.sql` | **OBSOLETO/PELIGROSO** | RLS de `noticias`, `eventos` y `peticiones_oracion` con políticas `using (true)` (no crea tablas). | **No.** Tampoco hace falta desde cero. |
| `asistencia-cerrar-sesion.sql` | HISTÓRICO-SEGURO | Columna `eventos_cultos.cerrada_at` (cerrar una sesión de asistencia). | Sí. |
| `asistencia-checkin.sql` | VIGENTE | Tablas `eventos_cultos` y `asistencias` + RLS por rol + auditoría. | Sí. |
| `audit-triggers.sql` | VIGENTE | Bitácora inalterable: amplía `audit_log`, borra la política `audit_insert` y crea `fn_audit_log_trigger()` con sus triggers (tesorería, fichas, perfiles, turnos). | Sí. |
| `auditoria-soft-delete.sql` | **OBSOLETO/PELIGROSO** | Crea `audit_log`, la columna `eliminado_at` (Papelera) en fichas y tesorería, y la 2.ª versión de `directorio_miembros()`. | **No.** |
| `cerrar-politicas-abiertas.sql` | VIGENTE | `site_settings` (configuración del sitio): lectura pública y escritura sólo para admin y pastor (crea la tabla si falta). En `peticiones_oracion` deja sólo las tres políticas oficiales (enviar; leer y marcar, sólo admin, pastor e intercesión). En `eventos`, `noticias` y `clasificados`, sólo la lectura pública y la escritura para admin y pastor. En `perfiles`, sólo las dos de `rbac-roles.sql` (nadie edita su propio perfil). Borra toda otra política de esas tablas, como las creadas a mano (salvo las de los roles internos de Supabase). Trae diagnóstico, que además prueba que nadie pueda darse un rol y busca políticas abiertas a cualquier cuenta con sesión, tablas sin RLS y vistas o funciones que saltan la RLS. | Sí. Su versión actual se corrió el 25-dic-2026 (ver «Pendientes»). |
| `clasificados.sql` | **OBSOLETO/PELIGROSO** | Crea `clasificados` con políticas `using (true)`. | **No.** |
| `consolidacion-riesgo-rpc.sql` | VIGENTE | `fn_consolidacion_riesgo()`: contador de casos en riesgo del menú lateral. | Sí. |
| `consolidacion-servidores-rpc.sql` | VIGENTE | `fn_servidores()`: usuarios activos para elegir responsable. | Sí. |
| `consolidacion.sql` | VIGENTE | Tablas `consolidacion` y `consolidacion_notas` + RLS por rol + auditoría. | Sí. |
| `eventos-mapa-url.sql` | HISTÓRICO-SEGURO | Columna `eventos.mapa_url` (botón «Cómo llegar»). | Sí. |
| `inventario-bienes.sql` | VIGENTE | Rol `logistica` (lista final de roles), tablas de inventario + RLS + auditoría y versión actual de `directorio_miembros()`. | Sí. |
| `miembros-fecha-bautismo.sql` | HISTÓRICO-SEGURO | Columna `miembros_iglesia.fecha_bautismo`. | Sí. |
| `miembros-fecha-ingreso.sql` | HISTÓRICO-SEGURO | Columna `miembros_iglesia.fecha_ingreso`. | Sí. |
| `miembros-iglesia.sql` | **OBSOLETO/PELIGROSO** | Crea `miembros_iglesia` (fichas) con una política `using (true)`. | **No.** |
| `peticiones-contacto.sql` | VIGENTE | Contacto opcional en las peticiones de oración. | Sí. Se corrió el 24-dic-2026 y otra vez el 25-dic-2026 (ver «Pendientes»). |
| `rbac-rol-intercesion.sql` | **OBSOLETO/PELIGROSO** | Agregaba el rol `intercesion` a la lista de roles. | **No.** Tampoco hace falta desde cero. |
| `rbac-roles.sql` | VIGENTE | `perfiles`, `mi_rol()`, perfil inactivo para cada cuenta nueva, RLS de `perfiles` y RLS por rol de fichas y tesorería. | Sí. Deja el correo de ejemplo tal cual si no vas a cambiar al administrador. |
| `reparacion-2026-12.sql` | VIGENTE | Analítica de visitas, estadísticas de Impacto, «Quiero visitar», servicios sólo para el panel, borrado de analítica antigua, cuentas nuevas inactivas; trae diagnóstico. | Sí. Su versión actual se corrió el 24-dic-2026. |
| `retencion-peticiones-visitas.sql` | VIGENTE | Borrado automático con pg_cron: las peticiones de oración a los 2 años de recibidas (tarea `retencion-peticiones`, 04:21 UTC) y las solicitudes «Quiero visitar» a los 12 meses (`retencion-visitas`, 04:23 UTC). Lo borrado no se recupera. Trae diagnóstico: prueba el borrado y lo deshace, dice cuántas filas borrará la próxima pasada y avisa si una llave foránea, un trigger o la bitácora lo frenan o guardan copias. | Sí. Se corrió el 26-dic-2026 (ver «Pendientes»); volver a correrlo sólo revisa (fila 7: la última pasada). |
| `security-hardening-rls.sql` | VIGENTE | RLS por rol de `noticias`, `eventos`, `clasificados`, `servicios_semanales` y `peticiones_oracion`. | Sí. |
| `servicios-pauta-roles.sql` | HISTÓRICO-SEGURO | Columnas de la pauta semanal (coordinador, predicador, etc.) en `servicios_semanales`. | Sí. |
| `servicios-semanales.sql` | **OBSOLETO/PELIGROSO** | Crea `servicios_semanales` con una política `using (true)` y agrega 8 filas de ejemplo. | **No.** |
| `transacciones-financieras.sql` | **OBSOLETO/PELIGROSO** | Crea `transacciones_financieras` (tesorería) con una política `using (true)`. | **No.** |
| `turnos-servidores.sql` | **OBSOLETO/PELIGROSO** (por su función) | Tablas `equipos` y `turnos_servidores` con RLS por rol (vigentes) y la 1.ª versión de `directorio_miembros()`. | **No.** |

## Nunca en la base actual

Qué pasa si se vuelve a correr cada uno, y cómo cerrarlo si ya ocurrió:

| Script | Qué reabre o rompe | Si ya se corrió por error |
|---|---|---|
| `miembros-iglesia.sql` | Recrea `miembros_admin`: cualquier cuenta con sesión lee, crea, edita y borra **todas las fichas** (RUT, teléfono, correo, dirección, salud, tipo de sangre, contactos de emergencia, firma). | Volver a correr `rbac-roles.sql` (`security-hardening-rls.sql` no toca esta tabla). |
| `transacciones-financieras.sql` | Recrea `trx_fin_admin`: cualquier cuenta con sesión lee, crea, edita y borra **toda la tesorería**. | Volver a correr `rbac-roles.sql`. |
| `admin-tablas.sql` | Recrea `peticiones_admin_lectura` y `peticiones_admin_gestion`: cualquier cuenta con sesión lee y actualiza **todas las peticiones de oración** (con su teléfono y correo, si ya se corrió `peticiones-contacto.sql`). Recrea `noticias_admin` y `eventos_admin`: cualquier cuenta con sesión crea, edita y borra avisos, testimonios y actividades del sitio público. | Volver a correr `security-hardening-rls.sql`. |
| `servicios-semanales.sql` | Recrea `servicios_admin`: cualquier cuenta con sesión lee, crea, edita y borra los servicios con sus encargados (hoy sólo los ven usuarios activos del panel y sólo los editan admin, pastor, líder y secretaría). Además **duplica** las 8 filas de ejemplo. | Volver a correr `security-hardening-rls.sql` (`reparacion-2026-12.sql` **no** borra `servicios_admin`) y borrar a mano las filas repetidas. |
| `clasificados.sql` | Recrea `clasificados_admin`: cualquier cuenta con sesión crea, edita y borra clasificados (se publican en /comunidad). | Volver a correr `security-hardening-rls.sql`. |
| `auditoria-soft-delete.sql` | Recrea la política `audit_insert`: cualquier cuenta con sesión puede escribir filas falsas en la bitácora (a su nombre, con cualquier fecha y contenido). Además deja `directorio_miembros()` sin el rol logística. | Volver a correr `audit-triggers.sql` y después `inventario-bienes.sql`. |
| `turnos-servidores.sql` | Vuelve a la 1.ª versión de `directorio_miembros()`: las fichas de la Papelera reaparecen en los listados de miembros (Turnos, Asistencia, Inventario) y el rol logística se queda sin listado. | Volver a correr `inventario-bienes.sql`. |
| `rbac-rol-intercesion.sql` | Deja la lista de roles sin `logistica` (ese rol ya no se puede asignar); si alguien ya lo tiene, falla sin aplicar nada. | Volver a correr `inventario-bienes.sql`. |

Tampoco corras copias viejas de los scripts eliminados
`impacto-setup-completo.sql`, `impacto-utm-sesion.sql`, `impacto-afinado.sql`,
`optimizar-impacto-rpc.sql` y `visitas-setup.sql`: los reemplazó
`reparacion-2026-12.sql`, y volver a correrlos reabre los problemas que ése
corrige. Si se corrió alguno, vuelve a correr `reparacion-2026-12.sql` y revisa
su diagnóstico.

### Cómo revisar que no quedó nada abierto

Esta consulta sólo lee (no cambia nada):

```sql
select tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public'
  and (qual = 'true' or with_check = 'true')
order by tablename, policyname;
```

La fila 16 del diagnóstico de `reparacion-2026-12.sql` («Permisos abiertos que
no deberían existir») hace estas dos revisiones por ti y sale ⚠️ si encuentra
algo. Sólo ve las condiciones que son literalmente `true`. Una que deja pasar a
cualquier cuenta con sesión sin mirar el rol, como `auth.role() =
'authenticated'` o `auth.uid() is not null`, deja pasar a cualquier cuenta,
aun desactivada (y, si se volviera a encender el registro abierto, a cualquier
persona), y ningún script de esta carpeta la usa: la busca la fila 9
de `cerrar-politicas-abiertas.sql`; su fila 10 busca tablas sin RLS, y la 16,
vistas y funciones que la saltan.

Con lo que crean estos scripts, sólo deberían aparecer `noticias_select_publico`,
`eventos_select_publico`, `clasificados_select_publico` y
`site_settings_select_publico` (lectura pública del sitio).
`peticiones_insert_publico` (envío del formulario de oración) aparece
sólo mientras siga su versión anterior; `peticiones-contacto.sql`,
`security-hardening-rls.sql` y `cerrar-politicas-abiertas.sql` la dejan como
`with check (leido is false)` (nadie puede enviar una petición ya marcada como
atendida, ni con `leido` vacío, que no contaría entre las pendientes). Si
aparece `miembros_admin`, `trx_fin_admin`, `servicios_admin`,
`noticias_admin`, `eventos_admin`, `clasificados_admin`,
`peticiones_admin_lectura`, `peticiones_admin_gestion` o alguna
`*_lectura_publica`, se volvió a correr un script obsoleto: ciérralo con la
tabla de arriba. Si aparece otra que no está en esta lista, averigua de dónde
viene antes de tocarla.

Políticas creadas a mano (Studio o SQL sueltos, no están en esta carpeta). El
24-dic-2026 la fila 16 encontró cinco en producción y la fila 10 de
`peticiones-contacto.sql` delató una más; el 25-dic, la fila 9 de
`cerrar-politicas-abiertas.sql` encontró tres más en eventos y noticias. Las
cerró `cerrar-politicas-abiertas.sql` (24 y 25-dic-2026):

| Política | Qué abría |
|---|---|
| `site_settings.ss_write` | Escribir la configuración del sitio (nombre, contacto, redes y SEO) sin mirar el rol. |
| `site_settings.ss_select` | Lectura pública de la configuración: se reemplaza por `site_settings_select_publico`, que hace lo mismo. |
| `peticiones_oracion` «Permitir a cualquiera enviar peticiones de oración» | Enviar una petición ya marcada como leída (anulaba `peticiones_insert_publico`). |
| `peticiones_oracion` «SOLO el administrador puede ver las peticiones» (`using (auth.role() = 'authenticated')`: pese al nombre, sólo pide tener sesión) | Leer todas las peticiones de oración, con su contacto, con cualquier cuenta, incluso una recién creada con el registro abierto. |
| `eventos` «Permitir lectura pública de eventos» y `noticias` «Permitir lectura pública de noticias» | Nada nuevo: copias de la lectura pública oficial. |
| `eventos` «Permitir inserción de eventos al admin» | Publicar eventos en el sitio con cualquier cuenta con sesión: pese al nombre, su condición es `auth.role() = 'authenticated'`. |
| `noticias` «Permitir inserción solo a usuarios autenticados» y «Permitir actualización solo a usuarios autenticados» | Publicar avisos y testimonios en el sitio, y cambiar los que hay, con cualquier cuenta con sesión. |

Si vuelven a aparecer (o salen otras en `site_settings`, `peticiones_oracion`,
`eventos`, `noticias`, `clasificados` o `perfiles`), vuelve a correr
`cerrar-politicas-abiertas.sql`: deja en esas tablas sólo las políticas
oficiales, y su fila 11 dice qué borró.

Y en la bitácora sólo debe existir la política `audit_read`:

```sql
select policyname from pg_policies
where schemaname = 'public' and tablename = 'audit_log';
```

## Formularios públicos: qué columnas se pueden enviar

`/api/peticion`, `/api/visita` y `/api/signal` (la analítica) guardan con la
llave pública (rol `anon`), y con esa misma llave cualquiera puede insertar
directo, sin pasar por la ruta. Supabase da a `anon` permiso de INSERT sobre
**todas** las columnas: así se podía elegir el `id` (y ocupar los próximos
hacía fallar los envíos reales, o que las visitas reales no se guardaran) o
la fecha. Por eso cada tabla sólo deja enviar las columnas que manda su ruta,
y una política revisa los valores:

| Tabla | Script | Columnas que se pueden enviar | La política exige |
|---|---|---|---|
| `peticiones_oracion` | `peticiones-contacto.sql` (paso 3) | `nombre`, `apellido`, `motivo`, `descripcion`, `leido`, `acepta_contacto`, `telefono`, `correo` (anon y authenticated) | `leido is false` |
| `visitas_contacto` | `reparacion-2026-12.sql` (paso 4) | `nombre`, `telefono`, `cuando`, `mensaje`, `atendido` (sólo anon) | `atendido = false`, la fecha actual y un `cuando` vacío o de la lista `CUANDO_VALIDOS` |
| `page_views` | `reparacion-2026-12.sql` (paso 3) | `path`, `session_id`, `referrer`, `device`, `country`, `city`, `duration_ms`, `utm_source`, `utm_medium`, `utm_campaign` (anon y authenticated) | la fecha actual |
| `page_events` | `reparacion-2026-12.sql` (paso 3) | `path`, `session_id`, `referrer`, `device`, `country`, `city`, `name`, `meta` (anon y authenticated) | la fecha actual |

- **Si la ruta empieza a enviar una columna nueva**, agrégala al
  `grant insert (…)` de su script y a la lista de columnas permitidas de su
  fila del diagnóstico: en `reparacion-2026-12.sql`, las dos listas de la
  fila 19 para la analítica (además del `add column if not exists` del paso 2
  y de la lista de la fila 1) y la de la fila 17 para «Quiero visitar»; en
  `peticiones-contacto.sql`, la de la fila 16. Después vuelve a correrlo. Sin
  el grant, cada envío falla con 42501 (`permission denied`); sin la lista,
  esa fila sale ❌ aunque todo funcione. En la analítica, el 42501 pasa **en
  silencio**: `/api/signal` igual responde 204 y el error sólo queda en los
  logs de Vercel. Los tests `signal-columnas`, `visita-route` y
  `peticion-route` (en `tests/unit/`) comparan cada `grant insert (…)` con
  lo que envía su ruta y con la lista de su fila del diagnóstico.
- **Si cambia `CUANDO_VALIDOS`** en `app/api/visita/route.ts`, cambia también
  la lista de la política `visitas_insert_publico` en `reparacion-2026-12.sql`
  y vuelve a correrlo (`visita-route.test.ts` lo revisa).

**Limitación conocida: la analítica.** Aunque ya no se puede elegir el `id`
ni la fecha, con la llave pública `anon` todavía puede insertar visitas y
eventos falsos directo en `page_views` y `page_events` (sin pasar por
`/api/signal` ni por su límite de envíos), siempre con la fecha actual y
dentro del largo máximo de cada campo. Las visitas y los eventos sirven para
ver tendencias, pero no son un dato confiable frente a alguien que quiera
inflarlos.

## Instalación desde cero (proyecto vacío)

Sólo para un proyecto de Supabase **nuevo y vacío**; nunca sobre la base de
producción.

Antes de los scripts:

1. Crea la cuenta del administrador en Authentication → Users → Add user.
2. Crea a mano las tablas que **ningún script crea**: `noticias`, `eventos`,
   `peticiones_oracion`, `page_views` y `page_events`. En producción se crearon
   antes de estos scripts y su estructura no está en el repositorio: cópiala
   desde producción (sólo la estructura, sin datos). `reparacion-2026-12.sql`
   agrega a `page_views` y `page_events` las columnas de analítica que falten.
3. (Opcional) Activa pg_cron (Integrations → Cron) para el borrado automático de
   la analítica con más de 12 meses; si no está, `reparacion-2026-12.sql` lo
   avisa con ⚠️.

Después, en este orden y cada uno completo. Corre los pasos 1 a 6 seguidos: los
cuatro primeros dejan políticas `using (true)` que recién cierran los pasos 5 y 6.

| # | Script | Nota |
|---|---|---|
| 1 | `clasificados.sql` | Crea la tabla; sus permisos los reemplaza el paso 6. |
| 2 | `servicios-semanales.sql` | Crea la tabla y 8 filas de ejemplo; sus permisos los reemplaza el paso 6. |
| 3 | `miembros-iglesia.sql` | Crea la tabla; sus permisos los reemplaza el paso 5. |
| 4 | `transacciones-financieras.sql` | Crea la tabla; sus permisos los reemplaza el paso 5. |
| 5 | `rbac-roles.sql` | En el editor, cambia el correo de ejemplo por el del administrador antes de correrlo. |
| 6 | `security-hardening-rls.sql` | |
| 7 | `eventos-mapa-url.sql` | |
| 8 | `servicios-pauta-roles.sql` | |
| 9 | `miembros-fecha-ingreso.sql` | |
| 10 | `miembros-fecha-bautismo.sql` | |
| 11 | `turnos-servidores.sql` | Antes de 12 y 14: trae la 1.ª versión de `directorio_miembros()`. |
| 12 | `auditoria-soft-delete.sql` | Antes de 13 y 14. |
| 13 | `audit-triggers.sql` | Borra la política `audit_insert` que creó el paso 12. |
| 14 | `inventario-bienes.sql` | Deja la lista final de roles y la versión final de `directorio_miembros()`. |
| 15 | `asistencia-checkin.sql` | |
| 16 | `asistencia-cerrar-sesion.sql` | |
| 17 | `consolidacion.sql` | |
| 18 | `consolidacion-servidores-rpc.sql` | |
| 19 | `consolidacion-riesgo-rpc.sql` | |
| 20 | `reparacion-2026-12.sql` | Revisa su diagnóstico. |
| 21 | `peticiones-contacto.sql` | Revisa su diagnóstico. |
| 22 | `cerrar-politicas-abiertas.sql` | Crea `site_settings` (configuración del sitio) con sus permisos y deja sólo las políticas oficiales de `peticiones_oracion`, `eventos`, `noticias`, `clasificados` y `perfiles`. Revisa su diagnóstico. |
| 23 | `retencion-peticiones-visitas.sql` | Programa el borrado automático de las peticiones (2 años) y de las solicitudes de visita (12 meses). Revisa su diagnóstico. |

No se corren: `admin-tablas.sql` (todo lo que hacía lo hace el paso 6) ni
`rbac-rol-intercesion.sql` (el paso 14 ya incluye `intercesion`). Al terminar,
corre las consultas de «Cómo revisar que no quedó nada abierto».

## Pendientes (diciembre 2026)

- **Hecho el 26-dic-2026: apagar el registro abierto de Supabase Auth**
  (Authentication → Sign In / Providers → «Allow new users to sign up»; «Allow
  anonymous sign-ins» también está apagado). `GET /auth/v1/settings` responde
  `disable_signup: true` y `anonymous_users: false`. El sitio no tiene página
  de registro: las cuentas nuevas se crean en Authentication → Users → Add
  user. No volver a encenderlo: cualquiera podría crearse una cuenta, y toda
  política que sólo pida tener sesión quedaría abierta para esa persona (el
  25-dic la fila 9 de `cerrar-politicas-abiertas.sql` ya no encontró ninguna).
- **Hecho el 26-dic-2026: correr `retencion-peticiones-visitas.sql`.** El
  25-dic la iglesia decidió borrar solas las peticiones de oración a los 2
  años y las solicitudes «Quiero visitar» a los 12 meses. Resultado: la 1, la
  2, la 3, la 5 y la 6 en ✅ (pg_cron 1.6.4; ninguna llave foránea ni trigger
  lo frena); la 4 en ℹ️: nada que borrar todavía (la petición más antigua es
  del 19-07-2026 y no había solicitudes de visita), y la 7 en ℹ️ (aún no
  corría). El RAT (AT-02 y AT-09) y la Política de Privacidad (§5) ya lo
  dicen. Se volvió a correr el 28-dic: todas las filas en ✅, también la 7
  (las dos tareas corrieron solas ese día a las 01:21 y 01:23 de Chile y no
  borraron nada, como se esperaba).
- **Hecho el 25-dic-2026: correr la versión actual de
  `cerrar-politicas-abiertas.sql`.** Ese mismo día, su fila 9 había encontrado
  tres políticas creadas a mano que dejaban publicar eventos y avisos, y
  cambiar los avisos, a cualquier cuenta con sesión (ver «Políticas creadas a
  mano»). La versión actual deja en `eventos`, `noticias` y `clasificados`
  sólo sus dos políticas oficiales, y en `perfiles` sólo las dos de
  `rbac-roles.sql`. Resultado: de la 1 a la 10 y de la 12 a la 16 en ✅ (nadie
  puede darse un rol ni activarse solo, y ninguna vista ni función salta la
  RLS), y la 11 borró esas tres. `noticias` y `clasificados` estaban vacías:
  crear se probó en las tres tablas, pero cambiar y borrar sólo en `eventos`.
  Queda revisar en el panel que un cambio a un evento se guarda (el
  «DESPUÉS» de su encabezado: el panel dice «guardado» aunque la base
  rechace el cambio).
- **Hecho el 25-dic-2026: volver a correr `cerrar-politicas-abiertas.sql`.**
  La primera versión se corrió el 24-dic (6 filas en ✅) y cerró las cinco
  políticas de la fila 16 (ver la tabla de «Cómo revisar que no quedó nada
  abierto»), entre ellas `ss_write`, que dejaba cambiar la configuración del
  sitio sin mirar el rol. Después, la fila 10 de `peticiones-contacto.sql`
  salió ❌: otra política creada a mano dejaba leer todas las peticiones de
  oración, con su contacto, a cualquier cuenta con sesión. La versión actual,
  que deja en `peticiones_oracion` sólo las tres políticas oficiales, se corrió
  el 25-dic: filas 1 a 8 y 10 en ✅, y la 11 confirmó lo que borró
  («SOLO el administrador puede ver las peticiones», `auth.role() =
  'authenticated'`).
- **Hecho el 24-dic-2026: correr `peticiones-contacto.sql`.** Agrega a las
  peticiones de oración un contacto opcional (WhatsApp y/o correo, sólo con
  consentimiento) con sus reglas en la propia tabla (paso a paso en
  `docs/modules/PETICIONES.md` §6). Filas 1 a 9 y 11 a 14 y 16 en ✅ (la 8 y la
  11 sin un perfil de intercesión activo para probar) y la 15 en ℹ️; la 10 salió
  ❌ por la política de lectura que cierra `cerrar-politicas-abiertas.sql`. El
  25-dic, después de correr ésa, se volvió a correr: todas en ✅ (también la
  10) y la 15 en ℹ️.
- **Hecho el 24-dic-2026: volver a correr `reparacion-2026-12.sql`.** Filas 1
  a 14 y 17 a 19 en ✅ y la 15 en ℹ️; la 16 salió ⚠️ por las cinco políticas
  que cierra `cerrar-politicas-abiertas.sql`.

Córrelos de a uno y revisa que el diagnóstico de cada uno salga bien antes de
pasar al siguiente.

### Endurecimiento opcional (sin script todavía)

- **Borrar sólo como admin.** Hoy las políticas de fichas de miembros,
  consolidación, asistencia, tesorería y otras tablas del panel son `for all`:
  cada rol con acceso a una tabla también puede **borrar** sus filas
  directamente con la API (DELETE), aunque en la Papelera del panel sólo el
  admin pueda eliminar definitivamente (`papelera-actions.ts`). Esa regla la
  aplica la app, no la base. Para
  cerrarla, cada tabla necesitaría políticas separadas: `for select`,
  `for insert` y `for update` para los roles que la usan, y `for delete` sólo
  para `admin`. Hay que escribirlo tabla por tabla, revisando las columnas y
  políticas reales de producción (regla 8).

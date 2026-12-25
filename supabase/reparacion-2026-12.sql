-- ===================================================================
--  Centro Cristiano Mieles · REPARACIÓN de diciembre 2026
--  Analítica de visitas + formulario "Quiero visitar" + cuentas nuevas
--
--  Qué pasaba:
--   · page_views nunca tuvo la columna `referrer` en producción, y
--     /api/signal la envía en cada visita: todas las inserciones fallaban y
--     no se registraba ninguna visita (Dashboard, Analíticas e Impacto en 0).
--   · fn_get_impacto_stats fallaba por esa misma columna. Además dejaba pasar
--     a visitantes SIN sesión: para ellos mi_rol() es NULL, y
--     `NULL not in (...)` no activa el bloqueo.
--   · La tabla visitas_contacto no existe: el formulario "Quiero visitar"
--     (/visita) responde con error desde que se publicó (9 de diciembre).
--   · servicios_semanales (con el nombre de cada encargado) se podía leer
--     sin sesión.
--   · Registro abierto: cualquiera puede crearse una cuenta en Supabase Auth,
--     y su perfil nacía ACTIVO como 'lider': veía la analítica y los
--     servicios del panel, y podía editar los servicios.
--   · visitas_contacto, page_views y page_events no limitaban el largo de
--     cada campo: sólo lo hacen /api/visita y /api/signal, y con la llave
--     pública se puede insertar sin pasar por ahí.
--
--  Qué hace (idempotente: se puede volver a correr):
--   1) Cierra y reemplaza fn_get_impacto_stats. Va PRIMERO a propósito.
--   2) Agrega a page_views / page_events las columnas que faltan.
--   3) Permisos de analítica: cualquiera registra visitas (sólo con la fecha
--      actual); leerlas requiere una sesión activa del panel. Un envío
--      directo sólo llena las columnas que envía /api/signal (no elige el
--      id ni la fecha).
--   4) Crea visitas_contacto; sólo admin/pastor la leen y gestionan. Un
--      envío directo sólo llena las columnas del formulario (no elige el id
--      ni la fecha) y sólo con un «cuándo» de los que ofrece el formulario.
--   5) servicios_semanales: lectura sólo para usuarios del panel.
--   6) Borra automáticamente la analítica con más de 12 meses (pg_cron),
--      como promete el Registro de Actividades de Tratamiento (AT-01).
--   7) Cada cuenta nueva nace INACTIVA (sin acceso) hasta que un admin la
--      active en el panel. Antes de cambiar la función que crea esos
--      perfiles, revisa que la tabla perfiles calce con ella: si no, DETIENE
--      el script sin aplicar nada (ver ⚠️ abajo).
--   8) visitas_contacto: el mismo largo máximo por campo que /api/visita.
--   9) page_views / page_events: el mismo largo máximo por campo que
--      /api/signal.
--  10) Recarga el caché de la API.
--  11) Corre un diagnóstico (✅ / ❌ / ⚠️; ℹ️ sólo informa). Las pruebas
--      de inserción se revierten: no dejan datos.
--
--  Novedades al volver a correrlo (13-dic): los pasos 7, 8 y 9, lo nuevo
--  de los pasos 3 y 4 (columnas que se pueden enviar a la analítica y a
--  "Quiero visitar", y «cuándo» válido) y las pruebas 12 a 19; la 5 ahora
--  revisa que la fecha no se pueda enviar. Además, las pruebas "sin sesión"
--  ahora confirman que de verdad actuaron como visitante (anon): antes, si
--  el cambio de rol fallaba, ese error podía pasar por ✅. Lo que ya estaba
--  aplicado queda igual.
--  Resultado esperado: las filas 1 a 11 como la primera vez, de la 12 a la
--  14 en ✅, la 15 en ℹ️ (sólo informa) y de la 16 a la 19 en ✅. La 16 sólo
--  revisa (no cambia nada): si sale ⚠️, lista políticas abiertas a
--  cualquiera que dejó un script antiguo vuelto a correr o que se crearon a
--  mano; ciérralas como dice supabase/README.md («Nunca en la base actual»).
--  (24-dic: en producción salieron cinco creadas a mano; las cierra
--  cerrar-politicas-abiertas.sql.)
--
--  ⚠️ Si en vez de la tabla aparece un error que empieza con «REPARACIÓN
--     DETENIDA», no se aplicó nada (tampoco lo de la analítica): la tabla
--     perfiles de producción no calza con la función de cuentas nuevas, y
--     con ella nadie podría crearse una cuenta. Copia el mensaje completo.
--
--  ⚠️ No agregues la columna `referrer` a mano (Table Editor) ni ejecutes
--     sólo una parte: con la función antigua, apenas exista esa columna,
--     cualquier persona sin sesión podría leer las estadísticas de las
--     peticiones de oración.
--
--  ⚠️ Desde ahora un admin debe ACTIVAR cada cuenta nueva en el panel
--     (Usuarios). Y apaga el registro abierto: Supabase → Authentication →
--     Sign In / Providers → «Allow new users to sign up». Las cuentas del
--     equipo se siguen creando en Authentication → Users → Add user.
--
--  ANTES: el <ref> de la URL de Studio (supabase.com/dashboard/project/<ref>)
--         debe ser el mismo de NEXT_PUBLIC_SUPABASE_URL en Vercel → Settings →
--         Environment Variables (Production). Rol del editor: postgres.
--  Copia y pega TODO en el SQL Editor y presiona Run. Si aparece un error en
--  vez de la tabla de resultados, NO se aplicó nada. Si alguna fila muestra
--  ❌, copia su texto completo.
--  DESPUÉS: docs/analytics/TRACKING-AND-UTMS.md → "Puesta en marcha". En la
--           fila 15, si ves una cuenta activa que nadie creó, desactívala en
--           el panel (Usuarios). Si la 16 sale ⚠️, cierra lo que lista.
--
--  Reemplaza a impacto-setup-completo.sql, impacto-utm-sesion.sql,
--  impacto-afinado.sql, optimizar-impacto-rpc.sql y visitas-setup.sql
--  (eliminados: volver a correrlos reabría los problemas de arriba).
-- ===================================================================


-- ============ 1) ESTADÍSTICAS DE IMPACTO: SE CIERRAN PRIMERO ============
create or replace function public.fn_get_impacto_stats(dias int)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_desde      timestamptz := now() - make_interval(days => dias);
  v_desde_prev timestamptz := now() - make_interval(days => dias * 2);
  v_result     jsonb;
begin
  -- Sólo admin/pastor (los agregados incluyen motivos de peticiones).
  -- coalesce: sin sesión mi_rol() es NULL, y `NULL not in (...)` también es
  -- NULL, que el IF trata como falso: la versión anterior NO bloqueaba.
  if coalesce(public.mi_rol(), '') not in ('admin', 'pastor') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  with
  pv as (
    select path, session_id, referrer, city, device, country, utm_source, creado_at
    from public.page_views
    where creado_at >= v_desde
  ),
  pe as (
    select name, meta
    from public.page_events
    where creado_at >= v_desde
  ),
  paginas as (
    select coalesce(
      jsonb_agg(jsonb_build_object('path', path, 'n', n) order by n desc),
      '[]'::jsonb) arr
    from (select path, count(*) n from pv group by path) t
  ),
  -- Origen por SESIÓN: su primera vista, la única que trae referrer/UTM.
  entradas as (
    select distinct on (session_id)
      utm_source,
      nullif(lower(btrim(utm_source)), '') as utm,
      nullif(regexp_replace(
        lower(substring(referrer from '^[a-zA-Z][a-zA-Z0-9+.-]*://([^/:?#]+)')),
        '^www\.', ''), '') as host
    from pv
    where session_id is not null
    order by session_id, creado_at asc
  ),
  -- UTM primero; si no hay, el DOMINIO de procedencia (buscar "t.co" o
  -- "x.com" dentro del texto confundía reddit.com o netflix.com con X).
  -- MISMA lógica que fuenteDe() en
  -- app/(admin)/admin/_components/fuente-trafico.ts (Dashboard).
  fuentes as (
    select coalesce(
      jsonb_agg(jsonb_build_object('fuente', fuente, 'n', n) order by n desc),
      '[]'::jsonb) arr
    from (
      select fuente, count(*) n
      from (
        select case
          when utm in ('whatsapp', 'wa') then 'WhatsApp'
          when utm in ('facebook', 'fb') then 'Facebook'
          when utm in ('instagram', 'ig') then 'Instagram'
          when utm in ('youtube', 'yt') then 'YouTube'
          when utm = 'tiktok' then 'TikTok'
          when utm is not null then initcap(btrim(utm_source))
          when host is null then 'Directo'
          when host ~ '(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$|^com\.whatsapp' then 'WhatsApp'
          when host ~ '(^|\.)(facebook\.com|fb\.com|fb\.me)$|^com\.facebook\.' then 'Facebook'
          when host ~ '(^|\.)instagram\.com$|^com\.instagram\.' then 'Instagram'
          when host ~ '(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube$' then 'YouTube'
          when host ~ '(^|\.)tiktok\.com$|^com\.(zhiliaoapp\.musically|ss\.android\.ugc\.trill)$' then 'TikTok'
          when host ~ '(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$|^com\.google\.android\.googlequicksearchbox$' then 'Google'
          when host ~ '(^|\.)bing\.com$' then 'Bing'
          when host ~ '(^|\.)(t\.co|twitter\.com|x\.com)$' then 'X'
          else host
        end as fuente
        from entradas
      ) e
      group by fuente
    ) t
  ),
  ciudades as (
    select coalesce(
      jsonb_agg(jsonb_build_object('ciudad', city, 'n', n) order by n desc),
      '[]'::jsonb) arr
    from (
      select city, count(*) n from pv
      where city is not null and city <> '' group by city
    ) t
  ),
  dispositivos as (
    select coalesce(
      jsonb_agg(jsonb_build_object('device', device, 'n', n) order by n desc),
      '[]'::jsonb) arr
    from (
      select coalesce(nullif(device, ''), 'otro') device, count(*) n
      from pv group by 1
    ) t
  ),
  serie as (
    select coalesce(
      jsonb_agg(jsonb_build_object('key', d, 'n', n)),
      '[]'::jsonb) arr
    from (
      select to_char(creado_at at time zone 'America/Santiago', 'YYYY-MM-DD') d,
             count(*) n
      from pv group by 1
    ) t
  ),
  motivos as (
    select coalesce(
      jsonb_agg(jsonb_build_object('motivo', motivo, 'n', n) order by n desc),
      '[]'::jsonb) arr
    from (
      select coalesce(nullif(motivo, ''), 'Otros') motivo, count(*) n
      from public.peticiones_oracion group by 1
    ) t
  ),
  dur as (
    select avg(ms) avg_ms
    from (
      select (meta->>'ms')::numeric ms
      from pe
      where name = 'duration' and (meta->>'ms') ~ '^[0-9]+(\.[0-9]+)?$'
    ) x
    where ms > 0 and ms < 1800000
  )
  select jsonb_build_object(
    'visitas', (select count(*) from pv),
    'alcanzadas', (select count(distinct session_id) from pv where session_id is not null),
    'tiempo_promedio_ms', coalesce((select avg_ms from dur), 0),
    'planificaron', (select count(*) from pe where name = 'visit_plan_click'),
    'testimonio_plays', (select count(*) from pe where name = 'testimonio_play'),
    'shares', (select count(*) from pe where name = 'share'),
    'prev_visitas', (
      select count(*) from public.page_views
      where creado_at >= v_desde_prev and creado_at < v_desde
    ),
    'peticiones_total', (select count(*) from public.peticiones_oracion),
    'peticiones_pendientes', (select count(*) from public.peticiones_oracion where leido = false),
    -- Visita más reciente de todo el histórico: con 0 visitas en el período,
    -- el panel distingue "no hubo tráfico" de "el registro no funciona".
    'ultima_visita', (select max(creado_at) from public.page_views),
    'paginas', (select arr from paginas),
    'fuentes', (select arr from fuentes),
    'ciudades', (select arr from ciudades),
    'dispositivos', (select arr from dispositivos),
    'serie', (select arr from serie),
    'motivos', (select arr from motivos)
  ) into v_result;

  return v_result;
end;
$$;

-- Supabase concede EXECUTE a anon por defecto: se quita explícitamente.
-- (CREATE OR REPLACE conserva estos permisos en las próximas versiones.)
revoke all on function public.fn_get_impacto_stats(int) from public, anon;
grant execute on function public.fn_get_impacto_stats(int) to authenticated;


-- ============ 2) COLUMNAS DE ANALÍTICA ============
-- Toda columna que /api/signal inserta debe estar aquí, en un
-- `add column if not exists` (un `create table` no agrega columnas a una
-- tabla que ya existe: así quedó fuera `referrer`). Lo verifica
-- tests/unit/signal-columnas.test.ts.
alter table public.page_views
  add column if not exists path         text,
  add column if not exists session_id   text,
  add column if not exists referrer     text,
  add column if not exists device       text,
  add column if not exists country      text,
  add column if not exists city         text,
  add column if not exists duration_ms  int,
  add column if not exists utm_source   text,
  add column if not exists utm_medium   text,
  add column if not exists utm_campaign text,
  add column if not exists creado_at    timestamptz not null default now();

alter table public.page_events
  add column if not exists path       text,
  add column if not exists session_id text,
  add column if not exists referrer   text,
  add column if not exists device     text,
  add column if not exists country    text,
  add column if not exists city       text,
  add column if not exists name       text,
  add column if not exists meta       jsonb default '{}'::jsonb,
  add column if not exists creado_at  timestamptz not null default now();

-- La fecha la pone SIEMPRE la base de datos (el tracker nunca la envía). Si
-- la columna ya existía sin valor por defecto, `add column if not exists` no
-- lo agrega: se fija aquí.
alter table public.page_views  alter column creado_at set default now();
alter table public.page_events alter column creado_at set default now();

create index if not exists page_views_creado_idx  on public.page_views (creado_at);
create index if not exists page_views_session_idx on public.page_views (session_id);
create index if not exists page_events_creado_idx on public.page_events (creado_at);
create index if not exists page_events_name_idx   on public.page_events (name);


-- ============ 3) PERMISOS DE ANALÍTICA ============
alter table public.page_views  enable row level security;
alter table public.page_events enable row level security;

-- Elimina TODAS las políticas previas (también las de scripts antiguos con
-- otros nombres) y deja sólo las de este script.
do $$
declare
  p record;
begin
  for p in
    select policyname, tablename
    from pg_policies
    where schemaname = 'public'
      and tablename in ('page_views', 'page_events', 'visitas_contacto')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Registrar: cualquiera, pero sólo con la fecha actual. Sin este límite, una
-- fila fechada en 2099 inflaría para siempre "activos ahora" y las visitas.
-- (Además, anon y authenticated ya no pueden enviar creado_at: ver los
-- permisos por columna más abajo. La política queda como segunda barrera.)
create policy "page_views_insert" on public.page_views
  for insert to anon, authenticated
  with check (creado_at > now() - interval '5 minutes'
          and creado_at < now() + interval '5 minutes');

create policy "page_events_insert" on public.page_events
  for insert to anon, authenticated
  with check (creado_at > now() - interval '5 minutes'
          and creado_at < now() + interval '5 minutes');

-- Leer visitas: cualquier usuario ACTIVO del panel (el Dashboard es para
-- todos los roles). mi_rol() es NULL sin sesión o con el perfil inactivo.
create policy "page_views_select" on public.page_views
  for select to authenticated
  using ((select public.mi_rol()) is not null);

-- page_events no tiene política de lectura: sólo la lee
-- fn_get_impacto_stats (security definer).

-- ENVIAR: sólo las columnas que manda /api/signal (app/api/signal/route.ts).
-- Supabase da permiso de INSERT sobre TODAS las columnas: con la llave
-- pública se podía elegir el `id` (ocupar los próximos haría que las
-- visitas reales no se guardaran, y /api/signal igual responde 204) o la
-- fecha. Se quita el de la tabla (eso quita también el de cada columna) y
-- se devuelve columna por columna. Si la ruta algún día envía una columna
-- nueva, hay que agregarla aquí (si no, cada visita falla con 42501 y sólo
-- queda en los logs de Vercel) y en las dos listas de la fila 19 del
-- diagnóstico (si no, esa fila sale ❌ aunque todo funcione). Lo vigila
-- tests/unit/signal-columnas.test.ts.
revoke insert on public.page_views, public.page_events from public, anon, authenticated;
grant insert (path, session_id, referrer, device, country, city, duration_ms,
              utm_source, utm_medium, utm_campaign)
  on public.page_views to anon, authenticated;
grant insert (path, session_id, referrer, device, country, city, name, meta)
  on public.page_events to anon, authenticated;
grant select on public.page_views to authenticated;


-- ============ 4) "QUIERO VISITAR" (visitas_contacto) ============
create table if not exists public.visitas_contacto (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  nombre      text not null,
  telefono    text not null,
  cuando      text,
  mensaje     text,
  atendido    boolean not null default false
);

alter table public.visitas_contacto enable row level security;

-- (Las políticas antiguas se borraron en el paso 3.)
-- El formulario público (/api/visita) inserta sin sesión: sólo solicitudes
-- nuevas, sin marcar como atendidas, con la fecha actual y con un «cuándo»
-- vacío o de la lista CUANDO_VALIDOS de app/api/visita/route.ts (un valor
-- cualquiera enviado directo, como '__proto__', podría romper la pestaña del
-- panel). Si esa lista cambia, cámbiala también aquí.
create policy "visitas_insert_publico" on public.visitas_contacto
  for insert to anon
  with check (atendido = false
          and created_at > now() - interval '5 minutes'
          and created_at < now() + interval '5 minutes'
          and (cuando is null
               or cuando in ('proximo-miercoles', 'proximo-viernes',
                             'proximo-domingo', 'cualquier-dia')));

-- Nombre y teléfono de personas: sólo admin/pastor (los únicos con la
-- pestaña "Quiero visitar" en el panel).
create policy "visitas_select_pastoral" on public.visitas_contacto
  for select to authenticated
  using ((select public.mi_rol()) in ('admin', 'pastor'));

create policy "visitas_update_pastoral" on public.visitas_contacto
  for update to authenticated
  using ((select public.mi_rol()) in ('admin', 'pastor'))
  with check ((select public.mi_rol()) in ('admin', 'pastor'));

create policy "visitas_delete_pastoral" on public.visitas_contacto
  for delete to authenticated
  using ((select public.mi_rol()) in ('admin', 'pastor'));

-- ENVIAR: sólo las columnas que manda /api/visita. Supabase da permiso de
-- INSERT sobre TODAS las columnas: con la llave pública se podía elegir el
-- `id` (ocupar los próximos haría fallar las solicitudes reales) o la fecha.
-- Se quita el de la tabla (eso quita también el de cada columna) y se
-- devuelve columna por columna, sólo a anon (la ruta no usa sesión). Si la
-- ruta algún día envía una columna nueva, hay que agregarla aquí (si no,
-- cada envío falla con 42501) y en la lista de la fila 17 del diagnóstico
-- (si no, esa fila sale ❌ aunque todo funcione). Lo vigila
-- tests/unit/visita-route.test.ts.
revoke insert on public.visitas_contacto from public, anon, authenticated;
grant insert (nombre, telefono, cuando, mensaje, atendido)
  on public.visitas_contacto to anon;
grant select, update, delete on public.visitas_contacto to authenticated;


-- ============ 5) SERVICIOS SEMANALES: SIN LECTURA PÚBLICA ============
-- Sólo el panel los usa, e incluyen el nombre de cada encargado.
drop policy if exists "servicios_select_publico" on public.servicios_semanales;
drop policy if exists "servicios_select_panel"   on public.servicios_semanales;
create policy "servicios_select_panel" on public.servicios_semanales
  for select to authenticated
  using ((select public.mi_rol()) is not null);

revoke all on public.servicios_semanales from anon;


-- ============ 6) RETENCIÓN: 12 MESES (pg_cron) ============
-- En un bloque aparte: si pg_cron no está disponible, el resto igual se
-- aplica y el diagnóstico lo indica (⚠️).
do $$
begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then
    raise notice 'pg_cron no disponible: %', sqlerrm;
    return;
  end;

  begin
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
  exception when others then
    null; -- ya tenía permisos o no corresponde: no es bloqueante
  end;

  begin
    -- Programar con un nombre existente reemplaza la tarea (re-ejecutable).
    perform cron.schedule('retencion-page-views', '17 4 * * *',
      $job$delete from public.page_views where creado_at < now() - interval '12 months'$job$);
    perform cron.schedule('retencion-page-events', '19 4 * * *',
      $job$delete from public.page_events where creado_at < now() - interval '12 months'$job$);
  exception when others then
    raise notice 'No se pudieron programar las tareas de retención: %', sqlerrm;
  end;
end $$;


-- ============ 7) CUENTAS NUEVAS: NACEN INACTIVAS ============
-- Con el registro abierto de Supabase Auth, cualquiera puede crearse una
-- cuenta, y crear_perfil_nuevo() le daba un perfil 'lider' ACTIVO. Ahora
-- nace inactiva: mi_rol() es NULL para ella (sin acceso al panel) hasta que
-- un admin/pastor la active en el panel (Usuarios). Defensa en profundidad:
-- el valor por defecto Y la función ponen activo = false. Las cuentas que ya
-- existen no cambian (la prueba 15 lista las activas).

-- PRIMERO, una revisión: la base de producción no siempre coincide con estos
-- scripts, y plpgsql no revisa las columnas al crear una función. Si
-- perfiles no calzara con la función de abajo, CADA cuenta nueva fallaría
-- ("Database error saving new user") aunque el diagnóstico mostrara ✅. Por
-- eso, si falta una columna que la función usa, hay otra obligatoria
-- (NOT NULL) sin valor por defecto que la función no llena, o su insert no
-- se puede planificar (EXPLAIN revisa columnas y tipos sin ejecutar nada),
-- se DETIENE todo el script y no se aplica nada.
do $$
declare
  v_faltan    text;
  v_obligadas text;
  v_plan      text;
begin
  if to_regclass('public.perfiles') is null then
    v_faltan := 'la tabla public.perfiles';
  else
    select string_agg(c.columna, ', ' order by c.orden)
      into v_faltan
    from (values (1, 'id'), (2, 'correo'), (3, 'rol'), (4, 'activo'))
      as c(orden, columna)
    where not exists (
      select 1 from pg_attribute a
      where a.attrelid = 'public.perfiles'::regclass
        and a.attname = c.columna
        and a.attnum > 0
        and not a.attisdropped
    );

    -- Las columnas de identidad y las generadas se llenan solas: no cuentan.
    select string_agg(a.attname, ', ' order by a.attnum)
      into v_obligadas
    from pg_attribute a
    where a.attrelid = 'public.perfiles'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attnotnull
      and not a.atthasdef
      and a.attidentity = ''
      and a.attgenerated = ''
      and a.attname not in ('id', 'correo', 'rol', 'activo');

    if v_faltan is null then
      begin
        execute 'explain insert into public.perfiles (id, correo, rol, activo) values (gen_random_uuid(), null, ''lider'', false) on conflict (id) do nothing';
      exception when others then
        v_plan := sqlstate || ': ' || sqlerrm;
      end;
    end if;
  end if;

  if v_faltan is not null or v_obligadas is not null or v_plan is not null then
    raise exception '%', concat_ws(' ',
      'REPARACIÓN DETENIDA: no se aplicó nada.',
      'La tabla public.perfiles no calza con la función que crea el perfil de',
      'cada cuenta nueva (paso 7): con ella, nadie podría crearse una cuenta.',
      'Falta: ' || v_faltan || '.',
      'Columnas obligatorias sin valor por defecto, que la función no llena: '
        || v_obligadas || '.',
      'El insert de la función falla: ' || v_plan || '.',
      'Copia este mensaje completo a quien mantiene el sitio.');
  end if;
end $$;

alter table public.perfiles alter column activo set default false;

-- Igual a la de rbac-roles.sql. Sólo se reemplaza la función: el trigger de
-- auth.users que la llama no se toca (la prueba 12 confirma que existe).
create or replace function public.crear_perfil_nuevo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.perfiles (id, correo, rol, activo)
  values (new.id, new.email, 'lider', false)
  on conflict (id) do nothing;
  return new;
end;
$$;


-- ============ 8) "QUIERO VISITAR": LARGO MÁXIMO POR CAMPO ============
-- Los mismos topes de /api/visita (app/api/visita/route.ts), que hasta ahora
-- sólo aplicaba la app: con la llave pública se puede insertar directo.
-- NOT VALID: no revisa las filas que ya existen (la app ya las recortaba);
-- sí todas las nuevas y las que se editen.
alter table public.visitas_contacto
  drop constraint if exists visitas_contacto_largos;
alter table public.visitas_contacto
  add constraint visitas_contacto_largos check (
    char_length(nombre) <= 80
    and char_length(telefono) <= 20
    and char_length(coalesce(cuando, '')) <= 40
    and char_length(coalesce(mensaje, '')) <= 500
  ) not valid;


-- ============ 9) ANALÍTICA: LARGO MÁXIMO POR CAMPO ============
-- Los mismos topes de /api/signal (app/api/signal/route.ts): con la llave
-- pública se puede insertar directo en page_views / page_events sin pasar
-- por la ruta. meta: la ruta acepta hasta 1000 caracteres de JSON compacto,
-- pero Postgres lo devuelve como texto con espacios ({"ms": 1234}), así que
-- aquí el tope es más holgado: 4000. NOT VALID: no revisa las filas que ya
-- existen; sí todas las nuevas.
alter table public.page_views
  drop constraint if exists page_views_largos;
alter table public.page_views
  add constraint page_views_largos check (
    char_length(coalesce(path, '')) <= 200
    and char_length(coalesce(session_id, '')) <= 80
    and char_length(coalesce(referrer, '')) <= 300
    and char_length(coalesce(device, '')) <= 20
    and char_length(coalesce(country, '')) <= 2
    and char_length(coalesce(city, '')) <= 80
    and char_length(coalesce(utm_source, '')) <= 60
    and char_length(coalesce(utm_medium, '')) <= 60
    and char_length(coalesce(utm_campaign, '')) <= 120
  ) not valid;

alter table public.page_events
  drop constraint if exists page_events_largos;
alter table public.page_events
  add constraint page_events_largos check (
    char_length(coalesce(path, '')) <= 200
    and char_length(coalesce(session_id, '')) <= 80
    and char_length(coalesce(referrer, '')) <= 300
    and char_length(coalesce(device, '')) <= 20
    and char_length(coalesce(country, '')) <= 2
    and char_length(coalesce(city, '')) <= 80
    and char_length(coalesce(name, '')) <= 60
    and char_length(coalesce(meta::text, '')) <= 4000
  ) not valid;


-- ============ 10) RECARGAR CACHÉ DE LA API ============
notify pgrst, 'reload schema';


-- ============ 11) DIAGNÓSTICO ============
-- Cada prueba corre en un sub-bloque que termina con una excepción
-- intencional: así se revierten las inserciones de prueba y el cambio de rol.
-- Las pruebas como visitante anotan en v_rol el rol con que corrieron: si no
-- se pudo actuar como anon, ese error (p. ej. 42501) no cuenta como ✅. Las
-- que esperan un rechazo por largo anotan en v_con QUÉ regla lo rechazó: un
-- rechazo por otra regla tampoco cuenta. Las variables de PL/pgSQL conservan
-- su valor aunque el sub-bloque se revierta.
create or replace function pg_temp.diagnostico_reparacion()
returns table (prueba text, resultado text)
language plpgsql
as $$
declare
  v_faltan text;
  v_falla  text;
  v_otros  text;
  v_n      int;
  v_admin  uuid;
  v_json   jsonb;
  v_rol    text;
  v_con    text;
  v_tabla  text;
begin
  prueba := '1. Columnas que usa el registro de visitas';
  select string_agg(c.tabla || '.' || c.columna, ', ')
    into v_faltan
  from (values
    ('page_views', 'path'), ('page_views', 'session_id'),
    ('page_views', 'referrer'), ('page_views', 'device'),
    ('page_views', 'country'), ('page_views', 'city'),
    ('page_views', 'duration_ms'), ('page_views', 'utm_source'),
    ('page_views', 'utm_medium'), ('page_views', 'utm_campaign'),
    ('page_views', 'creado_at'),
    ('page_events', 'path'), ('page_events', 'session_id'),
    ('page_events', 'referrer'), ('page_events', 'device'),
    ('page_events', 'country'), ('page_events', 'city'),
    ('page_events', 'name'), ('page_events', 'meta'),
    ('page_events', 'creado_at')
  ) as c(tabla, columna)
  where not exists (
    select 1 from information_schema.columns i
    where i.table_schema = 'public'
      and i.table_name = c.tabla
      and i.column_name = c.columna
  );
  resultado := coalesce('❌ Faltan: ' || v_faltan, '✅ OK');
  return next;

  prueba := '2. La fecha de cada visita la pone la base de datos';
  select count(*) into v_n
  from information_schema.columns
  where table_schema = 'public'
    and table_name in ('page_views', 'page_events')
    and column_name = 'creado_at'
    and column_default is not null;
  resultado := case when v_n = 2 then '✅ OK'
                    else '❌ creado_at sin valor por defecto' end;
  return next;

  prueba := '3. Un visitante puede registrar una visita (y no leerlas)';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.page_views
      (path, session_id, referrer, device, country, city,
       duration_ms, utm_source, utm_medium, utm_campaign)
    values
      ('/__autotest', '__autotest', 'https://www.google.com/', 'desktop',
       'CL', 'Santiago', null, 'whatsapp', 'grupo', 'autotest');
    begin
      perform 1 from public.page_views where session_id = '__autotest';
      if found then raise exception 'AUTOTEST_LEE'; end if;
    exception when insufficient_privilege then
      null; -- sin permiso de lectura: también correcto
    end;
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
      when sqlerrm = 'AUTOTEST_LEE' then '❌ Un visitante sin sesión puede leer las visitas'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '4. Un visitante puede registrar un evento (page_events)';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.page_events
      (path, session_id, referrer, device, country, city, name, meta)
    values
      ('/__autotest', '__autotest', null, 'mobile', null, null,
       'duration', '{"ms": 1234}');
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Sólo revisa permisos (no inserta): la fecha ya no es una columna que
  -- un visitante pueda enviar, y la política de fecha queda como segunda
  -- barrera. Una fecha falsa (2099) inflaría para siempre las visitas.
  prueba := '5. Un visitante no puede elegir la fecha de una visita';
  begin
    v_otros := null;
    select string_agg(t.tabla || ' (' || r.rol || ')', ', '
                      order by t.tabla, r.rol)
      into v_otros
    from (values ('page_views'), ('page_events')) as t(tabla)
    cross join (values ('anon'), ('authenticated')) as r(rol)
    where has_column_privilege(r.rol, ('public.' || t.tabla)::regclass,
                               'creado_at', 'INSERT');
    select count(*) into v_n
    from pg_policies p
    where p.schemaname = 'public'
      and p.tablename in ('page_views', 'page_events')
      and p.cmd = 'INSERT'
      and p.with_check ~ 'creado_at';
    resultado := case
      when v_otros is not null then '❌ Pueden enviar la fecha: ' || v_otros
      when v_n < 2 then '❌ Falta la política que limita la fecha (paso 3)'
      else '✅ OK (la pone la base de datos)'
    end;
  exception when others then
    resultado := '❌ ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  prueba := '6. Estadísticas de Impacto bloqueadas sin sesión';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    perform public.fn_get_impacto_stats(7);
    raise exception 'AUTOTEST_ABIERTO';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '42501' then '✅ OK (bloqueadas)'
      when sqlerrm = 'AUTOTEST_ABIERTO' then '❌ Cualquiera puede leerlas'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '7. Estadísticas de Impacto funcionan para un admin';
  select id into v_admin
  from public.perfiles
  where rol in ('admin', 'pastor') and activo = true
  limit 1;
  if v_admin is null then
    resultado := '⚠️ No hay un perfil admin/pastor activo para probar';
  else
    begin
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', v_admin, 'role', 'authenticated')::text,
        true);
      perform set_config('role', 'authenticated', true);
      v_json := public.fn_get_impacto_stats(30);
      if not (v_json ? 'ultima_visita') then
        raise exception 'AUTOTEST_VIEJA';
      end if;
      raise exception 'AUTOTEST_OK';
    exception when others then
      resultado := case
        when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
        when sqlerrm = 'AUTOTEST_VIEJA' then '❌ Sigue la versión anterior de la función'
        else '❌ ' || sqlstate || ': ' || sqlerrm
      end;
    end;
  end if;
  return next;

  -- Las mismas columnas que envía /api/visita: también confirma que el
  -- permiso de enviar por columna (paso 4) no deja fuera ninguna.
  prueba := '8. "Quiero visitar" puede guardar (y un visitante no puede leer)';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.visitas_contacto (nombre, telefono, cuando, mensaje, atendido)
    values ('__autotest', '000', 'proximo-domingo', '__autotest', false);
    begin
      perform 1 from public.visitas_contacto where nombre = '__autotest';
      if found then raise exception 'AUTOTEST_LEE'; end if;
    exception when insufficient_privilege then
      null; -- sin permiso de lectura: también correcto
    end;
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
      when sqlerrm = 'AUTOTEST_LEE' then '❌ Un visitante sin sesión puede leer las solicitudes'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '9. El formulario de oración puede guardar (peticiones_oracion)';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
    values ('__autotest', '__autotest', 'Sanidad', '__autotest', false);
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '10. Servicios semanales ocultos sin sesión';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    perform 1 from public.servicios_semanales limit 1;
    if found then raise exception 'AUTOTEST_VISIBLE'; end if;
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_OK' or sqlstate = '42501' then '✅ OK'
      when sqlerrm = 'AUTOTEST_VISIBLE' then '❌ Cualquiera puede leerlos'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '11. Borrado automático de analítica con más de 12 meses';
  if to_regclass('cron.job') is null then
    resultado := '⚠️ pg_cron no está activo: actívalo en Integrations → Cron y vuelve a correr este script';
  else
    begin
      execute $q$
        select count(*) from cron.job
        where jobname in ('retencion-page-views', 'retencion-page-events')
          and active
      $q$ into v_n;
      resultado := case when v_n = 2 then '✅ OK (todos los días, 04:17 y 04:19 UTC)'
                        else '⚠️ ' || v_n || ' de 2 tareas programadas' end;
    exception when others then
      resultado := '⚠️ No se pudo verificar: ' || sqlerrm;
    end;
  end if;
  return next;

  -- La función se revisa como TEXTO (pg_get_functiondef) con una expresión
  -- regular: probarla de verdad exigiría crear una cuenta en auth.users (con
  -- sus otros triggers y correos). Basta para saber si quedó la del paso 7 y
  -- no la antigua, que no nombraba `activo` (heredaba el valor por defecto).
  -- Y su insert se planifica con EXPLAIN, que no lo ejecuta: falla si una
  -- columna o un tipo no calza (plpgsql no lo revisa al crear la función).
  prueba := '12. Cuentas nuevas quedan inactivas hasta que un admin las active';
  begin
    v_falla := null;
    if not exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'perfiles'
        and column_name = 'activo'
        and column_default = 'false'
    ) then
      v_falla := concat_ws('; ', v_falla, 'perfiles.activo no es false por defecto');
    end if;
    -- Un trigger propio (no interno ni desactivado), por fila y al insertar
    -- (tgtype: 1 = FOR EACH ROW, 4 = INSERT).
    if not exists (
      select 1 from pg_trigger t
      where t.tgrelid = 'auth.users'::regclass
        and t.tgfoid = to_regprocedure('public.crear_perfil_nuevo()')
        and not t.tgisinternal
        and t.tgenabled <> 'D'
        and (t.tgtype::int & 5) = 5
    ) then
      v_falla := concat_ws('; ', v_falla,
        'ningún trigger de auth.users ejecuta public.crear_perfil_nuevo() al crear una cuenta');
    end if;
    if not coalesce(
      pg_get_functiondef(to_regprocedure('public.crear_perfil_nuevo()'))
        ~* 'insert\s+into\s+(public\.)?perfiles\s*\([^)]*\mactivo\M[^)]*\)\s*values\s*\([^)]*\mfalse\M',
      false)
    then
      v_falla := concat_ws('; ', v_falla, 'public.crear_perfil_nuevo() no inserta activo = false');
    end if;
    -- Y ningún OTRO trigger de auth.users debe insertar en perfiles: uno
    -- antiguo podría crear el perfil activo antes que éste.
    select string_agg(t.tgname || ' → ' || t.tgfoid::regprocedure::text, ', ')
      into v_otros
    from pg_trigger t
    where t.tgrelid = 'auth.users'::regclass
      and not t.tgisinternal
      and t.tgenabled <> 'D'
      and (t.tgtype::int & 4) = 4
      and t.tgfoid is distinct from to_regprocedure('public.crear_perfil_nuevo()')
      and pg_get_functiondef(t.tgfoid) ~* 'insert\s+into\s+(public\.)?perfiles\M';
    if v_otros is not null then
      v_falla := concat_ws('; ', v_falla,
        'otro trigger de auth.users también crea perfiles: ' || v_otros);
    end if;
    begin
      execute 'explain insert into public.perfiles (id, correo, rol, activo) values (gen_random_uuid(), null, ''lider'', false) on conflict (id) do nothing';
    exception when others then
      v_falla := concat_ws('; ', v_falla,
        'el insert de public.crear_perfil_nuevo() falla (' || sqlstate || ': ' || sqlerrm || ')');
    end;
    resultado := coalesce('❌ ' || v_falla, '✅ OK');
  exception when others then
    resultado := '❌ ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  prueba := '13. Se rechaza una solicitud de visita demasiado larga';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.visitas_contacto (nombre, telefono, cuando, mensaje, atendido)
    values (rpad('__autotest', 81, 'x'), '000', null, null, false);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'visitas_contacto_largos' then '✅ OK (rechazada)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó un nombre de 81 caracteres'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '14. Se rechaza una visita con datos demasiado largos';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.page_views (path, session_id)
    values ('/' || repeat('x', 200), '__autotest');
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'page_views_largos' then '✅ OK (rechazada)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó una ruta de 201 caracteres'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Informativa: el dueño revisa que conozca cada cuenta con acceso. Una
  -- creada con el registro abierto aparecería aquí (como 'lider').
  prueba := '15. Cuentas activas del panel (revisa que las conozcas todas)';
  begin
    select 'ℹ️ ' || count(*) || ': ' || coalesce(string_agg(
             coalesce(nullif(correo, ''), '(sin correo)')
               || ' · ' || coalesce(rol::text, '(sin rol)')
               || coalesce(' · desde ' || to_char(creado_at at time zone 'America/Santiago',
                                                   'DD-MM-YYYY'), ''),
             '; ' order by creado_at), 'ninguna')
      into resultado
    from public.perfiles
    where activo;
  exception when others then
    resultado := '⚠️ No se pudo listar: ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  -- Sólo lee (pg_policies). Una política permisiva `using (true)` deja pasar
  -- a cualquiera aunque exista otra estricta en la misma tabla (se suman con
  -- OR). Aparecen cuando se vuelve a correr un script antiguo o cuando se
  -- crean a mano (Studio); este script no las borra: supabase/README.md
  -- («Nunca en la base actual») dice con qué script se cierra cada una. Las
  -- únicas esperadas son la lectura pública del sitio (noticias, eventos,
  -- clasificados y la configuración del sitio, ésta de
  -- cerrar-politicas-abiertas.sql) y, mientras no se corra
  -- security-hardening-rls.sql (su versión actual), peticiones-contacto.sql
  -- o cerrar-politicas-abiertas.sql, la versión anterior del envío del
  -- formulario de oración: cualquiera de los tres la cierra. La misma lista
  -- está en la prueba 6 de cerrar-politicas-abiertas.sql (lo vigila
  -- tests/unit/politicas-abiertas.test.ts). Sólo ve las condiciones que son
  -- literalmente `true`: las que dejan pasar a cualquier cuenta con sesión
  -- sin mirar el rol (p. ej. `auth.role() = 'authenticated'`) las busca la
  -- prueba 9 de cerrar-politicas-abiertas.sql (24-dic: una así dejaba leer
  -- las peticiones de oración y esta fila no la vio).
  prueba := '16. Permisos abiertos que no deberían existir';
  begin
    v_otros := null;
    v_falla := null;
    select string_agg(p.tablename || '.' || p.policyname, ', '
                      order by p.tablename, p.policyname)
      into v_otros
    from pg_policies p
    where p.schemaname = 'public'
      and (p.qual = 'true' or p.with_check = 'true')
      -- Las de la bitácora se listan aparte (abajo), una sola vez.
      and not (p.tablename = 'audit_log' and p.policyname <> 'audit_read')
      and (p.tablename, p.policyname) not in (
        ('noticias', 'noticias_select_publico'),
        ('eventos', 'eventos_select_publico'),
        ('clasificados', 'clasificados_select_publico'),
        ('site_settings', 'site_settings_select_publico'),
        ('peticiones_oracion', 'peticiones_insert_publico'));
    -- La bitácora: sólo audit_read (audit-triggers.sql). Otra, como la
    -- antigua audit_insert, deja escribir filas falsas.
    if to_regclass('public.audit_log') is not null then
      select string_agg('audit_log.' || p.policyname, ', ' order by p.policyname)
        into v_falla
      from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = 'audit_log'
        and p.policyname <> 'audit_read';
    end if;
    select count(*) into v_n
    from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = 'peticiones_oracion'
      and p.policyname = 'peticiones_insert_publico'
      and p.with_check = 'true';
    resultado := case
      when v_otros is null and v_falla is null then
        '✅ OK (sólo la lectura pública de noticias, eventos, clasificados y la configuración del sitio)'
          || case when v_n > 0
               then '; peticiones_insert_publico sigue en su versión anterior: la cierra security-hardening-rls.sql, peticiones-contacto.sql o cerrar-politicas-abiertas.sql'
               else '' end
      else '⚠️ ' || concat_ws('; ',
          'abiertos a cualquiera: ' || v_otros,
          'en la bitácora (sólo debe existir audit_read): ' || v_falla)
        || '. Puede venir de un script antiguo vuelto a correr (admin-tablas.sql,'
        || ' servicios-semanales.sql, miembros-iglesia.sql, transacciones-financieras.sql,'
        || ' auditoria-soft-delete.sql…) o de una política creada a mano: ciérralo como dice'
        || ' supabase/README.md («Nunca en la base actual»)'
    end;
  exception when others then
    resultado := '⚠️ No se pudo revisar: ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  -- Con la llave pública no se puede elegir el `id` de una solicitud (ocupar
  -- los próximos haría fallar las reales). Se intenta con id NULL, que sirve
  -- para cualquier tipo de id: sin permiso sobre esa columna se rechaza con
  -- 42501, y si el id es GENERATED ALWAYS, con 428C9 (tampoco se puede
  -- elegir). Si se guardara, o fallara por NOT NULL (23502), es que sí se
  -- puede. Además se listan las columnas fuera de las del formulario que
  -- anon todavía puede enviar.
  prueba := '17. "Quiero visitar": un envío directo sólo llena las columnas del formulario';
  begin
    v_otros := null;
    select string_agg(a.attname, ', ' order by a.attnum)
      into v_otros
    from pg_attribute a
    where a.attrelid = 'public.visitas_contacto'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attname not in ('nombre', 'telefono', 'cuando', 'mensaje', 'atendido')
      and has_column_privilege('anon', 'public.visitas_contacto'::regclass,
                               a.attname::text, 'INSERT');
  exception when others then
    v_otros := 'no se pudo revisar (' || sqlstate || ': ' || sqlerrm || ')';
  end;
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.visitas_contacto (id, nombre, telefono, atendido)
    values (null, '__autotest', '000', false);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when v_otros is not null then
        '❌ Un envío directo puede llenar otras columnas: ' || v_otros
      when sqlstate in ('42501', '428C9') then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' or sqlstate = '23502' then
        '❌ Con la llave pública se puede elegir el id de una solicitud'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '18. "Quiero visitar": se rechaza un «cuándo» que el formulario no ofrece';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.visitas_contacto (nombre, telefono, cuando, mensaje, atendido)
    values ('__autotest', '000', '__proto__', null, false);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '42501' then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó cuando = ''__proto__'''
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Como la 17, para la analítica: anon y authenticated pueden enviar
  -- exactamente las columnas de /api/signal (ni una de más, ni una de
  -- menos), y no pueden elegir el `id` (ocupar los próximos haría que las
  -- visitas reales no se guardaran). El id se intenta con NULL, que sirve
  -- para cualquier tipo: ✅ con 42501 (sin permiso) o 428C9 (GENERATED
  -- ALWAYS). Si la tabla no tiene columna id, no hay nada que elegir.
  prueba := '19. Analítica: un envío directo sólo llena las columnas de /api/signal';
  v_otros := null;
  v_faltan := null;
  v_falla := null;
  begin
    -- Columnas de más.
    select string_agg(c.relname || '.' || a.attname || ' (' || r.rol || ')', ', '
                      order by c.relname, a.attnum, r.rol)
      into v_otros
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join (values ('anon'), ('authenticated')) as r(rol)
    where c.relname in ('page_views', 'page_events')
      and a.attnum > 0
      and not a.attisdropped
      and (c.relname::text, a.attname::text) not in (
        ('page_views', 'path'), ('page_views', 'session_id'),
        ('page_views', 'referrer'), ('page_views', 'device'),
        ('page_views', 'country'), ('page_views', 'city'),
        ('page_views', 'duration_ms'), ('page_views', 'utm_source'),
        ('page_views', 'utm_medium'), ('page_views', 'utm_campaign'),
        ('page_events', 'path'), ('page_events', 'session_id'),
        ('page_events', 'referrer'), ('page_events', 'device'),
        ('page_events', 'country'), ('page_events', 'city'),
        ('page_events', 'name'), ('page_events', 'meta'))
      and has_column_privilege(r.rol, c.oid, a.attnum, 'INSERT');
    -- Columnas que faltan (cada visita fallaría con 42501).
    select string_agg(p.tabla || '.' || p.columna || ' (' || r.rol || ')', ', ')
      into v_faltan
    from (values
      ('page_views', 'path'), ('page_views', 'session_id'),
      ('page_views', 'referrer'), ('page_views', 'device'),
      ('page_views', 'country'), ('page_views', 'city'),
      ('page_views', 'duration_ms'), ('page_views', 'utm_source'),
      ('page_views', 'utm_medium'), ('page_views', 'utm_campaign'),
      ('page_events', 'path'), ('page_events', 'session_id'),
      ('page_events', 'referrer'), ('page_events', 'device'),
      ('page_events', 'country'), ('page_events', 'city'),
      ('page_events', 'name'), ('page_events', 'meta')
    ) as p(tabla, columna)
    cross join (values ('anon'), ('authenticated')) as r(rol)
    where not has_column_privilege(r.rol, ('public.' || p.tabla)::regclass,
                                   p.columna, 'INSERT');
  exception when others then
    v_falla := 'no se pudieron revisar los permisos (' || sqlstate || ': ' || sqlerrm || ')';
  end;
  foreach v_tabla in array array['page_views', 'page_events'] loop
    continue when not exists (
      select 1 from pg_attribute a
      where a.attrelid = ('public.' || v_tabla)::regclass
        and a.attname = 'id'
        and a.attnum > 0
        and not a.attisdropped);
    begin
      v_rol := null;
      perform set_config('role', 'anon', true);
      v_rol := current_user;
      execute format(
        'insert into public.%I (id, path, session_id) values (null, %L, %L)',
        v_tabla, '/__autotest', '__autotest');
      raise exception 'AUTOTEST_ACEPTADA';
    exception when others then
      if v_rol is distinct from 'anon' then
        v_falla := concat_ws('; ', v_falla,
          'no se pudo actuar como anon (' || sqlstate || ': ' || sqlerrm || ')');
      elsif sqlstate in ('42501', '428C9') then
        null; -- rechazado: correcto
      elsif sqlerrm = 'AUTOTEST_ACEPTADA' or sqlstate = '23502' then
        v_falla := concat_ws('; ', v_falla,
          'con la llave pública se puede elegir el id de ' || v_tabla);
      else
        v_falla := concat_ws('; ', v_falla,
          v_tabla || ': ' || sqlstate || ': ' || sqlerrm);
      end if;
    end;
  end loop;
  resultado := case
    when v_otros is null and v_faltan is null and v_falla is null then
      '✅ OK (no elige el id ni la fecha)'
    else '❌ ' || concat_ws('; ',
        'un envío directo puede llenar otras columnas: ' || v_otros,
        'faltan permisos que /api/signal necesita: ' || v_faltan,
        v_falla)
  end;
  return next;
end;
$$;

select * from pg_temp.diagnostico_reparacion();

-- ===================================================================
--  Centro Cristiano Mieles · CERRAR POLÍTICAS ABIERTAS (diciembre 2026)
--  Configuración del sitio (site_settings) + peticiones de oración +
--  políticas creadas a mano
--
--  Qué pasaba (diagnósticos del 24-dic en producción):
--   · site_settings tenía la política ss_write con `true`: cualquier cuenta
--     con sesión (y, según cómo se creó, cualquiera con la llave pública,
--     que va dentro del sitio) podía cambiar el nombre, el correo, el
--     teléfono, el WhatsApp, la dirección, las redes y el SEO del sitio
--     público. Con el registro abierto de Supabase Auth bastaba crearse una
--     cuenta: aunque nazca inactiva, ss_write no mira el rol.
--   · peticiones_oracion tenía «Permitir a cualquiera enviar peticiones de
--     oración» (`with check (true)`). Las políticas se suman (OR): anulaba
--     a peticiones_insert_publico, que exige `leido` = false, y una petición
--     podía llegar ya marcada como leída (no sale entre las pendientes).
--   · peticiones_oracion tenía además «SOLO el administrador puede ver las
--     peticiones»: pese al nombre, su condición era
--     `auth.role() = 'authenticated'`, y dejaba LEER todas las peticiones
--     (nombre, motivo, descripción y contacto) a cualquier cuenta con
--     sesión, también a una recién creada con el registro abierto: la fila
--     10 de peticiones-contacto.sql salió ❌. La fila 16 de
--     reparacion-2026-12.sql no la vio porque su condición no es
--     literalmente `true`.
--   · eventos y noticias tenían «Permitir lectura pública de …», copias de
--     eventos_select_publico y noticias_select_publico (la misma lectura
--     pública). No abrían nada nuevo, pero ensuciaban la revisión.
--  Ninguna viene de los scripts de esta carpeta: se crearon a mano (Studio
--  o un SQL suelto, agosto de 2026).
--
--  Qué hace (idempotente: se puede volver a correr):
--   1) site_settings: la crea si no existe (instalación desde cero), borra
--      toda política que no sea de este script y deja dos reglas: lectura
--      pública (el sitio la usa para el título, el pie de página y el
--      contacto) y escritura sólo para admin y pastor, los únicos con las
--      pestañas Configuración y SEO (ROLES_TOTALES en
--      app/(admin)/admin/_components/permisos-panel.ts). Sin sesión ya no se
--      puede escribir ni con permisos de tabla.
--   2) peticiones_oracion: activa RLS, borra toda política que no sea una
--      de las tres oficiales de security-hardening-rls.sql y vuelve a crear
--      esas tres con su definición actual: enviar, cualquiera (sólo
--      pendientes); leer y marcar como atendida, sólo admin, pastor e
--      intercesión (los de la pestaña Peticiones). El panel nunca borra
--      peticiones: no hay política de DELETE. Las reglas de cada campo y los
--      permisos por columna son de peticiones-contacto.sql: aquí no se tocan.
--   3) eventos y noticias: borra las copias. Si faltara la lectura pública
--      oficial, la crea (sin ella, el sitio no mostraría eventos ni avisos).
--   4) Recarga el caché de la API.
--   5) Corre un diagnóstico (✅ / ❌ / ⚠️; ℹ️ sólo informa). Las pruebas se
--      revierten: no dejan datos ni cambian nada. Las filas 9 y 10 revisan
--      el resto de la base: si salen ⚠️, listan otros lugares abiertos para
--      revisar (este script no los toca). La 11 dice qué políticas borró o
--      rehízo el script en esta corrida, con su condición anterior.
--
--  24-dic: se corrió la primera versión (filas 1 a 6 en ✅). 25-dic: se
--  corrió ésta, que agrega lo de leer las peticiones (filas 1 a 8 y 10 en ✅;
--  la 11 borró la política de lectura de arriba), y la fila 10 de
--  peticiones-contacto.sql pasó a ✅. Volver a correrla deja igual lo ya
--  aplicado.
--  ANTES: el <ref> de la URL de Studio (supabase.com/dashboard/project/<ref>)
--         debe ser el mismo de NEXT_PUBLIC_SUPABASE_URL en Vercel. Rol del
--         editor: postgres.
--  Copia y pega TODO en el SQL Editor y presiona Run. Si aparece un error en
--  vez de la tabla de resultados, NO se aplicó nada. Resultado esperado: de
--  la 1 a la 10 en ✅ y la 11 en ℹ️. Si alguna muestra ❌ o ⚠️, copia su
--  texto completo (y el de la 11).
--  DESPUÉS: guarda una vez algo en el panel → Configuración (o SEO) con tu
--           cuenta admin o pastor para confirmar que sigue funcionando.
-- ===================================================================


-- Foto de las políticas de estas cuatro tablas antes de cambiar nada: la
-- fila 11 del diagnóstico la compara con lo que queda al final.
drop table if exists pg_temp.politicas_antes;
create temp table politicas_antes (
  tabla     text,
  politica  text,
  comando   text,
  roles     text,
  condicion text
);
insert into pg_temp.politicas_antes
select tablename, policyname, cmd, array_to_string(roles, ', '),
       concat_ws(' / ', 'using ' || qual, 'with check ' || with_check)
from pg_policies
where schemaname = 'public'
  and tablename in ('site_settings', 'peticiones_oracion', 'eventos', 'noticias');


-- ============ 1) CONFIGURACIÓN DEL SITIO (site_settings) ============
-- En producción ya existe (la creó un SQL suelto en agosto) y esto no la
-- cambia. Sólo la crea en una instalación desde cero, con las columnas que
-- usan src/utils/settings.ts, ConfigModule.tsx y SeoModule.tsx: una sola
-- fila (id = 1), que las dos pestañas guardan con upsert.
create table if not exists public.site_settings (
  id              int primary key default 1 check (id = 1),
  nombre          text,
  nombre_corto    text,
  ministerio      text,
  correo          text,
  telefono        text,
  whatsapp        text,
  direccion       text,
  maps_url        text,
  facebook        text,
  instagram       text,
  youtube         text,
  tiktok          text,
  seo_title       text,
  seo_description text,
  seo_keywords    text,
  updated_at      timestamptz default now()
);

alter table public.site_settings enable row level security;

-- Borra toda política que no sea de este script (ss_select y ss_write, o
-- las que haya con otros nombres).
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'site_settings'
      and policyname not in ('site_settings_select_publico',
                             'site_settings_insert_panel',
                             'site_settings_update_panel')
  loop
    execute format('drop policy %I on public.site_settings', p.policyname);
  end loop;
end $$;

-- Leer: cualquiera. Es lo que muestra el sitio público, y
-- src/utils/settings.ts la lee sin sesión.
drop policy if exists "site_settings_select_publico" on public.site_settings;
create policy "site_settings_select_publico" on public.site_settings
  for select using (true);

-- Escribir: sólo admin y pastor. Configuración y SEO guardan con upsert
-- (insert … on conflict do update), que necesita insert y update. mi_rol()
-- es NULL sin sesión o con la cuenta inactiva. Nadie la borra.
-- Si cambian los roles con acceso a esas pestañas, cámbialos también aquí
-- (lo vigila tests/unit/politicas-abiertas.test.ts).
drop policy if exists "site_settings_insert_panel" on public.site_settings;
create policy "site_settings_insert_panel" on public.site_settings
  for insert to authenticated
  with check ((select public.mi_rol()) in ('admin', 'pastor'));

drop policy if exists "site_settings_update_panel" on public.site_settings;
create policy "site_settings_update_panel" on public.site_settings
  for update to authenticated
  using ((select public.mi_rol()) in ('admin', 'pastor'))
  with check ((select public.mi_rol()) in ('admin', 'pastor'));

-- Permisos de tabla (segunda barrera): sin sesión, sólo leer; aunque una
-- política volviera a abrirse, anon no podría escribir. Con sesión: leer,
-- crear y editar (las políticas de arriba deciden quién).
revoke all on public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update on public.site_settings to authenticated;


-- ============ 2) PETICIONES DE ORACIÓN: SÓLO LAS POLÍTICAS OFICIALES ============
-- Las políticas se suman (OR): basta una abierta para anular las oficiales.
alter table public.peticiones_oracion enable row level security;

do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'peticiones_oracion'
      and policyname not in ('peticiones_insert_publico',
                             'peticiones_lectura_rol',
                             'peticiones_update_rol')
  loop
    execute format('drop policy %I on public.peticiones_oracion', p.policyname);
  end loop;
end $$;

-- Las tres oficiales, iguales a las de security-hardening-rls.sql (por si
-- alguna quedó en una versión antigua). Si cambian los roles de la pestaña
-- Peticiones, cámbialos en los dos scripts (lo vigila
-- tests/unit/politicas-abiertas.test.ts).
-- Enviar: cualquiera, sólo peticiones pendientes (la ruta siempre envía
-- `leido: false`).
drop policy if exists "peticiones_insert_publico" on public.peticiones_oracion;
create policy "peticiones_insert_publico" on public.peticiones_oracion
  for insert with check (leido is false);

-- Leer: sólo admin, pastor e intercesión.
drop policy if exists "peticiones_lectura_rol" on public.peticiones_oracion;
create policy "peticiones_lectura_rol" on public.peticiones_oracion
  for select to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'intercesion'));

-- Marcar como atendida (la única columna que se puede editar, ver
-- peticiones-contacto.sql): los mismos roles.
drop policy if exists "peticiones_update_rol" on public.peticiones_oracion;
create policy "peticiones_update_rol" on public.peticiones_oracion
  for update to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'intercesion'))
  with check (public.mi_rol() in ('admin', 'pastor', 'intercesion'));


-- ============ 3) EVENTOS Y NOTICIAS: SIN LAS COPIAS ============
drop policy if exists "Permitir lectura pública de eventos" on public.eventos;
drop policy if exists "Permitir lectura pública de noticias" on public.noticias;

-- La lectura pública oficial (security-hardening-rls.sql): si ya existe, no
-- se toca.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'eventos'
      and policyname = 'eventos_select_publico'
  ) then
    create policy "eventos_select_publico" on public.eventos
      for select using (true);
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'noticias'
      and policyname = 'noticias_select_publico'
  ) then
    create policy "noticias_select_publico" on public.noticias
      for select using (true);
  end if;
end $$;


-- ============ 4) RECARGAR CACHÉ DE LA API ============
notify pgrst, 'reload schema';


-- ============ 5) DIAGNÓSTICO ============
-- Cada prueba corre en un sub-bloque que termina con una excepción
-- intencional: así se revierten los cambios de prueba y el cambio de rol.
-- Las pruebas anotan en v_rol el rol con que corrieron: si no se pudo
-- cambiar de rol, ese error no cuenta como ✅. Las variables de PL/pgSQL
-- conservan su valor aunque el sub-bloque se revierta.
create or replace function pg_temp.diagnostico_politicas()
returns table (prueba text, resultado text)
language plpgsql
as $$
declare
  v_n     int;
  v_total int;
  v_rol   text;
  v_admin uuid;
  v_staff uuid;
  v_cargo text;
  v_ok    text;
  v_sin   text;
  v_otros text;
  v_falla text;
  v_tabla text;
  v_col   text;
begin
  -- Columna para las ediciones de prueba (se asigna a sí misma, sin cambiar
  -- nada): la primera que no sea de identidad ni generada, porque a ésas no
  -- se les puede asignar un valor.
  select a.attname into v_col
  from pg_attribute a
  where a.attrelid = 'public.site_settings'::regclass
    and a.attnum > 0
    and not a.attisdropped
    and a.attidentity = ''
    and a.attgenerated = ''
  order by a.attnum
  limit 1;

  prueba := '1. Sin sesión no se puede cambiar la configuración del sitio';
  select string_agg(x.permiso, ', ')
    into v_otros
  from (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) as x(permiso)
  where has_table_privilege('anon', 'public.site_settings', x.permiso);
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    execute format('update public.site_settings set %I = %I', v_col, v_col);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when v_otros is not null then
        '❌ Sin sesión todavía hay permiso de: ' || v_otros
      when sqlstate = '42501' then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then
        '❌ Sin sesión se puede editar la configuración'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Una cuenta sin perfil activo: mi_rol() es NULL, como una recién creada
  -- con el registro abierto.
  prueba := '2. Una cuenta sin rol activo no puede cambiar la configuración';
  begin
    v_rol := null;
    perform set_config(
      'request.jwt.claims',
      json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text,
      true);
    perform set_config('role', 'authenticated', true);
    v_rol := current_user;
    execute format('update public.site_settings set %I = %I', v_col, v_col);
    get diagnostics v_n = row_count;
    if v_n > 0 then raise exception 'AUTOTEST_EDITA'; end if;
    execute format(
      'insert into public.site_settings (id) values (1)'
      ' on conflict (id) do update set %I = excluded.%I', v_col, v_col);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    resultado := case
      when v_rol is distinct from 'authenticated' then
        '❌ No se pudo actuar como una cuenta con sesión: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_EDITA' then
        '❌ Una cuenta sin rol activo puede editar la configuración'
      when sqlstate = '42501' then '✅ OK (rechazado)'
      when sqlstate = '428C9' then
        '⚠️ No edita, pero no se pudo probar el guardado: site_settings.id es'
          || ' GENERATED ALWAYS (Configuración y SEO tampoco pueden guardar así)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then
        '❌ Una cuenta sin rol activo puede guardar la configuración'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Lo mismo que hacen Configuración y SEO al guardar (upsert de la fila 1),
  -- sin cambiar ningún valor.
  prueba := '3. Admin y pastor pueden guardar la configuración';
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
      execute format(
        'insert into public.site_settings (id) values (1)'
        ' on conflict (id) do update set %I = excluded.%I', v_col, v_col);
      raise exception 'AUTOTEST_OK';
    exception when others then
      resultado := case
        when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
        when sqlstate = '428C9' then
          '❌ site_settings.id es GENERATED ALWAYS: Configuración y SEO no pueden'
            || ' guardar (envían id = 1)'
        else '❌ ' || sqlstate || ': ' || sqlerrm
      end;
    end;
  end if;
  return next;

  -- Sin sesión se deben ver TODAS las filas (las mismas que ve el dueño de
  -- la tabla): el sitio público las lee así.
  prueba := '4. El sitio público sigue leyendo la configuración, los eventos y los avisos';
  v_falla := null;
  foreach v_tabla in array array['site_settings', 'eventos', 'noticias'] loop
    begin
      v_rol := null;
      execute format('select count(*) from public.%I', v_tabla) into v_total;
      perform set_config('role', 'anon', true);
      v_rol := current_user;
      execute format('select count(*) from public.%I', v_tabla) into v_n;
      if v_n < v_total then raise exception 'AUTOTEST_OCULTA'; end if;
      raise exception 'AUTOTEST_OK';
    exception when others then
      if sqlerrm = 'AUTOTEST_OK' then
        null;
      elsif sqlerrm = 'AUTOTEST_OCULTA' then
        v_falla := concat_ws('; ', v_falla,
          v_tabla || ': sin sesión se ven ' || v_n || ' de ' || v_total || ' filas');
      elsif v_rol is distinct from 'anon' and v_total is not null then
        v_falla := concat_ws('; ', v_falla,
          v_tabla || ': no se pudo actuar como anon (' || sqlstate || ': ' || sqlerrm || ')');
      else
        v_falla := concat_ws('; ', v_falla,
          v_tabla || ': ' || sqlstate || ': ' || sqlerrm);
      end if;
    end;
    v_total := null;
  end loop;
  resultado := coalesce('❌ ' || v_falla, '✅ OK');
  return next;

  prueba := '5. El formulario de oración guarda, pero no una petición ya leída';
  v_falla := null;
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
    values ('__autotest', '__autotest', 'Sanidad', '__autotest', false);
    raise exception 'AUTOTEST_OK';
  exception when others then
    if v_rol is distinct from 'anon' then
      v_falla := 'no se pudo actuar como anon (' || sqlstate || ': ' || sqlerrm || ')';
    elsif sqlerrm <> 'AUTOTEST_OK' then
      v_falla := 'el formulario no puede guardar (' || sqlstate || ': ' || sqlerrm || ')';
    end if;
  end;
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
    values ('__autotest', '__autotest', 'Sanidad', '__autotest', true);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    if v_rol is distinct from 'anon' then
      v_falla := concat_ws('; ', v_falla,
        'no se pudo actuar como anon (' || sqlstate || ': ' || sqlerrm || ')');
    elsif sqlerrm = 'AUTOTEST_ACEPTADA' then
      v_falla := concat_ws('; ', v_falla, 'se aceptó una petición ya marcada como leída');
    elsif sqlstate <> '42501' then
      v_falla := concat_ws('; ', v_falla,
        'petición ya leída: ' || sqlstate || ': ' || sqlerrm);
    end if;
  end;
  resultado := coalesce('❌ ' || v_falla, '✅ OK');
  return next;

  -- La misma revisión que la fila 16 de reparacion-2026-12.sql (con la misma
  -- lista de políticas esperadas). Sólo lee pg_policies.
  prueba := '6. Permisos abiertos que no deberían existir';
  begin
    v_otros := null;
    v_falla := null;
    select string_agg(p.tablename || '.' || p.policyname, ', '
                      order by p.tablename, p.policyname)
      into v_otros
    from pg_policies p
    where p.schemaname = 'public'
      and (p.qual = 'true' or p.with_check = 'true')
      and not (p.tablename = 'audit_log' and p.policyname <> 'audit_read')
      and (p.tablename, p.policyname) not in (
        ('noticias', 'noticias_select_publico'),
        ('eventos', 'eventos_select_publico'),
        ('clasificados', 'clasificados_select_publico'),
        ('site_settings', 'site_settings_select_publico'),
        ('peticiones_oracion', 'peticiones_insert_publico'));
    if to_regclass('public.audit_log') is not null then
      select string_agg('audit_log.' || p.policyname, ', ' order by p.policyname)
        into v_falla
      from pg_policies p
      where p.schemaname = 'public'
        and p.tablename = 'audit_log'
        and p.policyname <> 'audit_read';
    end if;
    resultado := case
      when v_otros is null and v_falla is null then
        '✅ OK (sólo la lectura pública de noticias, eventos, clasificados y la configuración del sitio)'
      else '⚠️ ' || concat_ws('; ',
          'abiertos a cualquiera: ' || v_otros,
          'en la bitácora (sólo debe existir audit_read): ' || v_falla)
        || '. Puede venir de un script antiguo vuelto a correr o de una política'
        || ' creada a mano: ciérralo como dice supabase/README.md'
        || ' («Nunca en la base actual»)'
    end;
  exception when others then
    resultado := '⚠️ No se pudo revisar: ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  -- Una cuenta sin perfil activo (mi_rol() NULL), como una recién creada con
  -- el registro abierto: no debe ver las peticiones (nombre, motivo,
  -- descripción y contacto), ni marcarlas, ni borrarlas. La lectura es la
  -- misma prueba que la fila 10 de peticiones-contacto.sql.
  prueba := '7. Una cuenta sin rol del panel no ve, ni marca, ni borra las peticiones';
  v_falla := null;
  begin
    v_rol := null;
    insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
    values ('__autotest', '__autotest', 'Sanidad', '__autotest_sin_rol', false);
    perform set_config(
      'request.jwt.claims',
      json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text,
      true);
    perform set_config('role', 'authenticated', true);
    v_rol := current_user;
    begin
      perform 1 from public.peticiones_oracion where descripcion = '__autotest_sin_rol';
      if found then v_falla := 'leer las peticiones y su contacto'; end if;
    exception when insufficient_privilege then
      null; -- sin permiso de lectura: también correcto
    end;
    begin
      update public.peticiones_oracion set leido = true
      where descripcion = '__autotest_sin_rol';
      get diagnostics v_n = row_count;
      if v_n > 0 then
        v_falla := concat_ws(', ', v_falla, 'marcarlas como atendidas');
      end if;
    exception when insufficient_privilege then
      null; -- sin permiso de editar: también correcto
    end;
    begin
      delete from public.peticiones_oracion where descripcion = '__autotest_sin_rol';
      get diagnostics v_n = row_count;
      if v_n > 0 then v_falla := concat_ws(', ', v_falla, 'borrarlas'); end if;
    exception when insufficient_privilege then
      null; -- sin permiso de borrar: también correcto
    end;
    raise exception 'AUTOTEST_FIN';
  exception when others then
    resultado := case
      when v_rol is distinct from 'authenticated' then
        '❌ No se pudo probar: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm <> 'AUTOTEST_FIN' then '❌ ' || sqlstate || ': ' || sqlerrm
      when v_falla is not null then
        '❌ Una cuenta sin rol del panel puede ' || v_falla
      else '✅ OK'
    end;
  end;
  return next;

  -- Lo que hace la pestaña Peticiones: ver las peticiones y marcarlas como
  -- atendidas. Se prueba cada rol que tenga un perfil activo.
  prueba := '8. Admin, pastor e intercesión siguen viendo y marcando las peticiones';
  v_ok := null;
  v_falla := null;
  v_sin := null;
  foreach v_cargo in array array['admin', 'pastor', 'intercesion'] loop
    v_staff := null;
    select id into v_staff
    from public.perfiles
    where rol::text = v_cargo and activo = true
    limit 1;
    if v_staff is null then
      v_sin := concat_ws(', ', v_sin, v_cargo);
      continue;
    end if;
    begin
      v_rol := null;
      insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
      values ('__autotest', '__autotest', 'Sanidad', '__autotest_panel', false);
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', v_staff, 'role', 'authenticated')::text,
        true);
      perform set_config('role', 'authenticated', true);
      v_rol := current_user;
      perform 1 from public.peticiones_oracion where descripcion = '__autotest_panel';
      if not found then raise exception 'AUTOTEST_NOVE'; end if;
      update public.peticiones_oracion set leido = true
      where descripcion = '__autotest_panel';
      get diagnostics v_n = row_count;
      if v_n = 0 then raise exception 'AUTOTEST_NOMARCA'; end if;
      raise exception 'AUTOTEST_OK';
    exception when others then
      if v_rol is distinct from 'authenticated' then
        v_falla := concat_ws('; ', v_falla,
          v_cargo || ': no se pudo probar (' || sqlstate || ': ' || sqlerrm || ')');
      elsif sqlerrm = 'AUTOTEST_OK' then
        v_ok := concat_ws(', ', v_ok, v_cargo);
      elsif sqlerrm = 'AUTOTEST_NOVE' then
        v_falla := concat_ws('; ', v_falla, v_cargo || ' no ve las peticiones');
      elsif sqlerrm = 'AUTOTEST_NOMARCA' then
        v_falla := concat_ws('; ', v_falla,
          v_cargo || ' no puede marcarlas como atendidas');
      else
        v_falla := concat_ws('; ', v_falla,
          v_cargo || ': ' || sqlstate || ': ' || sqlerrm);
      end if;
    end;
  end loop;
  resultado := case
    when v_falla is not null then '❌ ' || v_falla
    when v_ok is null then
      '⚠️ No hay un perfil admin, pastor ni intercesión activo para probar'
    else '✅ OK (' || v_ok || ')'
      || coalesce('; sin perfil activo para probar: ' || v_sin, '')
  end;
  return next;

  -- Como la 6, pero para las condiciones que dejan pasar a CUALQUIER cuenta
  -- con sesión sin mirar su rol (ningún script de supabase/ las usa): con el
  -- registro abierto, eso es cualquiera. Sólo marca las que son únicamente
  -- eso (p. ej. `auth.role() = 'authenticated'` o `auth.uid() is not null`);
  -- combinadas con otra condición no salen. Sólo lee pg_policies.
  prueba := '9. Políticas abiertas a cualquier cuenta con sesión';
  begin
    v_otros := null;
    select string_agg(p.tablename || '.' || p.policyname || ' [' || p.cmd || ']', ', '
                      order by p.tablename, p.policyname)
      into v_otros
    from pg_policies p
    where p.schemaname = 'public'
      and exists (
        select 1
        from unnest(array[p.qual, p.with_check]) as c(expr)
        where c.expr ~* ('^[[:space:](]*(select[[:space:]]+)?('
          || 'auth\.role\(\)(\s+as\s+role)?\s*\)?\s*=\s*''authenticated''(::text)?'
          || '|auth\.uid\(\)(\s+as\s+uid)?\s*\)?\s+is\s+not\s+null'
          || '|auth\.jwt\(\)(\s+as\s+jwt)?\s*\)?\s+is\s+not\s+null'
          || '|auth\.jwt\(\)(\s+as\s+jwt)?\s*\)?\s*->>\s*''role''(::text)?\s*\)?'
          ||   '\s*=\s*''authenticated''(::text)?'
          || ')[[:space:])]*$'));
    resultado := coalesce(
      '⚠️ ' || v_otros || '. Dejan pasar a cualquier cuenta con sesión sin mirar'
        || ' su rol: cámbialas por una condición con mi_rol() (como las de'
        || ' security-hardening-rls.sql) o bórralas',
      '✅ OK (ninguna)');
  exception when others then
    resultado := '⚠️ No se pudo revisar: ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  -- Una tabla sin RLS no tiene políticas que la protejan: lo que permitan
  -- sus permisos vale para cualquiera con la llave pública (anon) o con
  -- cualquier cuenta (authenticated). No cuenta las tablas de extensiones.
  -- Sólo lee el catálogo.
  prueba := '10. Tablas sin RLS que se pueden usar con la llave pública o cualquier cuenta';
  begin
    v_otros := null;
    select string_agg(c.relname || ' (' || pr.lista || ')', ', ' order by c.relname)
      into v_otros
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    cross join lateral (
      select string_agg(r.rol || ': ' || x.permisos, '; ' order by r.rol) as lista
      from (values ('anon'), ('authenticated')) as r(rol)
      cross join lateral (
        select string_agg(k.permiso, ', ' order by k.orden) as permisos
        from (values (1, 'SELECT'), (2, 'INSERT'), (3, 'UPDATE'), (4, 'DELETE'))
          as k(orden, permiso)
        where case
          when k.permiso = 'DELETE' then has_table_privilege(r.rol::name, c.oid, k.permiso)
          else has_any_column_privilege(r.rol::name, c.oid, k.permiso)
        end
      ) as x
      where x.permisos is not null
    ) as pr
    where c.relkind in ('r', 'p')
      and not c.relrowsecurity
      and pr.lista is not null
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e');
    resultado := coalesce(
      '⚠️ ' || v_otros || '. Sin RLS esos permisos valen para cualquiera: activa'
        || ' RLS con sus políticas o quita esos permisos',
      '✅ OK (ninguna)');
  exception when others then
    resultado := '⚠️ No se pudo revisar: ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  -- Compara la foto del principio con lo que quedó. Sólo informa.
  prueba := '11. Políticas que este script borró o rehízo (en esta corrida)';
  select string_agg(
           a.tabla || '.' || a.politica || ' [' || a.comando || ' · ' || a.roles || ']'
             || coalesce(nullif(': ' || a.condicion, ': '), ''),
           '; ' order by a.tabla, a.politica)
    into v_otros
  from pg_temp.politicas_antes a
  where not exists (
    select 1 from pg_policies p
    where p.schemaname = 'public'
      and p.tablename = a.tabla
      and p.policyname = a.politica);
  select string_agg(
           a.tabla || '.' || a.politica || ' (antes [' || a.comando || ' · ' || a.roles || ']'
             || coalesce(nullif(': ' || a.condicion, ': '), '') || ')',
           '; ' order by a.tabla, a.politica)
    into v_falla
  from pg_temp.politicas_antes a
  join pg_policies p
    on p.schemaname = 'public'
   and p.tablename = a.tabla
   and p.policyname = a.politica
  where (p.cmd, array_to_string(p.roles, ', '),
         concat_ws(' / ', 'using ' || p.qual, 'with check ' || p.with_check))
        is distinct from (a.comando, a.roles, a.condicion);
  resultado := case
    when v_otros is null and v_falla is null then
      'ℹ️ Ninguna: ya estaba todo como lo deja este script'
    else 'ℹ️ ' || concat_ws(' · ',
        'Borradas: ' || v_otros,
        'Rehechas con la versión oficial: ' || v_falla)
  end;
  return next;
end;
$$;

select * from pg_temp.diagnostico_politicas();

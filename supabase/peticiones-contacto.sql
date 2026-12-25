-- ===================================================================
--  Centro Cristiano Mieles · PETICIONES DE ORACIÓN: contacto opcional
--  (diciembre 2026)
--
--  Qué hace (idempotente: se puede volver a correr):
--   1) Agrega a peticiones_oracion tres columnas opcionales:
--      acepta_contacto (sí/no), telefono y correo. Sólo se llenan si la
--      persona marca «Me gustaría que me contacten para orar conmigo o
--      acompañarme» en el formulario.
--   2) Reglas en la propia tabla (no dependen de la app):
--      · teléfono o correo SÓLO si la persona aceptó que la contacten, y si
--        aceptó, al menos uno de los dos (consentimiento expreso: Ley 19.628,
--        y su reforma, la Ley 21.719, desde el 15-10-2027; la petición puede
--        contener datos sensibles);
--      · teléfono: sólo dígitos con código de país (56912345678), apto para
--        WhatsApp;
--      · correo: formato válido, máximo 120 caracteres. La regla es la misma
--        sea cual sea la configuración regional (collation) de la base;
--      · el mismo largo máximo por campo que /api/peticion: nombre, apellido
--        y motivo 80 caracteres, descripción 2000 (con la llave pública se
--        puede insertar sin pasar por la app). Se revisa sólo al ENVIAR una
--        petición (trigger peticiones_largos): las que ya existen, aunque
--        sean más largas, se siguen pudiendo marcar como atendidas o
--        reabrir (la fila 15 dice cuántas son).
--   3) Permisos: desde el panel sólo se puede marcar una petición como
--      atendida o reabrirla (columna `leido`), que es lo único que hace la
--      pestaña Peticiones. Nadie con sesión puede cambiar el consentimiento,
--      el contacto ni el texto de una petición. Un envío directo (sin
--      pasar por la app) no puede llegar ya marcado como atendido ni sin
--      marcar (`leido` vacío), y sólo puede llenar las columnas que envía
--      el formulario (no puede elegir el `id`).
--   4) Recarga el caché de la API.
--   5) Corre un diagnóstico (✅ / ❌ / ⚠️; ℹ️ sólo informa). Las pruebas se
--      revierten: no dejan datos.
--
--  Permisos: CAMBIA lo que se puede editar y qué columnas se pueden enviar
--  (paso 3). Quién lee no cambia:
--  el contacto lo ven los mismos que ya ven las peticiones (admin, pastor e
--  intercesión); una cuenta sin uno de esos roles no las ve, y un visitante
--  sin sesión sólo puede enviarlas, nunca leerlas (pruebas 3, 8 y 10).
--
--  No borra peticiones: cuánto tiempo se guardan (con su contacto) lo
--  decide la iglesia.
--
--  Paso a paso (antes del deploy, qué hacer con cada fila):
--  docs/modules/PETICIONES.md §6.
--
--  ANTES: el <ref> de la URL de Studio debe ser el mismo de
--         NEXT_PUBLIC_SUPABASE_URL en Vercel (Production). Rol: postgres.
--  Copia y pega TODO en el SQL Editor y presiona Run. Si aparece un error en
--  vez de la tabla de resultados, NO se aplicó nada. Si alguna fila muestra
--  ❌, copia su texto completo.
--  Resultado esperado: las filas 1 a 14 en ✅, la 15 en ℹ️ (sólo informa)
--  y la 16 en ✅.
--  La 8 y la 11 dicen ⚠️ si no hay ningún perfil admin, pastor ni
--  intercesión activo con el cual probar, y la 12 si la tabla tiene otros
--  triggers propios (revisa qué hace cada uno).
-- ===================================================================

-- ============ 1) COLUMNAS ============
alter table public.peticiones_oracion
  add column if not exists acepta_contacto boolean not null default false,
  add column if not exists telefono text,
  add column if not exists correo text;

comment on column public.peticiones_oracion.acepta_contacto is
  'La persona marcó «Me gustaría que me contacten para orar conmigo o acompañarme» (consentimiento expreso).';
comment on column public.peticiones_oracion.telefono is
  'WhatsApp/celular, sólo dígitos con código de país (56912345678). Sólo con acepta_contacto.';
comment on column public.peticiones_oracion.correo is
  'Correo en minúsculas. Sólo con acepta_contacto.';

-- ============ 2) REGLAS (CHECK) ============
-- Se borran y se vuelven a crear para que el script sea re-ejecutable.
alter table public.peticiones_oracion
  drop constraint if exists peticiones_contacto_consentido,
  drop constraint if exists peticiones_telefono_formato,
  drop constraint if exists peticiones_correo_formato,
  -- Ya no es un CHECK sino un trigger (ver más abajo): sólo se borra.
  drop constraint if exists peticiones_largos;

alter table public.peticiones_oracion
  -- Hay contacto si y sólo si la persona lo autorizó.
  add constraint peticiones_contacto_consentido
    check (acepta_contacto = (telefono is not null or correo is not null)),
  add constraint peticiones_telefono_formato
    check (telefono is null or telefono ~ '^[0-9]{10,15}$'),
  -- collate "C" (sobre el patrón, igual que sobre la columna): la regla no
  -- depende de la configuración regional de la base, y [:space:] son sólo
  -- los espacios ASCII. Así nunca es más estricta que la validación de la
  -- app (peticion-contacto.ts) ni rechaza un correo que ésta aceptó.
  add constraint peticiones_correo_formato
    check (correo is null or (
      char_length(correo) <= 120
      and correo ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' collate "C"
    ));

-- Los mismos topes de /api/peticion (app/api/peticion/route.ts), que hasta
-- ahora sólo aplicaba la app. Con un trigger y no con un CHECK: un CHECK
-- (aunque sea NOT VALID) se revisa en CADA update, y una petición antigua
-- más larga (los topes de la app eran mayores; un bot pudo insertar directo)
-- ya no se podría marcar como atendida ni reabrir. El trigger sólo revisa
-- las peticiones NUEVAS, y el error se ve como el de un CHECK (23514, regla
-- peticiones_largos). Una versión anterior de este script creó ese CHECK: se
-- borra arriba.
create or replace function public.peticiones_largos_al_insertar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if char_length(coalesce(new.nombre, '')) > 80
     or char_length(coalesce(new.apellido, '')) > 80
     or char_length(coalesce(new.motivo, '')) > 80
     or char_length(coalesce(new.descripcion, '')) > 2000
  then
    raise exception 'peticiones_largos: nombre, apellido y motivo admiten hasta 80 caracteres y la descripción hasta 2000'
      using errcode = '23514', constraint = 'peticiones_largos';
  end if;
  return new;
end;
$$;

drop trigger if exists peticiones_largos on public.peticiones_oracion;
create trigger peticiones_largos
  before insert on public.peticiones_oracion
  for each row execute function public.peticiones_largos_al_insertar();

-- ============ 3) PERMISOS: EL PANEL SÓLO MARCA "ATENDIDA" ============
-- La pestaña Peticiones sólo cambia `leido` ("Marcar como atendida" y
-- "Reabrir" en PeticionesModule.tsx). Supabase da a anon y authenticated
-- permiso de UPDATE sobre TODAS las columnas: se quita, y a authenticated se
-- le devuelve sólo sobre `leido` (revocarlo de la tabla también lo quita de
-- cada columna). Quién puede marcar (admin, pastor e intercesión) lo sigue
-- decidiendo la política peticiones_update_rol (security-hardening-rls.sql).
revoke update on public.peticiones_oracion from public, anon, authenticated;
grant update (leido) on public.peticiones_oracion to authenticated;

-- ENVIAR: sólo las columnas que manda /api/peticion (app/api/peticion/route.ts),
-- con y sin contacto. Supabase da permiso de INSERT sobre TODAS las columnas:
-- con la llave pública se podía elegir el `id` (o `created_at`), y ocupar
-- los próximos id hacía fallar los envíos reales del formulario (23505). Se
-- quita el de la tabla (eso quita también el de cada columna) y se devuelve
-- columna por columna. Si la ruta algún día envía una columna nueva, hay que
-- agregarla aquí (si no, cada envío falla con 42501) y en la lista de la
-- fila 16 del diagnóstico (si no, esa fila sale ❌ aunque todo funcione). Lo
-- vigila tests/unit/peticion-route.test.ts.
revoke insert on public.peticiones_oracion from public, anon, authenticated;
grant insert (nombre, apellido, motivo, descripcion, leido,
              acepta_contacto, telefono, correo)
  on public.peticiones_oracion to anon, authenticated;

-- El formulario público sólo envía peticiones PENDIENTES (`leido` = false):
-- con la llave pública se podía insertar una ya marcada como atendida, o con
-- `leido` vacío (NULL), y el equipo no la vería entre las pendientes (el
-- panel e Impacto cuentan `leido = false`). La ruta siempre envía
-- `leido: false`; si un envío directo no lo trae, vale su valor por defecto
-- (y pasa sólo si ése es false). La misma definición que en
-- security-hardening-rls.sql (la canónica): volver a correr ése no la abre.
-- Las políticas de INSERT se suman (OR): otra con `true`, como «Permitir a
-- cualquiera enviar peticiones de oración» (creada a mano en producción),
-- dejaría pasar todo lo que ésta rechaza. Se borran todas menos la oficial
-- (lo mismo hace cerrar-politicas-abiertas.sql).
do $$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'peticiones_oracion'
      and cmd = 'INSERT'
      and policyname <> 'peticiones_insert_publico'
  loop
    execute format('drop policy %I on public.peticiones_oracion', p.policyname);
  end loop;
end $$;

drop policy if exists "peticiones_insert_publico" on public.peticiones_oracion;
create policy "peticiones_insert_publico" on public.peticiones_oracion
  for insert with check (leido is false);

-- ============ 4) RECARGAR CACHÉ DE LA API ============
notify pgrst, 'reload schema';

-- ============ 5) DIAGNÓSTICO ============
-- Cada prueba corre en un sub-bloque que termina con una excepción
-- intencional: así se revierten las inserciones de prueba y el cambio de rol.
-- v_rol anota el rol con que corrió la prueba: si no se pudo cambiar de rol,
-- ese error (p. ej. 42501) no cuenta como ✅. v_con guarda el nombre de la
-- regla que rechazó la fila: un rechazo por OTRA regla tampoco cuenta. Las
-- variables de PL/pgSQL conservan su valor aunque el sub-bloque se revierta.
create or replace function pg_temp.diagnostico_peticiones()
returns table (prueba text, resultado text)
language plpgsql
as $$
declare
  v_faltan text;
  v_staff  uuid;
  v_tel    text;
  v_rol    text;
  v_con    text;
  v_cargo  text;
  v_paso   text;
  v_n      int;
  v_ok     text;
  v_fallan text;
  v_sin    text;
  v_trig   text;
  v_cols   text;
begin
  prueba := '1. Columnas de contacto en peticiones_oracion';
  select string_agg(c.columna, ', ')
    into v_faltan
  from (values ('acepta_contacto'), ('telefono'), ('correo')) as c(columna)
  where not exists (
    select 1 from information_schema.columns i
    where i.table_schema = 'public'
      and i.table_name = 'peticiones_oracion'
      and i.column_name = c.columna
  );
  resultado := coalesce('❌ Faltan: ' || v_faltan, '✅ OK');
  return next;

  -- Las pruebas 2 y 3 envían exactamente las columnas que manda
  -- /api/peticion (sin y con contacto): también confirman que el permiso de
  -- enviar por columna (paso 3) no deja fuera ninguna.
  prueba := '2. Petición sin contacto (como hasta hoy)';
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

  prueba := '3. Petición con WhatsApp y correo (y un visitante no puede leerla)';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion
      (nombre, apellido, motivo, descripcion, leido,
       acepta_contacto, telefono, correo)
    values
      ('__autotest', '__autotest', 'Sanidad', '__autotest', false,
       true, '56912345678', 'autotest@ejemplo.cl');
    begin
      perform 1 from public.peticiones_oracion where descripcion = '__autotest';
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
      when sqlerrm = 'AUTOTEST_LEE' then '❌ Un visitante sin sesión puede leer las peticiones'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '4. Se rechaza un teléfono sin consentimiento';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion
      (nombre, apellido, motivo, descripcion, leido, acepta_contacto, telefono)
    values
      ('__autotest', '__autotest', 'Sanidad', '__autotest', false, false, '56912345678');
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'peticiones_contacto_consentido' then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se guardó un teléfono sin consentimiento'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '5. Se rechaza "contáctenme" sin teléfono ni correo';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion
      (nombre, apellido, motivo, descripcion, leido, acepta_contacto)
    values
      ('__autotest', '__autotest', 'Sanidad', '__autotest', false, true);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'peticiones_contacto_consentido' then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó sin ningún dato de contacto'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '6. Se rechaza un teléfono con formato inválido';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion
      (nombre, apellido, motivo, descripcion, leido, acepta_contacto, telefono)
    values
      ('__autotest', '__autotest', 'Sanidad', '__autotest', false, true, '+56 9 1234');
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'peticiones_telefono_formato' then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó un teléfono inválido'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  prueba := '7. Se rechaza un correo con formato inválido';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion
      (nombre, apellido, motivo, descripcion, leido, acepta_contacto, correo)
    values
      ('__autotest', '__autotest', 'Sanidad', '__autotest', false, true, 'no es un correo');
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'peticiones_correo_formato' then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó un correo inválido'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Con un perfil activo de CADA rol que ve las peticiones (si existe).
  prueba := '8. El equipo pastoral ve el contacto en el panel';
  v_ok := null;
  v_fallan := null;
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
      v_tel := null;
      insert into public.peticiones_oracion
        (nombre, apellido, motivo, descripcion, leido,
         acepta_contacto, telefono, correo)
      values
        ('__autotest', '__autotest', 'Sanidad', '__autotest_panel', false,
         true, '56912345678', null);
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', v_staff, 'role', 'authenticated')::text,
        true);
      perform set_config('role', 'authenticated', true);
      v_rol := current_user;
      select telefono into v_tel
      from public.peticiones_oracion
      where descripcion = '__autotest_panel';
      if v_tel is distinct from '56912345678' then
        raise exception 'AUTOTEST_NOVE';
      end if;
      raise exception 'AUTOTEST_OK';
    exception when others then
      if v_rol is distinct from 'authenticated' then
        v_fallan := concat_ws('; ', v_fallan,
          v_cargo || ': no se pudo probar (' || sqlstate || ': ' || sqlerrm || ')');
      elsif sqlerrm = 'AUTOTEST_OK' then
        v_ok := concat_ws(', ', v_ok, v_cargo);
      elsif sqlerrm = 'AUTOTEST_NOVE' then
        v_fallan := concat_ws('; ', v_fallan, v_cargo || ' no ve el contacto');
      else
        v_fallan := concat_ws('; ', v_fallan,
          v_cargo || ': ' || sqlstate || ': ' || sqlerrm);
      end if;
    end;
  end loop;
  resultado := case
    when v_fallan is not null then '❌ ' || v_fallan
    when v_ok is null then
      '⚠️ No hay un perfil admin, pastor ni intercesión activo para probar'
    else '✅ OK (' || v_ok || ')'
      || coalesce('; sin perfil activo para probar: ' || v_sin, '')
  end;
  return next;

  prueba := '9. Se rechaza una petición demasiado larga';
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
    values ('__autotest', '__autotest', 'Sanidad', rpad('__autotest', 2001, 'x'), false);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    get stacked diagnostics v_con = constraint_name;
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when sqlstate = '23514' and v_con = 'peticiones_largos' then '✅ OK (rechazada)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' then '❌ Se aceptó una descripción de 2001 caracteres'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Una cuenta sin perfil (o con el perfil inactivo, como nace toda cuenta
  -- nueva): para ella mi_rol() es NULL.
  prueba := '10. Una cuenta sin rol del panel no ve las peticiones';
  begin
    v_rol := null;
    insert into public.peticiones_oracion
      (nombre, apellido, motivo, descripcion, leido,
       acepta_contacto, telefono, correo)
    values
      ('__autotest', '__autotest', 'Sanidad', '__autotest_sin_rol', false,
       true, '56912345678', null);
    perform set_config(
      'request.jwt.claims',
      json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text,
      true);
    perform set_config('role', 'authenticated', true);
    v_rol := current_user;
    begin
      perform 1 from public.peticiones_oracion where descripcion = '__autotest_sin_rol';
      if found then raise exception 'AUTOTEST_LEE'; end if;
    exception when insufficient_privilege then
      null; -- sin permiso de lectura: también correcto
    end;
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when v_rol is distinct from 'authenticated' then
        '❌ No se pudo probar: ' || sqlstate || ': ' || sqlerrm
      when sqlerrm = 'AUTOTEST_OK' then '✅ OK'
      when sqlerrm = 'AUTOTEST_LEE' then
        '❌ Una cuenta sin rol del panel puede leer las peticiones y su contacto'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Marcar como atendida debe funcionar; editar el teléfono, fallar con
  -- 42501 (sin permiso sobre esa columna). v_paso dice en cuál de los dos
  -- iba la prueba cuando terminó.
  prueba := '11. El panel sólo puede marcar una petición como atendida';
  v_ok := null;
  v_fallan := null;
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
      v_paso := null;
      insert into public.peticiones_oracion
        (nombre, apellido, motivo, descripcion, leido,
         acepta_contacto, telefono, correo)
      values
        ('__autotest', '__autotest', 'Sanidad', '__autotest_permisos', false,
         true, '56912345678', null);
      perform set_config(
        'request.jwt.claims',
        json_build_object('sub', v_staff, 'role', 'authenticated')::text,
        true);
      perform set_config('role', 'authenticated', true);
      v_rol := current_user;
      v_paso := 'leido';
      update public.peticiones_oracion set leido = true
      where descripcion = '__autotest_permisos';
      get diagnostics v_n = row_count;
      if v_n = 0 then raise exception 'AUTOTEST_NO_MARCA'; end if;
      v_paso := 'telefono';
      update public.peticiones_oracion set telefono = '56987654321'
      where descripcion = '__autotest_permisos';
      raise exception 'AUTOTEST_EDITA';
    exception when others then
      if v_rol is distinct from 'authenticated' then
        v_fallan := concat_ws('; ', v_fallan,
          v_cargo || ': no se pudo probar (' || sqlstate || ': ' || sqlerrm || ')');
      elsif v_paso = 'leido' then
        v_fallan := concat_ws('; ', v_fallan,
          v_cargo || ' no puede marcar una petición como atendida'
            || case when sqlerrm = 'AUTOTEST_NO_MARCA' then ''
                    else ' (' || sqlstate || ': ' || sqlerrm || ')' end);
      elsif sqlstate = '42501' then
        v_ok := concat_ws(', ', v_ok, v_cargo);
      elsif sqlerrm = 'AUTOTEST_EDITA' then
        v_fallan := concat_ws('; ', v_fallan,
          v_cargo || ' puede editar el teléfono de una petición');
      else
        v_fallan := concat_ws('; ', v_fallan,
          v_cargo || ': ' || sqlstate || ': ' || sqlerrm);
      end if;
    end;
  end loop;
  resultado := case
    when v_fallan is not null then '❌ ' || v_fallan
    when v_ok is null then
      '⚠️ No hay un perfil admin, pastor ni intercesión activo para probar'
    else '✅ OK (' || v_ok || ': marcan atendida, no editan el contacto)'
      || coalesce('; sin perfil activo para probar: ' || v_sin, '')
  end;
  return next;

  -- Un trigger propio (no interno) en la tabla podría guardar la petición o
  -- el contacto en otra tabla, o enviarlos fuera (un webhook de Supabase
  -- también es un trigger). Se listan para revisarlos, salvo el de este
  -- script (peticiones_largos), que sólo revisa el largo de cada campo.
  prueba := '12. Ningún trigger copia la petición a otra tabla';
  select string_agg(
           t.tgname || ' → ' || t.tgfoid::regprocedure::text
             || case when t.tgenabled = 'D' then ' (desactivado)' else '' end,
           ', ' order by t.tgname)
    into v_trig
  from pg_trigger t
  where t.tgrelid = 'public.peticiones_oracion'::regclass
    and not t.tgisinternal
    and not (t.tgname = 'peticiones_largos'
             and t.tgfoid = to_regprocedure('public.peticiones_largos_al_insertar()'));
  resultado := coalesce(
    '⚠️ Revisa qué hace cada uno (podría copiar la petición o el contacto): ' || v_trig,
    '✅ OK (ninguno)');
  return next;

  -- Con `leido` = true (ya atendida) y con `leido` vacío (NULL: no cuenta
  -- entre las pendientes). Al NULL también lo puede rechazar la columna si
  -- es NOT NULL (23502): igual de correcto.
  prueba := '13. Un envío directo no puede llegar ya marcado como atendido (ni sin marcar)';
  v_ok := null;
  v_fallan := null;
  foreach v_paso in array array['true', 'NULL'] loop
    begin
      v_rol := null;
      perform set_config('role', 'anon', true);
      v_rol := current_user;
      insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
      values ('__autotest', '__autotest', 'Sanidad', '__autotest',
              case when v_paso = 'true' then true end);
      raise exception 'AUTOTEST_ACEPTADA';
    exception when others then
      if v_rol is distinct from 'anon' then
        v_fallan := concat_ws('; ', v_fallan,
          'no se pudo actuar como anon (' || sqlstate || ': ' || sqlerrm || ')');
      elsif sqlstate = '42501' or (v_paso = 'NULL' and sqlstate = '23502') then
        v_ok := concat_ws(', ', v_ok, 'leido = ' || v_paso);
      elsif sqlerrm = 'AUTOTEST_ACEPTADA' then
        v_fallan := concat_ws('; ', v_fallan,
          case when v_paso = 'true'
               then 'se guardó una petición ya marcada como atendida'
               else 'se guardó una petición con leido vacío (NULL): no aparece entre las pendientes'
          end);
      else
        v_fallan := concat_ws('; ', v_fallan,
          'leido = ' || v_paso || ': ' || sqlstate || ': ' || sqlerrm);
      end if;
    end;
  end loop;
  resultado := coalesce('❌ ' || v_fallan, '✅ OK (rechazado: ' || v_ok || ')');
  return next;

  -- Una petición antigua más larga que los topes (se simula alargando una de
  -- prueba: el trigger sólo revisa al insertar) se debe poder marcar como
  -- atendida y reabrir.
  prueba := '14. Una petición antigua más larga se puede marcar y reabrir';
  begin
    v_paso := null;
    insert into public.peticiones_oracion (nombre, apellido, motivo, descripcion, leido)
    values ('__autotest', '__autotest', 'Sanidad', '__autotest_largo', false);
    v_paso := 'alargar';
    update public.peticiones_oracion
    set nombre = rpad('__autotest', 81, 'x'),
        descripcion = rpad('__autotest_largo', 2001, 'x')
    where descripcion = '__autotest_largo';
    v_paso := 'marcar';
    update public.peticiones_oracion set leido = true
    where descripcion = rpad('__autotest_largo', 2001, 'x');
    get diagnostics v_n = row_count;
    if v_n = 0 then raise exception 'AUTOTEST_NO_MARCA'; end if;
    v_paso := 'reabrir';
    update public.peticiones_oracion set leido = false
    where descripcion = rpad('__autotest_largo', 2001, 'x');
    raise exception 'AUTOTEST_OK';
  exception when others then
    resultado := case
      when sqlerrm = 'AUTOTEST_OK' then '✅ OK (se marca y se reabre)'
      when sqlerrm = 'AUTOTEST_NO_MARCA' then '❌ No se pudo marcar la petición de prueba'
      -- Al alargarla, un 23514 es una regla que revisa cada update (como el
      -- CHECK anterior): el mismo problema.
      when v_paso in ('marcar', 'reabrir')
        or (v_paso = 'alargar' and sqlstate = '23514') then
        '❌ Una petición más larga que los topes ya no se puede marcar: ' || sqlstate || ': ' || sqlerrm
      else '❌ No se pudo probar (' || coalesce(v_paso, 'insertar') || '): '
        || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;

  -- Informativa: las peticiones guardadas antes de esta regla que superan los
  -- topes. No hay que hacer nada: se siguen leyendo, marcando y reabriendo.
  prueba := '15. Peticiones antiguas más largas que los topes actuales';
  begin
    select count(*) into v_n
    from public.peticiones_oracion
    where char_length(coalesce(nombre, '')) > 80
       or char_length(coalesce(apellido, '')) > 80
       or char_length(coalesce(motivo, '')) > 80
       or char_length(coalesce(descripcion, '')) > 2000;
    resultado := case
      when v_n = 0 then 'ℹ️ Ninguna'
      else 'ℹ️ ' || v_n || ' (siguen funcionando: se pueden leer, marcar como atendidas y reabrir)'
    end;
  exception when others then
    resultado := '⚠️ No se pudo contar: ' || sqlstate || ': ' || sqlerrm;
  end;
  return next;

  -- Con la llave pública no se puede elegir el `id` (ocupar los próximos
  -- haría fallar los envíos reales del formulario). Se intenta con id NULL,
  -- que sirve para cualquier tipo de id: sin permiso sobre esa columna se
  -- rechaza con 42501, y si el id es GENERATED ALWAYS, con 428C9 (tampoco se
  -- puede elegir). Si se guardara, o fallara por NOT NULL (23502), es que sí
  -- se puede. Además se listan las columnas fuera de las del formulario que
  -- anon o authenticated todavía pueden enviar.
  prueba := '16. Un envío directo sólo llena las columnas del formulario (no elige el id)';
  begin
    v_cols := null;
    select string_agg(r.rolname || ': ' || a.attname, ', ' order by r.rolname, a.attnum)
      into v_cols
    from pg_attribute a
    cross join (values ('anon'), ('authenticated')) as r(rolname)
    where a.attrelid = 'public.peticiones_oracion'::regclass
      and a.attnum > 0
      and not a.attisdropped
      and a.attname not in ('nombre', 'apellido', 'motivo', 'descripcion', 'leido',
                            'acepta_contacto', 'telefono', 'correo')
      and has_column_privilege(r.rolname::name, 'public.peticiones_oracion'::regclass,
                               a.attname::text, 'INSERT');
  exception when others then
    v_cols := 'no se pudo revisar (' || sqlstate || ': ' || sqlerrm || ')';
  end;
  begin
    v_rol := null;
    perform set_config('role', 'anon', true);
    v_rol := current_user;
    insert into public.peticiones_oracion (id, nombre, apellido, motivo, descripcion, leido)
    values (null, '__autotest', '__autotest', 'Sanidad', '__autotest', false);
    raise exception 'AUTOTEST_ACEPTADA';
  exception when others then
    resultado := case
      when v_rol is distinct from 'anon' then
        '❌ No se pudo actuar como anon: ' || sqlstate || ': ' || sqlerrm
      when v_cols is not null then
        '❌ Un envío directo puede llenar otras columnas: ' || v_cols
      when sqlstate in ('42501', '428C9') then '✅ OK (rechazado)'
      when sqlerrm = 'AUTOTEST_ACEPTADA' or sqlstate = '23502' then
        '❌ Con la llave pública se puede elegir el id de una petición'
      else '❌ ' || sqlstate || ': ' || sqlerrm
    end;
  end;
  return next;
end;
$$;

select * from pg_temp.diagnostico_peticiones();

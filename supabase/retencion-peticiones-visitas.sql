-- ===================================================================
--  Centro Cristiano Mieles · BORRADO AUTOMÁTICO (diciembre 2026)
--  Peticiones de oración a los 2 años + solicitudes «Quiero visitar» a
--  los 12 meses
--
--  Qué pasaba:
--   · El Registro de Actividades de Tratamiento (panel → Legal, AT-02) dice
--     que cada petición de oración se guarda «hasta que se atiende, o máximo
--     2 años desde su recepción», pero nada las borraba: la eliminación era
--     manual, y marcarla como atendida en el panel no la borra.
--   · Las solicitudes «Quiero visitar» (visitas_contacto: nombre, teléfono,
--     cuándo y mensaje) tampoco se borraban nunca: el panel sólo las marca
--     como contactadas.
--   · El 25-dic-2026 la iglesia decidió que se borren solas: las peticiones
--     a los 2 años de recibidas y las solicitudes de visita a los 12 meses.
--
--  Qué hace (idempotente: se puede volver a correr):
--   1) Activa pg_cron si falta. En producción ya está activo: lo activó
--      reparacion-2026-12.sql para borrar la analítica vieja. Va en un
--      bloque aparte: si no se puede, el resto sigue y el diagnóstico lo
--      indica (⚠️).
--   2) Programa dos tareas diarias en pg_cron:
--      · retencion-peticiones, a las 04:21 UTC: borra las peticiones de
--        oración con más de 2 años desde que llegaron (columna created_at).
--      · retencion-visitas, a las 04:23 UTC: borra las solicitudes «Quiero
--        visitar» con más de 12 meses.
--      En Chile son las 01:21 y las 01:23 en horario de verano, y las 00:21
--      y las 00:23 en invierno. Si ya están programadas igual, no las toca.
--      Si hay alguna con ese nombre pero con otro horario o comando, la
--      desprograma y la vuelve a programar. Las tareas corren con la cuenta
--      que las programó (postgres, la del editor SQL), que no pasa por la
--      RLS: borran aunque nadie haya iniciado sesión. No tocan las tareas de
--      la analítica (retencion-page-views y retencion-page-events).
--   3) Corre un diagnóstico (✅ / ❌ / ⚠️; ℹ️ sólo informa). La fila 3
--      borra de verdad lo que ya pasó el plazo y lo deshace en el acto, para
--      saber si algo frena el borrado: no cambia nada.
--
--  ⚠️ LO BORRADO NO SE RECUPERA. La primera pasada, la primera noche
--     después de correr este script, borra de una vez todo lo que ya pasó
--     el plazo; después, cada noche borra lo que lo vaya cumpliendo. La
--     fila 4 dice cuántas filas borrará la próxima pasada y de qué fecha es
--     la más antigua: revísala antes de esa noche.
--  No alcanza a: los avisos por correo que ya llegaron a los buzones del
--  equipo, ni los CSV descargados desde el panel. Ésos los borra cada
--  persona, como dice el Registro. Una petición atendida antes de los 2
--  años sigue guardada hasta cumplirlos: borrarla antes es manual.
--
--  Para detener el borrado automático (lo ya borrado no vuelve):
--    select cron.unschedule('retencion-peticiones');
--    select cron.unschedule('retencion-visitas');
--
--  26-dic-2026: se corrió en producción. Filas 1, 2, 3, 5 y 6 en ✅
--  (pg_cron 1.6.4); la 4 en ℹ️, sin nada que borrar todavía (la petición más
--  antigua era del 19-07-2026 y no había solicitudes de visita), y la 7 en
--  ℹ️ (aún no corría).
--  ANTES: el <ref> de la URL de Studio (supabase.com/dashboard/project/<ref>)
--         debe ser el mismo de NEXT_PUBLIC_SUPABASE_URL en Vercel. Rol del
--         editor: postgres.
--  Copia y pega TODO en el SQL Editor y presiona Run. Si aparece un error en
--  vez de la tabla de resultados, NO se aplicó nada. Resultado esperado: la
--  1, la 2, la 3, la 5 y la 6 en ✅; la 4 en ℹ️ (qué se borrará), y la 7 en
--  ℹ️ (las tareas aún no corren). Si alguna muestra ❌ o ⚠️, copia su texto
--  completo.
--  DESPUÉS: al día siguiente, vuelve a correr este script: la fila 7 debe
--           decir ✅, con la hora de la primera pasada y cuántas filas borró.
-- ===================================================================


-- ============ 1) pg_cron ============
-- En un bloque aparte: si pg_cron no está disponible, el resto igual se
-- aplica y el diagnóstico lo indica (⚠️).
do $$
begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then
    raise notice 'No se pudo activar pg_cron: %', sqlerrm;
  end;

  if to_regclass('cron.job') is null then
    raise notice 'pg_cron no está activo: no se programó el borrado automático';
    return;
  end if;

  begin
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
  exception when others then
    null; -- ya tenía permisos o no corresponde: no es bloqueante
  end;
end $$;


-- ============ 2) TAREAS DIARIAS ============
-- Cada tarea, por separado: si una falla, la otra igual se programa, y el
-- diagnóstico (fila 2) dice cuál falta. Una tarea que ya está igual (una
-- sola con ese nombre, activa, con el mismo horario y comando) no se toca:
-- así conserva su historial de corridas (fila 7).
do $$
declare
  t record;
  j record;
begin
  if to_regclass('cron.job') is null then
    return; -- sin pg_cron: lo indica la fila 1 del diagnóstico
  end if;

  for t in
    select * from (values
      ('retencion-peticiones', 'peticiones_oracion', '21 4 * * *',
       $job$delete from public.peticiones_oracion where created_at < now() - interval '2 years'$job$),
      ('retencion-visitas', 'visitas_contacto', '23 4 * * *',
       $job$delete from public.visitas_contacto where created_at < now() - interval '12 months'$job$)
    ) as v(nombre, tabla, horario, comando)
  loop
    begin
      if to_regclass('public.' || t.tabla) is null then
        raise notice 'No se programó %: falta la tabla public.%', t.nombre, t.tabla;
        continue;
      end if;

      if (select count(*) = 1
                 and bool_and(active and schedule = t.horario
                              and command = t.comando
                              and database = current_database())
          from cron.job where jobname = t.nombre) then
        continue;
      end if;

      for j in select jobid from cron.job where jobname = t.nombre loop
        perform cron.unschedule(j.jobid);
      end loop;
      perform cron.schedule(t.nombre, t.horario, t.comando);
    exception when others then
      raise notice 'No se pudo programar %: %', t.nombre, sqlerrm;
    end;
  end loop;
end $$;


-- ============ 3) DIAGNÓSTICO ============
-- Borra lo indicado y lo deshace siempre: dice cuántas filas borró, o el
-- error que lo frenó. Las llaves foráneas diferidas se revisarían recién al
-- final de la transacción, cuando ya se deshizo todo: por eso se pasan a
-- inmediatas, y se revisan al final del borrado. Se borra antes de crearla
-- por si el editor reutiliza la sesión de una corrida anterior.
drop function if exists pg_temp.borrado_de_prueba(text);
create function pg_temp.borrado_de_prueba(p_sql text, out codigo text, out filas int)
language plpgsql
as $$
begin
  filas := 0;
  begin
    set constraints all immediate;
    execute p_sql;
    get diagnostics filas = row_count;
    raise exception 'AUTOTEST_DESHACER';
  exception when others then
    codigo := case when sqlerrm = 'AUTOTEST_DESHACER' then 'hecho'
                   else sqlstate || ': ' || sqlerrm end;
  end;
end;
$$;

-- Lo esperado se escribe aquí aparte de lo que programa el paso 2: si
-- alguien cambia una tarea (o ese paso), la fila 2 lo nota. Sólo se ven las
-- tareas de la cuenta postgres: pg_cron no le muestra las de otras cuentas.
drop function if exists pg_temp.diagnostico_retencion();
create function pg_temp.diagnostico_retencion()
returns table (prueba text, resultado text)
language plpgsql
as $$
declare
  c_tarea   constant text[] := array['retencion-peticiones', 'retencion-visitas'];
  c_tabla   constant text[] := array['peticiones_oracion', 'visitas_contacto'];
  c_plazo   constant text[] := array['2 years', '12 months'];
  c_horario constant text[] := array['21 4 * * *', '23 4 * * *'];
  c_hora    constant text[] := array['04:21', '04:23'];
  c_nombre  constant text[] := array['Peticiones', 'Solicitudes de visita'];
  c_en_texto constant text[] := array['2 años', '12 meses'];
  v_cron     boolean := to_regclass('cron.job') is not null;
  v_prox_utc timestamp;
  v_prox     text;
  v_esperado text;
  v_cmd      text;
  v_n        int;
  v_activas  int;
  v_horario  text;
  v_base     text;
  v_cuentas  text;
  v_viejas   int;
  v_sin      int;
  v_min      timestamptz;
  v_cod      text;
  v_filas    int;
  v_total    int;
  v_estado   text;
  v_msj      text;
  v_inicio   timestamptz;
  v_mal      text;
  v_aviso    text;
  v_info     text;
  v_ok       text;
  r          record;
  i          int;
begin
  -- Próxima pasada de la primera tarea (04:21 UTC), en hora de Chile.
  v_prox_utc := date_trunc('day', now() at time zone 'UTC') + interval '4 hours 21 minutes';
  if v_prox_utc <= now() at time zone 'UTC' then
    v_prox_utc := v_prox_utc + interval '1 day';
  end if;
  v_prox := to_char((v_prox_utc at time zone 'UTC') at time zone 'America/Santiago',
                    'DD-MM-YYYY "a las" HH24:MI');

  prueba := '1. pg_cron está activo';
  select extversion into v_cmd from pg_extension where extname = 'pg_cron';
  resultado := case
    when not v_cron then
      '⚠️ No: el borrado automático NO funciona. Actívalo en Supabase → Integrations → Cron y vuelve a correr este script'
    else '✅ OK' || coalesce(' (versión ' || v_cmd || ')', '')
  end;
  return next;

  prueba := '2. Tareas diarias programadas, con su horario y su comando';
  if not v_cron then
    resultado := '⚠️ No se programaron: falta pg_cron (fila 1)';
  else
    v_mal := null; v_aviso := null; v_ok := null;
    for i in 1..2 loop
      v_esperado := format('delete from public.%I where created_at < now() - interval %L',
                           c_tabla[i], c_plazo[i]);
      begin
        execute 'select count(*), count(*) filter (where active), min(schedule),
                        min(command), min(database), string_agg(distinct username, '', '')
                 from cron.job where jobname = $1'
          into v_n, v_activas, v_horario, v_cmd, v_base, v_cuentas
          using c_tarea[i];
      exception when others then
        v_aviso := concat_ws('; ', v_aviso, 'no se pudo revisar ' || c_tarea[i] || ': ' || sqlerrm);
        continue;
      end;
      if v_n = 0 then
        v_mal := concat_ws('; ', v_mal, c_tarea[i] || ' no está programada' ||
          case when to_regclass('public.' || c_tabla[i]) is null
               then ' (falta la tabla ' || c_tabla[i] || ')' else '' end);
      elsif v_n > 1 then
        v_aviso := concat_ws('; ', v_aviso, 'hay ' || v_n || ' tareas ' || c_tarea[i] ||
          ' (cuentas: ' || v_cuentas || '): deja una sola');
      elsif v_activas = 0 then
        v_mal := concat_ws('; ', v_mal, c_tarea[i] || ' está desactivada');
      elsif regexp_replace(regexp_replace(lower(btrim(v_cmd)), '\s+', ' ', 'g'),
                           '\s*;$', '') <> v_esperado then
        v_mal := concat_ws('; ', v_mal, c_tarea[i] || ' tiene otro comando: ' || v_cmd);
      elsif v_horario <> c_horario[i] then
        v_mal := concat_ws('; ', v_mal, c_tarea[i] || ' tiene otro horario: ' || v_horario);
      elsif v_base <> current_database() then
        v_mal := concat_ws('; ', v_mal, c_tarea[i] || ' corre en otra base: ' || v_base);
      else
        v_ok := concat_ws(' y ', v_ok, c_tarea[i] || ' a las ' || c_hora[i]);
      end if;
    end loop;
    resultado := case
      when v_mal is not null then '❌ ' || concat_ws('; ', v_mal, v_aviso)
      when v_aviso is not null then '⚠️ ' || v_aviso
      else '✅ OK (todos los días: ' || v_ok || ' UTC)'
    end;
  end if;
  return next;

  prueba := '3. El borrado funciona (se prueba y se deshace: no borra nada)';
  v_mal := null; v_aviso := null; v_ok := null; v_total := 0;
  for i in 1..2 loop
    if to_regclass('public.' || c_tabla[i]) is null then
      v_mal := concat_ws('; ', v_mal, 'falta la tabla ' || c_tabla[i]);
      continue;
    end if;
    begin
      execute format('select count(*) from public.%I where created_at < now() - interval %L',
                     c_tabla[i], c_plazo[i])
        into v_viejas;
    exception when others then
      v_mal := concat_ws('; ', v_mal, c_nombre[i] || ': ' || sqlstate || ': ' || sqlerrm);
      continue;
    end;
    v_esperado := format('delete from public.%I where created_at < now() - interval %L',
                         c_tabla[i], c_plazo[i]);
    select b.codigo, b.filas into v_cod, v_filas
    from pg_temp.borrado_de_prueba(v_esperado) b;
    if v_cod = 'hecho' and v_filas = v_viejas then
      v_total := v_total + v_filas;
      v_ok := concat_ws('; ', v_ok, c_nombre[i] || case when v_filas = 0
        then ': nada que borrar todavía' else ': se borrarían ' || v_filas end);
    elsif v_cod = 'hecho' then
      v_aviso := concat_ws('; ', v_aviso, c_nombre[i] || ': se borrarían ' || v_filas ||
        ' de ' || v_viejas || ' (un trigger o una regla frena el resto: ver filas 5 y 6)');
    elsif v_cod like '23503:%' or v_cod like '23001:%' then
      -- 23503: llave foránea sin on delete (o diferida); 23001: on delete restrict.
      v_mal := concat_ws('; ', v_mal, c_nombre[i] ||
        ': una llave foránea impide borrar (ver fila 5): ' || v_cod);
    else
      v_mal := concat_ws('; ', v_mal, c_nombre[i] || ': ' || v_cod);
    end if;
  end loop;
  resultado := case
    when v_mal is not null then '❌ ' || concat_ws('; ', v_mal, v_aviso)
    when v_aviso is not null then '⚠️ ' || v_aviso
    else '✅ OK (' || v_ok || '; se deshizo' || case when v_total = 0
      then '. Sin filas viejas, sólo se probó que el comando corre: las llaves que ' ||
           'podrían frenarlo las revisa la fila 5'
      else '' end || ')'
  end;
  return next;

  prueba := '4. Qué se borrará en la próxima pasada';
  v_info := null;
  for i in 1..2 loop
    if to_regclass('public.' || c_tabla[i]) is null then
      v_info := concat_ws(' · ', v_info, c_nombre[i] || ': falta la tabla');
      continue;
    end if;
    begin
      execute format(
        'select count(*), count(*) filter (where created_at < now() - interval %L),
                count(*) filter (where created_at is null), min(created_at)
         from public.%I', c_plazo[i], c_tabla[i])
        into v_n, v_viejas, v_sin, v_min;
    exception when others then
      v_info := concat_ws(' · ', v_info, c_nombre[i] || ': ' || sqlstate || ': ' || sqlerrm);
      continue;
    end;
    v_info := concat_ws(' · ', v_info, c_nombre[i] || ': ' || case
      when v_n = 0 then 'no hay ninguna'
      when v_min is null then 'ninguna tiene fecha'
      when v_viejas > 0 then
        v_viejas || case when v_viejas = 1 then ' ya tiene' else ' ya tienen' end ||
        ' más de ' || c_en_texto[i] || ' (la más antigua, del ' ||
        to_char(v_min at time zone 'America/Santiago', 'DD-MM-YYYY') || ')'
      else
        'ninguna tiene más de ' || c_en_texto[i] || ' (la más antigua es del ' ||
        to_char(v_min at time zone 'America/Santiago', 'DD-MM-YYYY') ||
        ' y cumple el plazo el ' ||
        to_char((v_min + c_plazo[i]::interval) at time zone 'America/Santiago', 'DD-MM-YYYY') || ')'
    end || case
      when v_sin = 1 then '; 1 sin fecha (created_at vacío): el borrado automático no la toca'
      when v_sin > 1 then '; ' || v_sin ||
        ' sin fecha (created_at vacío): el borrado automático no las toca'
      else '' end);
  end loop;
  resultado := 'ℹ️ Próxima pasada: ' || v_prox || ' (hora de Chile). ' || v_info;
  return next;

  prueba := '5. Llaves foráneas que podrían frenar el borrado';
  select string_agg(format('%s (%s → %s, on delete %s)', c.conname, c.conrelid::regclass,
                           c.confrelid::regclass,
                           case c.confdeltype when 'a' then 'no action' else 'restrict' end),
                    '; ') filter (where c.confdeltype in ('a', 'r')),
         string_agg(format('%s (%s → %s, on delete %s)', c.conname, c.conrelid::regclass,
                           c.confrelid::regclass,
                           case c.confdeltype when 'c' then 'cascade'
                                              when 'n' then 'set null'
                                              else 'set default' end),
                    '; ') filter (where c.confdeltype in ('c', 'n', 'd'))
    into v_aviso, v_info
  from pg_constraint c
  where c.contype = 'f'
    and c.confrelid in (to_regclass('public.peticiones_oracion'),
                        to_regclass('public.visitas_contacto'));
  resultado := case
    when v_aviso is not null then
      '⚠️ Pueden impedir que se borre una fila vieja que otra tabla nombre: ' || v_aviso ||
      '. Cámbialas a on delete cascade o set null' || coalesce('. Además: ' || v_info, '')
    when v_info is not null then
      'ℹ️ Al borrar, también se borran o se vacían filas de otras tablas: ' || v_info
    else '✅ OK (ninguna)'
  end;
  return next;

  -- Un trigger que corre al borrar puede frenar el borrado (fila 3) o
  -- copiar lo borrado; uno que escribe en otras tablas pudo guardar copias
  -- que este borrado no alcanza. Los que sólo revisan los datos al guardar
  -- (como peticiones_largos) no afectan.
  prueba := '6. Triggers o bitácora que guarden copias o frenen el borrado';
  v_aviso := null; v_ok := null; v_info := null;
  for r in
    select t.tgrelid::regclass as tabla, t.tgname, p.proname, p.prosrc, t.tgtype
    from pg_trigger t
    join pg_proc p on p.oid = t.tgfoid
    where not t.tgisinternal
      and t.tgrelid in (to_regclass('public.peticiones_oracion'),
                        to_regclass('public.visitas_contacto'))
    order by 1, 2
  loop
    v_cmd := concat_ws(', ',
      case when r.tgtype & 4 <> 0 then 'al guardar' end,
      case when r.tgtype & 16 <> 0 then 'al editar' end,
      case when r.tgtype & 8 <> 0 then 'al borrar' end,
      case when r.tgtype & 32 <> 0 then 'al vaciar' end);
    if r.tgtype & 8 <> 0
       or r.proname = 'fn_audit_log_trigger'
       or r.prosrc ~* '(\m(insert\s+into|update\s+[a-z0-9_."]+\s+set|delete\s+from|copy\s)|dblink|http_(get|post|put|patch|delete|head|request)|net\.http)' then
      v_aviso := concat_ws('; ', v_aviso,
        format('%s.%s (%s; función %s)', r.tabla, r.tgname, v_cmd, r.proname));
    else
      v_ok := concat_ws(', ', v_ok, format('%s.%s (%s)', r.tabla, r.tgname, v_cmd));
    end if;
  end loop;
  -- La bitácora (audit_log) guarda la fila completa de cada cambio que
  -- audita (old_record / new_record): si alguna vez auditó estas tablas,
  -- esas copias quedan aunque se borre la fila. (Se mira el catálogo y no
  -- information_schema, que esconde las tablas que uno no puede leer.)
  if exists (select 1 from pg_attribute a
             where a.attrelid = to_regclass('public.audit_log')
               and a.attname = 'tabla' and a.attnum > 0 and not a.attisdropped) then
    begin
      execute 'select count(*) from public.audit_log
               where tabla in (''peticiones_oracion'', ''visitas_contacto'')'
        into v_n;
    exception when others then
      v_n := 0;
      v_info := 'No se pudo revisar la bitácora (audit_log): ' || sqlerrm;
    end;
    if v_n > 0 then
      v_info := 'La bitácora (audit_log) guarda ' || v_n ||
        case when v_n = 1 then ' registro' else ' registros' end ||
        ' de estas tablas, con sus datos: este borrado no los alcanza';
    end if;
  end if;
  resultado := case
    when v_aviso is not null or v_info is not null then
      '⚠️ ' || concat_ws('. ',
        'Revisa: ' || v_aviso || '. Si copian los datos a otra tabla, esas copias no se ' ||
        'borran con esto; si corren al borrar, pueden frenarlo (ver fila 3)',
        v_info)
    when v_ok is not null then '✅ OK (sólo revisan los datos al guardar: ' || v_ok || ')'
    else '✅ OK (ninguno)'
  end;
  return next;

  -- El historial es por tarea: si el paso 2 tuvo que volver a programar una
  -- tarea, su historial empieza de nuevo.
  prueba := '7. Últimas corridas del borrado automático';
  if not v_cron then
    resultado := '⚠️ Sin pg_cron (fila 1): nunca ha corrido';
  elsif to_regclass('cron.job_run_details') is null then
    resultado := 'ℹ️ pg_cron no guarda el historial de corridas';
  else
    v_mal := null; v_info := null; v_ok := null;
    for i in 1..2 loop
      v_estado := null; v_msj := null; v_inicio := null;
      begin
        execute 'select d.status, d.return_message, d.start_time
                 from cron.job_run_details d
                 where d.jobid in (select j.jobid from cron.job j where j.jobname = $1)
                 order by d.start_time desc nulls last
                 limit 1'
          into v_estado, v_msj, v_inicio
          using c_tarea[i];
      exception when others then
        v_info := concat_ws('; ', v_info,
          'no se pudo leer el historial de ' || c_tarea[i] || ': ' || sqlerrm);
        continue;
      end;
      if v_estado is null then
        v_info := concat_ws('; ', v_info, c_tarea[i] || ' aún no corre');
      elsif v_estado = 'succeeded' then
        v_ok := concat_ws('; ', v_ok, c_tarea[i] || ' el ' ||
          to_char(v_inicio at time zone 'America/Santiago', 'DD-MM-YYYY HH24:MI') || ': ' ||
          regexp_replace(coalesce(v_msj, ''), '^DELETE (\d+)$', 'borró \1'));
      elsif v_estado = 'failed' then
        v_mal := concat_ws('; ', v_mal, c_tarea[i] || ' falló el ' ||
          to_char(v_inicio at time zone 'America/Santiago', 'DD-MM-YYYY HH24:MI') || ': ' ||
          coalesce(v_msj, 'sin mensaje'));
      else
        v_info := concat_ws('; ', v_info, c_tarea[i] || ' está corriendo (' || v_estado || ')');
      end if;
    end loop;
    resultado := case
      when v_mal is not null then '❌ ' || concat_ws('; ', v_mal, v_ok, v_info)
      when v_info is not null then
        'ℹ️ ' || concat_ws('; ', v_info, v_ok) || '. Próxima pasada: ' || v_prox ||
        ' (hora de Chile); vuelve a correr este script al día siguiente'
      else '✅ OK (' || v_ok || ', hora de Chile)'
    end;
  end if;
  return next;
end;
$$;

select * from pg_temp.diagnostico_retencion();

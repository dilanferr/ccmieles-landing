-- ===================================================================
--  Centro Cristiano Mieles · Endurecimiento de RLS (Fase 2 · H1 + H3)
--  Reemplaza las políticas permisivas `using(true)` por chequeos con
--  public.mi_rol(). Cierra el control de acceso roto (OWASP A01).
--
--  Patrón: se separan LECTURA y ESCRITURA en políticas distintas.
--  Como las políticas permisivas se combinan con OR, una política
--  `for select using(true)` mantiene la lectura pública mientras que
--  una política `for all` restringida gobierna INSERT/UPDATE/DELETE.
--
--  Requiere que public.mi_rol() ya exista (supabase/rbac-roles.sql).
--  Copia y pega TODO en el SQL Editor de Supabase y ejecútalo.
--
--  Se puede volver a correr (idempotente): cada política se borra antes
--  de crearse. (Diciembre 2026: antes fallaba con 42710 "policy ... already
--  exists" en producción, donde ya estaba aplicado; ese error no cambia nada.)
-- ===================================================================

-- cerrar-politicas-abiertas.sql vuelve a crear las dos políticas de
-- noticias, eventos y clasificados con esta MISMA definición, y borra
-- cualquier otra de esas tablas: si cambias los roles de una, cámbialos en
-- los dos scripts (lo vigila tests/unit/politicas-abiertas.test.ts).

-- ------------------------------------------------------------------
-- NOTICIAS · lectura pública · escritura admin/pastor
-- ------------------------------------------------------------------
alter table public.noticias enable row level security;
drop policy if exists "noticias_lectura_publica" on public.noticias;
drop policy if exists "noticias_admin" on public.noticias;
drop policy if exists "noticias_select_publico" on public.noticias;
drop policy if exists "noticias_escritura_rol" on public.noticias;

create policy "noticias_select_publico" on public.noticias
  for select using (true);

create policy "noticias_escritura_rol" on public.noticias
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor'))
  with check (public.mi_rol() in ('admin', 'pastor'));

-- ------------------------------------------------------------------
-- EVENTOS · lectura pública · escritura admin/pastor
-- ------------------------------------------------------------------
alter table public.eventos enable row level security;
drop policy if exists "eventos_lectura_publica" on public.eventos;
drop policy if exists "eventos_admin" on public.eventos;
drop policy if exists "eventos_select_publico" on public.eventos;
drop policy if exists "eventos_escritura_rol" on public.eventos;

create policy "eventos_select_publico" on public.eventos
  for select using (true);

create policy "eventos_escritura_rol" on public.eventos
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor'))
  with check (public.mi_rol() in ('admin', 'pastor'));

-- ------------------------------------------------------------------
-- CLASIFICADOS · lectura pública · escritura admin/pastor
-- ------------------------------------------------------------------
alter table public.clasificados enable row level security;
drop policy if exists "clasificados_lectura_publica" on public.clasificados;
drop policy if exists "clasificados_admin" on public.clasificados;
drop policy if exists "clasificados_select_publico" on public.clasificados;
drop policy if exists "clasificados_escritura_rol" on public.clasificados;

create policy "clasificados_select_publico" on public.clasificados
  for select using (true);

create policy "clasificados_escritura_rol" on public.clasificados
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor'))
  with check (public.mi_rol() in ('admin', 'pastor'));

-- ------------------------------------------------------------------
-- SERVICIOS_SEMANALES · lectura sólo para usuarios activos del panel
--   · escritura liderazgo operativo. Sin lectura pública: sólo el panel
--   los usa e incluyen el nombre de cada `encargado`
--   (ver reparacion-2026-12.sql).
-- ------------------------------------------------------------------
alter table public.servicios_semanales enable row level security;
drop policy if exists "servicios_admin" on public.servicios_semanales;
drop policy if exists "servicios_select_publico" on public.servicios_semanales;
drop policy if exists "servicios_select_panel" on public.servicios_semanales;
drop policy if exists "servicios_escritura_rol" on public.servicios_semanales;

create policy "servicios_select_panel" on public.servicios_semanales
  for select to authenticated
  using ((select public.mi_rol()) is not null);
revoke all on public.servicios_semanales from anon;

create policy "servicios_escritura_rol" on public.servicios_semanales
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'lider', 'secretaria'))
  with check (public.mi_rol() in ('admin', 'pastor', 'lider', 'secretaria'));

-- ------------------------------------------------------------------
-- PETICIONES_ORACION · INSERT público (formulario) · lectura/gestión
--   restringida a admin/pastor/intercesion. Las reglas de cada campo
--   (largos, contacto sólo con consentimiento), el permiso de editar sólo
--   `leido` y el de enviar sólo las columnas del formulario están en
--   peticiones-contacto.sql: aquí no se tocan, así que volver a correr este
--   script no los deshace.
-- ------------------------------------------------------------------
alter table public.peticiones_oracion enable row level security;
drop policy if exists "peticiones_insert_publico" on public.peticiones_oracion;
drop policy if exists "peticiones_admin_lectura" on public.peticiones_oracion;
drop policy if exists "peticiones_admin_gestion" on public.peticiones_oracion;
drop policy if exists "peticiones_lectura_rol" on public.peticiones_oracion;
drop policy if exists "peticiones_update_rol" on public.peticiones_oracion;

-- Cualquiera (anon) puede ENVIAR una petición desde el formulario público,
-- pero sólo pendiente (`leido` = false): ni ya marcada como atendida ni con
-- `leido` vacío (NULL), que no cuenta entre las pendientes del panel ni de
-- Impacto. /api/peticion siempre envía `leido: false`; si un envío directo
-- no lo trae, vale su valor por defecto (y pasa sólo si ése es false).
-- peticiones-contacto.sql y cerrar-politicas-abiertas.sql la vuelven a crear
-- con esta MISMA definición.
create policy "peticiones_insert_publico" on public.peticiones_oracion
  for insert with check (leido is false);

-- SOLO admin/pastor/intercesion pueden LEER las peticiones.
-- cerrar-politicas-abiertas.sql vuelve a crear esta política y la siguiente
-- con la MISMA definición, y borra cualquier otra de la tabla: si cambias los
-- roles, cámbialos en los dos (lo vigila tests/unit/politicas-abiertas.test.ts).
create policy "peticiones_lectura_rol" on public.peticiones_oracion
  for select to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'intercesion'));

-- SOLO admin/pastor/intercesion pueden gestionarlas: marcarlas como leídas
-- (la única columna que se puede editar; ver peticiones-contacto.sql).
create policy "peticiones_update_rol" on public.peticiones_oracion
  for update to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'intercesion'))
  with check (public.mi_rol() in ('admin', 'pastor', 'intercesion'));

-- ===================================================================
--  VERIFICACIÓN (opcional): lista las políticas resultantes.
--    select tablename, policyname, cmd, roles
--    from pg_policies
--    where schemaname = 'public'
--      and tablename in ('noticias','eventos','clasificados',
--                        'servicios_semanales','peticiones_oracion')
--    order by tablename, cmd;
-- ===================================================================

-- ===================================================================
--  Centro Cristiano Mieles · RBAC (Roles y Permisos)
--  Tabla de perfiles + función mi_rol() + RLS por rol.
--  Copia y pega TODO en el SQL Editor de Supabase y ejecútalo.
--
--  Roles: admin, pastor (total) · tesorero · lider · secretaria
--
--  Cuentas nuevas: su perfil nace INACTIVO (sin acceso) hasta que un
--  admin/pastor lo active en el panel (Usuarios). Así, una cuenta creada con
--  el registro abierto de Supabase Auth no obtiene acceso por sí sola.
-- ===================================================================

-- 1) Tabla de perfiles (1:1 con auth.users)
create table if not exists public.perfiles (
  id        uuid primary key references auth.users (id) on delete cascade,
  nombre    text,
  correo    text,
  rol       text not null default 'lider'
              check (rol in ('admin', 'pastor', 'tesorero', 'lider', 'secretaria')),
  activo    boolean not null default false,  -- inactivo hasta que un admin lo active
  creado_at timestamptz not null default now()
);

-- Si la tabla ya existía (producción), `create table if not exists` no la
-- cambia, y puede no calzar con la función del paso 3: plpgsql no revisa las
-- columnas al crearla, y CADA cuenta nueva fallaría ("Database error saving
-- new user"). Si falta una columna que la función usa, hay otra obligatoria
-- (NOT NULL) sin valor por defecto que no llena, o su insert no se puede
-- planificar (EXPLAIN revisa columnas y tipos sin ejecutar nada), se DETIENE
-- el script sin aplicar nada. Igual que en reparacion-2026-12.sql (paso 7).
do $$
declare
  v_faltan    text;
  v_obligadas text;
  v_plan      text;
begin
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

  if v_faltan is not null or v_obligadas is not null or v_plan is not null then
    raise exception '%', concat_ws(' ',
      'RBAC DETENIDO: no se aplicó nada.',
      'La tabla public.perfiles no calza con la función que crea el perfil de',
      'cada cuenta nueva (paso 3): con ella, nadie podría crearse una cuenta.',
      'Falta: ' || v_faltan || '.',
      'Columnas obligatorias sin valor por defecto, que la función no llena: '
        || v_obligadas || '.',
      'El insert de la función falla: ' || v_plan || '.',
      'Copia este mensaje completo a quien mantiene el sitio.');
  end if;
end $$;

-- Si la tabla ya existía, `create table if not exists` no cambia su valor
-- por defecto: se fija aquí (igual que reparacion-2026-12.sql, paso 7).
alter table public.perfiles alter column activo set default false;

-- 2) Función que devuelve el rol del usuario ACTUAL.
--    SECURITY DEFINER: corre como dueño de la tabla y evita recursión de RLS.
create or replace function public.mi_rol()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select rol from public.perfiles where id = auth.uid() and activo = true;
$$;

grant execute on function public.mi_rol() to authenticated;

-- 3) Al crear un usuario en Auth, se genera su perfil con el rol mínimo y
--    INACTIVO: sin acceso hasta que un admin/pastor lo active en el panel.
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

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.crear_perfil_nuevo();

-- 4) RLS de perfiles: cada quien lee el suyo; admin/pastor gestionan todos.
--    Nadie edita su propio perfil: se daría cualquier rol. Por eso
--    cerrar-politicas-abiertas.sql vuelve a crear estas dos con la MISMA
--    definición y borra cualquier otra política de perfiles (lo vigila
--    tests/unit/politicas-abiertas.test.ts).
alter table public.perfiles enable row level security;

drop policy if exists "perfiles_self_read" on public.perfiles;
create policy "perfiles_self_read" on public.perfiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "perfiles_admin_all" on public.perfiles;
create policy "perfiles_admin_all" on public.perfiles
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor'))
  with check (public.mi_rol() in ('admin', 'pastor'));

-- 5) Perfil para los usuarios que YA existen (rol mínimo por defecto).
--    Nacen INACTIVOS (activo es false por defecto): actívalos en el panel
--    (Usuarios). Los que ya tenían perfil no cambian.
insert into public.perfiles (id, correo, rol)
select id, email, 'lider' from auth.users
on conflict (id) do nothing;

-- 6) ⚠️ SEMBRADO DEL ADMINISTRADOR PRINCIPAL ⚠️
--    Reemplaza el correo por el del administrador y ejecuta. Sin esto,
--    quedarías como 'lider' INACTIVO, sin acceso al panel.
--    activo = true va explícito: por defecto los perfiles nacen inactivos.
insert into public.perfiles (id, nombre, correo, rol, activo)
select id, coalesce(raw_user_meta_data->>'name', email), email, 'admin', true
from auth.users
where email = 'REEMPLAZA_CON_TU_CORREO@ejemplo.com'
on conflict (id) do update set rol = 'admin', activo = true;

-- ===================================================================
--  7) RLS POR ROL en las tablas sensibles (reemplaza las anteriores)
-- ===================================================================

-- Fichas de miembros: admin, pastor, secretaría
drop policy if exists "miembros_admin" on public.miembros_iglesia;
drop policy if exists "miembros_rol" on public.miembros_iglesia;
create policy "miembros_rol" on public.miembros_iglesia
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'secretaria'))
  with check (public.mi_rol() in ('admin', 'pastor', 'secretaria'));

-- Tesorería: admin, pastor, tesorero
drop policy if exists "trx_fin_admin" on public.transacciones_financieras;
drop policy if exists "trx_fin_rol" on public.transacciones_financieras;
create policy "trx_fin_rol" on public.transacciones_financieras
  for all to authenticated
  using (public.mi_rol() in ('admin', 'pastor', 'tesorero'))
  with check (public.mi_rol() in ('admin', 'pastor', 'tesorero'));

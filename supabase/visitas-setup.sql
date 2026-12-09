-- Tabla para "Quiero visitar la iglesia" (formulario público /visita)
create table if not exists visitas_contacto (
  id          bigserial primary key,
  created_at  timestamptz default now(),
  nombre      text        not null,
  telefono    text        not null,
  cuando      text,
  mensaje     text,
  atendido    boolean     default false
);

alter table visitas_contacto enable row level security;

-- Visitantes anónimos pueden insertar (el form público)
create policy "visitas_insert_anon"
  on visitas_contacto for insert to anon
  with check (true);

-- Solo autenticados pueden leer, actualizar y eliminar
create policy "visitas_select_auth"
  on visitas_contacto for select to authenticated
  using (true);

create policy "visitas_update_auth"
  on visitas_contacto for update to authenticated
  using (true);

create policy "visitas_delete_auth"
  on visitas_contacto for delete to authenticated
  using (true);

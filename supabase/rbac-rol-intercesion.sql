-- ⚠️ OBSOLETO (dic 2026): inventario-bienes.sql ya deja la lista completa de
--    roles (con 'intercesion' y 'logistica'). Volver a correr este script la
--    deja SIN 'logistica' (ese rol ya no se podría asignar) o, si alguien ya
--    lo tiene, falla sin aplicar nada. NO lo vuelvas a correr en la base
--    actual; tampoco hace falta en una instalación desde cero. Si ya lo
--    corriste por error, vuelve a correr inventario-bienes.sql.
--    Ver supabase/README.md.

-- ===================================================================
--  Centro Cristiano Mieles · Agregar rol 'intercesion' al RBAC
--  Acceso: solo Peticiones de Oración + Dashboard.
--  Copia y pega en el SQL Editor de Supabase y ejecútalo.
-- ===================================================================

alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles
  add constraint perfiles_rol_check
  check (rol in ('admin', 'pastor', 'tesorero', 'lider', 'secretaria', 'intercesion'));

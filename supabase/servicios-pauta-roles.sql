-- ===================================================================
--  Centro Cristiano Mieles · Migración: roles de la pauta semanal
--  Agrega las columnas de cada rol a la tabla servicios_semanales.
--  Copia y pega TODO en el SQL Editor de Supabase y ejecútalo.
-- ===================================================================

ALTER TABLE public.servicios_semanales
  ADD COLUMN IF NOT EXISTS coordinador      text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS lec_biblica      text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS predicador       text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ofrenda          text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS portero          text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS dir_alabanza     text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS encargado_semana text NOT NULL DEFAULT '';

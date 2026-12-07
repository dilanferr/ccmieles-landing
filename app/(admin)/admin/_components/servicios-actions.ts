"use server";

import { createServerSupabase } from "@/src/utils/supabase-server";

export type ServicioInput = {
  dia: string;
  fecha: string | null;
  hora: string | null;
  actividad: string;
  encargado: string | null;
  coordinador: string;
  lec_biblica: string;
  predicador: string;
  ofrenda: string;
  portero: string;
  dir_alabanza: string;
  encargado_semana: string;
};

export type ServicioRow = {
  id: string;
  dia: string;
  fecha: string | null;
  hora: string | null;
  actividad: string;
  encargado: string | null;
  coordinador: string;
  lec_biblica: string;
  predicador: string;
  ofrenda: string;
  portero: string;
  dir_alabanza: string;
  encargado_semana: string;
};

export type Resultado<T = undefined> = {
  ok: boolean;
  error?: string;
  data?: T;
};

const COLS =
  "id, dia, fecha, hora, actividad, encargado, coordinador, lec_biblica, predicador, ofrenda, portero, dir_alabanza, encargado_semana";

async function getAdminClient() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? supabase : null;
}

export async function crearServicio(
  input: ServicioInput,
): Promise<Resultado<ServicioRow>> {
  const supabase = await getAdminClient();
  if (!supabase)
    return { ok: false, error: "Sesión expirada. Vuelve a iniciar sesión." };

  const dia = input.dia.trim();
  const actividad = input.actividad.trim();
  if (!dia || !actividad)
    return { ok: false, error: "El día y la actividad son obligatorios." };

  const { data, error } = await supabase
    .from("servicios_semanales")
    .insert({
      dia,
      fecha: input.fecha || null,
      hora: input.hora?.trim() || null,
      actividad,
      encargado: input.encargado?.trim() || null,
      coordinador: input.coordinador ?? "",
      lec_biblica: input.lec_biblica ?? "",
      predicador: input.predicador ?? "",
      ofrenda: input.ofrenda ?? "",
      portero: input.portero ?? "",
      dir_alabanza: input.dir_alabanza ?? "",
      encargado_semana: input.encargado_semana ?? "",
    })
    .select(COLS)
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as ServicioRow };
}

export async function actualizarServicio(
  id: string | number,
  input: ServicioInput,
): Promise<Resultado<ServicioRow>> {
  const supabase = await getAdminClient();
  if (!supabase)
    return { ok: false, error: "Sesión expirada. Vuelve a iniciar sesión." };

  const dia = input.dia.trim();
  const actividad = input.actividad.trim();
  if (!dia || !actividad)
    return { ok: false, error: "El día y la actividad son obligatorios." };

  const { data, error } = await supabase
    .from("servicios_semanales")
    .update({
      dia,
      fecha: input.fecha || null,
      hora: input.hora?.trim() || null,
      actividad,
      encargado: input.encargado?.trim() || null,
      coordinador: input.coordinador ?? "",
      lec_biblica: input.lec_biblica ?? "",
      predicador: input.predicador ?? "",
      ofrenda: input.ofrenda ?? "",
      portero: input.portero ?? "",
      dir_alabanza: input.dir_alabanza ?? "",
      encargado_semana: input.encargado_semana ?? "",
    })
    .eq("id", id)
    .select(COLS)
    .single();

  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as ServicioRow };
}

export async function eliminarServicio(
  id: string | number,
): Promise<Resultado> {
  const supabase = await getAdminClient();
  if (!supabase)
    return { ok: false, error: "Sesión expirada. Vuelve a iniciar sesión." };

  const { error } = await supabase
    .from("servicios_semanales")
    .delete()
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

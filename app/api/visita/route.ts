import { NextResponse } from "next/server";
import { createPublicClient } from "@/src/utils/supabase-public";
import { ipCliente } from "@/src/utils/visitante";
import { crearLimitador } from "@/src/utils/limite-ip";
import { recortar } from "@/src/utils/texto";
import { causa, errorParaLog } from "@/src/utils/error-bd";

// Rate-limit best-effort en memoria (por instancia serverless): 3 envíos por
// minuto por IP. Ver src/utils/limite-ip.ts.
const limitador = crearLimitador({ ventanaMs: 60_000, maxPorVentana: 3, maxClaves: 5000 });

const CUANDO_VALIDOS = [
  "proximo-miercoles",
  "proximo-viernes",
  "proximo-domingo",
  "cualquier-dia",
];

const MIN_LLENADO_MS = 3000;

/**
 * ¿Tiempo de llenado sospechoso? `dt` es cuánto estuvo abierto el formulario,
 * medido con el reloj del propio navegador: bajo 3 s es un bot, y no hay
 * límite superior (dejar la pestaña abierta horas es normal). Antes se restaba
 * `t` (la hora del navegador) a la del servidor: un reloj adelantado o una
 * pestaña abierta más de 2 h descartaban en silencio envíos reales mientras
 * la persona veía "¡Nos vemos pronto!". La regla de `t` queda sólo para
 * formularios antiguos en caché que aún no mandan `dt`.
 */
function tiempoSospechoso(body: { dt?: unknown; t?: unknown }): boolean {
  if (typeof body.dt === "number" && Number.isFinite(body.dt)) {
    return body.dt < MIN_LLENADO_MS;
  }
  const t0 = Number(body.t);
  const ms = Number.isFinite(t0) && t0 > 0 ? Date.now() - t0 : 0;
  return ms < MIN_LLENADO_MS || ms > 2 * 60 * 60 * 1000;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  // Honeypot
  if (recortar(body.website, 100) !== "") return NextResponse.json({ ok: true });

  // Timing (mín 3 s): descarte silencioso, para no enseñarle la regla al bot.
  // El aviso en los logs no lleva ningún dato de la persona.
  if (tiempoSospechoso(body)) {
    console.warn("[visita] descarte por tiempo");
    return NextResponse.json({ ok: true });
  }

  // Rate limit
  // Detrás de Cloudflare, x-forwarded-for es la IP del nodo (compartida).
  const ip = ipCliente(req.headers);
  if (limitador.limitado(ip)) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  // Los mismos topes que el maxLength de cada campo en VisitaForm.
  const nombre = recortar(body.nombre, 80);
  const telefono = recortar(body.telefono, 20);
  const cuando = recortar(body.cuando, 40);
  const mensaje = recortar(body.mensaje, 500);

  if (!nombre || !telefono) {
    return NextResponse.json({ error: "campos-incompletos" }, { status: 400 });
  }
  if (cuando && !CUANDO_VALIDOS.includes(cuando)) {
    return NextResponse.json({ error: "cuando-invalido" }, { status: 400 });
  }

  try {
    const supabase = createPublicClient();
    const { error } = await supabase.from("visitas_contacto").insert({
      nombre,
      telefono,
      cuando: cuando || null,
      mensaje: mensaje || null,
      atendido: false,
    });
    if (error) {
      // Sólo el código y, si no puede traer valores, el mensaje: un 22P02,
      // 22003 o P0001 copiaría el nombre, el teléfono o el mensaje a los logs.
      console.error("[visita] insert:", ...errorParaLog(error));
      return NextResponse.json({ error: "insert-failed" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[visita] inesperado:", causa(e));
    return NextResponse.json({ error: "insert-failed" }, { status: 502 });
  }
}

import { NextResponse, after } from "next/server";
import { createPublicClient } from "@/src/utils/supabase-public";
import { ipCliente } from "@/src/utils/visitante";
import { crearLimitador } from "@/src/utils/limite-ip";
import { recortar } from "@/src/utils/texto";
import { causa, errorParaLog } from "@/src/utils/error-bd";
import { MOTIVOS_ORACION } from "@/app/data/iglesia";
import { contactoDePeticion } from "@/app/(admin)/admin/_components/peticion-contacto";
import { enviarAvisoPeticion, type DatosAviso } from "./aviso";

/**
 * Recepción de peticiones de oración del formulario público (M2 · anti-spam).
 * El envío pasa por aquí (no por un insert anónimo directo) para poder validar
 * server-side: honeypot, tiempo mínimo de llenado, saneado de longitudes y un
 * rate-limit best-effort. Luego inserta con el cliente anónimo (la RLS permite
 * el insert público). No expone datos ni requiere sesión.
 *
 * Contacto opcional: sólo si la persona marcó «Me gustaría que me contacten
 * para orar conmigo o acompañarme» llega `contactar: true`, con su
 * WhatsApp/celular (`telefono`) y/o su `correo`. Debe venir al menos uno y lo
 * escrito tiene que ser válido. Sin ese consentimiento expreso no se guarda
 * ningún dato de contacto (Ley 19.628 rige hoy; su reforma (Ley 21.719) rige
 * desde el 15-10-2027 (Ley 21.855)).
 *
 * Cada petición guardada se avisa por correo al equipo pastoral (./aviso.ts)
 * después de responder: el correo nunca retrasa ni hace fallar el envío. Los
 * logs nunca incluyen la petición, el nombre ni el contacto (ver errorParaLog
 * en src/utils/error-bd.ts).
 *
 *   POST /api/peticion  body: { nombre, apellido, motivo, descripcion,
 *                               contactar, telefono, correo, website, t, dt }
 *   contactar: boolean (true sólo con la casilla marcada); telefono y correo:
 *   texto, pueden venir vacíos. dt: ms que el formulario estuvo abierto,
 *   medidos en el navegador; t: hora del navegador al abrirlo (formularios
 *   antiguos en caché sólo mandan t).
 */

// Rate-limit best-effort en memoria (por instancia serverless): 5 envíos por
// minuto por IP. Ver src/utils/limite-ip.ts.
const limitador = crearLimitador({ ventanaMs: 60_000, maxPorVentana: 5, maxClaves: 5000 });

const MIN_LLENADO_MS = 3000;
const MAX_LLENADO_SIN_DT_MS = 2 * 60 * 60 * 1000;

/**
 * ¿Tiempo de llenado sospechoso? `dt` es cuánto estuvo abierto el formulario,
 * medido con el reloj del propio navegador: bajo 3 s es un bot, y no hay
 * límite superior (dejar la pestaña abierta horas es normal). Antes se restaba
 * `t` (la hora del navegador) a la del servidor: un reloj desfasado o una
 * pestaña abierta más de 2 h descartaban en silencio peticiones reales
 * mientras la persona veía "Tu petición fue recibida". La regla de `t` queda
 * sólo para formularios antiguos en caché que aún no mandan `dt`.
 */
function tiempoSospechoso(body: { dt?: unknown; t?: unknown }): boolean {
  if (typeof body.dt === "number" && Number.isFinite(body.dt)) {
    return body.dt < MIN_LLENADO_MS;
  }
  const t0 = Number(body.t);
  const ms = Number.isFinite(t0) && t0 > 0 ? Date.now() - t0 : 0;
  return ms < MIN_LLENADO_MS || ms > MAX_LLENADO_SIN_DT_MS;
}

// Errores de PostgREST cuando la tabla aún no tiene las columnas de contacto
// (falta correr supabase/peticiones-contacto.sql): PGRST204 = la columna no
// está en el caché del esquema; 42703 = la columna no existe.
const COLUMNA_FALTANTE = new Set(["PGRST204", "42703"]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  // 1) Honeypot: campo trampa oculto. Si viene lleno, es un bot → éxito falso
  //    (no revelamos la trampa para no ayudar al atacante a evadirla).
  if (recortar(body.website, 100) !== "") {
    return NextResponse.json({ ok: true });
  }

  // 2) Timing: llenar el formulario en <3 s es de bot. Descarte silencioso,
  //    para no enseñarle la regla al bot. El aviso en los logs permite ver si
  //    se descartan envíos reales (sin ningún dato de la persona).
  if (tiempoSospechoso(body)) {
    console.warn("[peticion] descarte por tiempo");
    return NextResponse.json({ ok: true });
  }

  // 3) Rate-limit best-effort por IP.
  // Detrás de Cloudflare, x-forwarded-for es la IP del nodo (compartida).
  const ip = ipCliente(req.headers);
  if (limitador.limitado(ip)) {
    return NextResponse.json({ error: "rate-limited" }, { status: 429 });
  }

  // 4) Validación + saneado de longitudes (los mismos topes que el maxLength
  //    de cada campo en PrayerForm).
  const nombre = recortar(body.nombre, 80);
  const apellido = recortar(body.apellido, 80);
  const motivo = recortar(body.motivo, 80);
  const descripcion = recortar(body.descripcion, 2000);
  if (!nombre || !apellido || !descripcion) {
    return NextResponse.json({ error: "campos-incompletos" }, { status: 400 });
  }
  if (!(MOTIVOS_ORACION as readonly string[]).includes(motivo)) {
    return NextResponse.json({ error: "motivo-invalido" }, { status: 400 });
  }

  // 5) Contacto opcional: sólo con la casilla marcada y con al menos un dato
  //    válido. Un dato escrito pero inválido se rechaza para que lo corrijan.
  const c = contactoDePeticion(body);
  if (!c.ok) {
    return NextResponse.json({ error: "contacto-invalido" }, { status: 400 });
  }

  // 6) Insert (cliente anónimo; la RLS permite el insert público). Las
  //    columnas de contacto sólo viajan si la persona aceptó: así, sin
  //    contacto, la ruta funciona aunque producción aún no las tenga.
  const base = { nombre, apellido, motivo, descripcion, leido: false };
  const conContacto = c.contacto.acepta;
  const fila = conContacto
    ? {
        ...base,
        acepta_contacto: true,
        telefono: c.contacto.telefono,
        correo: c.contacto.correo,
      }
    : base;
  try {
    const supabase = createPublicClient();
    let { error } = await supabase.from("peticiones_oracion").insert(fila);
    if (error && conContacto && COLUMNA_FALTANTE.has(error.code)) {
      // Producción sin las columnas nuevas: se guarda la petición sin el
      // contacto (una sola vez) y el contacto igual llega en el correo.
      console.error(
        "[peticion] faltan columnas de contacto; correr supabase/peticiones-contacto.sql:",
        error.code,
      );
      ({ error } = await supabase.from("peticiones_oracion").insert(base));
    }
    if (error) {
      console.error("[peticion] insert:", ...errorParaLog(error));
      return NextResponse.json({ error: "insert-failed" }, { status: 502 });
    }
  } catch (e) {
    console.error("[peticion] inesperado:", causa(e));
    return NextResponse.json({ error: "insert-failed" }, { status: 502 });
  }

  // 7) Aviso por correo al equipo pastoral con after(): corre cuando la
  //    respuesta ya se envió. Sólo se avisa una petición guardada (los
  //    descartes anti-spam y los inserts fallidos no llegan aquí).
  const aviso: DatosAviso = {
    nombre,
    apellido,
    motivo,
    descripcion,
    contacto: c.contacto,
    recibida: new Date(),
  };
  try {
    after(() => enviarAvisoPeticion(aviso));
  } catch (e) {
    // Sin correo, pero la petición ya quedó guardada: responder un error
    // haría que la persona la enviara de nuevo.
    console.error("[peticion] aviso por correo:", causa(e));
  }
  return NextResponse.json({ ok: true });
}

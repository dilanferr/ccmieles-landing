import { IGLESIA } from "@/app/data/iglesia";
import {
  enlaceWhatsAppPeticion,
  formatearTelefono,
  nombreParaSaludo,
  normalizarCorreo,
  type ContactoPeticion,
} from "@/app/(admin)/admin/_components/peticion-contacto";

/**
 * Aviso por correo de cada petición nueva al equipo pastoral, vía la API de
 * Resend (https://resend.com). Queda inactivo hasta configurar en Vercel:
 *   RESEND_API_KEY         clave de la API (re_…)
 *   AVISO_PETICIONES_PARA  destinatarios, separados por coma
 *   AVISO_PETICIONES_DE    remitente, p. ej. "Peticiones CCM <peticiones@ccmieles.cl>"
 *                          (dominio verificado en Resend; si falta se usa el de
 *                          pruebas de Resend, que sólo entrega al dueño de la cuenta)
 *
 * El correo lleva datos personales y quizás sensibles (salud, fe): el asunto
 * no revela nada y los logs nunca incluyen el contenido.
 */

export type DatosAviso = {
  nombre: string;
  apellido: string;
  motivo: string;
  descripcion: string;
  contacto: ContactoPeticion;
  recibida: Date;
};

export type ResultadoAviso = "enviado" | "sin-configurar" | "limitado" | "error";

const REMITENTE_PRUEBAS = "Peticiones CCM <onboarding@resend.dev>";
const ASUNTO = "🙏 Nueva petición de oración";

/**
 * Destinatarios válidos (sin repetir, máx. 10) desde la variable de entorno.
 * También acepta "Nombre <correo>", el mismo formato del remitente: antes ese
 * formato dejaba el aviso "sin-configurar" sin que nadie lo notara.
 */
export function destinatariosAviso(raw: string | undefined): string[] {
  const lista = (raw ?? "")
    .split(/[,;\s<>]+/)
    .map(normalizarCorreo)
    .filter((c): c is string => Boolean(c));
  return [...new Set(lista)].slice(0, 10);
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

/**
 * Nombre y apellido. El formulario exige ambos, así que quien prefiere no
 * darlos escribe "Anónimo", "N/N" o "-": esos se omiten (no "Anónimo Anónimo").
 */
function nombreCompleto(d: DatosAviso): string {
  return (
    [d.nombre, d.apellido]
      .map((s) => s.trim())
      .filter((s) => nombreParaSaludo(s) !== null)
      .join(" ") || "Anónimo"
  );
}

function fechaChile(d: Date): string {
  return new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    dateStyle: "full",
    timeStyle: "short",
  }).format(d);
}

export function construirAviso(d: DatosAviso): { subject: string; html: string; text: string } {
  const quien = nombreCompleto(d);
  const cuando = fechaChile(d.recibida);
  const panel = `${IGLESIA.url}/admin`;
  const wa = d.contacto.acepta ? enlaceWhatsAppPeticion(d.contacto.telefono, d.nombre) : null;
  const tel = d.contacto.telefono ? formatearTelefono(d.contacto.telefono) : null;
  const correo = d.contacto.acepta ? d.contacto.correo : null;
  // La dirección va codificada (RFC 6068): un correo raro pero válido como
  // "x?bcc=otro%40dominio.cl&a=@b.cl" no puede agregar destinatarios ocultos
  // a la respuesta del equipo pastoral.
  const mailto = correo
    ? `mailto:${encodeURIComponent(correo).replace(/%40/g, "@")}` +
      `?subject=${encodeURIComponent(`Tu petición de oración · ${IGLESIA.nombre}`)}`
    : null;

  const text = [
    "Nueva petición de oración",
    "",
    `Nombre: ${quien}`,
    `Motivo: ${d.motivo}`,
    `Recibida: ${cuando}`,
    "",
    "Petición:",
    d.descripcion,
    "",
    d.contacto.acepta
      ? [
          "Pidió que lo contacten:",
          tel ? `  WhatsApp / teléfono: ${tel}${wa ? ` (${wa})` : ""}` : null,
          correo ? `  Correo: ${correo}` : null,
        ]
          .filter(Boolean)
          .join("\n")
      : "No dejó datos de contacto.",
    "",
    `Panel: ${panel}`,
    "",
    "Confidencial: contiene datos personales y posiblemente sensibles (Ley N° 19.628).",
    "No lo reenvíes fuera del equipo pastoral.",
  ].join("\n");

  const fila = (k: string, v: string) =>
    `<tr><td style="padding:4px 12px 4px 0;color:#64748b;white-space:nowrap;vertical-align:top">${k}</td>` +
    `<td style="padding:4px 0;color:#0f172a;font-weight:600">${v}</td></tr>`;
  const boton = (href: string, texto: string, color: string) =>
    `<a href="${esc(href)}" style="display:inline-block;margin:4px 8px 4px 0;padding:10px 16px;` +
    `border-radius:999px;background:${color};color:#ffffff;text-decoration:none;font-weight:600">${texto}</a>`;

  const contactoHtml = d.contacto.acepta
    ? `<p style="margin:0 0 8px;color:#0f172a;font-weight:700">Pidió que lo contacten</p>` +
      (tel ? `<p style="margin:0 0 4px;color:#334155">WhatsApp / teléfono: <strong>${esc(tel)}</strong></p>` : "") +
      (correo ? `<p style="margin:0 0 8px;color:#334155">Correo: <strong>${esc(correo)}</strong></p>` : "") +
      (wa ? boton(wa, "Escribir por WhatsApp", "#16a34a") : "") +
      (mailto ? boton(mailto, "Responder por correo", "#1d4ed8") : "")
    : `<p style="margin:0;color:#64748b">No dejó datos de contacto.</p>`;

  const html = `<!doctype html>
<html lang="es"><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
  <div style="background:#ffffff;border-radius:16px;padding:24px;border:1px solid #e2e8f0">
    <h1 style="margin:0 0 16px;font-size:20px;color:#0f172a">Nueva petición de oración</h1>
    <table style="border-collapse:collapse;font-size:14px;margin-bottom:16px">
      ${fila("Nombre", esc(quien))}
      ${fila("Motivo", esc(d.motivo))}
      ${fila("Recibida", esc(cuando))}
    </table>
    <div style="background:#f8fafc;border-radius:12px;padding:16px;margin-bottom:16px;font-size:14px;line-height:1.6;color:#1e293b;white-space:pre-wrap">${esc(d.descripcion)}</div>
    <div style="border-top:1px solid #e2e8f0;padding-top:16px;margin-bottom:16px;font-size:14px">${contactoHtml}</div>
    ${boton(panel, "Abrir el panel de peticiones", "#0f172a")}
  </div>
  <p style="margin:16px 8px 0;font-size:12px;line-height:1.5;color:#64748b">
    Confidencial: este correo contiene datos personales y posiblemente sensibles
    (Ley N° 19.628).
    No lo reenvíes fuera del equipo pastoral.
  </p>
</div>
</body></html>`;

  return { subject: ASUNTO, html, text };
}

// Tope por instancia del servidor: si alguien inunda el formulario, las
// peticiones se guardan igual pero no se envían cientos de correos.
const VENTANA_MS = 60 * 60 * 1000;
const MAX_AVISOS = 30;
let enviados: number[] = [];

export async function enviarAvisoPeticion(
  d: DatosAviso,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<ResultadoAviso> {
  const clave = env.RESEND_API_KEY?.trim();
  const para = destinatariosAviso(env.AVISO_PETICIONES_PARA);
  if (!clave || para.length === 0) return "sin-configurar";

  const ahora = Date.now();
  enviados = enviados.filter((t) => ahora - t < VENTANA_MS);
  if (enviados.length >= MAX_AVISOS) return "limitado";
  enviados.push(ahora);

  // Nunca la clave en los logs: fetch la copia en su mensaje de error si trae
  // un carácter inválido (p. ej. un salto de línea al pegarla en Vercel).
  const sinClave = (s: string) => s.split(clave).join("[RESEND_API_KEY]");

  // Todo dentro del try: corre en after(), así que nunca debe rechazar.
  try {
    const { subject, html, text } = construirAviso(d);
    const r = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.AVISO_PETICIONES_DE?.trim() || REMITENTE_PRUEBAS,
        to: para,
        subject,
        html,
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      // El cuerpo de error de Resend no trae la petición: es seguro loguearlo.
      const detalle = sinClave(await r.text().catch(() => "")).slice(0, 300);
      console.error("[peticion] aviso por correo:", r.status, detalle);
      return "error";
    }
    return "enviado";
  } catch (e) {
    // Sólo el mensaje de un Error: otro valor lanzado podría traer el contenido.
    const causa = e instanceof Error ? e.message : "error desconocido";
    console.error("[peticion] aviso por correo:", sinClave(causa).slice(0, 300));
    return "error";
  }
}

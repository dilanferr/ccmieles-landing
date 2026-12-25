/**
 * Peticiones de oración, lógica pura y testeable: el contacto opcional
 * (validación del formulario público, saludo y enlace de WhatsApp para el
 * equipo pastoral) y la exportación a CSV del panel. La usan /api/peticion,
 * el aviso por correo, el formulario y el panel.
 *
 * El contacto sólo existe si la persona marcó «Me gustaría que me contacten
 * para orar conmigo o acompañarme» y dejó al menos un dato válido
 * (consentimiento expreso: la petición puede incluir datos sensibles; Ley
 * 19.628 rige hoy; su reforma (Ley 21.719) rige desde el 15-10-2027 (Ley
 * 21.855)). La BD lo refuerza con un CHECK.
 */
import { BOM, filaCsv } from "@/src/utils/csv";
import { MINISTERIO, construirWaLink, normalizarTelefono } from "./wa";

export type ContactoPeticion = {
  acepta: boolean;
  /** Formato internacional sólo dígitos (56912345678), apto para wa.me. */
  telefono: string | null;
  correo: string | null;
};

export const SIN_CONTACTO: ContactoPeticion = {
  acepta: false,
  telefono: null,
  correo: null,
};

const CORREO_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;

// Caracteres de control (Unicode Cc: NUL, BEL, DEL, U+0085…). Ningún correo
// real los lleva, y el CHECK de la BD sólo excluye [:space:] (con collate "C",
// los espacios ASCII): el resto llegaría a la tabla, al aviso y al CSV. Un NUL,
// además, ni siquiera cabe en un text: el insert falla y la petición se pierde.
const CONTROL_RE = /\p{Cc}/u;

// Marcas invisibles de formato (Unicode Cf): WhatsApp envuelve el número en
// U+202A…U+202C al copiarlo y algunos sitios cuelan espacios de ancho cero.
// Se quitan antes de validar: si no, el "+" del código de país no se ve.
const INVISIBLES_RE = /\p{Cf}/gu;

/** Texto sin marcas invisibles ni espacios en los extremos. */
const limpio = (v: unknown) => String(v ?? "").replace(INVISIBLES_RE, "").trim();

/**
 * Correo en minúsculas, o null si no parece válido (máx. 120 caracteres, sin
 * caracteres de control).
 */
export function normalizarCorreo(raw: unknown): string | null {
  const s = limpio(raw).toLowerCase();
  if (!s || s.length > 120 || CONTROL_RE.test(s) || !CORREO_RE.test(s)) return null;
  return s;
}

/**
 * Teléfono para WhatsApp: el saneo de wa.ts y, si es de Chile (56), con los 9
 * dígitos que tiene todo número chileno. Sin este control, un dígito de menos
 * o de más, el formato antiguo de 8 dígitos o un número extranjero escrito sin
 * "+" (al que wa.ts antepone 56) se guardaban como un número equivocado.
 */
function telefonoDeContacto(raw: string): string | null {
  const t = normalizarTelefono(raw);
  if (!t || (t.startsWith("56") && t.length !== 11)) return null;
  return t;
}

/**
 * Contacto a guardar según lo enviado por el formulario. Un dato escrito pero
 * inválido es un error: es mejor pedir que lo corrijan que perder la forma de
 * contactar a la persona.
 */
export function contactoDePeticion(body: {
  contactar?: unknown;
  telefono?: unknown;
  correo?: unknown;
}): { ok: true; contacto: ContactoPeticion } | { ok: false } {
  if (body.contactar !== true) return { ok: true, contacto: SIN_CONTACTO };
  const telRaw = limpio(body.telefono).slice(0, 30);
  const corRaw = limpio(body.correo).slice(0, 160);
  const telefono = telRaw ? telefonoDeContacto(telRaw) : null;
  const correo = corRaw ? normalizarCorreo(corRaw) : null;
  if ((telRaw && !telefono) || (corRaw && !correo) || (!telefono && !correo)) {
    return { ok: false };
  }
  return { ok: true, contacto: { acepta: true, telefono, correo } };
}

// "Anónimo", "anonima", "N/N", "N.N.", "-", "xxx", "sin nombre"…
const ANONIMO_RE = /^(an[oó]nim[oa]s?|n\.?\s*\/?\s*n\.?|-+|\.+|x+|sin\s+nombre)$/i;

/** Primer nombre para saludar, o null si la persona no lo quiso dar. */
export function nombreParaSaludo(nombre: string | null | undefined): string | null {
  const n = (nombre ?? "").trim();
  if (!n || ANONIMO_RE.test(n)) return null;
  return n.split(/\s+/)[0];
}

export function mensajeWhatsAppPeticion(nombre: string | null | undefined): string {
  const quien = nombreParaSaludo(nombre);
  return (
    `Hola${quien ? ` ${quien}` : ""} 🙏 Te escribimos de ${MINISTERIO}. ` +
    "Recibimos tu petición de oración y queremos que sepas que estamos orando por ti. " +
    "¿Te gustaría que conversemos o que oremos juntos?"
  );
}

/** Enlace wa.me con el saludo listo, o null si no hay teléfono. */
export function enlaceWhatsAppPeticion(
  telefono: string | null | undefined,
  nombre: string | null | undefined,
): string | null {
  return construirWaLink(telefono ?? null, mensajeWhatsAppPeticion(nombre));
}

/** "56912345678" → "+56 9 1234 5678"; otros números: "+" y los dígitos. */
export function formatearTelefono(t: string): string {
  const m = /^56(9)(\d{4})(\d{4})$/.exec(t);
  return m ? `+56 ${m[1]} ${m[2]} ${m[3]}` : `+${t}`;
}

// ---------- Exportación a CSV (panel) ----------

/** Lo que el panel exporta de cada petición. */
export type PeticionCsv = {
  nombre: string | null;
  apellido: string | null;
  motivo: string | null;
  descripcion: string | null;
  leido: boolean;
  acepta_contacto: boolean;
  /** Sólo dígitos con código de país (56912345678); va legible al CSV. */
  telefono: string | null;
  correo: string | null;
};

/**
 * Texto del CSV de peticiones del panel, con BOM. Con `conContacto` (la BD ya
 * tiene las columnas de contacto) suma "Pidió contacto", "Teléfono" y
 * "Correo"; sin ellas no se sabe quién pidió contacto y no se inventa un "No".
 * Cada celda pasa por celdaCsv (src/utils/csv.ts): lo que una planilla leería
 * como fórmula queda como texto.
 */
export function csvPeticiones(
  peticiones: readonly PeticionCsv[],
  conContacto: boolean,
): string {
  const cabecera = ["Nombre", "Apellido", "Motivo", "Descripción", "Estado"];
  if (conContacto) cabecera.push("Pidió contacto", "Teléfono", "Correo");
  const filas = peticiones.map((p) =>
    filaCsv([
      p.nombre,
      p.apellido,
      p.motivo,
      p.descripcion,
      p.leido ? "Atendida" : "Nueva",
      ...(conContacto
        ? [
            p.acepta_contacto ? "Sí" : "No",
            p.telefono ? formatearTelefono(p.telefono) : "",
            p.correo,
          ]
        : []),
    ]),
  );
  return BOM + [filaCsv(cabecera), ...filas].join("\n");
}

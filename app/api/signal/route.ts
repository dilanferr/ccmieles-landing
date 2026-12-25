import { createPublicClient } from "@/src/utils/supabase-public";
import { esBot, geoVisitante, ipCliente, origenGeo } from "@/src/utils/visitante";
import { recortar } from "@/src/utils/texto";

/**
 * Endpoint de tracking de primera parte (nombre neutro para no ser bloqueado
 * por adblockers/Brave/uBlock, que sí bloquean rutas con "track"/"analytics").
 * Registra vistas de página y eventos de interacción, enriqueciendo con país y
 * ciudad aproximados (ver src/utils/visitante.ts), sin guardar IP ni PII.
 * Para el visitante falla en silencio (no rompe el sitio); los errores de la
 * BD quedan en los logs de Vercel con el prefijo "[signal]".
 *
 *   POST /api/signal
 *   body: { type: "page_view" | "event", path, session_id, referrer?, device?,
 *           name?, meta?, duration_ms?, utm_source?, utm_medium?, utm_campaign? }
 *
 * `path` debe ser una ruta del sitio ("/eventos"); si no, la señal se descarta
 * (los paneles agrupan por ruta, y "__proto__" o "constructor" los romperían).
 * Un evento también se descarta si `name` falta o queda vacío al quitarle los
 * espacios. Los demás textos son opcionales: si no son texto o quedan vacíos
 * se guardan como null, nunca como "".
 * Del referrer sólo se guarda el sitio ("https://mail.google.com/"): la ruta y
 * la consulta pueden traer datos de la persona, y el origen sólo usa el dominio.
 *
 * Cada clave que se inserta debe existir como columna en producción: la
 * prueba tests/unit/signal-columnas.test.ts lo verifica contra supabase/*.sql.
 *
 * Cada respuesta, también las que descartan la señal, trae la cabecera
 * `x-ccm-geo`: "cloudflare" si la petición pasó de verdad por Cloudflare y se
 * usan sus cabeceras cf-* (ubicación e IP del rate-limit), "vercel" si se usa
 * lo que entrega Vercel (ver origenGeo en src/utils/visitante.ts). No lleva
 * datos de la persona. Sirve para comprobar en producción qué rama se toma
 * sin insertar nada, porque un User-Agent de bot se descarta:
 *   curl -si -X POST -A verificacion-bot https://www.ccmieles.cl/api/signal
 * (en Windows PowerShell usar curl.exe: `curl` ahí es Invoke-WebRequest).
 */

// Rate-limit en memoria (por instancia serverless; best-effort):
//  · por IP, alto: detrás de una misma IP navegan muchas personas (wifi de la
//    iglesia, un colegio, operadores móviles con CGNAT);
//  · por sesión (pestaña), bajo: una persona no genera 60 señales por minuto.
const VENTANA_MS = 60_000;
const MAX_POR_IP = 1200;
const MAX_POR_SESION = 60;
const MAX_CLAVES = 5000;
const contadores = new Map<string, { n: number; reset: number }>();

function permitido(clave: string, max: number, ahora: number): boolean {
  if (contadores.size > MAX_CLAVES) {
    for (const [k, v] of contadores) if (ahora > v.reset) contadores.delete(k);
    if (contadores.size > MAX_CLAVES) contadores.clear();
  }
  const e = contadores.get(clave);
  if (!e || ahora > e.reset) {
    contadores.set(clave, { n: 1, reset: ahora + VENTANA_MS });
    return true;
  }
  if (e.n >= max) return false;
  e.n++;
  return true;
}

// .env.local apunta a la BD de producción: las visitas de `next dev` sólo se
// registran si se pide explícitamente con TRACK_LOCAL=1.
const ORIGENES = new Set(["https://ccmieles.cl", "https://www.ccmieles.cl"]);
if (process.env.TRACK_LOCAL === "1") {
  ORIGENES.add("http://localhost:3000");
  ORIGENES.add("http://localhost:3001");
}

/**
 * Texto acotado (sin cortar un emoji por la mitad) y sin espacios en los
 * extremos (también tabs, saltos o NBSP). Lo que no es texto, o queda vacío
 * (p. ej. sólo espacios), es null: nunca se guarda "".
 */
const texto = (v: unknown, n: number): string | null =>
  typeof v === "string" ? recortar(v, n) || null : null;

/** Ruta del sitio: "/…" (no "//…", que sería otro dominio). */
const esRuta = (v: unknown): v is string =>
  typeof v === "string" && v.startsWith("/") && !v.startsWith("//");

/**
 * Sólo "esquema://host/" del referrer. No se usa `u.origin`: para
 * "android-app://com.google.android.gm/" es "null", y fuente-trafico.ts
 * reconoce las apps por ese host.
 */
const soloSitio = (v: unknown): string | null => {
  try {
    const u = new URL(String(v));
    return u.host ? u.protocol + "//" + u.host + "/" : null;
  } catch {
    return null;
  }
};

const MAX_INT4 = 2_147_483_647; // duration_ms es int en Postgres

/** meta de un evento: sólo objetos pequeños (la columna es jsonb). */
function metaSegura(meta: unknown): Record<string, unknown> {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return {};
  try {
    return JSON.stringify(meta).length <= 1000
      ? (meta as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Valida y guarda la señal. Devuelve sólo el estado HTTP: la respuesta la arma
 * POST, para que ninguna salida (tampoco una que se agregue después) quede
 * sin la cabecera x-ccm-geo.
 */
async function registrar(req: Request): Promise<204 | 429> {
  const h = req.headers;

  // Rechaza orígenes externos (peticiones fuera del sitio propio).
  const origin = h.get("origin") || "";
  if (origin && !ORIGENES.has(origin)) return 204;

  const ahora = Date.now();
  if (!permitido(`ip:${ipCliente(h)}`, MAX_POR_IP, ahora)) return 429;

  // Filtro de bots/crawlers: aunque Googlebot renderiza JS y puede disparar
  // el tracker, no queremos que infle "visitas" ni "Directo".
  if (esBot(h.get("user-agent"))) return 204;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || !esRuta(body.path)) return 204;

  // Un evento sin nombre (o con uno de puros espacios) no dice qué pasó: se
  // descarta, igual que una ruta inválida, y no se cuenta como vista.
  const esEvento = body.type === "event";
  const nombre = esEvento ? texto(body.name, 60) : null;
  if (esEvento && !nombre) return 204;

  const sessionId = texto(body.session_id, 80);
  if (sessionId && !permitido(`s:${sessionId}`, MAX_POR_SESION, ahora)) return 429;

  const { country, city } = geoVisitante(h);
  const supabase = createPublicClient();
  const base = {
    // Empieza con "/" (esRuta), así que recortada nunca queda vacía.
    path: recortar(body.path, 200),
    session_id: sessionId,
    referrer: texto(soloSitio(body.referrer), 300),
    device: texto(body.device, 20),
    country,
    city,
  };

  // El visitante nunca ve el error (siempre 204), pero queda en los logs de
  // Vercel: una columna faltante en producción pasó meses sin detectarse.
  if (esEvento) {
    const { error } = await supabase.from("page_events").insert({
      ...base,
      name: nombre,
      meta: metaSegura(body.meta),
    });
    if (error) console.error("[signal] page_events:", error.code, error.message);
  } else {
    // Se redondea ANTES de validar: 2147483647.6 redondeado ya no cabe.
    const ms = typeof body.duration_ms === "number" ? Math.round(body.duration_ms) : NaN;
    const { error } = await supabase.from("page_views").insert({
      ...base,
      duration_ms: ms >= 0 && ms <= MAX_INT4 ? ms : null,
      // UTM: sólo llegan en la 1ª vista de la sesión (atribución de campañas).
      utm_source: texto(body.utm_source, 60),
      utm_medium: texto(body.utm_medium, 60),
      utm_campaign: texto(body.utm_campaign, 120),
    });
    if (error) console.error("[signal] page_views:", error.code, error.message);
  }

  return 204;
}

export async function POST(req: Request) {
  let status: 204 | 429;
  try {
    status = await registrar(req);
  } catch (e) {
    console.error("[signal] inesperado:", e instanceof Error ? e.message : e);
    status = 204;
  }
  // Sólo "cloudflare" o "vercel" (ver el comentario al inicio del archivo).
  return new Response(null, {
    status,
    headers: { "x-ccm-geo": origenGeo(req.headers) },
  });
}

import { esIpCloudflare } from "@/src/utils/ip-cloudflare";

/**
 * Datos del visitante para los endpoints públicos (/api/signal, /api/visita,
 * /api/peticion). La IP sólo se usa para el rate-limit en memoria: nunca se
 * guarda.
 *
 * El dominio pasa por Cloudflare antes de llegar a Vercel. En ese caso
 * `x-forwarded-for` y `x-vercel-ip-*` describen el nodo de Cloudflare, no al
 * visitante: todas las visitas parecerían venir de unas pocas IPs (y de la
 * ciudad del nodo). La IP real llega en `cf-connecting-ip` y el país en
 * `cf-ipcountry`; la ciudad (`cf-ipcity`) sólo si en Cloudflare está activa la
 * regla "Add visitor location headers". Si el proxy se desactiva (DNS only),
 * se vuelve a usar lo que entrega Vercel.
 *
 * Las cabeceras cf-* sólo se aceptan si la conexión llegó desde una IP de
 * Cloudflare (ver ip-cloudflare.ts) y trae `cf-connecting-ip`. Quien entra
 * directo a Vercel (p. ej. por *.vercel.app) puede mandarlas inventadas: otro
 * país, o una IP distinta en cada envío para esquivar el rate-limit. En ese
 * caso se usa lo que entrega Vercel.
 */

type Cabeceras = Pick<Headers, "get">;

/**
 * IP que se conectó a Vercel. Vercel reescribe x-real-ip y x-forwarded-for
 * (quien llama no puede fijarlas): detrás de Cloudflare es un nodo de
 * Cloudflare; entrando directo, el propio visitante.
 */
function ipConexion(h: Cabeceras): string {
  return (
    h.get("x-real-ip")?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    ""
  );
}

/** IP real del visitante si la petición pasó de verdad por Cloudflare. */
function ipViaCloudflare(h: Cabeceras): string | null {
  const ip = h.get("cf-connecting-ip")?.trim();
  return ip && esIpCloudflare(ipConexion(h)) ? ip : null;
}

/** IP del visitante (sólo para limitar peticiones; no se almacena). */
export function ipCliente(h: Cabeceras): string {
  return ipViaCloudflare(h) ?? (ipConexion(h) || "anon");
}

/**
 * De dónde salen la ubicación y la IP de esta petición: "cloudflare" si se
 * cree en sus cabeceras cf-* (llegó desde un nodo de Cloudflare y trae
 * cf-connecting-ip), "vercel" si se usa lo que entrega Vercel. Es la decisión
 * de geoVisitante e ipCliente. /api/signal la devuelve en la cabecera
 * x-ccm-geo para comprobar en producción qué rama se toma; no dice nada de la
 * persona.
 */
export function origenGeo(h: Cabeceras): "cloudflare" | "vercel" {
  return ipViaCloudflare(h) ? "cloudflare" : "vercel";
}

/**
 * Texto de una cabecera de ubicación. Vercel la envía codificada como URL
 * ("Vi%C3%B1a%20del%20Mar"); otros proxies envían UTF-8 crudo, que llega leído
 * como latin1 ("ViÃ±a del Mar"). Ambos casos terminan en "Viña del Mar".
 */
export function textoCabecera(v: string | null, max = 80): string | null {
  if (!v) return null;
  let s = v;
  if (/[\u0080-ÿ]/.test(s) && !/[^\u0000-ÿ]/.test(s)) {
    try {
      s = new TextDecoder("utf-8", { fatal: true }).decode(
        Uint8Array.from(s, (c) => c.charCodeAt(0)),
      );
    } catch {
      /* no era UTF-8: se deja tal cual */
    }
  }
  try {
    s = decodeURIComponent(s);
  } catch {
    /* no venía codificada */
  }
  s = s.trim();
  return s ? s.slice(0, max) : null;
}

const PAIS_RE = /^[A-Z]{2}$/;

/** País (ISO 3166-1 alfa-2) y ciudad aproximados, desde las cabeceras. */
export function geoVisitante(h: Cabeceras): {
  country: string | null;
  city: string | null;
} {
  if (origenGeo(h) === "cloudflare") {
    const c = (h.get("cf-ipcountry") ?? "").trim().toUpperCase();
    return {
      // XX: país desconocido · T1: red Tor.
      country: PAIS_RE.test(c) && c !== "XX" && c !== "T1" ? c : null,
      // Sin la regla de ubicación de Cloudflare no hay ciudad: mejor vacía
      // que la ciudad del nodo de Cloudflare.
      city: textoCabecera(h.get("cf-ipcity")),
    };
  }
  const c = (h.get("x-vercel-ip-country") ?? "").trim().toUpperCase();
  return {
    country: PAIS_RE.test(c) ? c : null,
    city: textoCabecera(h.get("x-vercel-ip-city")),
  };
}

/**
 * Tráfico no humano (crawlers, previews de enlaces, monitores, scripts).
 * Ojo con los falsos positivos: DuckDuckGo, Pinterest y Telegram también son
 * navegadores o apps de personas reales (sus bots ya caen en "bot"), y "Cubot"
 * es una marca de teléfonos.
 */
const BOT_RE =
  /(?<!cu)bot|crawl|spider|slurp|bingpreview|yandex|baidu|facebookexternalhit|^whatsapp\/|embedly|preview|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|axios|gtmetrix|semrush|ahrefs|dataprovider|google-inspectiontool|googleother/i;

export function esBot(ua: string | null | undefined): boolean {
  return !ua || BOT_RE.test(ua);
}

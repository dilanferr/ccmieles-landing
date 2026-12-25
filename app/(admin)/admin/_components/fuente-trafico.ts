/**
 * Origen del tráfico de una sesión: primero el UTM del enlace compartido y,
 * si no hay, el sitio desde el que llegó (por su dominio, no por fragmentos:
 * buscar "t.co" o "x.com" dentro del texto confundía reddit.com, pinterest.com
 * o netflix.com con X).
 *
 * MISMA lógica que el CTE `fuentes` de fn_get_impacto_stats en
 * supabase/reparacion-2026-12.sql (panel Impacto). Si cambias una, cambia la
 * otra: así el Dashboard y el Impacto nombran igual cada fuente.
 */

import { cuenta } from "./analitica-estado";

export const POR_UTM: Record<string, string> = {
  whatsapp: "WhatsApp",
  wa: "WhatsApp",
  facebook: "Facebook",
  fb: "Facebook",
  instagram: "Instagram",
  ig: "Instagram",
  youtube: "YouTube",
  yt: "YouTube",
  tiktok: "TikTok",
};

// Orden importante: YouTube antes que Google (com.google.android.youtube).
// Los "com.…" son referrers de apps Android (android-app://com.whatsapp/).
export const POR_HOST: [RegExp, string][] = [
  [/(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$|^com\.whatsapp/, "WhatsApp"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|^com\.facebook\./, "Facebook"],
  [/(^|\.)instagram\.com$|^com\.instagram\./, "Instagram"],
  [/(^|\.)(youtube\.com|youtu\.be)$|^com\.google\.android\.youtube$/, "YouTube"],
  [/(^|\.)tiktok\.com$|^com\.(zhiliaoapp\.musically|ss\.android\.ugc\.trill)$/, "TikTok"],
  [/(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$|^com\.google\.android\.googlequicksearchbox$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X"],
];

/** Igual que initcap() de Postgres: "boletin_marzo" → "Boletin_Marzo". */
export function initcap(s: string): string {
  return s
    .toLowerCase()
    .replace(/(^|[^\p{L}\p{N}])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toUpperCase());
}

/**
 * Igual que btrim() de Postgres con un argumento: quita SÓLO espacios, no
 * tabs ni saltos de línea (String.trim() sí los quita). Con un ciclo y no con
 * /^ +| +$/: esa regex tarda en proporción al cuadrado de los espacios
 * seguidos, y cualquiera puede registrar en page_views un utm_source largo.
 */
export function btrim(s: string): string {
  let i = 0;
  let j = s.length;
  while (i < j && s[i] === " ") i++;
  while (j > i && s[j - 1] === " ") j--;
  return s.slice(i, j);
}

/** Dominio del referrer, en minúsculas y sin "www.". */
export function hostDe(referrer: string | null | undefined): string | null {
  if (typeof referrer !== "string" || !referrer) return null;
  try {
    const h = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    return h || null;
  } catch {
    return null;
  }
}

export function fuenteDe(
  utmSource: string | null | undefined,
  referrer: string | null | undefined,
): string {
  // Como en el SQL: utm = nullif(lower(btrim(utm_source)), ''). Lo que no es
  // texto (null, undefined) cuenta como sin UTM.
  const recortado = btrim(typeof utmSource === "string" ? utmSource : "");
  const utm = recortado.toLowerCase();
  if (utm) {
    // Sólo claves PROPIAS de POR_UTM: con POR_UTM[utm], un UTM "constructor"
    // o "__proto__" devolvía miembros de Object.prototype (no textos), y el
    // Dashboard se caía al ordenar o al dibujar las fuentes.
    return Object.prototype.hasOwnProperty.call(POR_UTM, utm)
      ? POR_UTM[utm]
      : initcap(recortado);
  }
  const host = hostDe(referrer);
  if (!host) return "Directo";
  return POR_HOST.find(([re]) => re.test(host))?.[1] ?? host;
}

export type FilaVisita = {
  session_id: string | null;
  referrer: string | null;
  utm_source: string | null;
  creado_at: string;
};

/**
 * Cuenta UNA fuente por sesión: la de su primera vista (la única que trae
 * referrer/UTM; las siguientes de la misma pestaña llegan sin origen).
 * Las filas sin sesión (null o vacía) se ignoran, igual que en el RPC. Una
 * fila sin fecha nunca desplaza a otra de la misma sesión que sí la tiene.
 */
export function fuentesPorSesion(
  filas: readonly (FilaVisita | null | undefined)[],
): { fuente: string; n: number }[] {
  const entrada = new Map<string, FilaVisita>();
  for (const f of filas) {
    if (!f || typeof f.session_id !== "string" || !f.session_id) continue;
    const previa = entrada.get(f.session_id);
    if (!previa || antes(f.creado_at, previa.creado_at)) entrada.set(f.session_id, f);
  }
  const conteo = new Map<string, number>();
  for (const f of entrada.values()) {
    const fuente = fuenteDe(f.utm_source, f.referrer);
    conteo.set(fuente, (conteo.get(fuente) ?? 0) + 1);
  }
  return [...conteo]
    .map(([fuente, n]) => ({ fuente, n }))
    .sort((a, b) => b.n - a.n || String(a.fuente).localeCompare(String(b.fuente)));
}

/** ¿La fecha `a` va antes que `b`? Una fecha que no es texto nunca va antes. */
function antes(a: unknown, b: unknown): boolean {
  if (typeof a !== "string") return false;
  return typeof b !== "string" || a < b;
}

/**
 * Las `max` fuentes con más sesiones (de más a menos; los empates conservan
 * el orden de entrada) y el `total` de sesiones de TODAS las fuentes. El
 * total es el denominador de los porcentajes: sumar sólo las que se muestran
 * los inflaba cuando había más fuentes que filas en el panel. Cada `n` pasa
 * por cuenta(): un null o un texto del RPC vale 0 (o su número), nunca NaN.
 */
export function resumenFuentes<T extends { n: unknown }>(
  fuentes: readonly T[],
  max: number,
): { top: (Omit<T, "n"> & { n: number })[]; total: number } {
  const limpias = fuentes.map((f) => ({ ...f, n: cuenta(f.n) }));
  return {
    top: [...limpias].sort((a, b) => b.n - a.n).slice(0, max),
    total: limpias.reduce((a, f) => a + f.n, 0),
  };
}

import { createPublicClient } from "@/src/utils/supabase-public";

// Rate limiting en memoria: máx 60 peticiones por IP por minuto.
// En serverless cada instancia tiene su propio mapa; en Vercel esto es
// suficiente para frenar bots básicos sin infraestructura adicional.
const rl = new Map<string, { count: number; reset: number }>();
function allowed(ip: string): boolean {
  const now = Date.now();
  const entry = rl.get(ip);
  if (!entry || now > entry.reset) {
    rl.set(ip, { count: 1, reset: now + 60_000 });
    return true;
  }
  if (entry.count >= 60) return false;
  entry.count++;
  return true;
}

const ALLOWED_ORIGINS = new Set([
  "https://ccmieles.cl",
  "https://www.ccmieles.cl",
  "http://localhost:3000",
  "http://localhost:3001",
]);

/**
 * Endpoint de tracking de primera parte (nombre neutro para no ser bloqueado
 * por adblockers/Brave/uBlock, que sí bloquean rutas con "track"/"analytics").
 * Registra vistas de página y eventos de interacción, enriqueciendo con la
 * geolocalización que aporta Vercel (país/ciudad) — sin guardar IP ni PII.
 * Falla en silencio (no rompe el sitio).
 *
 *   POST /api/signal
 *   body: { type: "page_view" | "event", path, session_id, referrer?, device?,
 *           name?, meta?, duration_ms?, utm_source?, utm_medium?, utm_campaign? }
 */
// Filtro de bots/crawlers: aunque Googlebot renderiza JS y puede disparar el
// tracker, no queremos que infle "visitas" ni "Directo" y sesgue las métricas.
const BOT_RE =
  /bot|crawl|spider|slurp|googlebot|bingbot|bingpreview|yandex|baidu|duckduck|applebot|petalbot|facebookexternalhit|whatsapp|telegram|discordbot|linkedinbot|pinterest|embedly|preview|headless|lighthouse|pingdom|monitor|curl|wget|python-requests|axios|gtmetrix|semrush|ahrefs|dataprovider/i;

export async function POST(req: Request) {
  try {
    const h = req.headers;

    // Rechaza orígenes externos (peticiones fuera del sitio propio).
    const origin = h.get("origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response(null, { status: 204 });
    }

    // Rate limiting: máx 60 req/min por IP.
    const ip = h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
    if (!allowed(ip)) {
      return new Response(null, { status: 429 });
    }

    const ua = h.get("user-agent") || "";
    if (!ua || BOT_RE.test(ua)) {
      // Descartamos silenciosamente el tráfico no humano.
      return new Response(null, { status: 204 });
    }
    const country = h.get("x-vercel-ip-country") || null;
    const rawCity = h.get("x-vercel-ip-city");
    const city = rawCity ? decodeURIComponent(rawCity) : null;

    const body = await req.json().catch(() => null);
    if (!body || !body.path) {
      return new Response(null, { status: 204 });
    }

    const supabase = createPublicClient();
    const base = {
      path: String(body.path).slice(0, 200),
      session_id: body.session_id ? String(body.session_id).slice(0, 80) : null,
      referrer: body.referrer ? String(body.referrer).slice(0, 300) : null,
      device: body.device ? String(body.device).slice(0, 20) : null,
      country,
      city,
    };

    if (body.type === "event" && body.name) {
      await supabase.from("page_events").insert({
        ...base,
        name: String(body.name).slice(0, 60),
        meta: body.meta && typeof body.meta === "object" ? body.meta : {},
      });
    } else {
      const cap = (v: unknown, n: number) =>
        v ? String(v).slice(0, n) : null;
      await supabase.from("page_views").insert({
        ...base,
        duration_ms:
          typeof body.duration_ms === "number" ? body.duration_ms : null,
        // UTM: sólo llegan en la 1ª vista de la sesión (atribución de campañas).
        utm_source: cap(body.utm_source, 60),
        utm_medium: cap(body.utm_medium, 60),
        utm_campaign: cap(body.utm_campaign, 120),
      });
    }

    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 204 });
  }
}

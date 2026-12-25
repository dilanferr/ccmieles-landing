import { NextResponse } from "next/server";
import { createServerSupabase } from "@/src/utils/supabase-server";
import {
  agruparDispositivos,
  cuenta,
  diasCalendario,
  sumarPorEtiqueta,
  textoDe,
  valorPropio,
  vistasPorRuta,
} from "@/app/(admin)/admin/_components/analitica-estado";
import { resumenFuentes } from "@/app/(admin)/admin/_components/fuente-trafico";

/**
 * Estadísticas de impacto (M7). Toda la agregación pesada de
 * page_views/page_events/peticiones ocurre en la BD vía el RPC
 * fn_get_impacto_stats(dias) — ya no se traen miles de filas a memoria.
 * Aquí solo se ensambla el payload (heurísticas de índice, insights y
 * recomendaciones), manteniendo EXACTAMENTE la misma forma que consume
 * ImpactoModule.tsx. Gateado a admin/pastor.
 */

const nf = (n: number) => Math.round(n);

// 42P01: tabla inexistente · PGRST202/PGRST205: función/tabla que la API no
// encuentra en su caché de esquema.
const FALTA_OBJETO = new Set(["42P01", "PGRST202", "PGRST205"]);

const LABEL_MIN: Record<string, string> = {
  "/grupos/cuerpo-ministerial": "Cuerpo Ministerial",
  "/grupos/ministerio-femenino": "Grupo Dorcas",
  "/grupos/coro-juventud": "Coro y Juventud",
  "/grupos/escuela-musica": "Escuela de Música",
  "/grupos/evangelizacion": "Evangelización",
  "/grupos/escuela-dominical": "Escuela Dominical",
  "/grupos/comunicacion-digital": "Comunicación Digital",
  "/departamento-visitas": "Visita a Hogares",
  "/oracion-peticion": "Oración y Petición",
};

const DEV_LABEL: Record<string, string> = {
  mobile: "Móvil",
  desktop: "Escritorio",
};

/**
 * Nombre del ministerio de una ruta (undefined si no es de un ministerio
 * conocido). Sólo claves propias (valorPropio): las rutas vienen de
 * page_views, donde cualquiera puede registrar una visita, y un "__proto__"
 * llegaba al panel como {} y React no podía dibujar el ranking de Impacto.
 */
const etiqueta = (path: string) => valorPropio(LABEL_MIN, path);

/**
 * Lo que DEBERÍA devolver fn_get_impacto_stats. No se confía en ello: anon
 * puede insertar en page_views/page_events filas con cualquier columna
 * opcional en null (path, device, city…), y los conteos pueden llegar como
 * null o como texto. Por eso cada campo se lee con cuenta(), textoDe() o los
 * helpers de analitica-estado, y la respuesta nunca lleva null, NaN ni
 * "null" donde el panel espera un número o un texto.
 */
type ImpactoStats = {
  visitas: number | string | null;
  alcanzadas: number | string | null;
  tiempo_promedio_ms: number | string | null;
  planificaron: number | string | null;
  testimonio_plays: number | string | null;
  shares: number | string | null;
  prev_visitas: number | string | null;
  peticiones_total: number | string | null;
  peticiones_pendientes: number | string | null;
  paginas: { path: string | null; n: number }[] | null;
  fuentes: { fuente: string | null; n: number }[] | null;
  ciudades: { ciudad: string | null; n: number }[] | null;
  dispositivos: { device: string | null; n: number }[] | null;
  serie: { key: string | null; n: number }[] | null;
  motivos: { motivo: string | null; n: number }[] | null;
  // Fecha de la visita más reciente (de todo el histórico). Con 0 visitas en
  // el período distingue "no hubo tráfico" de "el registro no funciona".
  ultima_visita?: string | null;
};

export async function GET(req: Request) {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "no-auth" }, { status: 401 });

  // Gating por rol: solo admin/pastor (los datos incluyen peticiones).
  const { data: rol } = await supabase.rpc("mi_rol");
  if (!["admin", "pastor"].includes((rol as string | null) ?? "")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const daysRaw = Number(url.searchParams.get("days") ?? "30");
  const days = [7, 30, 90].includes(daysRaw) ? daysRaw : 30;

  // --- Agregación en la BD (una sola llamada) ---
  const { data, error } = await supabase.rpc("fn_get_impacto_stats", {
    dias: days,
  });

  // Sólo una tabla o función inexistente muestra "Activa el tracking". Antes
  // una regex ("does not exist") también atrapaba columnas faltantes (42703)
  // y ocultaba el error real detrás de ese mensaje.
  if (error && FALTA_OBJETO.has(error.code ?? "")) {
    return NextResponse.json({
      sinTabla: true,
      detalle: `${error.code}: ${error.message}`,
    });
  }
  if (error) {
    console.error("[impacto] RPC error:", error);
    return NextResponse.json(
      { error: "rpc", detalle: `${error.code ?? "?"}: ${error.message}` },
      { status: 500 },
    );
  }

  // Sólo un objeto cuenta como estadísticas; null, un arreglo o un texto
  // equivalen a "sin datos" (todo en 0).
  const s: Partial<ImpactoStats> =
    data !== null && typeof data === "object" && !Array.isArray(data)
      ? (data as Partial<ImpactoStats>)
      : {};

  const now = Date.now();
  // Un Map y no un objeto: las rutas vienen de page_views (ver etiqueta). Las
  // filas sin ruta se descartan (ver vistasPorRuta): una clave null hacía
  // lanzar p.startsWith y la ruta respondía 500.
  const porPagina = vistasPorRuta(s.paginas);
  const vistasDe = (path: string) => porPagina.get(path) ?? 0;

  const visitas = cuenta(s.visitas);
  const alcanzadas = cuenta(s.alcanzadas);
  const tiempoPromedioMs = cuenta(s.tiempo_promedio_ms);
  const planificaron = cuenta(s.planificaron);
  const testimonioPlays = cuenta(s.testimonio_plays);
  const shares = cuenta(s.shares);
  const petTotal = cuenta(s.peticiones_total);
  const peticionesPendientes = cuenta(s.peticiones_pendientes);

  // Ministerios: las rutas de LABEL_MIN y las de /grupos/… (con el resto de
  // la ruta como nombre; "/grupos/" a secas no nombra a ninguno). Si dos
  // rutas dan el mismo nombre se suman, para no repetir filas en el panel.
  const porMinisterio = new Map<string, number>();
  for (const [p, n] of porPagina) {
    const label = etiqueta(p) ?? (p.startsWith("/grupos/") ? p.slice("/grupos/".length) : null);
    if (!label) continue;
    porMinisterio.set(label, (porMinisterio.get(label) ?? 0) + n);
  }
  const ministerios = [...porMinisterio]
    .map(([label, n]) => ({ label, n }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 6);

  // Porcentajes sobre TODAS las fuentes, aunque se muestren 8. Una fuente
  // vacía es "Directo", como en el CTE `fuentes` del RPC.
  const resumenF = resumenFuentes(
    sumarPorEtiqueta(s.fuentes, "fuente", "Directo").map((f) => ({
      fuente: f.etiqueta,
      n: f.n,
    })),
    8,
  );
  const totalFuentes = resumenF.total || 1;
  const fuentesArr = resumenF.top.map((f) => ({
    fuente: f.fuente,
    n: f.n,
    pct: Math.round((f.n / totalFuentes) * 100),
  }));

  // Un motivo vacío es "Otros", como en el RPC.
  const motivosArr = sumarPorEtiqueta(s.motivos, "motivo", "Otros")
    .slice(0, 6)
    .map((m) => ({ motivo: m.etiqueta, n: m.n }));

  // Sin ciudad no hay nada que mostrar en el ranking (el RPC ya las omite).
  const ciudadesArr = sumarPorEtiqueta(s.ciudades, "ciudad", null)
    .slice(0, 6)
    .map((c) => ({ ciudad: c.etiqueta, n: c.n }));

  // Desglose por dispositivo (móvil/escritorio). Los desconocidos (tablet,
  // bot, null…) se suman en una sola fila "Otro" (ver agruparDispositivos).
  const dispositivos = agruparDispositivos(s.dispositivos, DEV_LABEL);

  // Serie diaria en hora de Chile (America/Santiago), no UTC. Los conteos
  // vienen del RPC agrupados por la misma zona; aquí se generan las claves,
  // día calendario por día calendario (ver diasCalendario). Una fila sin
  // fecha no corresponde a ningún día y se descarta.
  const serieMap = new Map(
    sumarPorEtiqueta(s.serie, "key", null).map((d) => [d.etiqueta, d.n]),
  );
  const serie = diasCalendario(now, Math.min(days, 30)).map(({ key, label }) => ({
    key,
    label,
    n: serieMap.get(key) ?? 0,
  }));

  // ---------- Índice de impacto (heurística transparente) ----------
  const norm = (x: number, cap: number) => Math.min(1, cap > 0 ? x / cap : 0);
  const escala = days / 30;
  const factores = [
    { label: "Personas alcanzadas", peso: 0.25, valor: alcanzadas, n: norm(alcanzadas, 400 * escala) },
    { label: "Tiempo de permanencia", peso: 0.15, valor: Math.round(tiempoPromedioMs / 1000), n: norm(tiempoPromedioMs, 90000) },
    { label: "Acción (oración + visitas)", peso: 0.2, valor: petTotal + planificaron, n: norm(petTotal + planificaron, 20 * escala) },
    { label: "Testimonios reproducidos", peso: 0.15, valor: testimonioPlays, n: norm(testimonioPlays, 40 * escala) },
    { label: "Interés en eventos", peso: 0.1, valor: vistasDe("/eventos"), n: norm(vistasDe("/eventos"), 120 * escala) },
    { label: "Interés en ministerios", peso: 0.1, valor: ministerios.reduce((a, m) => a + m.n, 0), n: norm(ministerios.reduce((a, m) => a + m.n, 0), 300 * escala) },
    { label: "Contenido compartido", peso: 0.05, valor: shares, n: norm(shares, 20 * escala) },
  ];
  const score = Math.round(100 * factores.reduce((a, f) => a + f.peso * f.n, 0));
  const nivel =
    score >= 80 ? "Excelente" : score >= 60 ? "Bueno" : score >= 40 ? "En crecimiento" : "Necesita atención";

  const prevVisitas = cuenta(s.prev_visitas);
  const deltaVisitas =
    prevVisitas > 0
      ? Math.round(((visitas - prevVisitas) / prevVisitas) * 100)
      : null;

  // ---------- Insights (heurística) ----------
  const insights: string[] = [];
  if (deltaVisitas != null) {
    insights.push(
      deltaVisitas >= 0
        ? `Las visitas ${deltaVisitas === 0 ? "se mantuvieron" : `subieron un ${deltaVisitas}%`} respecto al período anterior.`
        : `Las visitas bajaron un ${Math.abs(deltaVisitas)}% respecto al período anterior.`,
    );
  }
  if (ministerios[0])
    insights.push(`El ministerio con más interés fue ${ministerios[0].label}.`);
  if (fuentesArr[0])
    insights.push(`La mayor parte del tráfico llegó desde ${fuentesArr[0].fuente} (${fuentesArr[0].pct}%).`);
  if (tiempoPromedioMs > 0)
    insights.push(`Las personas permanecen en promedio ${Math.round(tiempoPromedioMs / 1000)} segundos por página.`);

  // ---------- Recomendaciones (reglas) ----------
  const recomendaciones: string[] = [];
  if (testimonioPlays === 0)
    recomendaciones.push("Comparte un testimonio en video: aún no registran reproducciones.");
  if (vistasDe("/eventos") < 5 * escala)
    recomendaciones.push("Publica y difunde un evento: la sección tiene poco tráfico.");
  if (tiempoPromedioMs > 0 && tiempoPromedioMs < 25000)
    recomendaciones.push("Refuerza el contenido de las páginas más visitadas para retener más tiempo.");
  const wa = fuentesArr.find((f) => f.fuente === "WhatsApp");
  if (!wa || wa.pct < 10)
    recomendaciones.push("Comparte el enlace de la iglesia por WhatsApp para alcanzar más personas.");

  return NextResponse.json({
    sinTabla: false,
    sinDatos: visitas === 0,
    ultimaVisita: textoDe(s.ultima_visita),
    days,
    resumen: {
      alcanzadas,
      visitas,
      peticiones: petTotal,
      peticionesPendientes,
      planificaron,
      testimonioPlays,
      nosotros: vistasDe("/nosotros"),
      oracion: vistasDe("/oracion-peticion"),
      eventos: vistasDe("/eventos"),
      testimonios: vistasDe("/testimonios"),
      tiempoPromedioMs: nf(tiempoPromedioMs),
    },
    indice: { score, nivel, deltaVisitas, factores },
    ministerios,
    fuentes: fuentesArr,
    motivos: motivosArr,
    ciudades: ciudadesArr,
    dispositivos,
    serie,
    insights,
    recomendaciones,
  });
}

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

/*
 * /api/impacto (panel Impacto). anon puede insertar en page_views filas sin
 * path (o con cualquier columna opcional en null), y fn_get_impacto_stats
 * agrupa por esas columnas: devolvía { path: null, n } y la ruta lanzaba
 * TypeError en p.startsWith (HTTP 500 sin JSON). Aquí se mockea el cliente
 * de Supabase del servidor y se comprueba que la ruta responde 200 con un
 * JSON sano aunque el RPC devuelva nulls o textos donde van números.
 */

type Rpc = { data: unknown; error: { code?: string | null; message?: string | null } | null };

const estado = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  rol: "admin" as unknown,
  stats: { data: null, error: null } as Rpc,
  llamadas: [] as { fn: string; args: unknown }[],
}));

vi.mock("@/src/utils/supabase-server", () => ({
  createServerSupabase: async () => ({
    auth: { getUser: async () => ({ data: { user: estado.user } }) },
    rpc: async (fn: string, args?: unknown) => {
      estado.llamadas.push({ fn, args });
      if (fn === "mi_rol") return { data: estado.rol, error: null };
      if (fn === "fn_get_impacto_stats") return estado.stats;
      return { data: null, error: { code: "PGRST202", message: "desconocida" } };
    },
  }),
}));

import { GET } from "@/app/api/impacto/route";

const req = (q = "") => new Request(`https://www.ccmieles.cl/api/impacto${q}`);

/** Todos los textos y números del JSON, recorridos en profundidad. */
function hojas(x: unknown, out: unknown[] = []): unknown[] {
  if (Array.isArray(x)) x.forEach((v) => hojas(v, out));
  else if (x !== null && typeof x === "object") Object.values(x).forEach((v) => hojas(v, out));
  else out.push(x);
  return out;
}

const STATS_CON_NULLS = {
  visitas: "10",
  alcanzadas: null,
  tiempo_promedio_ms: "abc",
  planificaron: 2,
  testimonio_plays: null,
  shares: undefined,
  prev_visitas: "5",
  peticiones_total: 3,
  peticiones_pendientes: null,
  paginas: [
    { path: null, n: 3 },
    { path: "/eventos", n: 2 },
    { path: "/grupos/coro-juventud", n: "4" },
    { path: "/grupos/", n: 1 },
    { path: "", n: 7 },
    { path: "/nosotros", n: null },
    null,
  ],
  fuentes: [
    { fuente: null, n: 2 },
    { fuente: "WhatsApp", n: "6" },
    { fuente: "Google", n: null },
  ],
  ciudades: [
    { ciudad: null, n: 4 },
    { ciudad: "Santiago", n: 3 },
  ],
  dispositivos: [
    { device: null, n: 1 },
    { device: "mobile", n: "5" },
    { device: "desktop", n: null },
  ],
  serie: [
    { key: null, n: 3 },
    { key: "2026-12-12", n: "2" },
  ],
  motivos: [
    { motivo: null, n: 1 },
    { motivo: "Salud", n: 2 },
  ],
  ultima_visita: null,
};

beforeEach(() => {
  estado.user = { id: "u1" };
  estado.rol = "admin";
  estado.stats = { data: null, error: null };
  estado.llamadas.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-13T15:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("/api/impacto · acceso", () => {
  it("sin sesión responde 401 y no consulta el rol ni las estadísticas", async () => {
    estado.user = null;
    const r = await GET(req());
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "no-auth" });
    expect(estado.llamadas).toEqual([]);
  });

  it.each([["tesorero"], ["lider"], ["secretaria"], ["intercesion"], ["logistica"], [null], ["__proto__"], [{}]])(
    "rol %j responde 403 y no pide las estadísticas",
    async (rol) => {
      estado.rol = rol;
      const r = await GET(req());
      expect(r.status).toBe(403);
      expect(await r.json()).toEqual({ error: "forbidden" });
      expect(estado.llamadas.map((l) => l.fn)).toEqual(["mi_rol"]);
    },
  );

  it("pastor también puede verlo", async () => {
    estado.rol = "pastor";
    const r = await GET(req());
    expect(r.status).toBe(200);
  });
});

describe("/api/impacto · datos con nulls", () => {
  it("una página con path null no rompe la ruta (antes: TypeError y 500)", async () => {
    estado.stats = {
      data: { paginas: [{ path: null, n: 3 }, { path: "/eventos", n: 2 }] },
      error: null,
    };
    const r = await GET(req());
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.resumen.eventos).toBe(2);
    expect(j.ministerios).toEqual([]);
  });

  it("responde 200 con un JSON sin null/NaN donde van números o textos", async () => {
    estado.stats = { data: STATS_CON_NULLS, error: null };
    const r = await GET(req("?days=7"));
    expect(r.status).toBe(200);
    const j = await r.json();

    expect(j.sinTabla).toBe(false);
    expect(j.days).toBe(7);
    expect(estado.llamadas.find((l) => l.fn === "fn_get_impacto_stats")?.args).toEqual({ dias: 7 });

    // Números del resumen: siempre finitos (null, "abc" y undefined valen 0).
    expect(j.resumen).toEqual({
      alcanzadas: 0,
      visitas: 10,
      peticiones: 3,
      peticionesPendientes: 0,
      planificaron: 2,
      testimonioPlays: 0,
      nosotros: 0,
      oracion: 0,
      eventos: 2,
      testimonios: 0,
      tiempoPromedioMs: 0,
    });
    expect(j.sinDatos).toBe(false);
    expect(j.ultimaVisita).toBeNull();
    expect(j.indice.deltaVisitas).toBe(100);

    // Ministerios: "/grupos/" a secas y las rutas vacías no cuentan.
    expect(j.ministerios).toEqual([{ label: "Coro y Juventud", n: 4 }]);
    // Fuente null = "Directo" (como el RPC); porcentajes sobre todas.
    expect(j.fuentes).toEqual([
      { fuente: "WhatsApp", n: 6, pct: 75 },
      { fuente: "Directo", n: 2, pct: 25 },
      { fuente: "Google", n: 0, pct: 0 },
    ]);
    // Ciudad null se omite; motivo null es "Otros".
    expect(j.ciudades).toEqual([{ ciudad: "Santiago", n: 3 }]);
    expect(j.motivos).toEqual([
      { motivo: "Salud", n: 2 },
      { motivo: "Otros", n: 1 },
    ]);
    expect(j.dispositivos).toEqual([
      { device: "Móvil", n: 5 },
      { device: "Otro", n: 1 },
      { device: "Escritorio", n: 0 },
    ]);
    expect(j.serie).toHaveLength(7);
    expect(j.serie.find((d: { key: string }) => d.key === "2026-12-12")?.n).toBe(2);

    // Ninguna hoja (salvo ultimaVisita/deltaVisitas, que pueden ser null a
    // propósito) es null, NaN o el texto "null"/"undefined"/"NaN".
    const { ultimaVisita: _u, indice, ...resto } = j;
    const { deltaVisitas: _d, ...indiceSinDelta } = indice;
    void _u;
    void _d;
    for (const h of hojas({ ...resto, indice: indiceSinDelta })) {
      expect(h).not.toBeNull();
      if (typeof h === "number") expect(Number.isFinite(h)).toBe(true);
      if (typeof h === "string") expect(h).not.toMatch(/^(null|undefined|NaN)$|NaN/);
    }
    for (const t of [...j.insights, ...j.recomendaciones]) {
      expect(t).not.toMatch(/null|undefined|NaN/);
    }
  });

  it.each([[null], [[]], ["texto"], [42]])("data %j se trata como 'sin datos' (200, todo en 0)", async (data) => {
    estado.stats = { data, error: null };
    const r = await GET(req());
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.sinDatos).toBe(true);
    expect(j.resumen.visitas).toBe(0);
    expect(j.serie).toHaveLength(30);
    expect(j.ministerios).toEqual([]);
    expect(j.fuentes).toEqual([]);
  });

  it("listas que no son arreglos no rompen la ruta", async () => {
    estado.stats = {
      data: { visitas: 1, paginas: { path: "/eventos" }, fuentes: "x", serie: 3, dispositivos: null },
      error: null,
    };
    const r = await GET(req());
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.fuentes).toEqual([]);
    expect(j.dispositivos).toEqual([]);
  });
});

describe("/api/impacto · errores del RPC", () => {
  it("función inexistente: sinTabla (200)", async () => {
    estado.stats = { data: null, error: { code: "PGRST202", message: "no existe" } };
    const r = await GET(req());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ sinTabla: true, detalle: "PGRST202: no existe" });
  });

  it("otro error: 500 con el código", async () => {
    estado.stats = { data: null, error: { code: "42703", message: "columna" } };
    const r = await GET(req());
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ error: "rpc", detalle: "42703: columna" });
  });
});

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  POR_HOST,
  POR_UTM,
  btrim,
  fuenteDe,
  fuentesPorSesion,
  hostDe,
  initcap,
  resumenFuentes,
} from "@/app/(admin)/admin/_components/fuente-trafico";

describe("fuenteDe · UTM primero", () => {
  it("prioriza el UTM sobre el referrer", () => {
    expect(fuenteDe("whatsapp", "https://www.google.com/")).toBe("WhatsApp");
  });

  it("reconoce alias y mayúsculas", () => {
    expect(fuenteDe("fb", null)).toBe("Facebook");
    expect(fuenteDe("IG", null)).toBe("Instagram");
    expect(fuenteDe(" yt ", null)).toBe("YouTube");
    expect(fuenteDe("tiktok", null)).toBe("TikTok");
    expect(fuenteDe("wa", null)).toBe("WhatsApp");
  });

  it("capitaliza un UTM desconocido como initcap() de Postgres", () => {
    expect(fuenteDe("boletin_marzo", null)).toBe("Boletin_Marzo");
    expect(fuenteDe("EMAIL", null)).toBe("Email");
    expect(initcap("2x4abc")).toBe("2x4abc");
    expect(initcap("ñandú-sur")).toBe("Ñandú-Sur");
  });

  it("un UTM vacío cae al referrer", () => {
    expect(fuenteDe("   ", "https://l.facebook.com/l.php?u=x")).toBe("Facebook");
  });

  it("recorta como btrim() de Postgres: sólo espacios", () => {
    expect(btrim("  wa  ")).toBe("wa");
    expect(btrim("   ")).toBe("");
    expect(btrim("\twa\n")).toBe("\twa\n");
    expect(btrim("a  b")).toBe("a  b");
    // En el SQL: lower(btrim('\twhatsapp')) no es un alias → initcap(btrim(...)).
    expect(fuenteDe("\twhatsapp", null)).toBe("\tWhatsapp");
    expect(fuenteDe("  WhatsApp  ", null)).toBe("WhatsApp");
  });
});

describe("fuenteDe · UTM con nombres de Object.prototype", () => {
  it("se capitaliza como initcap() de Postgres, no devuelve miembros del prototipo", () => {
    expect(fuenteDe("constructor", null)).toBe("Constructor");
    expect(fuenteDe("__proto__", null)).toBe("__Proto__");
    expect(fuenteDe("toString", null)).toBe("Tostring");
    expect(fuenteDe("hasOwnProperty", null)).toBe("Hasownproperty");
  });

  it("fuentesPorSesion no se cae y entrega sólo textos", () => {
    const utms = ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"];
    const filas = utms.map((utm, i) => ({
      session_id: `S${i}`,
      referrer: null,
      utm_source: utm,
      creado_at: "2026-12-10T10:00:00+00:00",
    }));
    // Mismo n en todas: el orden pasa por el desempate alfabético.
    const r = fuentesPorSesion(filas);
    expect(r.every((f) => typeof f.fuente === "string" && f.n === 1)).toBe(true);
    expect(r.map((f) => f.fuente).sort()).toEqual(
      ["Constructor", "__Proto__", "Tostring", "Hasownproperty", "Valueof"].sort(),
    );
  });
});

describe("fuenteDe · por dominio del referrer", () => {
  const casos: [string | null, string][] = [
    [null, "Directo"],
    ["no es una url", "Directo"],
    ["https://www.google.cl/", "Google"],
    ["https://news.google.com/", "Google"],
    ["https://www.google.com.ar/search?q=iglesia", "Google"],
    ["https://googleadservices.com/x", "googleadservices.com"],
    ["https://m.youtube.com/watch?v=1", "YouTube"],
    ["https://youtu.be/abc", "YouTube"],
    ["https://vm.tiktok.com/xyz", "TikTok"],
    ["https://www.bing.com/search?q=x", "Bing"],
    ["https://t.co/abc", "X"],
    ["https://x.com/iglesia", "X"],
    ["https://twitter.com/iglesia", "X"],
    // Antes, buscar "t.co" o "x.com" dentro del texto los marcaba como X.
    ["https://www.reddit.com/r/chile", "reddit.com"],
    ["https://www.netflix.com/", "netflix.com"],
    ["https://pinterest.com/pin/1", "pinterest.com"],
    ["https://www.microsoft.com/", "microsoft.com"],
    // Apps Android.
    ["android-app://com.whatsapp/", "WhatsApp"],
    ["android-app://com.facebook.katana/", "Facebook"],
    ["android-app://com.instagram.android/", "Instagram"],
    ["android-app://com.google.android.youtube/", "YouTube"],
    ["android-app://com.google.android.googlequicksearchbox/", "Google"],
    ["android-app://com.google.android.gm/", "com.google.android.gm"],
  ];
  it.each(casos)("%s → %s", (ref, esperado) => {
    expect(fuenteDe(null, ref)).toBe(esperado);
  });

  it("hostDe normaliza mayúsculas y www", () => {
    expect(hostDe("https://WWW.Ejemplo.CL:8080/x")).toBe("ejemplo.cl");
  });
});

describe("fuentesPorSesion", () => {
  it("cuenta una fuente por sesión, la de su primera vista", () => {
    const filas = [
      // Sesión A: entra desde WhatsApp y luego navega (vistas sin origen).
      { session_id: "A", referrer: null, utm_source: null, creado_at: "2026-12-10T10:05:00+00:00" },
      { session_id: "A", referrer: null, utm_source: "whatsapp", creado_at: "2026-12-10T10:00:00+00:00" },
      { session_id: "A", referrer: null, utm_source: null, creado_at: "2026-12-10T10:09:00+00:00" },
      // Sesión B: llega desde Google.
      { session_id: "B", referrer: "https://www.google.cl/", utm_source: null, creado_at: "2026-12-10T11:00:00+00:00" },
      // Sesión C: directa.
      { session_id: "C", referrer: null, utm_source: null, creado_at: "2026-12-10T12:00:00+00:00" },
      // Sesión D: también WhatsApp.
      { session_id: "D", referrer: "android-app://com.whatsapp/", utm_source: null, creado_at: "2026-12-10T13:00:00+00:00" },
      // Sin sesión: se ignora, igual que en el RPC.
      { session_id: null, referrer: "https://t.co/x", utm_source: null, creado_at: "2026-12-10T14:00:00+00:00" },
    ];
    expect(fuentesPorSesion(filas)).toEqual([
      { fuente: "WhatsApp", n: 2 },
      { fuente: "Directo", n: 1 },
      { fuente: "Google", n: 1 },
    ]);
  });

  it("el total del resumen es el de todas las sesiones, no el de las 6 primeras", () => {
    // 8 fuentes distintas: el Dashboard muestra 6, pero los porcentajes van
    // sobre todas (fuentesTotal). Sobre las 6 se inflaban.
    const utms = ["whatsapp", "facebook", "instagram", "youtube", "tiktok", "email", "boletin", "radio"];
    const filas = utms.flatMap((utm, i) =>
      Array.from({ length: utms.length - i }, (_, j) => ({
        session_id: `${utm}-${j}`,
        referrer: null,
        utm_source: utm,
        creado_at: "2026-12-10T10:00:00+00:00",
      })),
    );
    const todas = fuentesPorSesion(filas);
    expect(todas).toHaveLength(8);
    const { top, total } = resumenFuentes(todas, 6);
    expect(top).toEqual(todas.slice(0, 6));
    expect(total).toBe(new Set(filas.map((f) => f.session_id)).size);
    expect(top.reduce((a, f) => a + f.n, 0)).toBeLessThan(total);
    // La primera fuente (8 de 36 sesiones) es el 22 %, no el 24 % de 33.
    expect(Math.round((top[0].n / total) * 100)).toBe(22);
  });
});

describe("resumenFuentes", () => {
  it("ordena de más a menos, recorta a max y suma todas", () => {
    const fuentes = [
      { fuente: "Google", n: 2 },
      { fuente: "WhatsApp", n: 9 },
      { fuente: "Directo", n: 5 },
      { fuente: "Bing", n: 1 },
    ];
    expect(resumenFuentes(fuentes, 2)).toEqual({
      top: [
        { fuente: "WhatsApp", n: 9 },
        { fuente: "Directo", n: 5 },
      ],
      total: 17,
    });
    // No reordena la lista recibida.
    expect(fuentes[0].fuente).toBe("Google");
  });

  it("los empates conservan el orden de entrada (el desempate de fuentesPorSesion)", () => {
    const fuentes = [
      { fuente: "Directo", n: 3, pct: 0 },
      { fuente: "Bing", n: 3, pct: 0 },
      { fuente: "Google", n: 3, pct: 0 },
    ];
    expect(resumenFuentes(fuentes, 8).top.map((f) => f.fuente)).toEqual([
      "Directo",
      "Bing",
      "Google",
    ]);
  });

  it("sin fuentes: top vacío y total 0", () => {
    expect(resumenFuentes([], 6)).toEqual({ top: [], total: 0 });
  });
});

describe("fuentesPorSesion / resumenFuentes / fuenteDe con nulls", () => {
  it("fuenteDe y hostDe aceptan null, undefined y valores que no son texto", () => {
    for (const v of [null, undefined, 5, {}]) {
      expect(fuenteDe(v as unknown as string, null)).toBe("Directo");
      expect(fuenteDe(null, v as unknown as string)).toBe("Directo");
      expect(hostDe(v as unknown as string)).toBeNull();
    }
  });

  it("ignora filas nulas o sin sesión, y una fila sin fecha no desplaza la entrada", () => {
    const filas = [
      null,
      undefined,
      { session_id: null, referrer: null, utm_source: "whatsapp", creado_at: "2026-12-10T10:00:00+00:00" },
      { session_id: "", referrer: null, utm_source: "whatsapp", creado_at: "2026-12-10T10:00:00+00:00" },
      // Sesión A: entra por Facebook; la fila sin fecha (y sin origen) no la reemplaza.
      { session_id: "A", referrer: null, utm_source: "fb", creado_at: "2026-12-10T10:00:00+00:00" },
      { session_id: "A", referrer: null, utm_source: null, creado_at: null },
      // Sesión B: primero una fila sin fecha, luego una con fecha (que gana).
      { session_id: "B", referrer: null, utm_source: null, creado_at: null },
      { session_id: "B", referrer: "https://www.google.cl/", utm_source: null, creado_at: "2026-12-10T11:00:00+00:00" },
      // Sesión C: todo null salvo la sesión.
      { session_id: "C", referrer: null, utm_source: null, creado_at: null },
    ] as unknown as Parameters<typeof fuentesPorSesion>[0];
    const r = fuentesPorSesion(filas);
    expect(r).toEqual([
      { fuente: "Directo", n: 1 },
      { fuente: "Facebook", n: 1 },
      { fuente: "Google", n: 1 },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/null|undefined|NaN/);
  });

  it("resumenFuentes: un n null o de texto no deja NaN en el top ni en el total", () => {
    const fuentes = [
      { fuente: "Google", n: null },
      { fuente: "WhatsApp", n: "9" },
      { fuente: "Directo", n: 5 },
      { fuente: "Bing", n: "x" },
      { fuente: "X", n: undefined },
    ];
    const r = resumenFuentes(fuentes, 3);
    expect(r).toEqual({
      top: [
        { fuente: "WhatsApp", n: 9 },
        { fuente: "Directo", n: 5 },
        { fuente: "Google", n: 0 },
      ],
      total: 14,
    });
    expect(Number.isFinite(r.total)).toBe(true);
    // No modifica la lista recibida.
    expect(fuentes[1].n).toBe("9");
  });
});

describe("fuente-trafico.ts ↔ fn_get_impacto_stats (supabase/reparacion-2026-12.sql)", () => {
  const sql = readFileSync(
    path.join(process.cwd(), "supabase", "reparacion-2026-12.sql"),
    "utf8",
  );
  const cte = sql.slice(sql.indexOf("fuentes as ("), sql.indexOf("ciudades as ("));

  it("los alias de UTM son los mismos", () => {
    const enSql: Record<string, string> = {};
    for (const m of cte.matchAll(/when utm (?:in \(([^)]*)\)|= ('[^']*')) then '([^']+)'/g)) {
      const lista = (m[1] ?? m[2]).split(",").map((s) => s.trim().replace(/'/g, ""));
      for (const alias of lista) enSql[alias] = m[3];
    }
    expect(enSql).toEqual(POR_UTM);
  });

  it("las reglas por dominio son las mismas y en el mismo orden", () => {
    const enSql = [...cte.matchAll(/when host ~ '([^']+)' then '([^']+)'/g)].map(
      (m) => [m[1], m[2]],
    );
    expect(enSql).toEqual(POR_HOST.map(([re, nombre]) => [re.source, nombre]));
  });
});

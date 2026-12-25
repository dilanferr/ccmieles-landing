import { describe, it, expect } from "vitest";
import {
  esBot,
  geoVisitante,
  ipCliente,
  origenGeo,
  textoCabecera,
} from "@/src/utils/visitante";

// Petición que pasó de verdad por Cloudflare: Vercel pone en x-real-ip la IP
// que se le conectó, un nodo de Cloudflare (162.158.0.0/15).
const CF = {
  "cf-ray": "8f1a2b3c4d5e6f70-SCL",
  "cf-connecting-ip": "200.1.2.3",
  "x-real-ip": "162.158.1.1",
};

// Alguien que entra directo a Vercel (*.vercel.app) con cabeceras cf-*
// inventadas: x-real-ip es su propia IP.
const CF_FALSO = { ...CF, "x-real-ip": "203.0.113.7" };

describe("ipCliente", () => {
  it("detrás de Cloudflare usa la IP del visitante, no la del nodo", () => {
    expect(ipCliente(new Headers(CF))).toBe("200.1.2.3");
  });

  it("reconoce el nodo de Cloudflare también por x-forwarded-for o por IPv6", () => {
    const porXff = new Headers({ "cf-connecting-ip": "200.1.2.3", "x-forwarded-for": "172.70.1.1" });
    expect(ipCliente(porXff)).toBe("200.1.2.3");
    expect(ipCliente(new Headers({ ...CF, "x-real-ip": "2a06:98c0::1" }))).toBe("200.1.2.3");
  });

  it("ignora cf-connecting-ip si la conexión no viene de Cloudflare", () => {
    expect(ipCliente(new Headers(CF_FALSO))).toBe("203.0.113.7");
    // Sólo cuenta la PRIMERA IP de x-forwarded-for: la que puso Vercel.
    const h = new Headers({
      "cf-connecting-ip": "1.1.1.1",
      "x-forwarded-for": "203.0.113.7, 162.158.1.1",
    });
    expect(ipCliente(h)).toBe("203.0.113.7");
    expect(ipCliente(new Headers({ "cf-connecting-ip": "1.1.1.1" }))).toBe("anon");
  });

  it("sin cf-connecting-ip usa la IP de la conexión, aunque sea de Cloudflare", () => {
    expect(ipCliente(new Headers({ "x-real-ip": "162.158.1.1" }))).toBe("162.158.1.1");
  });

  it("sin Cloudflare usa x-real-ip y, si falta, la primera IP de x-forwarded-for", () => {
    const ambas = new Headers({ "x-real-ip": "190.5.6.8", "x-forwarded-for": "190.5.6.7" });
    expect(ipCliente(ambas)).toBe("190.5.6.8");
    expect(ipCliente(new Headers({ "x-forwarded-for": "190.5.6.7, 10.0.0.1" }))).toBe("190.5.6.7");
    expect(ipCliente(new Headers())).toBe("anon");
  });
});

describe("geoVisitante", () => {
  it("con Cloudflare toma cf-ipcountry y deja la ciudad vacía si no viene", () => {
    const h = new Headers({
      ...CF,
      "cf-ipcountry": "cl",
      "x-vercel-ip-country": "US",
      "x-vercel-ip-city": "San%20Francisco",
    });
    expect(geoVisitante(h)).toEqual({ country: "CL", city: null });
  });

  it("con cabeceras cf-* inventadas usa la ubicación de Vercel", () => {
    const h = new Headers({
      ...CF_FALSO,
      "cf-ipcountry": "US",
      "cf-ipcity": "Miami",
      "x-vercel-ip-country": "CL",
      "x-vercel-ip-city": "Santiago",
    });
    expect(geoVisitante(h)).toEqual({ country: "CL", city: "Santiago" });
  });

  it("descarta países desconocidos (XX) y Tor (T1)", () => {
    expect(geoVisitante(new Headers({ ...CF, "cf-ipcountry": "XX" })).country).toBeNull();
    expect(geoVisitante(new Headers({ ...CF, "cf-ipcountry": "T1" })).country).toBeNull();
  });

  it("decodifica la ciudad de Cloudflare enviada como UTF-8 crudo", () => {
    // "Viña del Mar" en UTF-8 leído como latin1, como llega a Node.
    const h = new Headers({ ...CF, "cf-ipcountry": "CL", "cf-ipcity": "ViÃ±a del Mar" });
    expect(geoVisitante(h).city).toBe("Viña del Mar");
  });

  it("sin Cloudflare usa la ubicación de Vercel (codificada como URL)", () => {
    const h = new Headers({ "x-vercel-ip-country": "CL", "x-vercel-ip-city": "Vi%C3%B1a%20del%20Mar" });
    expect(geoVisitante(h)).toEqual({ country: "CL", city: "Viña del Mar" });
  });
});

describe("origenGeo", () => {
  it.each([
    ["nodo de Cloudflare en x-real-ip y cf-connecting-ip", "cloudflare", CF],
    [
      "nodo de Cloudflare en x-forwarded-for y cf-connecting-ip",
      "cloudflare",
      { "cf-connecting-ip": "200.1.2.3", "x-forwarded-for": "172.70.1.1, 10.0.0.1" },
    ],
    ["cabeceras cf-* inventadas (conexión directa a Vercel)", "vercel", CF_FALSO],
    ["nodo de Cloudflare sin cf-connecting-ip", "vercel", { "x-real-ip": "162.158.1.1" }],
    ["cf-connecting-ip en blanco", "vercel", { ...CF, "cf-connecting-ip": "   " }],
    ["cf-connecting-ip sin IP de conexión", "vercel", { "cf-connecting-ip": "200.1.2.3" }],
    ["sin cabeceras", "vercel", {}],
  ])("%s → %s", (_caso, esperado, cabeceras) => {
    expect(origenGeo(new Headers(cabeceras))).toBe(esperado);
  });

  it("dice la misma rama que usan geoVisitante e ipCliente", () => {
    const casos: Record<string, string>[] = [
      CF,
      CF_FALSO,
      { "x-real-ip": "162.158.1.1" },
      { "cf-connecting-ip": "200.1.2.3", "x-forwarded-for": "172.70.1.1" },
      {},
    ];
    for (const cabeceras of casos) {
      const h = new Headers({ ...cabeceras, "cf-ipcountry": "CL", "x-vercel-ip-country": "US" });
      const viaCloudflare = origenGeo(h) === "cloudflare";
      expect(geoVisitante(h).country).toBe(viaCloudflare ? "CL" : "US");
      expect(ipCliente(h) === "200.1.2.3").toBe(viaCloudflare);
    }
  });
});

describe("textoCabecera", () => {
  it("deja intacto un texto mal codificado y vacía los blancos", () => {
    expect(textoCabecera("100%")).toBe("100%");
    expect(textoCabecera("   ")).toBeNull();
    expect(textoCabecera(null)).toBeNull();
  });
});

describe("esBot", () => {
  it.each([
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)",
    "WhatsApp/2.23.20.0 A",
    "TelegramBot (like TwitterBot)",
    "facebookexternalhit/1.1",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36",
    "curl/8.4.0",
    "",
  ])("descarta: %s", (ua) => {
    expect(esBot(ua)).toBe(true);
  });

  it.each([
    "Mozilla/5.0 (Linux; Android 10; CUBOT KINGKONG 5 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 DuckDuckGo/7 Safari/605.1.15",
    "Mozilla/5.0 (Linux; Android 13; SM-A136M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 [Pinterest/Android]",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/440.0]",
  ])("acepta: %s", (ua) => {
    expect(esBot(ua)).toBe(false);
  });
});

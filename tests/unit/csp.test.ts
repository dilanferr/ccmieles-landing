import { describe, it, expect } from "vitest";
import nextConfig from "@/next.config";

/**
 * Content-Security-Policy de next.config.ts: cada origen externo que el sitio
 * usa de verdad tiene que estar en su directiva, o el navegador lo bloquea en
 * producción sin aviso (pasó con el mapa de /nosotros y la vista previa de
 * eventos del panel).
 */
async function directivasCsp(): Promise<Map<string, string[]>> {
  expect(nextConfig.headers).toBeTypeOf("function");
  const reglas = await nextConfig.headers!();
  const global = reglas.find((r) => r.source === "/:path*");
  expect(global).toBeDefined();
  const csp = global!.headers.find((h) => h.key === "Content-Security-Policy");
  expect(csp).toBeDefined();
  const mapa = new Map<string, string[]>();
  for (const parte of csp!.value.split(";")) {
    const [nombre, ...fuentes] = parte.trim().split(/\s+/);
    if (nombre) mapa.set(nombre, fuentes);
  }
  return mapa;
}

describe("Content-Security-Policy", () => {
  it("permite los iframes de Google Maps (/nosotros y vista previa del panel)", async () => {
    const csp = await directivasCsp();
    const frame = csp.get("frame-src") ?? [];
    // /nosotros usa www.google.com/maps/embed; el panel usa
    // maps.google.com/maps?output=embed, que redirige a www.google.com.
    expect(frame).toContain("https://www.google.com");
    expect(frame).toContain("https://maps.google.com");
  });

  it("permite el reproductor de YouTube en modo nocookie", async () => {
    const frame = (await directivasCsp()).get("frame-src") ?? [];
    expect(frame).toContain("https://www.youtube-nocookie.com");
  });

  it("permite las imágenes de Cloudinary, Unsplash y miniaturas de YouTube", async () => {
    const img = (await directivasCsp()).get("img-src") ?? [];
    for (const origen of [
      "'self'",
      "data:",
      "blob:",
      "https://res.cloudinary.com",
      "https://images.unsplash.com",
      "https://img.youtube.com",
    ]) {
      expect(img).toContain(origen);
    }
  });

  it("permite Supabase y la subida directa a Cloudinary en connect-src", async () => {
    const connect = (await directivasCsp()).get("connect-src") ?? [];
    expect(connect).toContain("'self'");
    expect(connect).toContain("https://*.supabase.co");
    expect(connect).toContain("wss://*.supabase.co");
    expect(connect).toContain("https://api.cloudinary.com");
  });

  it("mantiene cerradas las directivas restrictivas", async () => {
    const csp = await directivasCsp();
    expect(csp.get("default-src")).toEqual(["'self'"]);
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'self'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
    expect(csp.get("font-src")).toEqual(["'self'"]);
    // Ninguna directiva acepta comodines abiertos.
    for (const fuentes of csp.values()) {
      expect(fuentes).not.toContain("*");
      expect(fuentes).not.toContain("https:");
    }
  });
});

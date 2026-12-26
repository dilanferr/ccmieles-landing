import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { IGLESIA } from "@/app/data/iglesia";

/*
 * La dirección del templo sale de app/data/iglesia.ts: `direccion` (el texto
 * que se lee en el sitio y el domicilio de la política de privacidad y los
 * documentos legales) y `domicilio` (lo mismo por partes, para los datos
 * estructurados de Google). Hasta el 26-dic-2026 `direccion` era un texto de
 * relleno («Ven y visítanos en nuestro Templo») y el Inicio tenía la calle y
 * las coordenadas escritas a mano, distintas de las de la ficha de Google.
 */

const leer = (...ruta: string[]) =>
  readFileSync(path.join(process.cwd(), ...ruta), "utf8");

const INICIO = leer("app", "(publica)", "page.tsx");
const NOSOTROS = leer("app", "(publica)", "nosotros", "page.tsx");
const { domicilio } = IGLESIA;

describe("dirección del templo", () => {
  it("el texto visible y los datos estructurados dicen la misma dirección", () => {
    expect(IGLESIA.direccion).toBe(
      `${domicilio.calle}, ${domicilio.comuna}, ${domicilio.region}`,
    );
  });

  it("es una dirección real en Quilicura, no un texto de relleno", () => {
    expect(IGLESIA.direccion).not.toMatch(/visítanos|edítala/i);
    expect(domicilio.calle).toMatch(/\d/);
    expect(domicilio.comuna).toBe("Quilicura");
    expect(domicilio.codigoPostal).toMatch(/^\d{7}$/);
    // Quilicura queda dentro de este recuadro.
    expect(domicilio.lat).toBeGreaterThan(-33.4);
    expect(domicilio.lat).toBeLessThan(-33.3);
    expect(domicilio.lng).toBeGreaterThan(-70.8);
    expect(domicilio.lng).toBeLessThan(-70.7);
  });

  it.each([
    ["del Inicio", INICIO],
    ["de /nosotros", NOSOTROS],
  ])("los datos estructurados %s la toman de IGLESIA.domicilio", (_pagina, fuente) => {
    expect(fuente).toContain("streetAddress: IGLESIA.domicilio.calle");
    expect(fuente).toContain("postalCode: IGLESIA.domicilio.codigoPostal");
    expect(fuente).toContain("latitude: IGLESIA.domicilio.lat");
    expect(fuente).toContain("longitude: IGLESIA.domicilio.lng");
    // Nada escrito a mano que pueda quedar distinto.
    expect(fuente).not.toMatch(/streetAddress:\s*"/);
    expect(fuente).not.toMatch(/latitude:\s*-?\d/);
  });

  it("el mapa de /nosotros muestra la ficha del templo, centrado en su dirección", () => {
    const src = NOSOTROS.match(/src="(https:\/\/www\.google\.com\/maps\/embed\?pb=[^"]+)"/)?.[1];
    expect(src).toBeDefined();
    // La ficha de Google del templo (la misma que abre mapsUrl).
    expect(src).toContain("!1s0x9662c15d6de9a7bb%3A0x97bd1ad96162cfbb");
    expect(src).not.toMatch(/Templo%20ministerio/);
    const lng = Number(src!.match(/!2d(-?[\d.]+)/)?.[1]);
    const lat = Number(src!.match(/!3d(-?[\d.]+)/)?.[1]);
    expect(Math.abs(lat - domicilio.lat)).toBeLessThan(0.005);
    expect(Math.abs(lng - domicilio.lng)).toBeLessThan(0.005);
  });
});

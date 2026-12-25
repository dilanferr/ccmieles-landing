import { describe, it, expect } from "vitest";
import { recortar } from "@/src/utils/texto";

/*
 * recortar(): el tope de largo de las rutas públicas. Un slice simple podía
 * cortar un emoji por la mitad y dejar un sustituto alto suelto: la BD
 * rechazaba el insert y la persona recibía un error en cada reintento.
 */

// Armados con su código: escritos tal cual serían invisibles o ambiguos.
const EMOJI = String.fromCodePoint(0x1f64f); // dos unidades UTF-16
const ALTO = String.fromCharCode(0xd83d); // mitad alta de un par
const NBSP = String.fromCharCode(0xa0);

/** ¿Termina en un sustituto alto sin su pareja? */
const altoSuelto = (s: string) => {
  const c = s.charCodeAt(s.length - 1);
  return c >= 0xd800 && c <= 0xdbff;
};

describe("recortar", () => {
  it("quita los espacios de los extremos (también NBSP, tabs y saltos)", () => {
    expect(recortar(`  hola\t`, 10)).toBe("hola");
    expect(recortar(`${NBSP}hola\n`, 10)).toBe("hola");
  });

  it("convierte a texto y trata null/undefined como vacío", () => {
    expect(recortar(null, 10)).toBe("");
    expect(recortar(undefined, 10)).toBe("");
    expect(recortar(12345, 3)).toBe("123");
  });

  it("deja igual un texto dentro del tope", () => {
    expect(recortar("abc" + EMOJI, 5)).toBe("abc" + EMOJI);
  });

  it("corta por unidades UTF-16, como maxLength", () => {
    expect(recortar("abcdef", 4)).toBe("abcd");
  });

  it("si el corte cae en medio de un emoji, lo deja fuera completo", () => {
    const r = recortar("abc" + EMOJI + "de", 4);
    expect(r).toBe("abc");
    expect(altoSuelto(r)).toBe(false);
    expect(r.isWellFormed()).toBe(true);
  });

  it("conserva un emoji que cabe justo en el tope", () => {
    expect(recortar("ab" + EMOJI + "cd", 4)).toBe("ab" + EMOJI);
  });

  it("nunca termina en un sustituto alto suelto, sea cual sea el tope", () => {
    const texto = (EMOJI + "a").repeat(20);
    for (let n = 0; n <= texto.length + 1; n++) {
      const r = recortar(texto, n);
      expect(r.length).toBeLessThanOrEqual(n);
      expect(altoSuelto(r), `n = ${n}`).toBe(false);
      expect(r.isWellFormed(), `n = ${n}`).toBe(true);
    }
  });

  it("con un tope de 0 o 1 sobre un emoji devuelve vacío", () => {
    expect(recortar(EMOJI, 0)).toBe("");
    expect(recortar(EMOJI, 1)).toBe("");
  });

  it("un sustituto alto suelto al final del corte se quita", () => {
    expect(recortar("ab" + ALTO + "cd", 3)).toBe("ab");
  });
});

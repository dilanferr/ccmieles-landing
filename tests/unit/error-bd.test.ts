import { describe, it, expect } from "vitest";
import { MENSAJE_SIN_DATOS, causa, errorParaLog } from "@/src/utils/error-bd";

/*
 * Lo que /api/peticion y /api/visita escriben en los logs de Vercel cuando la
 * BD rechaza un insert o algo se lanza. Nunca lo que escribió la persona.
 */

const NOMBRE = "Josefina Ugarte";

describe("errorParaLog", () => {
  it.each([...MENSAJE_SIN_DATOS])("un %s: el código y el mensaje (sólo nombra reglas)", (code) => {
    const message = `mensaje del ${code}`;
    expect(errorParaLog({ code, message })).toEqual([code, message]);
  });

  it.each(["22P02", "22003", "P0001", "XX000"])(
    "un %s (su mensaje puede copiar el valor): sólo el código",
    (code) => {
      const r = errorParaLog({ code, message: `invalid input syntax: "${NOMBRE}"` });
      expect(r).toEqual([code]);
      expect(r.join(" ")).not.toContain(NOMBRE);
    },
  );

  it("sin código: «sin-codigo», nunca el mensaje", () => {
    expect(errorParaLog({ code: "", message: `algo con ${NOMBRE}` })).toEqual(["sin-codigo"]);
    expect(errorParaLog({ message: `algo con ${NOMBRE}` })).toEqual(["sin-codigo"]);
  });

  it("un código seguro sin mensaje: sólo el código", () => {
    expect(errorParaLog({ code: "42501", message: "" })).toEqual(["42501"]);
    expect(errorParaLog({ code: "42501" })).toEqual(["42501"]);
  });

  it("acota el mensaje a 300 caracteres", () => {
    const [, mensaje] = errorParaLog({ code: "23514", message: "x".repeat(1000) });
    expect(mensaje).toHaveLength(300);
  });

  it("un código heredado del prototipo no cuenta como seguro", () => {
    for (const code of ["__proto__", "constructor", "toString"]) {
      expect(errorParaLog({ code, message: NOMBRE })).toEqual([code]);
    }
  });
});

describe("causa", () => {
  it("de un Error: su mensaje", () => {
    expect(causa(new Error("fetch failed"))).toBe("fetch failed");
    expect(causa(new TypeError("x"))).toBe("x");
  });

  it("de cualquier otro valor: «error desconocido», nunca el valor", () => {
    for (const v of [{ fila: { nombre: NOMBRE } }, NOMBRE, 42, null, undefined]) {
      expect(causa(v)).toBe("error desconocido");
    }
  });
});

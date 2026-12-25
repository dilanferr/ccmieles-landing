import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { BOM, celdaCsv, filaCsv, textoCsv } from "@/src/utils/csv";

/*
 * CSV de las exportaciones del panel (peticiones y visitas). Lo que escribe
 * cualquier persona en un formulario público termina en el Excel o Google
 * Sheets del equipo pastoral: una celda que empieza con = + - @, tabulación o
 * retorno de carro se lee como fórmula. Un apóstrofo al inicio la deja como
 * texto. Las reglas finas de celdaCsv/filaCsv están en peticiones-csv.test.ts.
 */

describe("BOM", () => {
  it("es U+FEFF, un solo carácter", () => {
    expect(BOM).toHaveLength(1);
    expect(BOM.charCodeAt(0)).toBe(0xfeff);
  });
});

describe("celdaCsv", () => {
  it.each([
    `=HYPERLINK("https://sitio-malicioso","Ver")`,
    "+56 9 1234 5678",
    "-1",
    "@SUM(A1)",
    "\tx",
    "\rx",
    "\nx",
  ])("neutraliza %j con un apóstrofo", (texto) => {
    expect(celdaCsv(texto).startsWith(`"'`)).toBe(true);
  });

  it("deja igual lo que no es fórmula y duplica las comillas", () => {
    expect(celdaCsv("María")).toBe(`"María"`);
    expect(celdaCsv(`Dijo "amén"`)).toBe(`"Dijo ""amén"""`);
    expect(celdaCsv(null)).toBe(`""`);
  });
});

describe("filaCsv / textoCsv", () => {
  it("separa con coma y neutraliza cada celda", () => {
    expect(filaCsv(["Ana", "+56 9 1234 5678", null])).toBe(`"Ana","'+56 9 1234 5678",""`);
  });

  it("arma BOM, cabecera y filas, una por línea", () => {
    const csv = textoCsv(["Nombre", "Teléfono"], [["Ana", "+56 9 1234 5678"], ["=1+1", ""]]);
    expect(csv).toBe(
      BOM + [`"Nombre","Teléfono"`, `"Ana","'+56 9 1234 5678"`, `"'=1+1",""`].join("\n"),
    );
  });

  it("sin filas: sólo BOM y cabecera", () => {
    expect(textoCsv(["A"], [])).toBe(`${BOM}"A"`);
  });
});

// El CSV de peticiones (peticion-contacto.ts) se revisa en
// peticiones-csv.test.ts, que va junto con ese archivo.
describe("las exportaciones del panel usan estos helpers", () => {
  const leer = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

  it.each([
    "app/(admin)/admin/_components/VisitasModule.tsx",
  ])("%s importa de src/utils/csv y no deja un BOM literal", (rel) => {
    const src = leer(rel);
    expect(src).toMatch(/from "@\/src\/utils\/csv"/);
    expect(src).not.toContain(String.fromCharCode(0xfeff));
  });
});

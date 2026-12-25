/**
 * CSV para las exportaciones del panel (peticiones, visitas). Lo que alguien
 * escribe en un formulario público termina en la planilla del equipo pastoral:
 * cada celda se neutraliza para que Excel, Google Sheets o LibreOffice no la
 * lean como fórmula. Módulo puro, sin directivas: lo usan el cliente y los tests.
 */

// Excel, Google Sheets y LibreOffice leen como fórmula una celda que empieza
// con = + - @, tabulación o retorno de carro (también se cubre el salto de
// línea): es la inyección de fórmulas en CSV.
const INICIO_FORMULA_RE = /^[=+\-@\t\r\n]/;

/**
 * BOM (U+FEFF) para el inicio del archivo: Excel abre el CSV como UTF-8 y
 * respeta los acentos. Se arma con su código para no dejar un carácter
 * invisible en el código fuente.
 */
export const BOM = String.fromCharCode(0xfeff);

/**
 * Una celda de CSV, entre comillas dobles. Un nombre como «=HYPERLINK(…)» se
 * ejecutaría como fórmula y un teléfono «+56 9 …» se vería como #ERROR!. Con
 * un apóstrofo al inicio la planilla lo deja como texto.
 */
export function celdaCsv(valor: unknown): string {
  const texto = String(valor ?? "");
  const seguro = INICIO_FORMULA_RE.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}

/** Una fila de CSV: cada celda pasada por celdaCsv, separadas por coma. */
export function filaCsv(celdas: readonly unknown[]): string {
  return celdas.map(celdaCsv).join(",");
}

/** Texto completo del CSV: BOM, cabecera y filas, una por línea. */
export function textoCsv(
  cabecera: readonly unknown[],
  filas: readonly (readonly unknown[])[],
): string {
  return BOM + [cabecera, ...filas].map(filaCsv).join("\n");
}

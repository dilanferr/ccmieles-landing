/**
 * Texto recibido del navegador, sin espacios en los extremos y con a lo más
 * `n` unidades UTF-16 (lo mismo que cuenta `maxLength` en un input).
 *
 * Un `slice` simple puede cortar un emoji (o cualquier carácter fuera del
 * plano básico) por la mitad y dejar un sustituto alto suelto al final: ese
 * texto no es Unicode válido, la BD rechaza el insert y la persona recibe un
 * error en cada reintento. Aquí, si el corte cae en medio de un par, se deja
 * fuera el carácter completo.
 */
export function recortar(v: unknown, n: number): string {
  const s = String(v ?? "").trim();
  if (s.length <= n) return s;
  const corte = s.slice(0, Math.max(0, n));
  const ultimo = corte.charCodeAt(corte.length - 1);
  // 0xD800–0xDBFF: primera mitad (sustituto alto) de un par.
  return ultimo >= 0xd800 && ultimo <= 0xdbff ? corte.slice(0, -1) : corte;
}

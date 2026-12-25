/**
 * Rate-limit best-effort EN MEMORIA por IP (por instancia serverless). No es
 * una garantía dura entre instancias — para eso haría falta un store
 * compartido (p. ej. Upstash Redis) — pero frena floods triviales sin infra
 * adicional. Lo usan /api/peticion y /api/visita, cada una con su limitador.
 */

export type OpcionesLimitador = {
  /** Largo de la ventana deslizante, en ms. */
  ventanaMs: number;
  /** Envíos permitidos por IP dentro de la ventana. */
  maxPorVentana: number;
  /**
   * Sobre este número de IPs guardadas se podan las que no tienen envíos en
   * la última ventana: con IPs falsas o rotativas (p. ej. IPv6) el Map no
   * puede crecer sin límite.
   */
  maxClaves: number;
};

export type Limitador = {
  /** Registra un envío de `ip` y dice si pasó el máximo de la ventana. */
  limitado(ip: string, ahora?: number): boolean;
  /** Cuántas IPs guarda ahora (para pruebas y diagnóstico). */
  claves(): number;
};

export function crearLimitador({
  ventanaMs,
  maxPorVentana,
  maxClaves,
}: OpcionesLimitador): Limitador {
  const hits = new Map<string, number[]>();

  return {
    limitado(ip, ahora = Date.now()) {
      const previos = (hits.get(ip) ?? []).filter((t) => ahora - t < ventanaMs);
      previos.push(ahora);
      // Borrar y volver a insertar deja el Map ordenado por último envío (el
      // más antiguo primero): la poda se detiene en la primera IP vigente.
      hits.delete(ip);
      hits.set(ip, previos);
      if (hits.size > maxClaves) {
        for (const [clave, h] of hits) {
          if (ahora - h[h.length - 1] < ventanaMs) break;
          hits.delete(clave);
        }
      }
      return previos.length > maxPorVentana;
    },
    claves: () => hits.size,
  };
}

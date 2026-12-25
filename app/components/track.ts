"use client";

/*
 * sessionStorage puede no existir o lanzar una excepción (Safari privado
 * antiguo, almacenamiento bloqueado, iframes con sandbox). El tracking jamás
 * debe romper la página: si no hay almacenamiento, los valores viven en
 * memoria mientras dure la pestaña.
 */
export function leerSesion(clave: string): string | null {
  try {
    return sessionStorage.getItem(clave);
  } catch {
    return null;
  }
}

export function guardarSesion(clave: string, valor: string): void {
  try {
    sessionStorage.setItem(clave, valor);
  } catch {
    /* almacenamiento no disponible */
  }
}

let sidMemoria: string | null = null;

/** ID de sesión (anónimo) por pestaña. */
export function sessionId(): string {
  const guardado = leerSesion("mieles.sid");
  if (guardado) return guardado;
  if (!sidMemoria) {
    sidMemoria =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  }
  guardarSesion("mieles.sid", sidMemoria);
  return sidMemoria;
}

/**
 * Helper para registrar eventos de interacción desde componentes cliente.
 * Ej: track("visit_plan_click", { slug: "home" })
 *     track("testimonio_play", { video_id })
 * Envía al endpoint seguro /api/signal (falla en silencio).
 */
export function track(name: string, meta: Record<string, unknown> = {}) {
  try {
    fetch("/api/signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "event",
        name,
        path: typeof window !== "undefined" ? window.location.pathname : null,
        session_id: sessionId(),
        meta,
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* ignora */
  }
}

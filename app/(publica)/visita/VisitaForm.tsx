"use client";

import { useRef, useState } from "react";

type Estado = "idle" | "enviando" | "ok" | "error";

const CUANDO = [
  { value: "proximo-miercoles", label: "Próximo miércoles (culto general, 19:00 hrs)" },
  { value: "proximo-viernes", label: "Próximo viernes (enseñanza bíblica, 19:00 hrs)" },
  { value: "proximo-domingo", label: "Próximo domingo (culto familiar, 11:30 hrs)" },
  { value: "cualquier-dia", label: "Cualquier día que sea bienvenido" },
];

export default function VisitaForm() {
  const [estado, setEstado] = useState<Estado>("idle");
  const tRef = useRef<number>(Date.now());

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEstado("enviando");
    const fd = new FormData(e.currentTarget);
    try {
      const res = await fetch("/api/visita", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: fd.get("nombre"),
          telefono: fd.get("telefono"),
          cuando: fd.get("cuando"),
          mensaje: fd.get("mensaje"),
          website: fd.get("website"), // honeypot
          t: tRef.current,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) setEstado("ok");
      else setEstado("error");
    } catch {
      setEstado("error");
    }
  }

  if (estado === "ok") {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-10 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl">
          🙌
        </div>
        <h3 className="text-xl font-bold text-emerald-800">¡Nos vemos pronto!</h3>
        <p className="mt-2 text-sm text-emerald-700">
          Recibimos tu mensaje. El pastor o alguien del equipo se va a contactar contigo para darte la bienvenida.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      {/* Honeypot oculto */}
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" />

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="nombre" className="block text-sm font-semibold text-slate-700 mb-1.5">
            Nombre <span className="text-red-500">*</span>
          </label>
          <input
            id="nombre"
            name="nombre"
            type="text"
            required
            maxLength={80}
            autoComplete="given-name"
            placeholder="Tu nombre"
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
        </div>
        <div>
          <label htmlFor="telefono" className="block text-sm font-semibold text-slate-700 mb-1.5">
            Teléfono <span className="text-red-500">*</span>
          </label>
          <input
            id="telefono"
            name="telefono"
            type="tel"
            required
            maxLength={20}
            autoComplete="tel"
            placeholder="+56 9 1234 5678"
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
          />
        </div>
      </div>

      <div>
        <label htmlFor="cuando" className="block text-sm font-semibold text-slate-700 mb-1.5">
          ¿Cuándo quisieras venir?
        </label>
        <select
          id="cuando"
          name="cuando"
          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        >
          <option value="">Selecciona una opción</option>
          {CUANDO.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="mensaje" className="block text-sm font-semibold text-slate-700 mb-1.5">
          Mensaje (opcional)
        </label>
        <textarea
          id="mensaje"
          name="mensaje"
          rows={3}
          maxLength={500}
          placeholder="¿Algo que quieras contarnos o preguntarnos? (opcional)"
          className="w-full resize-none rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
        />
      </div>

      {estado === "error" && (
        <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          Hubo un problema al enviar. Por favor intenta nuevamente.
        </p>
      )}

      <button
        type="submit"
        disabled={estado === "enviando"}
        className="w-full rounded-xl bg-blue-700 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-800 disabled:opacity-60"
      >
        {estado === "enviando" ? "Enviando…" : "Quiero visitar la iglesia →"}
      </button>

      <p className="text-center text-xs text-slate-400">
        Tu información es privada y solo la verá el equipo pastoral.
      </p>
    </form>
  );
}

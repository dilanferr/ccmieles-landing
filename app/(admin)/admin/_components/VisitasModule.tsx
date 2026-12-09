"use client";

import { useEffect, useMemo, useState } from "react";
import { getDb } from "./db";
import { Button, EstadoVacio, ModuleHeader, Input } from "./ui";
import { CheckIcon, SearchIcon, UsersIcon, DownloadIcon } from "@/app/components/icons";

type Visita = {
  id: string | number;
  created_at: string;
  nombre: string;
  telefono: string;
  cuando: string | null;
  mensaje: string | null;
  atendido: boolean;
};

const CUANDO_LABEL: Record<string, string> = {
  "proximo-miercoles": "Miércoles",
  "proximo-viernes": "Viernes",
  "proximo-domingo": "Domingo",
  "cualquier-dia": "Cualquier día",
};

function exportarCSV(rows: Visita[]) {
  const head = ["Nombre", "Teléfono", "Cuándo", "Mensaje", "Estado", "Fecha"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const body = rows.map((v) =>
    [
      v.nombre,
      v.telefono,
      v.cuando ? CUANDO_LABEL[v.cuando] ?? v.cuando : "",
      v.mensaje ?? "",
      v.atendido ? "Contactado" : "Pendiente",
      new Date(v.created_at).toLocaleDateString("es-CL"),
    ]
      .map(esc)
      .join(","),
  );
  const csv = ["﻿" + head.join(","), ...body].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `visitas-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function VisitasModule() {
  const supabase = getDb();
  const [lista, setLista] = useState<Visita[]>([]);
  const [loading, setLoading] = useState(true);
  const [actualizando, setActualizando] = useState<Visita["id"] | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "pendientes" | "contactadas">("todas");

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data, error } = await supabase
        .from("visitas_contacto")
        .select("*")
        .order("atendido", { ascending: true })
        .order("created_at", { ascending: false });
      if (!vivo) return;
      if (!error && data) setLista(data as Visita[]);
      setLoading(false);
    })();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function marcar(id: Visita["id"], atendido: boolean) {
    setActualizando(id);
    const { error } = await supabase
      .from("visitas_contacto")
      .update({ atendido })
      .eq("id", id);
    setActualizando(null);
    if (!error) setLista((l) => l.map((v) => (v.id === id ? { ...v, atendido } : v)));
  }

  const pendientes = lista.filter((v) => !v.atendido).length;

  const chips = [
    { id: "todas" as const, label: "Todas", n: lista.length },
    { id: "pendientes" as const, label: "Pendientes", n: pendientes },
    { id: "contactadas" as const, label: "Contactadas", n: lista.length - pendientes },
  ];

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return lista.filter((v) => {
      if (filtro === "pendientes" && v.atendido) return false;
      if (filtro === "contactadas" && !v.atendido) return false;
      if (q) {
        const txt = `${v.nombre} ${v.telefono} ${v.mensaje ?? ""}`.toLowerCase();
        if (!txt.includes(q)) return false;
      }
      return true;
    });
  }, [lista, busqueda, filtro]);

  return (
    <div>
      <ModuleHeader
        icon={<UsersIcon className="h-6 w-6" />}
        titulo="Quiero visitar"
        descripcion="Personas que se registraron para visitar la iglesia por primera vez."
        accion={
          <Button
            variant="ghost"
            onClick={() => exportarCSV(filtradas)}
            disabled={filtradas.length === 0}
          >
            <DownloadIcon className="h-4 w-4" />
            Exportar
          </Button>
        }
      />

      {/* Filtros */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFiltro(c.id)}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                filtro === c.id
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {c.label}
              <span className={`rounded-full px-1.5 text-xs ${filtro === c.id ? "bg-white/20" : "bg-slate-100 dark:bg-slate-700"}`}>
                {c.n}
              </span>
            </button>
          ))}
        </div>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar…"
            className="w-full pl-9 sm:w-56"
          />
        </div>
      </div>

      {loading ? (
        <EstadoVacio loading>Cargando visitas…</EstadoVacio>
      ) : filtradas.length === 0 ? (
        <EstadoVacio>
          {lista.length === 0
            ? "Aún no hay registros de visitas."
            : "Ningún registro coincide con el filtro."}
        </EstadoVacio>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtradas.map((v) => (
            <article
              key={v.id}
              className={`flex flex-col rounded-2xl border p-5 shadow-sm transition-colors ${
                v.atendido
                  ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                  : "border-blue-200 bg-white dark:border-slate-700 dark:bg-slate-900"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{v.nombre}</p>
                  <a
                    href={`tel:${v.telefono}`}
                    className="mt-0.5 inline-block text-sm font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    {v.telefono}
                  </a>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {v.atendido && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                      <CheckIcon className="h-3.5 w-3.5" />
                      Contactado
                    </span>
                  )}
                  {v.cuando && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                      {CUANDO_LABEL[v.cuando] ?? v.cuando}
                    </span>
                  )}
                </div>
              </div>

              {v.mensaje && (
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {v.mensaje}
                </p>
              )}

              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-400">
                  {new Date(v.created_at).toLocaleDateString("es-CL", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </span>
                {v.atendido ? (
                  <Button variant="ghost" loading={actualizando === v.id} onClick={() => marcar(v.id, false)}>
                    Reabrir
                  </Button>
                ) : (
                  <Button loading={actualizando === v.id} onClick={() => marcar(v.id, true)}>
                    <CheckIcon className="h-4 w-4" />
                    Marcar como contactado
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { getDb } from "./db";
import { Button, EstadoVacio, ModuleHeader, Input } from "./ui";
import { CheckIcon, SearchIcon, UsersIcon, DownloadIcon } from "@/app/components/icons";
import { textoCsv } from "@/src/utils/csv";

type Visita = {
  id: string | number;
  created_at: string;
  nombre: string;
  telefono: string;
  cuando: string | null;
  mensaje: string | null;
  atendido: boolean;
};

// Map y no un objeto literal: la anon key es pública y alguien puede insertar
// directo en la tabla un `cuando` como "__proto__" o "constructor". Con un
// objeto, CUANDO_LABEL["__proto__"] devolvía un objeto, React lanzaba al
// renderizarlo y todo el panel caía a la página de error.
const CUANDO_LABEL: ReadonlyMap<string, string> = new Map([
  ["proximo-miercoles", "Miércoles"],
  ["proximo-viernes", "Viernes"],
  ["proximo-domingo", "Domingo"],
  ["cualquier-dia", "Cualquier día"],
]);

/** Etiqueta legible de `cuando`; un valor desconocido se muestra tal cual. */
const etiquetaCuando = (c: string): string => CUANDO_LABEL.get(c) ?? c;

/** Texto de la BD, o null. Nunca un objeto ni un número como hijo de React. */
const textoBd = (v: unknown): string | null => (v == null ? null : String(v));

/**
 * Fila tal como llega de la BD, con cada texto forzado a string: el esquema de
 * producción puede no coincidir con supabase/*.sql y una fila insertada directo
 * con la anon key no pasó por /api/visita.
 */
function aVisita(f: Record<string, unknown>): Visita {
  return {
    id: typeof f.id === "number" ? f.id : String(f.id ?? ""),
    created_at: String(f.created_at ?? ""),
    nombre: textoBd(f.nombre) ?? "",
    telefono: textoBd(f.telefono) ?? "",
    cuando: textoBd(f.cuando),
    mensaje: textoBd(f.mensaje),
    atendido: f.atendido === true,
  };
}

/**
 * Descarga el CSV. Cada celda pasa por celdaCsv (src/utils/csv.ts): un nombre
 * como «=HYPERLINK(…)» no se ejecuta como fórmula y un teléfono «+56 9 …» no
 * se ve como #ERROR!.
 */
function exportarCSV(rows: Visita[]) {
  const head = ["Nombre", "Teléfono", "Cuándo", "Mensaje", "Estado", "Fecha"];
  const body = rows.map((v) => [
    v.nombre,
    v.telefono,
    v.cuando ? etiquetaCuando(v.cuando) : "",
    v.mensaje ?? "",
    v.atendido ? "Contactado" : "Pendiente",
    new Date(v.created_at).toLocaleDateString("es-CL"),
  ]);
  const csv = textoCsv(head, body);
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
  // Error de lectura: se muestra tal cual. Antes una tabla inexistente se veía
  // como "Aún no hay registros de visitas" y el formulario fallaba sin aviso.
  const [falla, setFalla] = useState<string | null>(null);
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
      if (error) setFalla(`${error.code || "?"}: ${error.message || "sin detalle"}`);
      else if (data) setLista((data as Record<string, unknown>[]).map(aVisita));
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
      ) : falla ? (
        <EstadoVacio>
          <p className="max-w-md px-4">
            No se pudieron leer las solicitudes de visita. Si se repite,
            comparte este detalle con soporte:
          </p>
          <code className="mx-4 max-w-full break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {falla}
          </code>
        </EstadoVacio>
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
                      {etiquetaCuando(v.cuando)}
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

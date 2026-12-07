"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Card,
  Field,
  Input,
  Select,
  Button,
  Alerta,
  EstadoVacio,
  ModuleHeader,
} from "./ui";
import {
  CalendarIcon,
  TrashIcon,
  CloseIcon,
  DownloadIcon,
} from "@/app/components/icons";
import { getDb } from "./db";
import { esc, exportarPdf } from "@/src/utils/exportPdf";
import {
  crearServicio,
  actualizarServicio,
  eliminarServicio,
  type ServicioRow,
} from "./servicios-actions";

/* ─── Tipos ─────────────────────────────────────────────── */

type FilaDB = {
  id: string;
  dia: string;
  fecha: string | null;
  hora: string | null;
  actividad: string;
  encargado: string | null;
  coordinador: string;
  lec_biblica: string;
  predicador: string;
  ofrenda: string;
  portero: string;
  dir_alabanza: string;
  encargado_semana: string;
};

type Fila = {
  id: string;
  dia: string;
  hora: string;
  actividad: string;
  coordinador: string;
  lec_biblica: string;
  predicador: string;
  ofrenda: string;
  portero: string;
  dir_alabanza: string;
};

function desdeDB(r: FilaDB): Fila {
  return {
    id: String(r.id),
    dia: r.dia,
    hora: r.hora ?? "",
    actividad: r.actividad,
    coordinador: r.coordinador ?? "",
    lec_biblica: r.lec_biblica ?? "",
    predicador: r.predicador ?? "",
    ofrenda: r.ofrenda ?? "",
    portero: r.portero ?? "",
    dir_alabanza: r.dir_alabanza ?? "",
  };
}

/* ─── Columnas de la pauta ───────────────────────────────── */

const ROLES = [
  { key: "coordinador" as const, label: "Coordinador" },
  { key: "lec_biblica" as const, label: "Lec. Bíblica" },
  { key: "predicador" as const, label: "Predicador" },
  { key: "ofrenda" as const, label: "Ofrenda" },
  { key: "portero" as const, label: "Portero" },
  { key: "dir_alabanza" as const, label: "Dir. Alabanza" },
] as const;

type RoleKey = (typeof ROLES)[number]["key"];

/* ─── Días disponibles ───────────────────────────────────── */

const DIAS = [
  "Domingo", "Lunes", "Martes", "Miércoles",
  "Jueves", "Viernes", "Sábado",
] as const;

const DIA_COLOR: Record<string, string> = {
  Domingo:   "bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
  Miércoles: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300",
  Viernes:   "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
};

/* ─── PDF ────────────────────────────────────────────────── */

const MESES = [
  "enero","febrero","marzo","abril","mayo","junio",
  "julio","agosto","septiembre","octubre","noviembre","diciembre",
];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dd  = (n: number) => String(n).padStart(2, "0");

function rangoSemana(): string {
  const hoy = new Date();
  const dow  = hoy.getDay();
  const lun  = new Date(hoy);
  lun.setDate(hoy.getDate() + (dow === 0 ? -6 : 1 - dow));
  const dom  = new Date(lun);
  dom.setDate(lun.getDate() + 6);
  const d1 = dd(lun.getDate()), d2 = dd(dom.getDate());
  const m1 = MESES[lun.getMonth()], m2 = MESES[dom.getMonth()];
  const y  = dom.getFullYear();
  return m1 === m2
    ? `${d1} al ${d2} de ${cap(m2)}, ${y}`
    : `${d1} de ${cap(m1)} al ${d2} de ${cap(m2)}, ${y}`;
}

const CSS_PDF = `
  .encargado{font-size:14px;font-weight:700;margin-bottom:18px;color:#1e3a8a}
  .encargado span{font-weight:400;color:#334155}
  table{width:100%;border-collapse:collapse;font-size:12px}
  thead th{background:#1e3a8a;color:#fff;padding:9px 10px;text-align:left;
           font-size:10px;text-transform:uppercase;letter-spacing:.05em}
  thead th:first-child{border-radius:6px 0 0 0}
  thead th:last-child{border-radius:0 6px 0 0}
  tbody td{padding:10px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top}
  tbody tr:nth-child(even){background:#f8fafc}
  .dia{font-weight:700;white-space:nowrap}
  .hora{font-size:11px;color:#64748b;margin-top:2px}
  .act{font-size:11px;color:#475569;font-style:italic;margin-top:2px}
  .vacio{color:#cbd5e1}
`;

/* ─── Estado del formulario de nuevo servicio ────────────── */

const VACIO_FORM = { dia: "Miércoles", hora: "", actividad: "" };

/* ════════════════════════════════════════════════════════════
   Componente principal
   ════════════════════════════════════════════════════════════ */

export default function ServiciosModule() {
  const supabase = getDb();

  const [filas,         setFilas]         = useState<Fila[]>([]);
  const [loading,       setLoading]       = useState(true);
  const [dirty,         setDirty]         = useState(false);
  const [guardando,     setGuardando]     = useState(false);
  const [msg,           setMsg]           = useState<{ ok: boolean; text: string } | null>(null);
  const [encSemana,     setEncSemana]     = useState("");  // encargado de la semana

  /* modal de nuevo servicio */
  const [modal,         setModal]         = useState(false);
  const [form,          setForm]          = useState(VACIO_FORM);
  const [creando,       setCreando]       = useState(false);

  const cerrarModal = useCallback(() => { setModal(false); setForm(VACIO_FORM); }, []);

  /* ── Carga inicial ── */
  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data, error } = await supabase
        .from("servicios_semanales")
        .select("id,dia,fecha,hora,actividad,encargado,coordinador,lec_biblica,predicador,ofrenda,portero,dir_alabanza,encargado_semana")
        .order("creado_at", { ascending: true });
      if (!vivo) return;
      if (!error && data) {
        const rows = (data as FilaDB[]).map(desdeDB);
        setFilas(rows);
        const enc = (data as FilaDB[])[0]?.encargado_semana ?? "";
        setEncSemana(enc);
      }
      setLoading(false);
    })();
    return () => { vivo = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── Bloquear scroll con modal abierto ── */
  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cerrarModal(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [modal, cerrarModal]);

  /* ── Orden de la pauta (Dom → Sáb luego hora) ── */
  const ordenadas = useMemo(
    () => [...filas].sort((a, b) => {
      const d = DIAS.indexOf(a.dia as (typeof DIAS)[number]) - DIAS.indexOf(b.dia as (typeof DIAS)[number]);
      return d !== 0 ? d : a.hora.localeCompare(b.hora);
    }),
    [filas],
  );

  /* ── Edición de celda ── */
  function setCell(id: string, campo: RoleKey, valor: string) {
    setFilas(prev => prev.map(r => r.id === id ? { ...r, [campo]: valor } : r));
    setDirty(true);
  }

  /* ── Guardar toda la pauta ── */
  async function guardarPauta() {
    setGuardando(true);
    setMsg(null);
    const resultados = await Promise.all(
      filas.map(r =>
        actualizarServicio(r.id, {
          dia: r.dia,
          fecha: null,
          hora: r.hora || null,
          actividad: r.actividad,
          encargado: null,
          coordinador: r.coordinador,
          lec_biblica: r.lec_biblica,
          predicador: r.predicador,
          ofrenda: r.ofrenda,
          portero: r.portero,
          dir_alabanza: r.dir_alabanza,
          encargado_semana: encSemana,
        }),
      ),
    );
    setGuardando(false);
    const fallo = resultados.find(r => !r.ok);
    if (fallo) {
      setMsg({ ok: false, text: fallo.error ?? "Error al guardar." });
      return;
    }
    setDirty(false);
    setMsg({ ok: true, text: "Pauta guardada correctamente." });
  }

  /* ── Agregar nuevo servicio ── */
  async function agregarServicio() {
    if (!form.actividad.trim()) return;
    setCreando(true);
    const res = await crearServicio({
      dia: form.dia,
      fecha: null,
      hora: form.hora || null,
      actividad: form.actividad,
      encargado: null,
      coordinador: "",
      lec_biblica: "",
      predicador: "",
      ofrenda: "",
      portero: "",
      dir_alabanza: "",
      encargado_semana: encSemana,
    });
    setCreando(false);
    if (!res.ok || !res.data) {
      setMsg({ ok: false, text: res.error ?? "No se pudo agregar." });
      return;
    }
    setFilas(prev => [...prev, desdeDB(res.data as ServicioRow & { encargado_semana: string })]);
    cerrarModal();
    setMsg({ ok: true, text: "Servicio agregado." });
  }

  /* ── Eliminar fila ── */
  async function quitar(id: string, nombre: string) {
    if (!confirm(`¿Quitar "${nombre}" de la pauta?`)) return;
    const res = await eliminarServicio(id);
    if (!res.ok) { setMsg({ ok: false, text: res.error ?? "Error al eliminar." }); return; }
    setFilas(prev => prev.filter(r => r.id !== id));
    setMsg({ ok: true, text: "Servicio eliminado." });
  }

  /* ── Exportar PDF ── */
  function exportar() {
    const filaMuted = '<span class="vacio">—</span>';
    const rows = ordenadas.map(r => {
      const cols = ROLES.map(c => `<td>${r[c.key] ? esc(r[c.key]) : filaMuted}</td>`).join("");
      return `<tr>
        <td>
          <div class="dia">${esc(r.dia)}</div>
          ${r.hora ? `<div class="hora">${esc(r.hora)}</div>` : ""}
          ${r.actividad ? `<div class="act">${esc(r.actividad)}</div>` : ""}
        </td>
        ${cols}
      </tr>`;
    }).join("");

    const encDiv = encSemana
      ? `<div class="encargado">Encargado de la semana: <span>${esc(encSemana)}</span></div>`
      : "";

    const cuerpo = `
      ${encDiv}
      <table>
        <thead><tr>
          <th>Días</th>
          ${ROLES.map(c => `<th>${c.label}</th>`).join("")}
        </tr></thead>
        <tbody>${rows}</tbody>
      </table>`;

    const ok = exportarPdf({
      titulo: "Pauta Semanal",
      encabezado: "Servicios de la Semana · Iglesia Mieles",
      subtitulo: `De ${rangoSemana()}`,
      cuerpo,
      estilos: CSS_PDF,
      ancho: 980,
      margenMm: 12,
    });
    if (!ok) setMsg({ ok: false, text: "Permite ventanas emergentes para exportar." });
  }

  /* ══════════════════════════════════════════════════════════
     Render
     ══════════════════════════════════════════════════════════ */

  return (
    <div>
      <ModuleHeader
        icon={<CalendarIcon className="h-6 w-6" />}
        titulo="Servicios de la Semana"
        descripcion="Rellena la pauta semanal con los encargados de cada rol."
        accion={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={exportar} disabled={loading || ordenadas.length === 0}>
              <DownloadIcon className="h-4 w-4" />
              Exportar Pauta
            </Button>
            <Button type="button" onClick={() => setModal(true)}>
              + Agregar servicio
            </Button>
          </div>
        }
      />

      {/* ── Encargado de la semana ── */}
      <Card className="mb-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
          <div className="flex-1">
            <Field label="Encargado de la semana">
              <Input
                placeholder="Ej: Pastor Luis Torres"
                value={encSemana}
                onChange={e => { setEncSemana(e.target.value); setDirty(true); }}
              />
            </Field>
          </div>
          <p className="pb-2.5 text-sm text-slate-400 dark:text-slate-500">
            Semana del {rangoSemana()}
          </p>
        </div>
      </Card>

      {/* ── Tabla / pauta ── */}
      <Card className="p-0 sm:p-0">
        {loading ? (
          <div className="p-6"><EstadoVacio loading>Cargando pauta…</EstadoVacio></div>
        ) : ordenadas.length === 0 ? (
          <div className="p-6">
            <EstadoVacio>
              Aún no hay servicios. Agrega el primero con el botón de arriba.
            </EstadoVacio>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left dark:border-slate-800">
                  <th className="bg-slate-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    Días
                  </th>
                  {ROLES.map(c => (
                    <th
                      key={c.key}
                      className="bg-slate-50 px-3 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-900 dark:text-slate-400"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th className="bg-slate-50 px-3 py-3" />
                </tr>
              </thead>
              <tbody>
                {ordenadas.map((r, i) => (
                  <tr
                    key={r.id}
                    className={`border-b border-slate-100 last:border-0 dark:border-slate-800 ${
                      i % 2 === 1 ? "bg-slate-50/50 dark:bg-slate-800/20" : ""
                    }`}
                  >
                    {/* Columna DÍA — solo lectura */}
                    <td className="px-4 py-3 align-top">
                      <span
                        className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                          DIA_COLOR[r.dia] ?? "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {r.dia}
                      </span>
                      {r.hora && (
                        <p className="mt-1 text-[11px] text-slate-400">{r.hora}</p>
                      )}
                      {r.actividad && (
                        <p className="mt-0.5 text-[11px] text-slate-400 italic">{r.actividad}</p>
                      )}
                    </td>

                    {/* Celdas editables para cada rol */}
                    {ROLES.map(c => (
                      <td key={c.key} className="px-2 py-2 align-top">
                        <input
                          type="text"
                          value={r[c.key]}
                          onChange={e => setCell(r.id, c.key, e.target.value)}
                          placeholder="—"
                          className="w-full min-w-[90px] rounded-lg bg-transparent px-2 py-1.5 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-300 hover:bg-slate-100 focus:bg-blue-50 focus:ring-1 focus:ring-blue-200 dark:text-slate-100 dark:hover:bg-slate-800 dark:focus:bg-blue-950/30 dark:focus:ring-blue-800"
                        />
                      </td>
                    ))}

                    {/* Eliminar */}
                    <td className="px-2 py-2 align-top">
                      <button
                        type="button"
                        onClick={() => quitar(r.id, r.actividad || r.dia)}
                        aria-label={`Quitar ${r.actividad || r.dia}`}
                        className="inline-grid h-8 w-8 place-items-center rounded-lg text-slate-300 transition-colors hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── Botón guardar + alertas ── */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex-1">
          {msg && <Alerta ok={msg.ok}>{msg.text}</Alerta>}
        </div>
        {dirty && (
          <Button onClick={guardarPauta} loading={guardando}>
            Guardar pauta
          </Button>
        )}
      </div>

      {/* ── Modal: agregar servicio ── */}
      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={cerrarModal}
          className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Agregar servicio
              </h2>
              <button
                type="button"
                onClick={cerrarModal}
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <CloseIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Día">
                  <Select value={form.dia} onChange={e => setForm(f => ({ ...f, dia: e.target.value }))}>
                    {DIAS.map(d => <option key={d} value={d}>{d}</option>)}
                  </Select>
                </Field>
                <Field label="Hora" hint="Ej: 20:00 hrs">
                  <Input
                    value={form.hora}
                    onChange={e => setForm(f => ({ ...f, hora: e.target.value }))}
                    placeholder="20:00 hrs"
                  />
                </Field>
              </div>

              <Field label="Nombre del servicio">
                <Input
                  value={form.actividad}
                  onChange={e => setForm(f => ({ ...f, actividad: e.target.value }))}
                  placeholder="Ej: Culto General, Culto Familiar"
                />
              </Field>

              <div className="flex justify-end gap-3 pt-1">
                <Button type="button" variant="ghost" onClick={cerrarModal} disabled={creando}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={agregarServicio}
                  loading={creando}
                  disabled={!form.actividad.trim()}
                >
                  Agregar
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

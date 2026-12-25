"use client";

import { useEffect, useMemo, useState } from "react";
import { getDb } from "./db";
import { Alerta, Button, EstadoVacio, ModuleHeader, Input, Select } from "./ui";
import {
  PrayingHands,
  CheckIcon,
  SearchIcon,
  DownloadIcon,
  MailIcon,
} from "@/app/components/icons";
import {
  csvPeticiones,
  enlaceWhatsAppPeticion,
  formatearTelefono,
  nombreParaSaludo,
} from "./peticion-contacto";

type Peticion = {
  id: string | number;
  nombre: string | null;
  apellido: string | null;
  motivo: string | null;
  descripcion: string | null;
  leido: boolean;
  /** Marcó «Me gustaría que me contacten para orar conmigo o acompañarme» (consentimiento expreso). */
  acepta_contacto: boolean;
  /** Sólo dígitos con código de país (56912345678), apto para wa.me. */
  telefono: string | null;
  correo: string | null;
};

type EstadoFiltro = "todas" | "nuevas" | "atendidas";

// Sólo las columnas que usa el panel (no "*"): las peticiones pueden traer
// datos sensibles. Las de contacto las agrega supabase/peticiones-contacto.sql
// y faltan mientras ese SQL no se corra en producción.
const COLUMNAS = "id, nombre, apellido, motivo, descripcion, leido";
const COLUMNAS_CON_CONTACTO = `${COLUMNAS}, acepta_contacto, telefono, correo`;

/** Fila tal como llega de la BD (sin contacto si faltan las columnas). */
type FilaDb = Omit<Peticion, "acepta_contacto" | "telefono" | "correo"> & {
  acepta_contacto?: boolean | null;
  telefono?: string | null;
  correo?: string | null;
};

/** Texto de la BD, o null. Nunca un objeto ni un número como hijo de React. */
const textoBd = (v: unknown): string | null => (v == null ? null : String(v));

/**
 * Fila del panel. Cada texto se fuerza a string: el esquema de producción
 * puede no coincidir con supabase/*.sql. El teléfono y el correo sólo se usan
 * si la persona autorizó el contacto.
 */
function aPeticion(f: FilaDb): Peticion {
  const acepta = f.acepta_contacto === true;
  return {
    id: typeof f.id === "number" ? f.id : String(f.id ?? ""),
    nombre: textoBd(f.nombre),
    apellido: textoBd(f.apellido),
    motivo: textoBd(f.motivo),
    descripcion: textoBd(f.descripcion),
    leido: f.leido === true,
    acepta_contacto: acepta,
    telefono: acepta ? textoBd(f.telefono) || null : null,
    correo: acepta ? textoBd(f.correo) || null : null,
  };
}

/**
 * ¿La lectura falló sólo porque aún no existen las columnas de contacto?
 * PostgREST responde 42703 ("column … does not exist") o PGRST204 (columna
 * fuera de su caché de esquema).
 */
function faltanColumnasContacto(error: { code?: string; message?: string }) {
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    /acepta_contacto|telefono|correo/.test(error.message ?? "")
  );
}

type Carga =
  | { ok: true; filas: Peticion[]; conContacto: boolean }
  | { ok: false; codigo: string | null };

async function cargarPeticiones(): Promise<Carga> {
  const leer = (columnas: string) =>
    getDb()
      .from("peticiones_oracion")
      .select(columnas)
      .order("leido", { ascending: true })
      .order("id", { ascending: false });
  try {
    let conContacto = true;
    let res = await leer(COLUMNAS_CON_CONTACTO);
    if (res.error && faltanColumnasContacto(res.error)) {
      // Sin el SQL nuevo: se muestran las peticiones igual, sin el contacto.
      conContacto = false;
      res = await leer(COLUMNAS);
    }
    if (res.error) return { ok: false, codigo: res.error.code || null };
    // El cliente no tiene esquema tipado: la forma de la fila la fija COLUMNAS.
    const filas = ((res.data ?? []) as unknown as FilaDb[]).map(aPeticion);
    return { ok: true, filas, conContacto };
  } catch {
    return { ok: false, codigo: null };
  }
}

function mensajeErrorCarga(codigo: string | null): string {
  return codigo
    ? `No se pudieron cargar las peticiones (código ${codigo}). Revisa tu conexión o vuelve a iniciar sesión e inténtalo otra vez. Si sigue igual, comparte ese código con quien administra el sitio.`
    : "No se pudieron cargar las peticiones. Revisa tu conexión o vuelve a iniciar sesión e inténtalo otra vez.";
}

const ASUNTO_CORREO = "Tu petición de oración";

/**
 * mailto: con el asunto listo. El CHECK de la BD admite "?", "&" o "#" en el
 * correo: se codifica todo lo que no es habitual en una dirección para que no
 * pueda sumar destinatarios ni otros campos al mensaje.
 */
function enlaceCorreo(correo: string): string {
  const para = correo.replace(/[^A-Za-z0-9.@_+-]/gu, (c) => encodeURIComponent(c));
  return `mailto:${para}?subject=${encodeURIComponent(ASUNTO_CORREO)}`;
}

/**
 * Descarga el CSV. El texto lo arma csvPeticiones (peticion-contacto.ts): ahí
 * se neutralizan las celdas que una planilla leería como fórmula.
 */
function exportarCSV(rows: Peticion[], conContacto: boolean) {
  const csv = csvPeticiones(rows, conContacto);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `peticiones-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const chipClase = (activo: boolean) =>
  `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
    activo
      ? "bg-blue-600 text-white"
      : "border border-slate-200 bg-white text-slate-600 hover:border-blue-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
  }`;

const contadorClase = (activo: boolean) =>
  `rounded-full px-1.5 text-xs ${
    activo ? "bg-white/20" : "bg-slate-100 dark:bg-slate-700"
  }`;

export default function PeticionesModule() {
  const supabase = getDb();
  const [lista, setLista] = useState<Peticion[]>([]);
  const [loading, setLoading] = useState(true);
  // Peticiones que se están marcando o reabriendo (pueden ser varias a la vez)
  // y el aviso de las que no se pudieron cambiar.
  const [actualizando, setActualizando] = useState<ReadonlySet<Peticion["id"]>>(
    () => new Set(),
  );
  const [errorMarcar, setErrorMarcar] = useState<ReadonlyMap<Peticion["id"], string>>(
    () => new Map(),
  );
  // Un error de carga se muestra: nunca una lista vacía que aparente no haber peticiones.
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  // false si la BD aún no tiene las columnas de contacto (falta correr el SQL).
  const [contactoDisponible, setContactoDisponible] = useState(true);
  // Cada "Reintentar" lo incrementa y vuelve a correr la carga.
  const [intento, setIntento] = useState(0);

  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState<EstadoFiltro>("todas");
  const [motivo, setMotivo] = useState("");
  const [soloContacto, setSoloContacto] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const res = await cargarPeticiones();
      if (!vivo) return;
      if (res.ok) {
        setLista(res.filas);
        setContactoDisponible(res.conContacto);
      } else {
        setErrorCarga(mensajeErrorCarga(res.codigo));
      }
      setLoading(false);
    })();
    return () => {
      vivo = false;
    };
  }, [intento]);

  function reintentar() {
    setErrorCarga(null);
    setLoading(true);
    setIntento((n) => n + 1);
  }

  /**
   * Marca una petición como atendida (o la reabre). La tarjeta sólo cambia si
   * la BD confirma el cambio; si no, se queda como estaba y muestra un aviso.
   */
  async function marcar(id: Peticion["id"], leido: boolean) {
    const accion = leido ? "marcar como atendida" : "reabrir";
    setActualizando((s) => new Set(s).add(id));
    setErrorMarcar((m) => {
      if (!m.has(id)) return m;
      const sinAviso = new Map(m);
      sinAviso.delete(id);
      return sinAviso;
    });

    let fallo: string | null = null;
    try {
      // Sólo `leido`: es lo único que el panel cambia y la única columna que
      // la BD le deja cambiar. select("id") devuelve las filas que de verdad
      // cambiaron: sin error y sin filas, la RLS no lo permitió.
      const { data, error } = await supabase
        .from("peticiones_oracion")
        .update({ leido })
        .eq("id", id)
        .select("id");
      if (error) {
        fallo = error.code
          ? `No se pudo ${accion} (código ${error.code}). Inténtalo de nuevo.`
          : `No se pudo ${accion}. Revisa tu conexión e inténtalo de nuevo.`;
      } else if (!data?.length) {
        fallo = `No se pudo ${accion}: la petición ya no existe o tu usuario no puede modificarla.`;
      }
    } catch {
      fallo = `No se pudo ${accion}. Revisa tu conexión e inténtalo de nuevo.`;
    }

    setActualizando((s) => {
      const resto = new Set(s);
      resto.delete(id);
      return resto;
    });
    if (fallo) {
      const mensaje = fallo;
      setErrorMarcar((m) => new Map(m).set(id, mensaje));
    } else {
      setLista((l) => l.map((p) => (p.id === id ? { ...p, leido } : p)));
    }
  }

  const motivos = useMemo(
    () =>
      Array.from(new Set(lista.map((p) => p.motivo).filter(Boolean))) as string[],
    [lista],
  );

  // Sin las columnas de contacto el chip se oculta y su filtro no aplica.
  const filtrarContacto = soloContacto && contactoDisponible;

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return lista.filter((p) => {
      if (estado === "nuevas" && p.leido) return false;
      if (estado === "atendidas" && !p.leido) return false;
      if (motivo && p.motivo !== motivo) return false;
      if (filtrarContacto && !p.acepta_contacto) return false;
      if (q) {
        const tel = p.telefono
          ? `${p.telefono} ${formatearTelefono(p.telefono)}`
          : "";
        const texto = `${p.nombre ?? ""} ${p.apellido ?? ""} ${p.descripcion ?? ""} ${p.correo ?? ""} ${tel}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [lista, busqueda, estado, motivo, filtrarContacto]);

  const pendientes = lista.filter((p) => !p.leido).length;
  const atendidas = lista.length - pendientes;
  const conContacto = lista.filter((p) => p.acepta_contacto).length;

  const chips: { id: EstadoFiltro; label: string; n: number }[] = [
    { id: "todas", label: "Todas", n: lista.length },
    { id: "nuevas", label: "Nuevas", n: pendientes },
    { id: "atendidas", label: "Atendidas", n: atendidas },
  ];

  return (
    <div>
      <ModuleHeader
        icon={<PrayingHands className="h-6 w-6" />}
        titulo="Peticiones de Oración"
        descripcion="Lee, filtra y gestiona lo que envían los hermanos."
        accion={
          <Button
            variant="ghost"
            onClick={() => exportarCSV(filtradas, contactoDisponible)}
            disabled={filtradas.length === 0}
          >
            <DownloadIcon className="h-4 w-4" />
            Exportar
          </Button>
        }
      />

      {/* Barra de filtros */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={estado === c.id}
              onClick={() => setEstado(c.id)}
              className={chipClase(estado === c.id)}
            >
              {c.label}
              {!errorCarga && (
                <span className={contadorClase(estado === c.id)}>{c.n}</span>
              )}
            </button>
          ))}
          {contactoDisponible && (
            <>
              <span
                aria-hidden="true"
                className="mx-1 hidden h-6 w-px bg-slate-200 sm:block dark:bg-slate-700"
              />
              <button
                type="button"
                aria-pressed={soloContacto}
                onClick={() => setSoloContacto((v) => !v)}
                className={chipClase(soloContacto)}
              >
                Con contacto
                {!errorCarga && (
                  <span className={contadorClase(soloContacto)}>
                    {conContacto}
                  </span>
                )}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {motivos.length > 0 && (
            <Select
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className="w-auto"
            >
              <option value="">Todos los motivos</option>
              {motivos.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          )}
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
      </div>

      {!contactoDisponible && (
        <p className="mb-4 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Para ver los datos de contacto falta correr{" "}
          <code className="font-mono text-slate-700 dark:text-slate-300">
            supabase/peticiones-contacto.sql
          </code>{" "}
          en Supabase.
        </p>
      )}

      {loading ? (
        <EstadoVacio loading>Cargando peticiones…</EstadoVacio>
      ) : errorCarga ? (
        <div className="space-y-3">
          <Alerta ok={false}>{errorCarga}</Alerta>
          <Button variant="ghost" onClick={reintentar}>
            Reintentar
          </Button>
        </div>
      ) : filtradas.length === 0 ? (
        <EstadoVacio>
          {lista.length === 0
            ? "Aún no hay peticiones de oración."
            : "Ninguna petición coincide con el filtro."}
        </EstadoVacio>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtradas.map((p) => {
            // Primer nombre para los aria-label (null si prefirió el anonimato).
            const quien = nombreParaSaludo(p.nombre);
            const wa = enlaceWhatsAppPeticion(p.telefono, p.nombre);
            const cambiando = actualizando.has(p.id);
            const aviso = errorMarcar.get(p.id);
            return (
              <article
                key={p.id}
                className={`flex flex-col rounded-2xl border p-5 shadow-sm transition-colors ${
                  p.leido
                    ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                    : "border-blue-200 bg-white dark:border-slate-700 dark:bg-slate-900"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {[p.nombre, p.apellido].filter(Boolean).join(" ") ||
                        "Anónimo"}
                    </p>
                    {(p.motivo || p.acepta_contacto) && (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {p.motivo && (
                          <span className="inline-flex rounded-full bg-blue-700 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                            {p.motivo}
                          </span>
                        )}
                        {p.acepta_contacto && (
                          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                            Pidió contacto
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  {p.leido && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
                      <CheckIcon className="h-3.5 w-3.5" />
                      Atendida
                    </span>
                  )}
                </div>

                <p className="mt-3 flex-1 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {p.descripcion || "Sin descripción."}
                </p>

                {/* Contacto autorizado: WhatsApp primero, correo como alternativa. */}
                {p.acepta_contacto && (p.telefono || p.correo) && (
                  <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-white/70 p-3 dark:border-slate-700 dark:bg-slate-900/40">
                    {p.telefono && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                          {formatearTelefono(p.telefono)}
                        </span>
                        {wa && (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={
                              quien
                                ? `Escribirle a ${quien} por WhatsApp`
                                : "Escribir por WhatsApp"
                            }
                            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                          >
                            <span aria-hidden="true">💬</span>
                            WhatsApp
                          </a>
                        )}
                      </div>
                    )}
                    {p.correo && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="min-w-0 break-all text-sm text-slate-700 dark:text-slate-200">
                          {p.correo}
                        </span>
                        <a
                          href={enlaceCorreo(p.correo)}
                          aria-label={
                            quien
                              ? `Escribirle a ${quien} por correo`
                              : "Escribir por correo"
                          }
                          className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:border-blue-200 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
                        >
                          <MailIcon className="h-4 w-4" aria-hidden="true" />
                          Correo
                        </a>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
                  {aviso && (
                    <p
                      role="alert"
                      className="min-w-0 flex-1 basis-48 text-sm text-red-700 dark:text-red-300"
                    >
                      {aviso}
                    </p>
                  )}
                  {p.leido ? (
                    <Button
                      variant="ghost"
                      loading={cambiando}
                      onClick={() => marcar(p.id, false)}
                    >
                      Reabrir
                    </Button>
                  ) : (
                    <Button
                      loading={cambiando}
                      onClick={() => marcar(p.id, true)}
                    >
                      <CheckIcon className="h-4 w-4" />
                      Marcar como atendida
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

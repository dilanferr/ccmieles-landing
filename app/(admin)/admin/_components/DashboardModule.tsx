"use client";

import { useEffect, useState, type ReactNode } from "react";
import { getDb } from "./db";
import { Card, EstadoVacio, ModuleHeader } from "./ui";
import type { Rol, TabId } from "./types";
import { puedeVer } from "./permisos-panel";
import { fuentesPorSesion, resumenFuentes, type FilaVisita } from "./fuente-trafico";
import {
  MAX_FILAS,
  detalleError,
  esMuestraParcial,
  etiquetaRuta,
  estadoAnalitica,
  fechaHoraCorta,
  legible,
  notaAnalitica,
  paginasMasVistas,
  ultimaVisita,
  type EstadoAnalitica,
} from "./analitica-estado";
import {
  GridIcon,
  ChartIcon,
  MegaphoneIcon,
  CalendarIcon,
  PrayingHands,
  WalletIcon,
  UsersIcon,
  HeartIcon,
  type Icon,
} from "@/app/components/icons";

type TurnoResumen = {
  fecha: string;
  equipo: string;
  miembro: string;
  rol: string | null;
};

type Datos = {
  visitasHoy: number;
  visitasMes: number;
  activos: number;
  // path null = visitas sin ruta (se muestran con etiquetaRuta).
  topPaginas: { path: string | null; n: number }[];
  fuentes: { fuente: string; n: number }[];
  // Sesiones de TODAS las fuentes (no sólo de las 6 que se muestran): es el
  // denominador de los porcentajes, para no inflarlos cuando hay más de 6.
  fuentesTotal: number;
  analitica: EstadoAnalitica;
  // true si el mes tiene más visitas de las que la API entrega en una
  // consulta: páginas y fuentes se calculan sobre las más recientes.
  muestraParcial: boolean;
  // null = no se pudo leer: se muestra "—", nunca un 0 que no es tal. Las
  // peticiones también son null si el rol no puede leerlas (ni se muestran).
  noticias: number | null;
  eventos: number | null;
  peticiones: number | null;
  pendientes: number | null;
  supabaseOk: boolean;
  // Widgets según rol (null = el rol no tiene acceso a esa fuente).
  balance: { ingresos: number; egresos: number } | null;
  turnos: TurnoResumen[] | null;
  cumples: { nombre: string; dia: number }[] | null;
};

const nf = (n: number) => n.toLocaleString("es-CL");
const clp = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const ymd = (dt: Date) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;

const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const fechaCorta = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${DIAS_CORTOS[dt.getDay()]} ${d}/${m}`;
};

const FINANZAS_ROLES: Rol[] = ["admin", "pastor", "tesorero"];
const TURNOS_ROLES: Rol[] = ["admin", "pastor", "lider"];
const MIEMBROS_ROLES: Rol[] = ["admin", "pastor", "secretaria"];
// Los mismos que la RLS de peticiones_oracion (peticiones_lectura_rol). Para
// el resto el conteo no falla: da 0, y el panel mostraba "0 pendientes".
const PETICIONES_ROLES: Rol[] = ["admin", "pastor", "intercesion"];

// Quién puede ABRIR la pestaña a la que lleva un atajo del panel: las mismas
// reglas con que AdminShell arma el menú (permisos-panel.ts). Sin acceso, el
// atajo no se dibuja como botón (no llevaría a ninguna parte) y sólo queda la
// cifra.

/** Lo que se muestra si la carga falla con una excepción: nada inventado. */
const SIN_DATOS: Omit<Datos, "analitica"> = {
  visitasHoy: 0,
  visitasMes: 0,
  activos: 0,
  topPaginas: [],
  fuentes: [],
  fuentesTotal: 0,
  muestraParcial: false,
  noticias: null,
  eventos: null,
  peticiones: null,
  pendientes: null,
  supabaseOk: false,
  balance: null,
  turnos: null,
  cumples: null,
};

export default function DashboardModule({
  onIr,
  rol,
}: {
  onIr: (t: TabId) => void;
  rol: Rol;
}) {
  const supabase = getDb();
  const [d, setD] = useState<Datos | null>(null);
  const [loading, setLoading] = useState(true);

  const verFinanzas = FINANZAS_ROLES.includes(rol);
  const verTurnos = TURNOS_ROLES.includes(rol);
  const verMiembros = MIEMBROS_ROLES.includes(rol);
  const verPeticiones = PETICIONES_ROLES.includes(rol);

  useEffect(() => {
    let vivo = true;

    const cargar = async (): Promise<Datos> => {
      const now = new Date();
      const hoy = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const mes = new Date(now.getFullYear(), now.getMonth(), 1);
      const cinco = new Date(now.getTime() - 5 * 60 * 1000);
      const mesActual = now.getMonth() + 1;
      // Semana actual (lunes → domingo) para el widget de turnos.
      const offLun = (now.getDay() + 6) % 7;
      const lunes = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offLun);
      const domingo = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 6);

      const countRows = async (
        tabla: string,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        filtro?: (q: any) => any,
      ): Promise<number | null> => {
        let q = supabase.from(tabla).select("*", { count: "exact", head: true });
        if (filtro) q = filtro(q);
        const { count, error } = await q;
        return error ? null : (count ?? 0);
      };

      // Contenido. Las peticiones, sólo si la RLS deja leerlas a este rol.
      const [noticias, eventos, peticiones, pendientes] = await Promise.all([
        countRows("noticias"),
        countRows("eventos"),
        verPeticiones ? countRows("peticiones_oracion") : null,
        verPeticiones
          ? countRows("peticiones_oracion", (q) => q.eq("leido", false))
          : null,
      ]);

      // Analítica (page_views). Primero una lectura real: ver
      // analitica-estado.ts. Cualquier error se muestra; nunca se convierte
      // en "0 visitas".
      const sonda = await supabase
        .from("page_views")
        .select("creado_at")
        .order("creado_at", { ascending: false })
        .limit(1);
      let analitica = estadoAnalitica(sonda, now.getTime());

      let visitasHoy = 0;
      let visitasMes = 0;
      let activos = 0;
      let topPaginas: Datos["topPaginas"] = [];
      let fuentes: { fuente: string; n: number }[] = [];
      let fuentesTotal = 0;
      let muestraParcial = false;

      if (legible(analitica)) {
        const [hoyN, mesN, recientes, muestra] = await Promise.all([
          countRows("page_views", (q) => q.gte("creado_at", hoy.toISOString())),
          countRows("page_views", (q) => q.gte("creado_at", mes.toISOString())),
          supabase
            .from("page_views")
            .select("session_id")
            .gte("creado_at", cinco.toISOString())
            .limit(MAX_FILAS),
          supabase
            .from("page_views")
            .select("path, session_id, referrer, utm_source, creado_at")
            .gte("creado_at", mes.toISOString())
            .order("creado_at", { ascending: false })
            .limit(MAX_FILAS),
        ]);
        const fallo = recientes.error ?? muestra.error;
        if (hoyN === null || mesN === null || fallo) {
          analitica = {
            tipo: "error",
            detalle: fallo ? detalleError(fallo) : "no se pudieron contar las visitas",
          };
        } else {
          visitasHoy = hoyN;
          visitasMes = mesN;
          // Sesiones distintas; una fila sin sesión (null o vacía) no cuenta.
          activos = new Set(
            ((recientes.data ?? []) as ({ session_id: string | null } | null)[])
              .map((r) => r?.session_id)
              .filter((sid): sid is string => typeof sid === "string" && sid !== ""),
          ).size;

          const filas = (muestra.data ?? []) as (FilaVisita & { path: string | null })[];
          // El conteo y la muestra son dos lecturas distintas: entre una y
          // otra pueden llegar visitas nuevas. Sólo hubo recorte si la
          // muestra llegó al tope de filas.
          muestraParcial = esMuestraParcial(filas.length, mesN, MAX_FILAS);
          topPaginas = paginasMasVistas(filas, 6);
          // Una fuente por sesión (UTM primero), igual que en Impacto. Los
          // porcentajes se calculan sobre todas, aunque se muestren 6.
          const resumen = resumenFuentes(fuentesPorSesion(filas), 6);
          fuentes = resumen.top;
          fuentesTotal = resumen.total;
        }
      }

      // ── Widgets según rol. La RLS es la barrera real; aquí sólo pedimos
      //    lo que el rol puede ver para no mostrar tarjetas vacías/erróneas.
      let balance: Datos["balance"] = null;
      if (verFinanzas) {
        const { data: trx } = await supabase
          .from("transacciones_financieras")
          .select("tipo, monto")
          .is("eliminado_at", null)
          .gte("fecha", ymd(mes));
        if (trx) {
          let ingresos = 0;
          let egresos = 0;
          (trx as { tipo: string; monto: number }[]).forEach((t) => {
            if (t.tipo === "ingreso") ingresos += t.monto;
            else egresos += t.monto;
          });
          balance = { ingresos, egresos };
        }
      }

      let turnos: Datos["turnos"] = null;
      if (verTurnos) {
        const [tRes, eRes, dRes] = await Promise.all([
          supabase
            .from("turnos_servidores")
            .select("fecha, equipo_id, miembro_id, rol_en_equipo")
            .gte("fecha", ymd(hoy))
            .lte("fecha", ymd(domingo))
            .order("fecha", { ascending: true }),
          supabase.from("equipos").select("id, nombre"),
          supabase.rpc("directorio_miembros"),
        ]);
        const eqMap = new Map(
          ((eRes.data as { id: string; nombre: string }[]) ?? []).map((e) => [
            e.id,
            e.nombre,
          ]),
        );
        const miMap = new Map(
          ((dRes.data as { id: string; nombre: string }[]) ?? []).map((m) => [
            m.id,
            m.nombre,
          ]),
        );
        turnos = (
          (tRes.data as {
            fecha: string;
            equipo_id: string;
            miembro_id: string | null;
            rol_en_equipo: string | null;
          }[]) ?? []
        )
          .slice(0, 8)
          .map((t) => ({
            fecha: t.fecha,
            equipo: eqMap.get(t.equipo_id) ?? "Equipo",
            miembro: t.miembro_id ? (miMap.get(t.miembro_id) ?? "—") : "Sin asignar",
            rol: t.rol_en_equipo,
          }));
      }

      let cumples: Datos["cumples"] = null;
      if (verMiembros) {
        const { data: ms } = await supabase
          .from("miembros_iglesia")
          .select("nombre_completo, fecha_nacimiento")
          .is("eliminado_at", null)
          .not("fecha_nacimiento", "is", null);
        if (ms) {
          cumples = (
            ms as { nombre_completo: string; fecha_nacimiento: string }[]
          )
            .filter((m) => Number(m.fecha_nacimiento.slice(5, 7)) === mesActual)
            .map((m) => ({
              nombre: m.nombre_completo,
              dia: Number(m.fecha_nacimiento.slice(8, 10)),
            }))
            .sort((a, b) => a.dia - b.dia);
        }
      }

      return {
        visitasHoy,
        visitasMes,
        activos,
        topPaginas,
        fuentes,
        fuentesTotal,
        analitica,
        muestraParcial,
        noticias,
        eventos,
        peticiones,
        pendientes,
        supabaseOk: noticias !== null,
        balance,
        turnos,
        cumples,
      };
    };

    (async () => {
      let datos: Datos;
      try {
        datos = await cargar();
      } catch (e) {
        // Red de seguridad: una excepción (un dato inesperado, un fallo de
        // red) ya no deja el panel en "Cargando…" para siempre; se ve el
        // panel con el error a la vista.
        console.error("[dashboard]", e);
        datos = { ...SIN_DATOS, analitica: { tipo: "error", detalle: String(e) } };
      }
      if (!vivo) return;
      setD(datos);
      setLoading(false);
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading || !d) {
    return (
      <div>
        <ModuleHeader
          icon={<GridIcon className="h-6 w-6" />}
          titulo="Dashboard"
          descripcion="Estado general de la iglesia digital."
        />
        <EstadoVacio loading>Cargando panel…</EstadoVacio>
      </div>
    );
  }

  const lee = legible(d.analitica);
  const ultima = ultimaVisita(d.analitica);

  const kpis: { label: string; valor: string; sub?: string; Icon: Icon }[] = [
    {
      label: "Visitas hoy",
      valor: lee ? nf(d.visitasHoy) : "—",
      Icon: ChartIcon,
    },
    {
      label: "Visitas este mes",
      valor: lee ? nf(d.visitasMes) : "—",
      Icon: ChartIcon,
    },
    {
      label: "Activos ahora",
      valor: lee ? nf(d.activos) : "—",
      sub: "últimos 5 min",
      Icon: GridIcon,
    },
  ];
  // Sólo para los roles que pueden leer las peticiones (PETICIONES_ROLES).
  if (verPeticiones) {
    kpis.push({
      label: "Peticiones pendientes",
      valor: d.pendientes === null ? "—" : nf(d.pendientes),
      sub: d.peticiones === null ? undefined : `${nf(d.peticiones)} en total`,
      Icon: PrayingHands,
    });
  }

  const totalFuentes = d.fuentesTotal || 1;
  const maxPagina = d.topPaginas[0]?.n || 1;

  return (
    <div>
      <ModuleHeader
        icon={<GridIcon className="h-6 w-6" />}
        titulo="Dashboard"
        descripcion="El estado completo de la iglesia digital, de un vistazo."
      />

      {/* Avisos de la analítica. Un error de lectura se muestra tal cual:
          nunca se disfraza de "0 visitas". */}
      {d.analitica.tipo === "error" ? (
        <Card className="mb-6 flex items-center gap-4 border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-amber-600 shadow-sm dark:bg-slate-900 dark:text-amber-300">
            <ChartIcon className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              No se pudo leer la analítica
            </p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Las visitas no se muestran porque falló su lectura. Si se
              repite, comparte este detalle con soporte:{" "}
              <code className="break-all rounded bg-white/70 px-1 text-xs dark:bg-slate-900">
                {d.analitica.detalle}
              </code>
            </p>
          </div>
        </Card>
      ) : d.analitica.tipo === "sin-visitas" || (lee && d.visitasMes === 0) ? (
        <Card className="mb-6 flex items-center gap-4 border-blue-200 bg-linear-to-br from-blue-50 to-sky-50 dark:border-slate-700 dark:from-slate-800 dark:to-slate-800/60">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-300">
            <MegaphoneIcon className="h-6 w-6" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {ultima ? "Sin visitas este mes" : "Aún no se registra ninguna visita"}
            </p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {ultima
                ? `La última visita registrada fue el ${fechaHoraCorta(ultima)}. ¡Comparte el enlace de la iglesia para empezar a medir el movimiento!`
                : "Si el sitio ya está recibiendo visitas, el registro no está funcionando: avisa a soporte."}
            </p>
          </div>
        </Card>
      ) : null}

      {/* KPIs */}
      <div
        className={`grid gap-4 sm:grid-cols-2 ${
          kpis.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"
        }`}
      >
        {kpis.map((k) => (
          <Card key={k.label} className="p-5 sm:p-6">
            <div className="flex items-center justify-between">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                <k.Icon className="h-5 w-5" />
              </span>
              {k.sub && (
                <span className="text-[11px] font-medium text-slate-400">
                  {k.sub}
                </span>
              )}
            </div>
            <p className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {k.valor}
            </p>
            <p className="mt-0.5 text-sm font-medium text-slate-500 dark:text-slate-400">
              {k.label}
            </p>
          </Card>
        ))}
      </div>

      {/* Widgets según rol: finanzas, turnos de la semana y cumpleaños. */}
      {(d.balance || d.turnos || d.cumples) && (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {d.balance && (
            <Card className="flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Balance del mes
                </h3>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <WalletIcon className="h-5 w-5" />
                </span>
              </div>
              {(() => {
                const saldo = d.balance.ingresos - d.balance.egresos;
                return (
                  <>
                    <p
                      className={`mt-4 text-3xl font-bold tracking-tight ${
                        saldo >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {clp(saldo)}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-slate-500 dark:text-slate-400">
                      Saldo del mes actual
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <div className="rounded-xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                          Ingresos
                        </p>
                        <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                          {clp(d.balance.ingresos)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-rose-50/70 p-3 dark:bg-rose-950/30">
                        <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
                          Egresos
                        </p>
                        <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                          {clp(d.balance.egresos)}
                        </p>
                      </div>
                    </div>
                    {puedeVer(rol,"finanzas") && (
                      <button
                        type="button"
                        onClick={() => onIr("finanzas")}
                        className="mt-4 self-start text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                      >
                        Ver tesorería →
                      </button>
                    )}
                  </>
                );
              })()}
            </Card>
          )}

          {d.turnos && (
            <Card className="flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Turnos de la semana
                </h3>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
                  <UsersIcon className="h-5 w-5" />
                </span>
              </div>
              {d.turnos.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
                  Sin turnos asignados esta semana.
                </p>
              ) : (
                <ul className="mt-4 flex-1 space-y-2.5">
                  {d.turnos.map((t, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                          {t.miembro}
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {t.equipo}
                          {t.rol ? ` · ${t.rol}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {fechaCorta(t.fecha)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {puedeVer(rol,"turnos") && (
                <button
                  type="button"
                  onClick={() => onIr("turnos")}
                  className="mt-4 self-start text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  Ver planilla →
                </button>
              )}
            </Card>
          )}

          {d.cumples && (
            <Card className="flex flex-col">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Cumpleaños del mes
                </h3>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                  <HeartIcon className="h-5 w-5" />
                </span>
              </div>
              {d.cumples.length === 0 ? (
                <p className="mt-4 text-sm text-slate-400">
                  Nadie cumple años este mes.
                </p>
              ) : (
                <ul className="mt-4 flex-1 space-y-2.5">
                  {d.cumples.map((c, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                        {c.nombre}
                      </span>
                      <span className="shrink-0 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300">
                        Día {c.dia}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {puedeVer(rol,"miembros") && (
                <button
                  type="button"
                  onClick={() => onIr("miembros")}
                  className="mt-4 self-start text-sm font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  Ver fichas →
                </button>
              )}
            </Card>
          )}
        </div>
      )}

      {/* Analítica */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Páginas más visitadas
          </h3>
          {lee && d.muestraParcial && <NotaMuestra />}
          {d.analitica.tipo === "sin-tabla" ? (
            <ConectarAnalitica />
          ) : !lee ? (
            <SinLectura />
          ) : d.topPaginas.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">Aún sin datos este mes.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {d.topPaginas.map((p, i) => (
                <li key={i}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="truncate font-medium text-slate-700 dark:text-slate-300">
                      {etiquetaRuta(p.path)}
                    </span>
                    <span className="text-slate-400">{nf(p.n)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-linear-to-r from-blue-600 to-sky-500"
                      style={{ width: `${(p.n / maxPagina) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Origen del tráfico
          </h3>
          {lee && d.muestraParcial && <NotaMuestra />}
          {d.analitica.tipo === "sin-tabla" ? (
            <ConectarAnalitica />
          ) : !lee ? (
            <SinLectura />
          ) : d.fuentes.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">Aún sin datos este mes.</p>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {d.fuentes.map((f) => (
                <li key={f.fuente} className="flex items-center gap-3 text-sm">
                  <span className="w-24 shrink-0 truncate font-medium text-slate-700 dark:text-slate-300">
                    {f.fuente}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-500"
                      style={{ width: `${(f.n / totalFuentes) * 100}%` }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-slate-400">
                    {Math.round((f.n / totalFuentes) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Contenido + sistema */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Contenido publicado
          </h3>
          <div
            className={`mt-4 grid gap-4 ${
              verPeticiones ? "sm:grid-cols-3" : "sm:grid-cols-2"
            }`}
          >
            <Atajo
              icon={<MegaphoneIcon className="h-5 w-5" />}
              valor={d.noticias}
              label="Publicaciones"
              onClick={puedeVer(rol,"noticias") ? () => onIr("noticias") : undefined}
            />
            <Atajo
              icon={<CalendarIcon className="h-5 w-5" />}
              valor={d.eventos}
              label="Eventos"
              onClick={puedeVer(rol,"eventos") ? () => onIr("eventos") : undefined}
            />
            {/* Sin permiso de lectura no hay cifra que mostrar (la RLS da 0). */}
            {verPeticiones && (
              <Atajo
                icon={<PrayingHands className="h-5 w-5" />}
                valor={d.peticiones}
                label="Peticiones"
                onClick={
                  puedeVer(rol,"peticiones") ? () => onIr("peticiones") : undefined
                }
              />
            )}
          </div>
        </Card>

        <Card>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Estado del sistema
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <Estado nombre="Supabase" ok={d.supabaseOk} />
            <Estado
              nombre="Analítica"
              ok={d.analitica.tipo === "ok"}
              nota={notaAnalitica(d.analitica)}
            />
            <Estado nombre="Cloudinary" ok />
            <Estado nombre="Vercel · SSL" ok />
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Atajo({
  icon,
  valor,
  label,
  onClick,
}: {
  icon: ReactNode;
  valor: number | null;
  label: string;
  /** Sin onClick (el rol no puede abrir la pestaña) se dibuja como tarjeta
   *  fija: misma cifra, sin semántica de botón ni efecto al pasar el mouse. */
  onClick?: () => void;
}) {
  const contenido = (
    <>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-slate-800 dark:text-blue-300">
        {icon}
      </span>
      <span className="mt-3 block text-2xl font-bold text-slate-900 dark:text-white">
        {valor === null ? "—" : nf(valor)}
      </span>
      <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
        {label}
      </span>
    </>
  );
  const base = "rounded-2xl border border-slate-200 p-4 text-left dark:border-slate-800";
  if (!onClick) return <div className={base}>{contenido}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} transition-all hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md dark:hover:border-slate-700`}
    >
      {contenido}
    </button>
  );
}

function Estado({
  nombre,
  ok,
  nota,
}: {
  nombre: string;
  ok: boolean;
  nota?: string;
}) {
  return (
    <li className="flex items-center justify-between">
      <span className="text-slate-600 dark:text-slate-300">{nombre}</span>
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
          ok ? "text-emerald-600 dark:text-emerald-400" : "text-amber-500"
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-400"}`}
        />
        {nota ?? (ok ? "Operativo" : "Revisar")}
      </span>
    </li>
  );
}

function ConectarAnalitica() {
  return (
    <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-4 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-400">
      <p className="font-semibold text-slate-700 dark:text-slate-200">
        Analítica sin conectar
      </p>
      <p className="mt-1 leading-relaxed">
        No se encontró la tabla de visitas{" "}
        <code className="rounded bg-slate-200 px-1 dark:bg-slate-700">page_views</code>{" "}
        en la base de datos. Avisa a soporte para que ejecute la configuración
        de analítica.
      </p>
    </div>
  );
}

function SinLectura() {
  return (
    <p className="mt-4 text-sm text-amber-600 dark:text-amber-400">
      No se pudo leer la analítica.
    </p>
  );
}

function NotaMuestra() {
  return (
    <p className="mt-1 text-xs text-slate-400">
      Según las últimas {nf(MAX_FILAS)} visitas del mes.
    </p>
  );
}

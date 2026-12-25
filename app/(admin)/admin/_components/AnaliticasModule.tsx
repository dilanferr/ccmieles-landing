"use client";

import { useEffect, useState } from "react";
import { getDb } from "./db";
import { Card, EstadoVacio, ModuleHeader } from "./ui";
import { ChartIcon, GridIcon, MegaphoneIcon } from "@/app/components/icons";
import {
  MAX_FILAS,
  detalleError,
  esMuestraParcial,
  estadoAnalitica,
  etiquetaRuta,
  fechaHoraCorta,
  paginasMasVistas,
  type EstadoAnalitica,
} from "./analitica-estado";

type Dia = { key: string; label: string; n: number };
// path null = visitas sin ruta (se muestran con etiquetaRuta).
type Pagina = { path: string | null; n: number };

type Datos = {
  total: number;
  unicas: number;
  hoy: number;
  dias: Dia[];
  paginas: Pagina[];
  // true si en 30 días hay más visitas de las que la API entrega en una
  // consulta: únicas y páginas se calculan sobre las más recientes.
  muestraParcial: boolean;
  ultima: string | null;
};

type Vista =
  | { tipo: "ok"; d: Datos }
  | { tipo: "sin-tabla" | "error"; detalle: string };

const nf = (n: number) => n.toLocaleString("es-CL");
const ymd = (dt: Date) =>
  `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;

export default function AnaliticasModule() {
  const supabase = getDb();
  const [vista, setVista] = useState<Vista | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const now = new Date();

      // Lectura real primero (ver analitica-estado.ts): distingue "tabla
      // inexistente" y "error" de "0 visitas".
      const sonda = await supabase
        .from("page_views")
        .select("creado_at")
        .order("creado_at", { ascending: false })
        .limit(1);
      const estado: EstadoAnalitica = estadoAnalitica(sonda, now.getTime());
      if (estado.tipo === "sin-tabla" || estado.tipo === "error") {
        if (vivo) setVista(estado);
        return;
      }

      // Días según la hora local del navegador (Chile), no UTC: en UTC el
      // "hoy" empezaba a las 21:00 / 20:00 del día anterior.
      const inicioDia = (atras: number) =>
        new Date(now.getFullYear(), now.getMonth(), now.getDate() - atras);
      const hace30 = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
      const dias7 = Array.from({ length: 7 }, (_, i) => inicioDia(6 - i));

      const contar = (desde?: Date, hasta?: Date) => {
        let q = supabase
          .from("page_views")
          .select("*", { count: "exact", head: true });
        if (desde) q = q.gte("creado_at", desde.toISOString());
        if (hasta) q = q.lt("creado_at", hasta.toISOString());
        return q;
      };

      // Conteos exactos (no dependen del límite de filas de la API) y una
      // muestra de los últimos 30 días para únicas y páginas.
      const [totalRes, res30, muestra, ...diasRes] = await Promise.all([
        contar(),
        contar(hace30),
        supabase
          .from("page_views")
          .select("session_id, path")
          .gte("creado_at", hace30.toISOString())
          .order("creado_at", { ascending: false })
          .limit(MAX_FILAS),
        ...dias7.map((ini, i) => contar(ini, dias7[i + 1])),
      ]);

      const fallo = [totalRes, res30, muestra, ...diasRes].find((r) => r.error)?.error;
      if (fallo) {
        if (vivo) setVista({ tipo: "error", detalle: detalleError(fallo) });
        return;
      }

      const filas = (muestra.data ?? []) as ({
        session_id: string | null;
        path: string | null;
      } | null)[];
      // Sesiones distintas; una fila sin sesión (null o vacía) no cuenta.
      const sesiones = new Set<string>();
      filas.forEach((r) => {
        if (typeof r?.session_id === "string" && r.session_id) sesiones.add(r.session_id);
      });
      const paginas = paginasMasVistas(filas, 8);

      const dias: Dia[] = dias7.map((ini, i) => ({
        key: ymd(ini),
        label: ini.toLocaleDateString("es-CL", { weekday: "short" }),
        n: diasRes[i].count ?? 0,
      }));

      if (!vivo) return;
      setVista({
        tipo: "ok",
        d: {
          total: totalRes.count ?? 0,
          unicas: sesiones.size,
          hoy: dias[6].n,
          dias,
          paginas,
          // Conteo y muestra son lecturas distintas (pueden entrar visitas
          // entre una y otra): sólo hubo recorte si la muestra llegó al tope.
          muestraParcial: esMuestraParcial(filas.length, res30.count ?? 0, MAX_FILAS),
          ultima: estado.tipo === "sin-visitas" ? null : estado.ultima,
        },
      });
    })().catch((e) => {
      // Red de seguridad: una excepción no deja "Cargando…" para siempre.
      console.error("[analiticas]", e);
      if (vivo) setVista({ tipo: "error", detalle: String(e) });
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!vista) {
    return (
      <div>
        <ModuleHeader
          icon={<ChartIcon className="h-6 w-6" />}
          titulo="Analíticas"
          descripcion="Tendencia de visitas de la iglesia digital."
        />
        <EstadoVacio loading>Cargando analíticas…</EstadoVacio>
      </div>
    );
  }

  // Sólo se bloquea la pantalla si no se pueden leer las visitas (tabla
  // inexistente o error). Si se leen y son 0, se muestra el módulo completo en
  // cero con un aviso.
  if (vista.tipo !== "ok") {
    const sinTabla = vista.tipo === "sin-tabla";
    return (
      <div>
        <ModuleHeader
          icon={<ChartIcon className="h-6 w-6" />}
          titulo="Analíticas"
          descripcion="Tendencia de visitas de la iglesia digital."
        />
        <Card className="flex flex-col items-center py-16 text-center">
          <span
            className={`grid h-16 w-16 place-items-center rounded-2xl ${
              sinTabla
                ? "bg-blue-50 text-blue-600 dark:bg-slate-800 dark:text-blue-300"
                : "bg-amber-50 text-amber-600 dark:bg-slate-800 dark:text-amber-300"
            }`}
          >
            <ChartIcon className="h-8 w-8" />
          </span>
          <h3 className="mt-5 text-xl font-bold text-slate-900 dark:text-white">
            {sinTabla ? "Analítica sin conectar" : "No se pudo leer la analítica"}
          </h3>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            {sinTabla
              ? "No se encontró la tabla de visitas en la base de datos. Avisa a soporte para que ejecute la configuración de analítica."
              : "La consulta de visitas devolvió un error. Si se repite, comparte este detalle con soporte:"}
          </p>
          <code className="mt-4 max-w-full break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {vista.detalle}
          </code>
        </Card>
      </div>
    );
  }

  const d = vista.d;
  const maxN = Math.max(...d.dias.map((x) => x.n), 1);
  const maxPagina = d.paginas[0]?.n || 1;

  return (
    <div>
      <ModuleHeader
        icon={<ChartIcon className="h-6 w-6" />}
        titulo="Analíticas"
        descripcion="Tendencia de visitas de la iglesia digital."
      />

      {/* Aviso: se leen las visitas, pero no hay ninguna registrada. */}
      {d.total === 0 && (
        <Card className="mb-6 flex items-center gap-4 border-blue-200 bg-linear-to-br from-blue-50 to-sky-50 dark:border-slate-700 dark:from-slate-800 dark:to-slate-800/60">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-300">
            <MegaphoneIcon className="h-6 w-6" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              Aún no se registra ninguna visita
            </p>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Si el sitio ya está recibiendo visitas, el registro no está
              funcionando: avisa a soporte.
            </p>
          </div>
        </Card>
      )}

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Visitas totales",
            valor: d.total,
            Icon: ChartIcon,
            sub: d.ultima ? `última: ${fechaHoraCorta(d.ultima)}` : undefined,
          },
          {
            label: "Visitas únicas",
            valor: d.unicas,
            Icon: GridIcon,
            sub: d.muestraParcial ? `30 días · últimas ${nf(MAX_FILAS)}` : "30 días",
          },
          { label: "Visitas hoy", valor: d.hoy, Icon: MegaphoneIcon },
        ].map((k) => (
          <Card key={k.label} className="p-5">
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
              {nf(k.valor)}
            </p>
            <p className="mt-0.5 text-sm font-medium text-slate-500 dark:text-slate-400">
              {k.label}
            </p>
          </Card>
        ))}
      </div>

      {/* Gráfico de 7 días (Tailwind puro) */}
      <Card className="mt-6">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Visitas · últimos 7 días
          </h3>
          <span className="text-xs text-slate-400">
            {nf(d.dias.reduce((a, x) => a + x.n, 0))} en total
          </span>
        </div>

        <div className="mt-6 flex h-48 items-end gap-2 sm:gap-4">
          {d.dias.map((dia) => (
            <div
              key={dia.key}
              className="flex h-full flex-1 flex-col items-center justify-end gap-2"
            >
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {dia.n > 0 ? nf(dia.n) : ""}
              </span>
              <div
                className="w-full rounded-t-lg bg-linear-to-t from-blue-600 to-sky-400 transition-all"
                style={{ height: `${(dia.n / maxN) * 100}%`, minHeight: dia.n > 0 ? "6px" : "2px" }}
                title={`${nf(dia.n)} visitas`}
              />
            </div>
          ))}
        </div>
        <div className="mt-2 flex gap-2 sm:gap-4">
          {d.dias.map((dia) => (
            <span
              key={dia.key}
              className="flex-1 text-center text-xs capitalize text-slate-400"
            >
              {dia.label.replace(".", "")}
            </span>
          ))}
        </div>
      </Card>

      {/* Páginas más vistas */}
      <Card className="mt-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Páginas más vistas
        </h3>
        {d.muestraParcial && (
          <p className="mt-1 text-xs text-slate-400">
            Según las últimas {nf(MAX_FILAS)} visitas de los últimos 30 días.
          </p>
        )}
        {d.paginas.length === 0 ? (
          <p className="mt-4 text-sm text-slate-400">
            Aún sin datos en los últimos 30 días.
          </p>
        ) : (
        <ul className="mt-4 space-y-3">
          {d.paginas.map((p, i) => (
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
    </div>
  );
}

import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Proceso de Atención de Solicitudes ARCO — CCM",
  robots: { index: false, follow: false },
};

export default async function SolicitudDerechosPage() {
  const s = await getSettings();

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      {/* Barra superior */}
      <div className="print:hidden sticky top-0 z-10 flex items-center justify-between bg-slate-900 px-6 py-3">
        <span className="text-sm font-semibold text-white">Proceso de Atención de Solicitudes ARCO</span>
        <button
          onClick={() => window.print()}
          className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-400"
        >
          Imprimir / Guardar como PDF
        </button>
      </div>

      <div className="mx-auto max-w-[700px] px-10 py-12 print:py-8 text-slate-900 text-sm leading-relaxed">

        {/* Encabezado */}
        <div className="border-b-2 border-slate-800 pb-5 mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">Procedimiento interno · Uso del equipo pastoral</p>
          <h1 className="text-2xl font-bold tracking-tight">Proceso de Atención de Solicitudes de Derechos</h1>
          <p className="mt-1 text-sm text-slate-600">Derechos ARCO — Ley N° 21.719 de Protección de Datos Personales</p>
          <p className="mt-1 text-xs text-slate-500">{s.nombre} · {IGLESIA.personaJuridica}</p>
        </div>

        {/* Qué es ARCO */}
        <section className="mb-6">
          <h2 className="font-bold uppercase text-xs tracking-widest text-slate-700 mb-3">¿Qué son los derechos ARCO?</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              { letra: "A", nombre: "Acceso", desc: "El titular quiere saber qué datos tenemos sobre él/ella." },
              { letra: "R", nombre: "Rectificación", desc: "El titular quiere corregir un dato incorrecto o desactualizado." },
              { letra: "C", nombre: "Cancelación", desc: "El titular quiere que eliminemos sus datos." },
              { letra: "O", nombre: "Oposición", desc: "El titular no quiere que sigamos tratando sus datos." },
            ].map((d) => (
              <div key={d.letra} className="rounded-lg border border-slate-200 bg-white p-4 print:border-slate-300">
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-blue-700 text-sm font-black text-white">{d.letra}</span>
                  <span className="font-bold text-slate-800">{d.nombre}</span>
                </div>
                <p className="text-xs text-slate-500">{d.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Paso a paso */}
        <section className="mb-6">
          <h2 className="font-bold uppercase text-xs tracking-widest text-slate-700 mb-3">Procedimiento paso a paso</h2>

          <div className="space-y-3">
            {[
              {
                n: "1",
                titulo: "Recibir la solicitud",
                contenido: `Alguien escribe a ${s.correo} pidiendo ejercer un derecho. Puede ser por correo, mensaje o en persona. Registrar: fecha de recepción, nombre del solicitante, tipo de derecho solicitado.`,
                plazo: null,
              },
              {
                n: "2",
                titulo: "Verificar identidad",
                contenido: "Confirmar que quien solicita es efectivamente el titular de los datos (o un representante legal). Puede pedirse RUT y nombre completo. No entregar datos de una persona a otra sin verificación.",
                plazo: null,
              },
              {
                n: "3",
                titulo: "Localizar los datos en el sistema",
                contenido: `Buscar en el panel admin (/admin → Fichas de Miembros o módulo correspondiente) los datos de la persona. También revisar: peticiones de oración, consolidación, asistencia y finanzas si aplica.`,
                plazo: null,
              },
              {
                n: "4",
                titulo: "Resolver la solicitud",
                contenido: null,
                subtareas: [
                  { tipo: "Acceso", accion: "Preparar un listado con los datos que tenemos y enviarlos al titular por correo." },
                  { tipo: "Rectificación", accion: "Corregir el dato en el panel admin. Confirmar el cambio al titular." },
                  { tipo: "Cancelación", accion: "Eliminar la ficha del titular del panel admin. Si hay datos en múltiples módulos, eliminarlos en todos. Confirmar al titular." },
                  { tipo: "Oposición", accion: "Evaluar si la oposición procede según la ley. Si procede, cesar el tratamiento y notificar al titular. Si no procede, explicar el motivo con claridad." },
                ],
                plazo: null,
              },
              {
                n: "5",
                titulo: "Responder al titular",
                contenido: "Enviar respuesta formal por correo al titular dentro del plazo legal, indicando qué se hizo y, si aplica, adjuntando los datos solicitados.",
                plazo: "⏱️ Plazo máximo legal: 30 días hábiles desde la recepción.",
              },
              {
                n: "6",
                titulo: "Registrar la gestión",
                contenido: "Guardar en este registro (o en un archivo físico) la solicitud recibida, la acción tomada y la fecha de respuesta. Esto es importante en caso de fiscalización.",
                plazo: null,
              },
            ].map((paso) => (
              <div key={paso.n} className="rounded-lg border border-slate-200 bg-white p-4 print:border-slate-300">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-black text-white">
                    {paso.n}
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-slate-800 mb-1">{paso.titulo}</p>
                    {paso.contenido && <p className="text-xs text-slate-600">{paso.contenido}</p>}
                    {paso.subtareas && (
                      <div className="mt-2 space-y-1.5">
                        {paso.subtareas.map((st) => (
                          <div key={st.tipo} className="flex gap-2 text-xs">
                            <span className="shrink-0 font-semibold text-blue-700 w-24">{st.tipo}:</span>
                            <span className="text-slate-600">{st.accion}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {paso.plazo && (
                      <p className="mt-2 text-xs font-semibold text-amber-700 bg-amber-50 rounded px-2 py-1 print:bg-transparent">
                        {paso.plazo}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Plantilla de respuesta */}
        <section className="mb-6">
          <h2 className="font-bold uppercase text-xs tracking-widest text-slate-700 mb-3">Plantilla de respuesta por correo</h2>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-5 text-xs print:bg-transparent print:border-slate-300">
            <p className="mb-2"><strong>Para:</strong> [correo del titular]</p>
            <p className="mb-2"><strong>Asunto:</strong> Respuesta a su solicitud de derechos — {s.nombre}</p>
            <div className="border-t border-slate-200 mt-3 pt-3 space-y-2 text-slate-700">
              <p>Estimado/a [nombre],</p>
              <p>
                En respuesta a su solicitud de [tipo de derecho] recibida el [fecha], le informamos que hemos procedido a [describir la acción tomada: entregar sus datos / corregir el dato X / eliminar su ficha / cesar el tratamiento de sus datos].
              </p>
              <p>
                [Si aplica: Adjunto encontrará la información solicitada.]
              </p>
              <p>
                Si tiene alguna consulta adicional, puede respondernos a este correo o escribirnos a {s.correo}.
              </p>
              <p>Atentamente,</p>
              <p><strong>Pastor Obispo Juan Acosta García</strong><br />
              {s.nombre}<br />
              {s.correo}</p>
            </div>
          </div>
        </section>

        {/* Registro de solicitudes */}
        <section className="mb-6">
          <h2 className="font-bold uppercase text-xs tracking-widest text-slate-700 mb-3">Registro de solicitudes atendidas</h2>
          <div className="rounded-lg border border-slate-200 bg-white overflow-hidden print:border-slate-300">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 print:bg-transparent print:border-b print:border-slate-300">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Fecha</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Titular</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Tipo</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">Acción tomada</th>
                  <th className="px-3 py-2 text-left font-semibold text-slate-700">F. Respuesta</th>
                </tr>
              </thead>
              <tbody>
                {[1, 2, 3, 4].map((i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-3 py-3 text-slate-300">__/__/____</td>
                    <td className="px-3 py-3 text-slate-300">_______________</td>
                    <td className="px-3 py-3 text-slate-300">________</td>
                    <td className="px-3 py-3 text-slate-300">___________________</td>
                    <td className="px-3 py-3 text-slate-300">__/__/____</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Contacto Agencia */}
        <section className="rounded-lg border border-blue-100 bg-blue-50 p-4 print:bg-transparent print:border-slate-300">
          <h2 className="font-bold uppercase text-xs tracking-widest text-blue-800 mb-2">Instancia superior: Agencia de Protección de Datos</h2>
          <p className="text-xs text-slate-600">
            Si el titular no queda conforme con nuestra respuesta, tiene derecho a recurrir ante la <strong>Agencia de Protección de Datos Personales</strong> de Chile, institución que fiscaliza el cumplimiento de la Ley N° 21.719. La Agencia está prevista para entrar en funciones a partir de diciembre 2026.
          </p>
        </section>

        {/* Pie */}
        <div className="mt-8 border-t border-slate-200 pt-4 text-center">
          <p className="text-xs text-slate-400">
            {s.nombre} · Documento interno de uso exclusivo del equipo pastoral
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Ley N° 21.719 · Plazo de respuesta: 30 días hábiles
          </p>
        </div>
      </div>
    </div>
  );
}

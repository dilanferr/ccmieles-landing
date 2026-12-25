import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";
import PrintButton from "../_components/PrintButton";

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
        <PrintButton />
      </div>

      <div className="mx-auto max-w-[700px] px-10 py-12 print:py-8 text-slate-900 text-sm leading-relaxed">

        {/* Encabezado */}
        <div className="border-b-2 border-slate-800 pb-5 mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">Procedimiento interno · Uso del equipo pastoral</p>
          <h1 className="text-2xl font-bold tracking-tight">Proceso de Atención de Solicitudes de Derechos</h1>
          <p className="mt-1 text-sm text-slate-600">Derechos ARCO — Ley N° 19.628 sobre protección de la vida privada (vigente)</p>
          <p className="mt-0.5 text-xs text-slate-500">y su reforma por la Ley N° 21.719, que entra en vigencia el 15 de octubre de 2027 (Ley N° 21.855)</p>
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
                contenido: `Buscar en el panel admin (/admin → Fichas de Miembros o módulo correspondiente) los datos de la persona. También revisar: peticiones de oración (incluido el contacto que haya dejado), solicitudes de visita («Quiero visitar»), consolidación, asistencia, turnos y pauta semanal, préstamos de bienes, finanzas y cuentas del panel (Usuarios) si aplica; lo publicado en el sitio (avisos de Comunidad, noticias y testimonios, eventos y sus galerías, fotos del equipo y de los ministerios, y videos de YouTube); los avisos de peticiones que llegaron por correo al equipo pastoral; las conversaciones de WhatsApp que el equipo haya iniciado desde el panel (peticiones, fichas, Cuidado Pastoral o consolidación); los CSV de peticiones o visitas y los PDF o impresiones de fichas, asistencia, turnos, pauta semanal, inventario y finanzas que se hayan exportado desde el panel (la ficha en PDF incluye salud, tipo de sangre y firma), y la bitácora de auditoría (guarda copias de las fichas y de los demás registros).`,
                plazo: null,
              },
              {
                n: "4",
                titulo: "Resolver la solicitud",
                contenido: null,
                subtareas: [
                  { tipo: "Acceso", accion: "Preparar un listado con los datos que tenemos del titular y, para cada uno, de dónde provienen, para qué los usamos y a quiénes se comunican regularmente (por ejemplo, los proveedores del Registro de Actividades), como exige el art. 12 de la Ley N° 19.628. Desde el 15 de octubre de 2027, agregar por cuánto tiempo se conservarán y, si la base es el interés legítimo (art. 13 letra d)), cuál es (art. 5 del texto reformado; ver la «Retención» y la «Base legal» de cada actividad del Registro). Enviarlo al titular por correo." },
                  { tipo: "Rectificación", accion: "Corregir el dato en el panel admin (el contacto de una petición de oración no se edita desde el panel: se corrige en Supabase). Confirmar el cambio al titular." },
                  { tipo: "Cancelación", accion: "«Eliminar» en el panel no borra: envía la ficha (o el registro de consolidación, asistencia o finanzas) a la Papelera, y un admin debe purgarlo desde ahí para borrarlo definitivamente. Si hay datos en varios módulos, eliminarlos en todos. Además, la bitácora de auditoría guarda copias completas de cada creación, edición y eliminación de fichas, consolidación, asistencia, turnos, bienes y préstamos, finanzas y cuentas del panel (perfiles): anonimizar esas filas en el SQL Editor de Supabase (ver «SQL de apoyo» más abajo). Las peticiones de oración y las solicitudes de visita no se borran desde el panel: eliminarlas en Supabase. Una cuenta del panel tampoco se borra desde el panel (desactivarla no la elimina): eliminar el usuario en Supabase (Authentication → Users). Pedir al equipo pastoral que borre los avisos por correo de esas peticiones, las conversaciones de WhatsApp con el titular, los CSV de peticiones o visitas exportados (incluyen teléfono y correo) y los PDF o impresiones con datos del titular (la ficha en PDF incluye salud, tipo de sangre y firma). Si pide retirar una foto, un testimonio, una entrevista o un aviso publicado: quitarlo en el panel (Noticias / Blog, Eventos y Cultos o Comunidad) o del código del sitio (fotos del equipo y galerías de los ministerios), borrar también la imagen en Cloudinary (el panel no la borra y su dirección sigue funcionando) y, si es un video, eliminarlo o dejarlo privado en YouTube. Confirmar al titular." },
                  { tipo: "Oposición", accion: "Evaluar si la oposición procede según la ley. Si procede, cesar el tratamiento y notificar al titular. Si no procede, explicar el motivo con claridad." },
                  { tipo: "Revocación", accion: "Dejar de usar los datos para lo que había autorizado (p. ej., no volver a contactar a quien pidió contacto en una petición) y eliminarlos si no hay otra base legal. Para quitar sólo el contacto de una petición de oración (el panel no lo edita): en el SQL Editor de Supabase, poner acepta_contacto = false, telefono = null y correo = null en UN SOLO update (la regla de consentimiento de la tabla rechaza un cambio parcial; ver «SQL de apoyo»). Confirmar al titular." },
                  { tipo: "Portabilidad", accion: "Enviar al titular, por correo, una copia de los datos que él mismo nos entregó (por ejemplo, su ficha o su petición) en un formato electrónico estructurado, genérico y de uso común, como CSV o JSON, exportado desde el panel o desde Supabase. Es un derecho del texto reformado (art. 9; desde el 15 de octubre de 2027) que la iglesia atiende desde ya, como dice el Registro." },
                  { tipo: "Bloqueo", accion: "Desde el 15 de octubre de 2027 (arts. 8° ter y 11 del texto reformado): si junto con una rectificación, cancelación u oposición el titular pide en forma fundada el bloqueo temporal de sus datos, responderle dentro de 2 días hábiles y, mientras no se resuelva, no usar esos datos (pueden seguir guardados). Si se rechaza, fundar la respuesta y comunicarla a la Agencia por medio electrónico." },
                ],
                plazo: null,
              },
              {
                n: "5",
                titulo: "Responder al titular",
                contenido: "Enviar respuesta formal por correo al titular dentro del plazo legal, indicando qué se hizo y, si aplica, adjuntando los datos solicitados. Si se deniega (desde el 15 de octubre de 2027): fundar la decisión e informar al titular que tiene 30 días hábiles para reclamar ante la Agencia (art. 11 del texto reformado).",
                plazo: "⏱️ Hoy (Ley N° 19.628, art. 16): pronunciarse dentro de 2 días hábiles; si no lo hacemos, o denegamos la solicitud, el titular puede recurrir al juez de letras en lo civil. Desde el 15 de octubre de 2027 (art. 11 del texto reformado): acusar recibo y responder dentro de 30 días corridos, prorrogables una vez por otros 30.",
              },
              {
                n: "6",
                titulo: "Registrar la gestión",
                contenido: "Guardar en este registro (o en un archivo físico) la solicitud recibida, la acción tomada y la fecha de respuesta. Esto es importante en caso de fiscalización. Desde el 15 de octubre de 2027, el art. 11 del texto reformado exige guardar respaldo de cada respuesta: a qué dirección se envió, su fecha y su contenido íntegro.",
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

        {/* SQL de apoyo */}
        <section className="mb-6">
          <h2 className="font-bold uppercase text-xs tracking-widest text-slate-700 mb-3">SQL de apoyo (Supabase → SQL Editor)</h2>
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs text-slate-600 space-y-3 print:border-slate-300">
            <p>
              <strong>Bitácora de auditoría (cancelación).</strong> La tabla <code>audit_log</code> guarda en{" "}
              <code>old_record</code> y <code>new_record</code> una copia completa de cada fila creada, editada o
              eliminada en fichas, consolidación (y sus notas), asistencia, turnos, bienes y préstamos, finanzas y cuentas del
              panel (tabla <code>perfiles</code>: nombre, correo, rol y estado), sin la firma de las fichas. La columna <code>registro_id</code> es el id de la fila auditada: para una ficha, el
              id de la ficha; para asistencia, turnos y préstamos, el de esa fila, por lo que se buscan por{" "}
              <code>miembro_id</code>. Reemplazar <code>ID</code> por el id de la ficha, del registro de consolidación
              o de la cuenta del panel (Authentication → Users) del titular. Las filas de agosto de 2026, anteriores a los
              triggers (con <code>modulo</code> y sin <code>tabla</code>), guardan en <code>detalles</code> el id y, en las
              fichas, el nombre: las consultas de abajo también las cubren. Revisar primero (paso 1) y anonimizar sólo las filas que correspondan al titular (paso 2).
            </p>
            <pre className="overflow-x-auto rounded bg-slate-50 p-3 text-[11px] leading-snug text-slate-800 print:bg-transparent">{`-- 1) Revisar (no cambia nada)
select id, creado_at, tabla, modulo, accion, registro_id
from public.audit_log
where registro_id = 'ID'
   or old_record->>'miembro_id' = 'ID' or new_record->>'miembro_id' = 'ID'
   or old_record->>'responsable_id' = 'ID' or new_record->>'responsable_id' = 'ID'
   or old_record->>'consolidacion_id' = 'ID' or new_record->>'consolidacion_id' = 'ID'
   or detalles->>'id' = 'ID'
order by creado_at;

-- Visitantes en asistencia o nombres escritos en finanzas: buscar por nombre
select id, creado_at, tabla, modulo, accion, registro_id
from public.audit_log
where old_record::text ilike '%NOMBRE%' or new_record::text ilike '%NOMBRE%'
   or detalles::text ilike '%NOMBRE%';

-- 2) Anonimizar las filas revisadas (queda qué acción hubo y cuándo, sin datos)
update public.audit_log
set old_record = case when old_record is null then null
      else jsonb_build_object('id', old_record->'id', 'anonimizado', true) end,
    new_record = case when new_record is null then null
      else jsonb_build_object('id', new_record->'id', 'anonimizado', true) end,
    detalles = case when detalles is null then null
      else jsonb_build_object('id', detalles->'id', 'anonimizado', true) end
where id in ('ID_FILA_1', 'ID_FILA_2');`}</pre>
            <p>
              <strong>Quitar sólo el contacto de una petición de oración (revocación).</strong> Las tres columnas van en
              un solo update: la regla de consentimiento de la tabla exige que haya teléfono o correo si y sólo si{" "}
              <code>acepta_contacto</code> es verdadero, y rechaza un cambio parcial. Estas columnas las crea{" "}
              <code>peticiones-contacto.sql</code>: si aún no se ha corrido (supabase/README.md, «Pendientes»), esas
              columnas no existen y este update fallará.
            </p>
            <pre className="overflow-x-auto rounded bg-slate-50 p-3 text-[11px] leading-snug text-slate-800 print:bg-transparent">{`update public.peticiones_oracion
set acepta_contacto = false, telefono = null, correo = null
where id = 'ID_PETICION';`}</pre>
            <p className="text-slate-500">
              Si una fila de la bitácora mezcla datos del titular con los de otra persona o de un bien (p. ej., un bien
              del que era responsable), decidir con el pastor antes de anonimizarla.
            </p>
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
          <h2 className="font-bold uppercase text-xs tracking-widest text-blue-800 mb-2">Instancia superior: hoy, los tribunales; desde la reforma, la Agencia</h2>
          <p className="text-xs text-slate-600">
            Si el titular no queda conforme con nuestra respuesta, o no respondemos a tiempo, hoy puede recurrir al <strong>juez de letras en lo civil</strong> del domicilio de la iglesia (art. 16 de la Ley N° 19.628). La <strong>Agencia de Protección de Datos Personales</strong>, creada por la Ley N° 21.719, recibe reclamos desde que la reforma entra en vigencia, el 15 de octubre de 2027 (Ley N° 21.855): desde entonces, el titular podrá reclamar ante ella dentro de 30 días hábiles desde nuestra respuesta negativa o desde que venció el plazo para responder (arts. 11 y 41 del texto reformado).
          </p>
        </section>

        {/* Pie */}
        <div className="mt-8 border-t border-slate-200 pt-4 text-center">
          <p className="text-xs text-slate-400">
            {s.nombre} · Documento interno de uso exclusivo del equipo pastoral
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Ley N° 19.628 (vigente) · Plazo hoy: 2 días hábiles para pronunciarse · Desde el 15-10-2027 (reforma Ley N° 21.719): 30 días corridos
          </p>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Carta de Notificación a Miembros — CCM",
  robots: { index: false, follow: false },
};

export default async function NotificacionMiembrosPage() {
  const s = await getSettings();
  const fechaHoy = new Date().toLocaleDateString("es-CL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-white">
      {/* Barra superior — oculta al imprimir */}
      <div className="print:hidden sticky top-0 z-10 flex items-center justify-between bg-slate-900 px-6 py-3">
        <div>
          <span className="text-sm font-semibold text-white">Carta de Notificación a Miembros Existentes</span>
          <span className="ml-3 text-xs text-slate-400">Imprimir una copia por cada miembro ya registrado</span>
        </div>
        <button
          onClick={() => window.print()}
          className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-400"
        >
          Imprimir / Guardar como PDF
        </button>
      </div>

      {/* Carta */}
      <div className="mx-auto max-w-[680px] px-12 py-14 print:py-10 print:px-14 text-slate-900 leading-relaxed">

        {/* Membrete */}
        <div className="border-b-2 border-slate-800 pb-5 mb-8">
          <p className="font-bold text-slate-900">{s.nombre}</p>
          <p className="text-sm text-slate-600">{IGLESIA.personaJuridica}</p>
          <p className="text-sm text-slate-600">{s.direccion}</p>
          <p className="text-sm text-slate-600">{s.correo}</p>
          <p className="text-sm text-slate-500 mt-2">{fechaHoy}</p>
        </div>

        {/* Destinatario */}
        <div className="mb-6">
          <p className="text-sm text-slate-500 mb-1">Estimado/a:</p>
          <div className="border-b border-slate-400 h-7 max-w-xs" />
        </div>

        {/* Cuerpo */}
        <div className="space-y-4 text-sm text-justify">
          <p>
            Por medio de la presente, {s.nombre} se dirige a usted con el propósito de informarle sobre el tratamiento de sus datos personales que esta organización tiene registrados, en cumplimiento de lo dispuesto en la <strong>Ley N° 21.719 de Protección de Datos Personales de Chile</strong>, vigente desde el 1 de diciembre de 2026.
          </p>

          <p>
            Como miembro de nuestra congregación, sus datos personales (nombre, RUT, teléfono, correo electrónico, dirección, fecha de nacimiento, fecha de bautismo y contacto de emergencia) se encuentran registrados en nuestro sistema interno de administración, con el único y exclusivo fin de:
          </p>

          <ul className="list-disc list-inside space-y-1 ml-3">
            <li>Gestión pastoral y comunicación interna de la congregación.</li>
            <li>Coordinación de ministerios y actividades de la iglesia.</li>
            <li>Registro histórico eclesiástico.</li>
            <li>Atención ante situaciones de emergencia.</li>
          </ul>

          <p>
            Sus datos son almacenados de forma segura, con acceso restringido exclusivamente al equipo pastoral y administrativo autorizado. <strong>No son compartidos, vendidos ni cedidos a terceros</strong>, salvo obligación legal expresa.
          </p>

          <p>
            En virtud de la normativa vigente, usted tiene derecho a:
          </p>

          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <tbody>
                {[
                  ["Acceso", "Conocer qué datos tenemos sobre usted."],
                  ["Rectificación", "Solicitar la corrección de datos incorrectos o desactualizados."],
                  ["Cancelación / Supresión", "Pedir la eliminación de sus datos de nuestros registros."],
                  ["Oposición", "Oponerse al tratamiento de sus datos en ciertos casos."],
                  ["Portabilidad", "Recibir sus datos en formato electrónico estructurado."],
                  ["Revocación del consentimiento", "Retirar el consentimiento otorgado en cualquier momento."],
                ].map(([t, d], i) => (
                  <tr key={t} className={i % 2 === 0 ? "bg-slate-50" : "bg-white"}>
                    <td className="px-4 py-2 font-semibold text-slate-700 w-44">{t}</td>
                    <td className="px-4 py-2 text-slate-600">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p>
            Para ejercer cualquiera de estos derechos, o para obtener mayor información sobre el tratamiento de sus datos, puede contactarnos en cualquier momento a través del correo electrónico <strong>{s.correo}</strong>. Responderemos su solicitud dentro del plazo legal de 30 días hábiles.
          </p>

          <p>
            Adjunto a esta carta encontrará el <strong>Formulario de Consentimiento de Miembro</strong>. Le pedimos respetuosamente que lo complete y nos lo devuelva firmado, para actualizar nuestros registros conforme a la nueva legislación.
          </p>

          <p>
            Si tiene alguna consulta o inquietud sobre esta comunicación, no dude en acercarse a nosotros. Es un privilegio servir a nuestra familia de fe.
          </p>
        </div>

        {/* Cierre */}
        <div className="mt-8 space-y-1 text-sm">
          <p>Atentamente,</p>
          <div className="mt-10 border-b border-slate-400 max-w-xs" />
          <p className="mt-2 font-semibold">Pastor Obispo Juan Acosta García</p>
          <p className="text-slate-600">Presidente · {s.nombre}</p>
          <p className="text-slate-500 text-xs">{IGLESIA.personaJuridica}</p>
        </div>

        {/* Acuse de recibo */}
        <div className="mt-10 border-t-2 border-dashed border-slate-300 pt-6">
          <p className="text-xs text-center text-slate-500 mb-4">— Recortar y devolver a la iglesia —</p>
          <p className="text-xs font-bold uppercase tracking-widest text-slate-600 mb-3">Acuse de recibo</p>
          <p className="text-xs text-slate-600 mb-4">
            Declaro haber recibido y leído la carta de notificación de tratamiento de datos personales emitida por {s.nombre}.
          </p>
          <div className="grid grid-cols-2 gap-8">
            <div>
              <div className="border-b border-slate-400 h-7 mb-1" />
              <p className="text-xs text-slate-400">Nombre del miembro</p>
            </div>
            <div>
              <div className="border-b border-slate-400 h-7 mb-1" />
              <p className="text-xs text-slate-400">Firma y fecha</p>
            </div>
          </div>
        </div>

        {/* Pie */}
        <div className="mt-8 text-center">
          <p className="text-xs text-slate-400">
            {s.nombre} · {s.correo} · ccmieles.cl/politica-de-privacidad
          </p>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";
import PrintButton from "../_components/PrintButton";

export const metadata: Metadata = {
  title: "Carta de Notificación a Miembros — CCM",
  robots: { index: false, follow: false },
};

export default async function NotificacionMiembrosPage() {
  const s = await getSettings();
  // Fecha de la carta: la del día en Chile (el servidor corre en UTC, y en la
  // noche chilena ya sería "mañana").
  const fechaHoy = new Date().toLocaleDateString("es-CL", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Santiago",
  });

  return (
    <div className="min-h-screen bg-white">
      {/* Barra superior — oculta al imprimir */}
      <div className="print:hidden sticky top-0 z-10 flex items-center justify-between bg-slate-900 px-6 py-3">
        <div>
          <span className="text-sm font-semibold text-white">Carta de Notificación a Miembros Existentes</span>
          <span className="ml-3 text-xs text-slate-400">Imprimir una copia por cada miembro ya registrado</span>
        </div>
        <PrintButton />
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
            Por medio de la presente, {s.nombre} se dirige a usted con el propósito de informarle sobre el tratamiento de sus datos personales que esta organización tiene registrados, en cumplimiento de la <strong>Ley N° 19.628 sobre protección de la vida privada</strong>, hoy vigente, y en preparación para su reforma por la <strong>Ley N° 21.719</strong>, que entra en vigencia el 15 de octubre de 2027 (Ley N° 21.855).
          </p>

          <p>
            Como miembro de nuestra congregación, sus datos personales (nombre, RUT, teléfono, correo electrónico, dirección, fecha de nacimiento, fecha de ingreso a la iglesia, fecha de bautismo y contacto de emergencia) se encuentran registrados en nuestro sistema interno de administración, junto con los registros de su asistencia a cultos y actividades, sus turnos de servicio y los préstamos de bienes de la iglesia a su nombre, con el único y exclusivo fin de:
          </p>

          <ul className="list-disc list-inside space-y-1 ml-3">
            <li>Gestión pastoral y comunicación interna de la congregación.</li>
            <li>Coordinación de ministerios y actividades de la iglesia.</li>
            <li>Registro de su asistencia a cultos y actividades y de sus turnos de servicio, y control de los bienes de la iglesia que se le prestan.</li>
            <li>Registro histórico eclesiástico.</li>
            <li>Atención ante situaciones de emergencia.</li>
          </ul>

          <p>
            Si usted los entregó, su ficha puede incluir además <strong>información de salud, su tipo de sangre y su firma</strong>. Estos datos, al igual que su pertenencia a la iglesia, su fecha de bautismo y sus registros de asistencia y de turnos de servicio (que revelan creencias religiosas), son datos sensibles: la ley vigente exige su autorización expresa y por escrito para tratarlos, y por eso le pedimos firmar el formulario adjunto. Si no desea que registremos su información de salud o su tipo de sangre, indíquenoslo y los eliminaremos.
          </p>

          <p>
            Sus datos son almacenados de forma segura, con acceso restringido exclusivamente al equipo pastoral y administrativo autorizado. <strong>No son compartidos, vendidos ni cedidos a terceros</strong>, salvo obligación legal expresa y el caso de WhatsApp que se indica al final de este párrafo. Nuestra plataforma usa proveedores tecnológicos que guardan y procesan los datos sólo por encargo de la iglesia, con servidores en Estados Unidos. Si el equipo le escribe por WhatsApp (por ejemplo, para saludarlo en su cumpleaños o en el aniversario de su bautismo), su número y ese mensaje pasan por WhatsApp (Meta Platforms), que los trata según sus propios términos y no por encargo de la iglesia.
          </p>

          <p>
            Según la Ley N° 19.628 y su reforma, usted tiene derecho a:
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
            Para ejercer cualquiera de estos derechos, o para obtener mayor información sobre el tratamiento de sus datos, puede contactarnos en cualquier momento a través del correo electrónico <strong>{s.correo}</strong>. Responderemos su solicitud a la brevedad, dentro de los plazos que fija la ley.
          </p>

          <p>
            Adjunto a esta carta encontrará el <strong>Formulario de Consentimiento de Miembro</strong>. Le pedimos respetuosamente que lo complete y nos lo devuelva firmado, para que nuestros registros cuenten con su autorización por escrito, como exige la ley vigente.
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

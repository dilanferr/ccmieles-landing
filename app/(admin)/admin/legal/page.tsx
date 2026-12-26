import type { Metadata } from "next";
import Link from "next/link";
import { ACTIVIDADES } from "@/app/(admin)/admin/registro-tratamiento/actividades";

export const metadata: Metadata = {
  title: "Centro Legal — Admin CCM",
  robots: { index: false, follow: false },
};

const DOCUMENTOS = [
  {
    id: "rat",
    titulo: "Registro de Actividades de Tratamiento",
    descripcion: `Documento interno de buena práctica: la ley no exige, en general, llevarlo, pero sirve de base para un modelo de prevención de infracciones voluntario (art. 49 letra c) Ley 19.628, texto Ley 21.719). Registra ${ACTIVIDADES.length} actividades de tratamiento de datos de la iglesia.`,
    href: "/admin/registro-tratamiento",
    externo: false,
    estado: "listo",
    accion: "Ver documento",
    nota: "Conviene imprimirlo y que lo firme el pastor responsable después de apagar el registro abierto de Supabase Auth (Authentication → Sign In / Providers → «Allow new users to sign up»; supabase/README.md, «Pendientes»). Los scripts cuyas reglas describe ya se corrieron en producción (el último, retencion-peticiones-visitas.sql, el 26 de diciembre de 2026). El borrado automático que promete (analítica a los 12 meses, AT-01; peticiones a los 2 años, AT-02; solicitudes de visita a los 12 meses, AT-09) depende de pg_cron: de vez en cuando, confirmar que la fila 11 de reparacion-2026-12.sql y la 7 de retencion-peticiones-visitas.sql salen «✅ OK». Revisarlo antes del 15 de octubre de 2027, cuando entra en vigencia la reforma. Durante 2027, revisar también las instrucciones y normas generales que dicte el Consejo de la Agencia de Protección de Datos Personales, que rigen desde esa fecha.",
    icono: "📋",
  },
  {
    id: "privacidad",
    titulo: "Política de Privacidad",
    descripcion: "Política pública visible en el sitio web para los visitantes y personas que envían formularios.",
    href: "/politica-de-privacidad",
    externo: true,
    estado: "listo",
    accion: "Ver en el sitio",
    nota: "Publicada en ccmieles.cl/politica-de-privacidad y enlazada desde el footer. Hoy cubre la navegación y los formularios del sitio. Antes del 15 de octubre de 2027 hay que ampliarla a lo que pide el art. 14 ter del texto reformado: todas las actividades del Registro (también fichas de miembros, consolidación, asistencia, finanzas y lo publicado en el sitio), la base legal y el plazo de conservación de cada una, el representante legal, la versión de la política, la política y las medidas de seguridad adoptadas, la fuente de los datos, el derecho de oposición y si Estados Unidos ofrece un nivel adecuado de protección o qué garantías amparan las transferencias.",
    icono: "🔒",
  },
  {
    id: "consentimiento",
    titulo: "Formulario de Consentimiento de Miembros",
    descripcion: "Autorización que cada miembro debe firmar para el registro de sus datos personales y sensibles (pertenencia a la iglesia, fecha de bautismo y registros de asistencia y turnos de servicio, salud, tipo de sangre).",
    href: "/admin/legal/consentimiento-miembro",
    externo: false,
    estado: "listo",
    accion: "Ver e imprimir",
    nota: "Necesario para los datos sensibles: hoy la Ley N° 19.628 exige consentimiento expreso y por escrito (arts. 4 y 10). Debe ser firmado individualmente por cada miembro.",
    icono: "✍️",
    urgente: true,
  },
  {
    id: "notificacion",
    titulo: "Carta de Notificación a Miembros Existentes",
    descripcion: "Carta para informar a los miembros que ya están en la base de datos sobre cómo se usan sus datos y sus derechos.",
    href: "/admin/legal/notificacion-miembros",
    externo: false,
    estado: "listo",
    accion: "Ver e imprimir",
    nota: "Entregar o enviar a cada miembro ya registrado que aún no haya firmado el formulario de consentimiento.",
    icono: "📬",
    urgente: true,
  },
  {
    id: "arco",
    titulo: "Proceso de Atención de Solicitudes ARCO",
    descripcion: "Procedimiento interno para responder solicitudes de Acceso, Rectificación, Cancelación, Oposición, Portabilidad o Bloqueo de datos.",
    href: "/admin/legal/solicitud-derechos",
    externo: false,
    estado: "listo",
    accion: "Ver procedimiento",
    nota: "Hoy (Ley N° 19.628, art. 16), si no nos pronunciamos dentro de 2 días hábiles, el titular puede recurrir al juez; desde el 15 de octubre de 2027, el plazo es de 30 días corridos (art. 11 del texto reformado). Usar cuando alguien escriba a contacto@ccmieles.cl pidiendo sus datos.",
    icono: "⚖️",
  },
  {
    id: "supabase-dpa",
    titulo: "Data Processing Agreement — Supabase",
    descripcion: "Contrato de procesamiento de datos con Supabase (proveedor de base de datos). Debe ser aceptado formalmente desde tu cuenta.",
    href: "https://supabase.com/dashboard/account/security",
    externo: true,
    estado: "pendiente",
    accion: "Ir a Supabase",
    nota: "Inicia sesión en supabase.com → tu organización → Settings → Legal → Data Processing Agreement → Aceptar.",
    icono: "🔗",
    urgente: true,
  },
  {
    id: "resend-dpa",
    titulo: "Data Processing Agreement — Resend",
    descripcion: "Contrato de procesamiento de datos con Resend, que envía al equipo pastoral el aviso por correo de cada petición de oración (puede traer datos sensibles).",
    href: "https://resend.com/legal/dpa",
    externo: true,
    estado: "pendiente",
    accion: "Ver el DPA de Resend",
    nota: "Revisar el DPA y confirmar en la cuenta de Resend si basta con aceptar sus términos o si hay que firmarlo aparte.",
    icono: "🔗",
    urgente: true,
  },
  {
    id: "cloudinary-dpa",
    titulo: "Data Processing Agreement — Cloudinary",
    descripcion: "Contrato de procesamiento de datos con Cloudinary, que guarda las imágenes del sitio y, como archivos privados, los comprobantes de Tesorería (boletas y facturas).",
    href: "https://cloudinary.com/gdpr/dpa",
    externo: true,
    estado: "pendiente",
    accion: "Ver el DPA de Cloudinary",
    nota: "Revisar el DPA, confirmar si rige para el plan de la cuenta de la iglesia (queda incorporado a sus términos) o si hay que aceptarlo aparte, y verificar en la cuenta en qué región se guardan los archivos. Luego actualizar el Registro de Actividades (procesadores y transferencias).",
    icono: "🔗",
    urgente: true,
  },
  {
    id: "vercel-cloudflare-dpa",
    titulo: "Data Processing Agreement — Vercel y Cloudflare",
    descripcion: "Contratos de procesamiento de datos con Vercel (hosting del sitio y del panel) y Cloudflare (proxy y CDN), por los que pasan todas las visitas y los formularios.",
    href: "https://vercel.com/legal/dpa",
    externo: true,
    estado: "pendiente",
    accion: "Ver el DPA de Vercel",
    nota: "Confirmar si el DPA de cada uno ya rige para la cuenta de la iglesia por estar incorporado a sus términos (el de Cloudflare está en https://www.cloudflare.com/cloudflare-customer-dpa/) o si hay que aceptarlo aparte. Luego actualizar el Registro de Actividades (procesadores y transferencias).",
    icono: "🔗",
    urgente: true,
  },
  {
    id: "autorizacion-publicacion",
    titulo: "Autorización de publicación de imagen y testimonio (por redactar)",
    descripcion: "Autorización escrita para publicar en el sitio y en YouTube fotos, testimonios y entrevistas de personas identificables (actividad AT-12 del Registro). Un testimonio de fe revela creencias religiosas y puede relatar datos de salud.",
    estado: "pendiente",
    nota: "Aún no existe: conviene redactarla con un abogado, pedirla firmada a cada persona (si es menor de edad, a su padre, madre o representante legal) antes de publicar y guardarla. Para lo ya publicado, incluidas las fotos de niños de la Escuela Dominical, pedirla ahora o retirar la foto, el testimonio o el video.",
    icono: "📸",
    urgente: true,
  },
];

export default function LegalHubPage() {
  const listos = DOCUMENTOS.filter((d) => d.estado === "listo").length;
  const pendientes = DOCUMENTOS.filter((d) => d.estado === "pendiente").length;
  const urgentes = DOCUMENTOS.filter((d) => d.urgente).length;

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-4xl px-6 py-10 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Panel Administrativo</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Centro Legal</h1>
          <p className="mt-2 text-slate-500">
            Documentación de protección de datos personales: Ley N° 19.628 sobre protección de la vida privada
            (vigente), y su reforma por la Ley N° 21.719, que entra en vigencia el 15 de octubre de 2027 (Ley N° 21.855).
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Estos documentos son una guía interna: conviene que los revise un abogado antes del 15 de octubre de 2027.
          </p>
        </div>

        {/* Resumen */}
        <div className="mb-8 grid grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-center">
            <p className="text-3xl font-bold text-green-600">{listos}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Documentos listos</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 text-center">
            <p className="text-3xl font-bold text-amber-500">{pendientes}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Acciones pendientes</p>
          </div>
          <div className="rounded-xl border border-red-100 bg-red-50 p-5 text-center">
            <p className="text-3xl font-bold text-red-600">{urgentes}</p>
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Requieren atención</p>
          </div>
        </div>

        {/* Lista de documentos */}
        <div className="space-y-4">
          {DOCUMENTOS.map((doc) => (
            <div
              key={doc.id}
              className={`rounded-xl border bg-white p-6 ${
                doc.urgente ? "border-amber-200" : "border-slate-200"
              }`}
            >
              <div className="flex items-start gap-4">
                <span className="text-2xl">{doc.icono}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h2 className="font-bold text-slate-900">{doc.titulo}</h2>
                    {doc.urgente && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        Requiere acción
                      </span>
                    )}
                    {doc.estado === "listo" ? (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-700 ring-1 ring-green-200">
                        Listo
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                        Pendiente
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 mb-3">{doc.descripcion}</p>
                  <div className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-xs text-slate-500 mb-4">
                    <span className="font-semibold">Nota: </span>{doc.nota}
                  </div>
                  {doc.href && (
                    <Link
                      href={doc.href}
                      target={doc.externo ? "_blank" : undefined}
                      rel={doc.externo ? "noopener noreferrer" : undefined}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
                    >
                      {doc.accion}
                      {doc.externo && (
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                        </svg>
                      )}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pie */}
        <p className="mt-8 text-center text-xs text-slate-400">
          Hoy rige la Ley N° 19.628 · Su reforma por la Ley N° 21.719 entra en vigencia el 15 de octubre de 2027
          (Ley N° 21.855) · Centro Cristiano Mieles
        </p>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Centro Legal — Admin CCM",
  robots: { index: false, follow: false },
};

const DOCUMENTOS = [
  {
    id: "rat",
    titulo: "Registro de Actividades de Tratamiento",
    descripcion: "Documento interno obligatorio por la Ley 21.719. Cubre las 8 actividades de tratamiento de datos de la iglesia.",
    href: "/admin/registro-tratamiento",
    externo: false,
    estado: "listo",
    accion: "Ver documento",
    nota: "Debe ser impreso y firmado por el pastor responsable.",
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
    nota: "Publicada en ccmieles.cl/politica-de-privacidad y enlazada desde el footer.",
    icono: "🔒",
  },
  {
    id: "consentimiento",
    titulo: "Formulario de Consentimiento de Miembros",
    descripcion: "Autorización que cada miembro debe firmar para el registro de sus datos personales y sensibles (salud, tipo de sangre).",
    href: "/admin/legal/consentimiento-miembro",
    externo: false,
    estado: "listo",
    accion: "Ver e imprimir",
    nota: "OBLIGATORIO para datos sensibles. Debe ser firmado individualmente por cada miembro.",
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
    descripcion: "Procedimiento interno para responder solicitudes de Acceso, Rectificación, Cancelación u Oposición de datos.",
    href: "/admin/legal/solicitud-derechos",
    externo: false,
    estado: "listo",
    accion: "Ver procedimiento",
    nota: "Plazo legal: 30 días hábiles para responder. Usar cuando alguien escriba a contacto@ccmieles.cl pidiendo sus datos.",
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
            Documentación de cumplimiento de la Ley N° 21.719 de Protección de Datos Personales.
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
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pie */}
        <p className="mt-8 text-center text-xs text-slate-400">
          Ley N° 21.719 en vigor desde el 1 de diciembre de 2026 · Centro Cristiano Mieles
        </p>
      </div>
    </div>
  );
}

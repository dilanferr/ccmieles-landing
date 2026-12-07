import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Formulario de Consentimiento de Miembro — CCM",
  robots: { index: false, follow: false },
};

const hoy = new Date().toLocaleDateString("es-CL", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export default async function ConsentimientoMiembroPage() {
  const s = await getSettings();

  return (
    <div className="min-h-screen bg-white">
      {/* Botón imprimir — oculto al imprimir */}
      <div className="print:hidden sticky top-0 z-10 flex items-center justify-between bg-slate-900 px-6 py-3">
        <span className="text-sm font-semibold text-white">Formulario de Consentimiento de Miembro</span>
        <button
          onClick={() => window.print()}
          className="rounded-lg bg-blue-500 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-400"
        >
          Imprimir / Guardar como PDF
        </button>
      </div>

      {/* Documento imprimible */}
      <div className="mx-auto max-w-[700px] px-10 py-12 print:py-8 print:px-12 text-slate-900 text-sm leading-relaxed">

        {/* Encabezado */}
        <div className="border-b-2 border-slate-800 pb-5 mb-6 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">Documento interno · Protección de datos personales</p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Formulario de Consentimiento Informado
          </h1>
          <p className="mt-1 text-sm font-semibold text-slate-600">
            Registro y Tratamiento de Datos Personales de Miembros
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {s.nombre} · {IGLESIA.personaJuridica}
          </p>
        </div>

        {/* Datos del titular */}
        <section className="mb-6">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-3">I. Identificación del titular</h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre completo</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">RUT</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Fecha de nacimiento</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Teléfono</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Correo electrónico</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-slate-500 mb-1">Dirección</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
          </div>
        </section>

        {/* Información al titular */}
        <section className="mb-6 bg-slate-50 border border-slate-200 rounded-lg p-5 print:bg-transparent">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-3">II. Información al titular</h2>
          <p className="mb-2">
            <strong>{s.nombre}</strong> ({IGLESIA.personaJuridica}), con domicilio en {s.direccion}, correo {s.correo}, es el <strong>Responsable del Tratamiento</strong> de sus datos personales, en conformidad con la Ley N° 21.719 de Protección de Datos Personales de Chile.
          </p>
          <p className="mb-2">
            Los datos que nos proporcione serán utilizados <strong>exclusivamente</strong> para los siguientes fines:
          </p>
          <ul className="list-disc list-inside space-y-1 ml-2 mb-2">
            <li>Gestión pastoral y comunicación interna de la congregación.</li>
            <li>Coordinación de ministerios y actividades de la iglesia.</li>
            <li>Registro histórico eclesiástico de los miembros.</li>
            <li>Atención de emergencias (mediante su contacto de emergencia).</li>
          </ul>
          <p className="mb-2">
            Sus datos serán almacenados de forma segura en nuestra plataforma digital interna, con acceso restringido exclusivamente al equipo pastoral autorizado. <strong>No serán cedidos, vendidos ni compartidos con terceros</strong>, salvo obligación legal.
          </p>
          <p>
            <strong>Período de retención:</strong> Mientras permanezca como miembro activo. Tras su baja, sus datos se conservarán por 5 años por razones de registro histórico eclesiástico, luego serán eliminados o anonimizados.
          </p>
        </section>

        {/* Consentimiento general */}
        <section className="mb-6">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-3">III. Consentimiento para datos personales generales</h2>
          <div className="border border-slate-300 rounded-lg p-4">
            <div className="flex items-start gap-3 mb-4">
              <div className="mt-0.5 h-5 w-5 shrink-0 rounded border-2 border-slate-500 print:border-slate-700" />
              <p>
                <strong>Autorizo</strong> a {s.nombre} a registrar, almacenar y tratar mis datos personales (nombre, RUT, teléfono, correo, dirección, fecha de nacimiento, fecha de bautismo y contacto de emergencia) para los fines indicados en este formulario, en conformidad con el artículo 13 letra a) de la Ley N° 21.719.
              </p>
            </div>
          </div>
        </section>

        {/* Consentimiento datos sensibles */}
        <section className="mb-6">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-3">
            IV. Consentimiento específico para datos sensibles
            <span className="ml-2 normal-case text-red-600">(Art. 16 Ley 21.719)</span>
          </h2>
          <div className="border-2 border-red-200 rounded-lg p-4 bg-red-50 print:bg-transparent">
            <p className="text-xs text-red-700 font-semibold mb-3">
              Los siguientes datos son considerados sensibles por la ley y requieren su consentimiento expreso y específico:
            </p>
            <div className="flex items-start gap-3 mb-3">
              <div className="mt-0.5 h-5 w-5 shrink-0 rounded border-2 border-red-500" />
              <p>
                <strong>Autorizo</strong> a {s.nombre} a registrar y tratar mi <strong>información de salud</strong> (enfermedades, condiciones médicas relevantes) y mi <strong>tipo de sangre</strong>, con la finalidad exclusiva de garantizar mi seguridad y la atención adecuada ante cualquier emergencia durante las actividades de la iglesia.
              </p>
            </div>
            <div className="mt-3 border-b border-red-200 pt-3">
              <label className="block text-xs text-slate-500 mb-1">Información de salud relevante (opcional, solo si desea informarla):</label>
              <div className="border-b border-slate-400 h-6 mb-3" />
              <div className="grid grid-cols-2 gap-x-6">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Tipo de sangre (opcional)</label>
                  <div className="border-b border-slate-400 h-6" />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">Alergias conocidas (opcional)</label>
                  <div className="border-b border-slate-400 h-6" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Contacto de emergencia */}
        <section className="mb-6">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-3">V. Contacto de emergencia</h2>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre del contacto</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Teléfono del contacto</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Relación (parentesco)</label>
              <div className="border-b border-slate-400 h-6" />
            </div>
          </div>
        </section>

        {/* Derechos */}
        <section className="mb-6 bg-slate-50 border border-slate-200 rounded-lg p-4 print:bg-transparent">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-2">VI. Sus derechos</h2>
          <p className="mb-2">En conformidad con la Ley N° 21.719, usted tiene derecho a:</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-1">
            {[
              ["Acceso", "Conocer qué datos tenemos sobre usted"],
              ["Rectificación", "Corregir datos incorrectos"],
              ["Cancelación", "Solicitar la eliminación de sus datos"],
              ["Oposición", "Oponerse al tratamiento en ciertos casos"],
              ["Portabilidad", "Recibir sus datos en formato electrónico"],
              ["Revocación", "Retirar este consentimiento en cualquier momento"],
            ].map(([t, d]) => (
              <div key={t} className="flex gap-2 text-xs">
                <span className="font-semibold text-slate-700 shrink-0">{t}:</span>
                <span className="text-slate-500">{d}</span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Para ejercer cualquiera de estos derechos, escriba a: <strong>{s.correo}</strong>
          </p>
        </section>

        {/* Firmas */}
        <section className="mb-6">
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-4">VII. Declaración y firma</h2>
          <div className="border border-slate-300 rounded-lg p-4 mb-6">
            <p className="text-xs leading-relaxed">
              Declaro que he leído y comprendido la información proporcionada en este formulario. Entiendo que puedo retirar mi consentimiento en cualquier momento escribiendo a {s.correo}, sin que ello afecte la licitud del tratamiento basado en el consentimiento previo a su retirada.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8">
            <div>
              <div className="border-b border-slate-400 mt-10 mb-2" />
              <p className="text-xs text-slate-500">Firma del titular</p>
              <div className="mt-3 border-b border-slate-300 h-5 mb-1" />
              <p className="text-xs text-slate-400">Nombre completo (letra imprenta)</p>
            </div>
            <div>
              <div className="border-b border-slate-400 mt-10 mb-2" />
              <p className="text-xs text-slate-500">Fecha</p>
              <p className="mt-3 text-xs text-slate-400">____ / ____ / ________</p>
            </div>
          </div>
        </section>

        {/* Recepción por la iglesia */}
        <section>
          <h2 className="font-bold text-slate-800 uppercase text-xs tracking-widest mb-4">VIII. Recepción por la iglesia</h2>
          <div className="grid grid-cols-2 gap-8">
            <div>
              <div className="border-b border-slate-400 mt-10 mb-2" />
              <p className="text-xs text-slate-500">Firma del responsable de la iglesia</p>
              <div className="mt-2 border-b border-slate-300 h-5 mb-1" />
              <p className="text-xs text-slate-400">Nombre y cargo</p>
            </div>
            <div>
              <div className="border-b border-slate-400 mt-10 mb-2" />
              <p className="text-xs text-slate-500">Fecha de recepción</p>
              <p className="mt-3 text-xs text-slate-400">____ / ____ / ________</p>
              <div className="mt-3 border-b border-slate-300 h-5 mb-1" />
              <p className="text-xs text-slate-400">N° de ficha asignada</p>
            </div>
          </div>
        </section>

        {/* Pie del documento */}
        <div className="mt-10 border-t border-slate-200 pt-4 text-center">
          <p className="text-xs text-slate-400">
            {s.nombre} · {IGLESIA.personaJuridica} · {s.correo}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Formulario habilitado en cumplimiento de la Ley N° 21.719, en vigor desde el 1 de diciembre de 2026.
          </p>
        </div>
      </div>
    </div>
  );
}

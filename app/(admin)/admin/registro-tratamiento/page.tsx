import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Registro de Actividades de Tratamiento — Admin CCM",
  robots: { index: false, follow: false },
};

const hoy = new Date().toLocaleDateString("es-CL", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const VERSION = "1.0";
const VIGENTE_DESDE = "diciembre 2026";

/* ─── Tipos ─────────────────────────────────────────────────────────────── */
interface Actividad {
  id: string;
  nombre: string;
  descripcion: string;
  titulares: string;
  categorias: string[];
  sensibles?: string[];
  baseLegal: string;
  finalidad: string;
  destinatarios: string[];
  transferencias: string;
  retencion: string;
  medidas: string[];
  derechos: string;
}

/* ─── Datos ──────────────────────────────────────────────────────────────── */
const ACTIVIDADES: Actividad[] = [
  {
    id: "AT-01",
    nombre: "Analytics anónimos del sitio web",
    descripcion:
      "Registro técnico de páginas visitadas en ccmieles.cl sin identificar al usuario.",
    titulares: "Visitantes del sitio web (público general)",
    categorias: [
      "Ruta de página visitada",
      "Tipo de dispositivo (móvil / escritorio)",
      "País y ciudad aproximada (derivados de IP, sin almacenar la IP)",
      "Identificador de sesión anónimo (UUID aleatorio, no vinculado a ninguna persona)",
      "Referrer (URL de origen de la visita)",
      "Parámetros UTM de campañas",
    ],
    baseLegal:
      "Art. 13 letra f) Ley 21.719 — Interés legítimo del responsable (mejora continua del sitio). No se tratan datos personales identificables.",
    finalidad:
      "Conocer qué secciones del sitio son más visitadas para mejorar el contenido y la experiencia de navegación.",
    destinatarios: [
      "Supabase Inc. (procesador — base de datos en la nube, servidores en AWS us-east-1)",
      "Vercel Inc. (procesador — hosting y CDN, servidores en AWS us-east-1)",
    ],
    transferencias:
      "Supabase y Vercel operan en Estados Unidos. Ambas cuentan con cláusulas contractuales estándar y políticas de privacidad compatibles con la protección de datos.",
    retencion: "12 meses desde el registro. Eliminación automática pasado ese plazo.",
    medidas: [
      "Sin almacenamiento de IP",
      "Sin cookies de rastreo",
      "Session_id en sessionStorage (se elimina al cerrar pestaña)",
      "Conexión cifrada HTTPS/TLS 1.3",
      "RLS en Supabase: solo INSERT anónimo, SELECT solo para administradores autenticados",
    ],
    derechos:
      "Al no existir datos personales identificables, no aplica el ejercicio de derechos ARCO. Para consultas: contacto@ccmieles.cl",
  },
  {
    id: "AT-02",
    nombre: "Peticiones de oración",
    descripcion:
      "Recepción y gestión de solicitudes de oración enviadas por el público a través del formulario en /oracion-peticion.",
    titulares: "Personas que envían voluntariamente una petición de oración",
    categorias: [
      "Nombre y apellido",
      "Motivo de oración (categoría general)",
      "Descripción de la petición (texto libre)",
    ],
    sensibles: [
      "Puede contener información de salud, situaciones familiares o espirituales sensibles según lo que el titular decida compartir libremente.",
    ],
    baseLegal:
      "Art. 13 letra a) Ley 21.719 — Consentimiento expreso del titular, quien ingresa y envía los datos voluntariamente. El formulario informa el uso.",
    finalidad:
      "Intercesión pastoral por el titular y seguimiento espiritual por el Cuerpo Ministerial de la iglesia.",
    destinatarios: [
      "Cuerpo Ministerial de Centro Cristiano Mieles (acceso restringido a usuarios administradores con sesión activa)",
      "Supabase Inc. (procesador — base de datos)",
    ],
    transferencias: "Ver AT-01 (Supabase en EE.UU.).",
    retencion:
      "Hasta que el pastor o encargado marque la petición como atendida, o máximo 2 años desde su recepción.",
    medidas: [
      "Acceso exclusivo para administradores autenticados (Supabase Auth + middleware Next.js)",
      "No se muestra públicamente en ninguna parte del sitio",
      "Conexión cifrada HTTPS",
      "Rate limiting: máx. 5 envíos por IP por minuto",
      "Honeypot anti-spam en el formulario",
      "Validación de tiempo de llenado (mín. 3 segundos)",
    ],
    derechos:
      "El titular puede solicitar acceso, rectificación o eliminación de su petición escribiendo a contacto@ccmieles.cl",
  },
  {
    id: "AT-03",
    nombre: "Registro de miembros de la congregación",
    descripcion:
      "Base de datos interna de los miembros activos e históricos de la iglesia, administrada por el pastor y equipo.",
    titulares: "Miembros de Centro Cristiano Mieles",
    categorias: [
      "Nombre completo",
      "RUT",
      "Teléfono",
      "Correo electrónico",
      "Dirección",
      "Fecha de nacimiento",
      "Fecha de ingreso a la iglesia",
      "Fecha de bautismo",
      "Contacto de emergencia (nombre y teléfono)",
    ],
    sensibles: [
      "Información de salud (campo libre)",
      "Tipo de sangre",
      "Firma digital",
    ],
    baseLegal:
      "Art. 13 letra a) Ley 21.719 — Consentimiento expreso del miembro al momento de su incorporación formal. Para datos sensibles de salud: Art. 16 Ley 21.719 — consentimiento específico para ese tratamiento.",
    finalidad:
      "Gestión pastoral, comunicación interna, coordinación de ministerios, registro histórico de la congregación, y atención de emergencias.",
    destinatarios: [
      "Pastor(es) y equipo ministerial autorizado (acceso restringido)",
      "Supabase Inc. (procesador)",
    ],
    transferencias: "Ver AT-01 (Supabase en EE.UU.).",
    retencion:
      "Mientras el miembro permanezca activo. Tras baja: 5 años por razones de registro histórico eclesiástico, luego anonimización o eliminación.",
    medidas: [
      "Acceso exclusivo para administradores autenticados",
      "RLS en Supabase por rol de usuario",
      "No accesible desde la web pública",
      "Datos sensibles (salud, tipo de sangre) solo visibles para el pastor",
      "Conexión cifrada HTTPS/TLS 1.3",
      "Auditoría de accesos mediante módulo de Auditoría en el panel",
    ],
    derechos:
      "Los miembros tienen derecho a acceder, rectificar, cancelar u oponerse al tratamiento de sus datos. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-04",
    nombre: "Consolidación de visitantes",
    descripcion:
      "Seguimiento pastoral de personas que visitaron la iglesia y requieren acompañamiento.",
    titulares: "Visitantes de los cultos en proceso de consolidación espiritual",
    categorias: [
      "Nombre",
      "Teléfono",
      "Correo electrónico",
      "Dirección",
      "Estado de consolidación",
      "Responsable de seguimiento",
      "Fecha de bautismo (si aplica)",
    ],
    baseLegal:
      "Art. 13 letra a) Ley 21.719 — Consentimiento al proporcionar sus datos al momento del check-in o contacto voluntario con la iglesia.",
    finalidad:
      "Acompañamiento pastoral y espiritual de nuevas personas que se integran a la congregación.",
    destinatarios: [
      "Encargados de consolidación (acceso restringido por rol)",
      "Supabase Inc. (procesador)",
    ],
    transferencias: "Ver AT-01.",
    retencion:
      "Hasta completar el proceso de consolidación o 1 año sin actividad, lo que ocurra primero.",
    medidas: [
      "Acceso restringido por rol de usuario en el panel admin",
      "No visible públicamente",
      "Conexión cifrada",
    ],
    derechos:
      "El titular puede solicitar acceso o eliminación de sus datos. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-05",
    nombre: "Registro de asistencia",
    descripcion: "Control de asistencia a cultos y actividades de la iglesia.",
    titulares: "Miembros y visitantes que participan en actividades",
    categorias: [
      "Nombre del visitante (si no es miembro registrado)",
      "Referencia al miembro (ID interno, sin datos adicionales)",
      "Tipo de asistente (miembro / visitante)",
      "Fecha y culto al que asistió",
    ],
    baseLegal:
      "Art. 13 letra f) Ley 21.719 — Interés legítimo de la organización religiosa para gestionar sus actividades internas.",
    finalidad:
      "Seguimiento de participación en la congregación, identificación de visitantes para consolidación.",
    destinatarios: [
      "Equipo administrativo de la iglesia",
      "Supabase Inc. (procesador)",
    ],
    transferencias: "Ver AT-01.",
    retencion: "2 años desde el registro.",
    medidas: ["Acceso restringido a administradores", "Conexión cifrada"],
    derechos:
      "Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-06",
    nombre: "Finanzas y préstamos internos",
    descripcion:
      "Registro de diezmos, ofrendas, ingresos, egresos y préstamos internos de la iglesia.",
    titulares: "Miembros que realizan aportes o solicitan préstamos",
    categorias: [
      "Referencia interna al miembro (ID)",
      "Monto",
      "Fecha",
      "Concepto",
      "Estado del préstamo (si aplica)",
    ],
    baseLegal:
      "Art. 13 letra c) Ley 21.719 — Cumplimiento de obligación legal (SII, declaraciones de renta de la organización) y Art. 13 letra f) interés legítimo organizacional.",
    finalidad:
      "Gestión financiera de la iglesia, cumplimiento tributario y registro contable.",
    destinatarios: [
      "Pastor y contador/tesorero autorizado",
      "SII en caso de requerimiento legal",
      "Supabase Inc. (procesador)",
    ],
    transferencias: "Ver AT-01.",
    retencion: "6 años (obligación tributaria según Código Tributario chileno).",
    medidas: [
      "Acceso exclusivo para rol financiero autorizado",
      "Conexión cifrada",
      "RLS por rol",
    ],
    derechos: "Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-07",
    nombre: "Cuentas de administración del panel",
    descripcion:
      "Gestión de accesos al panel administrativo del sitio web (ccmieles.cl/admin).",
    titulares: "Pastores, líderes y colaboradores con acceso al panel admin",
    categorias: [
      "Correo electrónico",
      "Contraseña (almacenada como hash bcrypt — nunca en texto plano)",
      "Rol asignado (pastor, admin, lector, etc.)",
      "Estado de la cuenta (activo/desactivado)",
      "Fecha de creación",
    ],
    baseLegal:
      "Art. 13 letra b) Ley 21.719 — Ejecución de relación contractual/voluntaria con la organización.",
    finalidad:
      "Control de acceso seguro al panel de administración del sitio web de la iglesia.",
    destinatarios: [
      "Supabase Inc. — Supabase Auth (procesador de identidad)",
      "Vercel Inc. (procesador — hosting de la aplicación)",
    ],
    transferencias: "Ver AT-01.",
    retencion: "Mientras la cuenta esté activa. Eliminación a solicitud del titular.",
    medidas: [
      "Contraseñas hasheadas con bcrypt (nunca texto plano)",
      "Sesiones con cookies HttpOnly/Secure gestionadas por Supabase Auth",
      "Kill-switch: cuenta desactivada = acceso bloqueado de inmediato",
      "Middleware de autenticación en cada ruta /admin",
      "HTTPS obligatorio",
    ],
    derechos:
      "El titular puede solicitar eliminación de su cuenta. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-08",
    nombre: "Clasificados y avisos comunitarios",
    descripcion:
      "Avisos de servicios y oficios publicados por miembros de la congregación.",
    titulares: "Miembros que publican avisos en la sección Comunidad",
    categorias: [
      "Nombre del publicante",
      "Descripción del servicio u oficio",
      "Información de contacto (si el miembro decide incluirla)",
    ],
    baseLegal:
      "Art. 13 letra a) Ley 21.719 — Consentimiento al crear voluntariamente el aviso.",
    finalidad:
      "Facilitar el apoyo mutuo entre miembros de la congregación.",
    destinatarios: [
      "Público general (los avisos son visibles en el sitio web)",
      "Supabase Inc. (procesador)",
    ],
    transferencias: "Ver AT-01.",
    retencion: "Hasta que el miembro o administrador elimine el aviso, o 1 año de inactividad.",
    medidas: ["Moderación por administrador antes de publicar", "Conexión cifrada"],
    derechos:
      "El titular puede solicitar eliminación de su aviso. Contacto: contacto@ccmieles.cl",
  },
];

/* ─── Componentes de presentación ───────────────────────────────────────── */
function Badge({ children, color = "blue" }: { children: React.ReactNode; color?: "blue" | "red" | "amber" | "green" }) {
  const cls: Record<string, string> = {
    blue: "bg-blue-50 text-blue-700 ring-blue-700/20",
    red: "bg-red-50 text-red-700 ring-red-700/20",
    amber: "bg-amber-50 text-amber-700 ring-amber-700/20",
    green: "bg-green-50 text-green-700 ring-green-700/20",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls[color]}`}>
      {children}
    </span>
  );
}

function Fila({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[180px_1fr] gap-4 border-t border-slate-100 py-3 text-sm">
      <dt className="font-semibold text-slate-600">{label}</dt>
      <dd className="text-slate-800">{children}</dd>
    </div>
  );
}

export default async function RegistroTratamientoPage() {
  const s = await getSettings();

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <div className="mx-auto max-w-5xl px-6 py-10 lg:px-8 print:py-4">

        {/* ── Encabezado ── */}
        <div className="mb-10 border-b border-slate-200 pb-8 print:mb-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-blue-700">Documento Interno — Confidencial</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
                Registro de Actividades de Tratamiento
              </h1>
              <p className="mt-1 text-base text-slate-600">
                Ley N° 21.719 de Protección de Datos Personales — Chile
              </p>
            </div>
            <div className="text-right text-xs text-slate-500 print:text-[10px]">
              <p>Versión {VERSION}</p>
              <p>Vigente desde: {VIGENTE_DESDE}</p>
              <p>Generado: {hoy}</p>
            </div>
          </div>

          {/* Responsable */}
          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-700 mb-3">Responsable del Tratamiento</p>
            <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm text-slate-800 sm:grid-cols-3">
              <div><span className="font-semibold">Organización:</span> {s.nombre}</div>
              <div><span className="font-semibold">Personalidad Jurídica:</span> {IGLESIA.personaJuridica}</div>
              <div><span className="font-semibold">Correo:</span> {s.correo}</div>
              <div><span className="font-semibold">Dirección:</span> {s.direccion}</div>
              <div><span className="font-semibold">Sitio web:</span> ccmieles.cl</div>
              <div><span className="font-semibold">País:</span> Chile</div>
            </div>
          </div>
        </div>

        {/* ── Resumen ejecutivo ── */}
        <div className="mb-10 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Resumen del registro</h2>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-4 text-center">
              <p className="text-3xl font-bold text-blue-700">{ACTIVIDADES.length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">Actividades</p>
            </div>
            <div className="rounded-lg bg-red-50 p-4 text-center">
              <p className="text-3xl font-bold text-red-700">{ACTIVIDADES.filter(a => a.sensibles?.length).length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">Con datos sensibles</p>
            </div>
            <div className="rounded-lg bg-amber-50 p-4 text-center">
              <p className="text-3xl font-bold text-amber-700">2</p>
              <p className="mt-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">Procesadores externos</p>
            </div>
            <div className="rounded-lg bg-green-50 p-4 text-center">
              <p className="text-3xl font-bold text-green-700">✓</p>
              <p className="mt-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">Sin cookies rastreo</p>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <strong>⚠️ Datos sensibles identificados:</strong> Las actividades AT-02 (peticiones de oración) y AT-03 (miembros) pueden contener datos de salud. Según el Art. 16 de la Ley 21.719, estos requieren consentimiento expreso y específico del titular, y medidas de seguridad reforzadas.
          </div>
        </div>

        {/* ── Actividades ── */}
        <div className="space-y-8">
          {ACTIVIDADES.map((a) => (
            <section key={a.id} className="rounded-xl border border-slate-200 bg-white overflow-hidden print:break-inside-avoid">
              {/* Header actividad */}
              <div className="border-b border-slate-100 bg-slate-50 px-6 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Badge color="blue">{a.id}</Badge>
                  <h3 className="font-bold text-slate-900">{a.nombre}</h3>
                </div>
                {a.sensibles && <Badge color="red">Datos sensibles</Badge>}
              </div>

              {/* Cuerpo */}
              <dl className="px-6 py-2">
                <Fila label="Descripción">{a.descripcion}</Fila>
                <Fila label="Titulares">{a.titulares}</Fila>

                <Fila label="Categorías de datos">
                  <ul className="list-disc list-inside space-y-0.5">
                    {a.categorias.map((c, i) => <li key={i}>{c}</li>)}
                  </ul>
                </Fila>

                {a.sensibles && (
                  <Fila label="Datos sensibles">
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                      <ul className="list-disc list-inside space-y-0.5 text-red-800">
                        {a.sensibles.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  </Fila>
                )}

                <Fila label="Base legal">{a.baseLegal}</Fila>
                <Fila label="Finalidad">{a.finalidad}</Fila>

                <Fila label="Destinatarios">
                  <ul className="list-disc list-inside space-y-0.5">
                    {a.destinatarios.map((d, i) => <li key={i}>{d}</li>)}
                  </ul>
                </Fila>

                <Fila label="Transferencias internacionales">{a.transferencias}</Fila>
                <Fila label="Retención">{a.retencion}</Fila>

                <Fila label="Medidas de seguridad">
                  <ul className="list-disc list-inside space-y-0.5">
                    {a.medidas.map((m, i) => <li key={i}>{m}</li>)}
                  </ul>
                </Fila>

                <Fila label="Ejercicio de derechos">{a.derechos}</Fila>
              </dl>
            </section>
          ))}
        </div>

        {/* ── Procesadores ── */}
        <section className="mt-10 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Procesadores de datos externos</h2>
          <div className="space-y-4 text-sm">
            {[
              {
                nombre: "Supabase Inc.",
                rol: "Base de datos, autenticación y almacenamiento",
                pais: "Estados Unidos (AWS us-east-1)",
                contrato: "Terms of Service + Data Processing Agreement (DPA) disponible en supabase.com/legal/dpa",
                cert: "SOC 2 Type II",
              },
              {
                nombre: "Vercel Inc.",
                rol: "Hosting, CDN y funciones serverless",
                pais: "Estados Unidos (AWS us-east-1)",
                contrato: "Terms of Service + Data Processing Agreement en vercel.com/legal/dpa",
                cert: "SOC 2 Type II, ISO 27001",
              },
            ].map((p) => (
              <div key={p.nombre} className="rounded-lg border border-slate-100 bg-slate-50 p-4 grid grid-cols-[140px_1fr] gap-x-4 gap-y-1">
                <span className="font-semibold col-span-2 text-slate-900">{p.nombre}</span>
                <span className="text-slate-500">Rol:</span><span>{p.rol}</span>
                <span className="text-slate-500">País:</span><span>{p.pais}</span>
                <span className="text-slate-500">Contrato:</span><span>{p.contrato}</span>
                <span className="text-slate-500">Certificación:</span><span>{p.cert}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ── Derechos ── */}
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Derechos de los titulares</h2>
          <p className="mb-4 text-sm text-slate-600">
            Los titulares de datos pueden ejercer los siguientes derechos ante {s.nombre}, escribiendo a{" "}
            <strong>{s.correo}</strong>:
          </p>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            {[
              ["Acceso", "Conocer qué datos se tienen sobre ellos"],
              ["Rectificación", "Corregir datos incorrectos o desactualizados"],
              ["Cancelación / Supresión", "Solicitar la eliminación de sus datos"],
              ["Oposición", "Oponerse al tratamiento en ciertos casos"],
              ["Portabilidad", "Recibir sus datos en formato estructurado"],
              ["Revocación del consentimiento", "Retirar el consentimiento otorgado"],
            ].map(([t, d]) => (
              <div key={t} className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="font-semibold text-slate-800">{t}</p>
                <p className="mt-0.5 text-xs text-slate-500">{d}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Plazo de respuesta: 30 días hábiles según Ley 21.719. En caso de insatisfacción, el titular podrá
            recurrir ante la Agencia de Protección de Datos Personales una vez que esta entre en funciones
            (previsto para diciembre 2026).
          </p>
        </section>

        {/* ── Firma / Revisión ── */}
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Control del documento</h2>
          <div className="grid grid-cols-3 gap-6 text-sm">
            <div>
              <p className="font-semibold text-slate-700">Versión</p>
              <p className="text-slate-600">{VERSION} — {hoy}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">Responsable del registro</p>
              <p className="text-slate-600">{s.nombre}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">Próxima revisión</p>
              <p className="text-slate-600">Diciembre 2027 (o ante cualquier cambio en los tratamientos)</p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-8">
            <div className="border-t border-slate-300 pt-4">
              <p className="text-xs text-slate-500">Firma del Responsable / Pastor</p>
              <div className="mt-8 h-px bg-slate-300" />
              <p className="mt-2 text-xs text-slate-500">Nombre y cargo</p>
            </div>
            <div className="border-t border-slate-300 pt-4">
              <p className="text-xs text-slate-500">Fecha de aprobación</p>
              <div className="mt-8 h-px bg-slate-300" />
              <p className="mt-2 text-xs text-slate-500">____ / ____ / ________</p>
            </div>
          </div>
        </section>

        {/* ── Botón imprimir ── */}
        <div className="mt-8 flex justify-end gap-3 print:hidden">
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
          >
            Imprimir / Guardar como PDF
          </button>
        </div>

        <p className="mt-6 text-center text-xs text-slate-400 print:mt-4">
          Documento interno — Confidencial · {s.nombre} · {IGLESIA.personaJuridica}
        </p>
      </div>
    </div>
  );
}

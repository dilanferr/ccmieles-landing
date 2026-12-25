import type { Metadata } from "next";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";
import PrintButton from "./PrintButton";
import { ACTIVIDADES, PROCESADORES } from "./actividades";

export const metadata: Metadata = {
  title: "Registro de Actividades de Tratamiento — Admin CCM",
  robots: { index: false, follow: false },
};

const VERSION = "1.1";
// Desde cuándo rige ESTE documento (no la ley: ver la sección «Marco legal»).
const VIGENTE_DESDE = "diciembre 2026";
// Fecha de la última revisión del contenido: se cambia a mano junto con
// VERSION (no la fecha del día, que cambiaría sin que cambie el documento).
const REVISADO = "13 de diciembre de 2026";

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
                Ley N° 19.628 sobre protección de la vida privada (vigente), y su reforma por la Ley N° 21.719,
                que entra en vigencia el 15 de octubre de 2027 (Ley N° 21.855) — Chile
              </p>
            </div>
            <div className="text-right text-xs text-slate-500 print:text-[10px]">
              <p>Versión {VERSION}</p>
              <p>Documento vigente desde: {VIGENTE_DESDE}</p>
              <p>Revisado: {REVISADO}</p>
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

        {/* ── Marco legal ── */}
        <section className="mb-10 rounded-xl border border-slate-200 bg-white p-6 print:break-inside-avoid">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Marco legal</h2>
          <div className="space-y-3 text-sm text-slate-700">
            <p>
              <strong>Hoy rige la Ley N° 19.628 sobre protección de la vida privada.</strong> Como regla general, un
              dato personal sólo puede tratarse si la ley lo autoriza o si el titular consiente expresamente, por
              escrito e informado del propósito (art. 4). Los datos sensibles (entre ellos, las creencias religiosas
              y la salud: art. 2 letra g)) sólo pueden tratarse con consentimiento del titular, cuando la ley lo
              autorice o para beneficios de salud que le correspondan (art. 10).
            </p>
            <p>
              <strong>La Ley N° 21.719 reforma la Ley N° 19.628</strong> y crea la Agencia de Protección de Datos
              Personales. Entra en vigencia el 15 de octubre de 2027 (fecha fijada por la Ley N° 21.855). Las citas
              «Art. N Ley 19.628 (texto Ley 21.719)» se refieren al texto reformado: consentimiento (art. 12), otras
              bases de licitud (art. 13), datos sensibles (arts. 16 y 16 bis) y transferencias internacionales (arts.
              27 a 29). Cada actividad indica su base legal de hoy y la que regirá desde esa fecha.
            </p>
            <p>
              <strong>Este registro es un documento interno de buena práctica:</strong> la ley no exige, en general,
              llevarlo. Sirve de base para un modelo de prevención de infracciones voluntario (art. 49 letra c) Ley
              19.628, texto Ley 21.719) y para responder a los titulares.
            </p>
            <p className="text-xs text-slate-500">
              Las bases legales y lecturas de este registro son una guía interna: conviene que las revise un abogado,
              sobre todo antes del 15 de octubre de 2027.
            </p>
          </div>
        </section>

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
              <p className="text-3xl font-bold text-amber-700">{PROCESADORES.length}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">Procesadores externos</p>
            </div>
            <div className="rounded-lg bg-green-50 p-4 text-center">
              <p className="text-3xl font-bold text-green-700">✓</p>
              <p className="mt-1 text-xs font-semibold text-slate-500 uppercase tracking-wide">Sin cookies rastreo</p>
            </div>
          </div>

          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            <strong>⚠️ Datos sensibles identificados:</strong> AT-02 (peticiones de oración) y AT-09 (solicitudes de
            visita) pueden revelar creencias religiosas e incluir datos de salud en su texto libre; AT-03 (miembros)
            revela creencias religiosas e incluye datos de salud y tipo de sangre; AT-04 (consolidación: proceso de
            integración, bautismo y notas de seguimiento en texto libre), AT-05 (asistencia a cultos), AT-07 (rol de
            cada cuenta del panel), AT-08 (avisos de miembros publicados en Comunidad), AT-10 (turnos y pauta de
            servicios) y AT-12 (fotos, testimonios y entrevistas publicados) revelan creencias religiosas. AT-06 (finanzas) también trata datos sensibles si
            un diezmo u ofrenda identifica a quien lo aporta (creencias religiosas) o un egreso de ayuda social a su
            beneficiario (situación socioeconómica, dato sensible desde el 15 de octubre de 2027). Hoy, la
            Ley N° 19.628 sólo permite tratarlos con
            consentimiento del titular, cuando la ley lo autorice o para beneficios de salud (art. 10). Desde el 15 de
            octubre de 2027 se exigirá consentimiento expreso (art. 16 Ley 19.628, texto Ley 21.719), salvo
            excepciones como la del art. 16 letra b) para los miembros (ver AT-03; si se invocara, el art. 15 ter letra
            d) exige una evaluación de impacto previa: revisar con un abogado), y los datos de salud quedan además
            sujetos al art. 16 bis. En todos los casos, con medidas de seguridad reforzadas.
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

                <Fila label="Base legal">
                  <p>
                    <span className="font-semibold">Hoy:</span> {a.baseLegal.hoy}
                  </p>
                  <p className="mt-1.5">
                    <span className="font-semibold">Desde el 15-10-2027:</span> {a.baseLegal.reforma}
                  </p>
                </Fila>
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
            {PROCESADORES.map((p) => (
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
            Hoy (art. 16 Ley 19.628): si la iglesia no se pronuncia dentro de 2 días hábiles, o deniega la solicitud,
            el titular puede recurrir al juez de letras en lo civil del domicilio de la iglesia. Desde el 15 de octubre
            de 2027 (arts. 11 y 41 Ley 19.628, texto Ley 21.719): la iglesia debe acusar recibo y responder dentro de 30
            días corridos, prorrogables una vez por otros 30, y el titular podrá reclamar ante la Agencia de Protección
            de Datos Personales. La portabilidad y la oposición en términos
            generales son derechos del texto reformado; la iglesia los atiende desde ya.
          </p>
        </section>

        {/* ── Firma / Revisión ── */}
        <section className="mt-8 rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-lg font-bold text-slate-900">Control del documento</h2>
          <div className="grid grid-cols-3 gap-6 text-sm">
            <div>
              <p className="font-semibold text-slate-700">Versión</p>
              <p className="text-slate-600">{VERSION} — {REVISADO}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">Responsable del registro</p>
              <p className="text-slate-600">{s.nombre}</p>
            </div>
            <div>
              <p className="font-semibold text-slate-700">Próxima revisión</p>
              <p className="text-slate-600">
                Antes del 15 de octubre de 2027, cuando entra en vigencia la reforma (o ante cualquier cambio en los
                tratamientos)
              </p>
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
          <PrintButton />
        </div>

        <p className="mt-6 text-center text-xs text-slate-400 print:mt-4">
          Documento interno — Confidencial · {s.nombre} · {IGLESIA.personaJuridica}
        </p>
      </div>
    </div>
  );
}

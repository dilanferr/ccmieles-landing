import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Política de Privacidad — Centro Cristiano Mieles",
  description:
    "Información sobre cómo el sitio web de Centro Cristiano Mieles registra datos técnicos de navegación de forma anónima.",
  robots: { index: true, follow: true },
};

export default async function PoliticaPrivacidadPage() {
  const s = await getSettings();
  const hoy = new Date().toLocaleDateString("es-CL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <main className="mx-auto max-w-3xl px-6 py-20 lg:px-8">
      {/* Encabezado */}
      <div className="mb-12 border-b border-slate-200 pb-8">
        <p className="mb-2 text-sm font-semibold uppercase tracking-widest text-blue-700">
          Transparencia
        </p>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
          Política de Privacidad
        </h1>
        <p className="mt-3 text-sm text-slate-500">
          Última actualización: {hoy}
        </p>
      </div>

      {/* Cuerpo */}
      <div className="prose prose-slate max-w-none prose-headings:font-bold prose-headings:tracking-tight prose-a:text-blue-700 prose-a:no-underline hover:prose-a:underline">
        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">1. Responsable del sitio</h2>
          <p className="text-slate-600 leading-relaxed">
            Este sitio web es operado por <strong>{s.nombre}</strong>, institución de
            carácter religioso sin fines de lucro, con domicilio en{" "}
            <strong>{s.direccion}</strong>, Chile.{" "}
            <span className="text-slate-500 text-sm">({IGLESIA.personaJuridica})</span>
          </p>
          <p className="mt-2 text-slate-600 leading-relaxed">
            Contacto:{" "}
            <a href={`mailto:${s.correo}`} className="text-blue-700">
              {s.correo}
            </a>
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">2. Datos que recopilamos</h2>
          <p className="text-slate-600 leading-relaxed">
            Este sitio utiliza un sistema de analítica propio y de primera parte. Cuando
            visitas una página, registramos de forma <strong>anónima</strong>:
          </p>
          <ul className="mt-3 space-y-1 text-slate-600">
            <li>La ruta de la página visitada (ej. <code>/eventos</code>)</li>
            <li>Tipo de dispositivo: móvil o computador de escritorio</li>
            <li>País y ciudad aproximada (derivados de tu proveedor de internet, sin GPS)</li>
            <li>Un identificador de sesión aleatorio y temporal que se elimina al cerrar el navegador</li>
          </ul>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Este identificador de sesión es un código generado al azar; <strong>no contiene
            ni puede vincularse a ningún dato personal</strong> tuyo.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">3. Lo que NO recopilamos</h2>
          <ul className="space-y-1 text-slate-600">
            <li>No guardamos tu dirección IP</li>
            <li>No usamos cookies de seguimiento</li>
            <li>No usamos Google Analytics ni plataformas de terceros para rastreo</li>
            <li>No recopilamos nombre, correo electrónico ni ningún dato de identificación personal, salvo que tú nos lo entregues voluntariamente (ej. formulario de contacto)</li>
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">4. Finalidad del registro</h2>
          <p className="text-slate-600 leading-relaxed">
            Los datos técnicos anónimos se usan exclusivamente para conocer qué secciones
            del sitio son más visitadas, con el único objetivo de mejorar el contenido y la
            experiencia de navegación para la comunidad. No se comercializan, ni se
            comparten con terceros.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">5. Formularios y contacto voluntario</h2>
          <p className="text-slate-600 leading-relaxed">
            Si utilizas el formulario de oración, petición u otro formulario de contacto,
            los datos que ingreses (nombre, mensaje) se guardan en nuestra base de datos
            segura y son usados únicamente para responder tu consulta o dar seguimiento
            pastoral. No se comparten con terceros ni se usan para publicidad.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">6. Cookies</h2>
          <p className="text-slate-600 leading-relaxed">
            Este sitio <strong>no utiliza cookies</strong> de rastreo ni publicidad. El
            identificador de sesión anónimo se almacena en la memoria temporal del
            navegador (<code>sessionStorage</code>) y se elimina automáticamente al cerrar
            la pestaña; no es una cookie.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">7. Base legal (Ley 21.719)</h2>
          <p className="text-slate-600 leading-relaxed">
            Este sitio opera en conformidad con la Ley N° 21.719 de Protección de Datos
            Personales de Chile. El registro de datos técnicos anónimos se realiza al
            amparo del interés legítimo de mejorar el servicio, sin que se traten datos
            personales que requieran consentimiento expreso. Los datos entregados
            voluntariamente en formularios se tratan con tu consentimiento y con el único
            propósito declarado en cada formulario.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">8. Tus derechos</h2>
          <p className="text-slate-600 leading-relaxed">
            Tienes derecho a solicitar acceso, rectificación o eliminación de cualquier
            dato personal que hayas entregado voluntariamente. Para ejercer estos derechos,
            escríbenos a{" "}
            <a href={`mailto:${s.correo}`} className="text-blue-700">
              {s.correo}
            </a>
            .
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">9. Cambios a esta política</h2>
          <p className="text-slate-600 leading-relaxed">
            Podemos actualizar esta política ocasionalmente. La fecha de última
            actualización siempre aparecerá al inicio de esta página. Te recomendamos
            revisarla periódicamente.
          </p>
        </section>
      </div>

      {/* Volver */}
      <div className="mt-12 border-t border-slate-200 pt-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 transition-colors hover:text-blue-900"
        >
          <span aria-hidden>←</span> Volver al inicio
        </Link>
      </div>
    </main>
  );
}

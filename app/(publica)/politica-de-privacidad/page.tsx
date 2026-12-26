import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Política de Privacidad — Centro Cristiano Mieles",
  description:
    "Cómo el sitio web de Centro Cristiano Mieles trata los datos de navegación y los que envías en sus formularios.",
  robots: { index: true, follow: true },
};

// Se cambia a mano cada vez que cambia el contenido de la política (no la
// fecha del día, que haría parecer que cambió en cada visita).
const ULTIMA_ACTUALIZACION = "26 de diciembre de 2026";

export default async function PoliticaPrivacidadPage() {
  const s = await getSettings();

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
          Última actualización: {ULTIMA_ACTUALIZACION}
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
            visitas una página, registramos lo siguiente, <strong>sin identificarte</strong>:
          </p>
          <ul className="mt-3 space-y-1 text-slate-600">
            <li>La ruta de la página visitada (ej. <code>/eventos</code>)</li>
            <li>Tipo de dispositivo: móvil o computador de escritorio</li>
            <li>País y ciudad aproximados, que calcula Cloudflare (o Vercel) a partir de tu dirección IP (sin GPS; la IP no la guardamos)</li>
            <li>El sitio desde el que llegaste, sólo su dominio (por ejemplo, google.com o facebook.com; nunca la dirección completa de la página), y los parámetros de campaña del enlace (UTM)</li>
            <li>Cuánto tiempo permaneces en cada página y algunas acciones: abrir «Cómo llegar», ver un evento o agregarlo a tu calendario, abrir su galería de fotos, reproducir un testimonio, compartir una página o tocar nuestras redes sociales o nuestro correo</li>
            <li>Un identificador de sesión aleatorio y temporal, que se borra al cerrar la pestaña</li>
          </ul>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Este identificador es un código aleatorio que <strong>no contiene datos
            tuyos</strong>; no lo usamos para identificarte ni lo cruzamos con los datos
            que envías en formularios. Estos registros se conservan 12 meses y luego se
            eliminan automáticamente.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">3. Lo que NO recopilamos</h2>
          <ul className="space-y-1 text-slate-600">
            <li>No guardamos tu dirección IP</li>
            <li>No usamos cookies de seguimiento</li>
            <li>
              No usamos Google Analytics ni plataformas publicitarias de rastreo. Para medir
              visitas en forma agregada y el rendimiento técnico del sitio usamos Vercel Web
              Analytics y Speed Insights, del servicio que aloja el sitio, que no usan cookies
            </li>
            <li>No recopilamos nombre, correo electrónico ni ningún dato de identificación personal, salvo que tú nos lo entregues voluntariamente (ej. formulario de contacto)</li>
          </ul>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">4. Finalidad del registro</h2>
          <p className="text-slate-600 leading-relaxed">
            Los datos técnicos de navegación se usan exclusivamente para conocer qué
            secciones del sitio son más visitadas, con el único objetivo de mejorar el
            contenido y la experiencia de navegación para la comunidad. No se comercializan
            ni se comparten con terceros, salvo los proveedores que operan el sitio por
            encargo nuestro (sección 6, donde también indicamos los servicios externos
            que cargan algunas páginas).
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">5. Formularios y contacto voluntario</h2>
          <p className="text-slate-600 leading-relaxed">
            Si utilizas el formulario de oración, petición, &quot;Quiero visitar&quot; u otro
            formulario de contacto, los datos que ingreses (por ejemplo, nombre, teléfono o
            mensaje) se guardan en nuestra base de datos
            segura y son usados únicamente para responder tu consulta o dar seguimiento
            pastoral. No se venden ni se usan para publicidad, y sólo los reciben los
            proveedores de la sección 6, que los procesan por encargo nuestro, y WhatsApp
            si te escribimos por ese medio (ver «Peticiones de oración» más abajo).
          </p>
          <p className="mt-3 text-slate-600 leading-relaxed">
            <strong>Peticiones de oración.</strong> Tu petición sólo la lee el equipo
            pastoral. Si marcas la casilla «Me gustaría que me contacten…», también
            guardamos el WhatsApp o celular y/o el correo que nos dejes (al menos uno),
            sólo para contactarte y acompañarte en esa petición (si nos dejas tu número,
            podemos escribirte por WhatsApp, servicio de Meta que trata ese contacto según
            sus propios términos); si no la marcas, no
            guardamos ningún dato de contacto. Cada petición nueva se avisa por correo
            electrónico al equipo pastoral, con su contenido y, si lo dejaste, tu
            contacto: ese correo lo envía Resend (sección 6) y su asunto no incluye datos
            personales. Cada petición, con su contacto, se borra automáticamente de
            nuestra base de datos a los 2 años de recibida; el aviso por correo queda en
            el buzón del equipo pastoral hasta que lo borre.
          </p>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Además, las peticiones de oración se cuentan en forma agregada (total y por
            motivo, sin nombres) para estadísticas internas del ministerio.
          </p>
          <p className="mt-3 text-slate-600 leading-relaxed">
            <strong>«Quiero visitar».</strong> Guardamos tu nombre, tu teléfono, el día
            que prefieres y, si lo escribes, tu mensaje, sólo para contactarte por tu
            visita. El mensaje es opcional: te pedimos no incluir datos de salud ni otros
            datos sensibles. Cada solicitud se borra automáticamente a los 12 meses.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">6. Proveedores que operan el sitio</h2>
          <p className="text-slate-600 leading-relaxed">
            Para funcionar, el sitio se apoya en proveedores que tratan datos por encargo
            nuestro:
          </p>
          <ul className="mt-3 space-y-1 text-slate-600">
            <li>
              <strong>Cloudflare</strong>: protege el sitio y lo entrega más rápido (proxy y
              red de distribución). Todo el tráfico pasa por sus servidores: recibe tu
              dirección IP y lo que envías en los formularios, y nos indica tu país y
              ciudad aproximados.
            </li>
            <li>
              <strong>Vercel</strong>: aloja el sitio y mide visitas y rendimiento en forma
              agregada (Web Analytics y Speed Insights), sin cookies.
            </li>
            <li>
              <strong>Supabase</strong>: base de datos donde se guardan los registros de
              navegación y lo que envías en los formularios.
            </li>
            <li>
              <strong>Resend</strong>: envía al equipo pastoral el aviso por correo de cada
              petición de oración nueva (con su contenido y, si lo dejaste, tu contacto).
            </li>
            <li>
              <strong>Cloudinary</strong>: guarda y entrega las imágenes del sitio (el logo y
              las fotos de eventos, noticias, testimonios y de nuestro equipo). Tu navegador
              las descarga directamente desde sus servidores, por lo que recibe tu
              dirección IP.
            </li>
          </ul>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Estas empresas operan en Estados Unidos, por lo que tus datos pueden
            transferirse a ese país. Esas transferencias se ampararán en el acuerdo de
            tratamiento de datos que ofrece cada proveedor, una vez aceptado; estamos
            completando esa aceptación.
          </p>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Algunas páginas cargan contenido de servicios que no actúan por encargo
            nuestro: los videos de testimonios y entrevistas están alojados en YouTube
            (Google), algunas fotos de la página «Visita a Hogares» vienen de Unsplash y
            la página «Nosotros» muestra un mapa de Google Maps (Google) con la ubicación
            del templo. Al abrir esas páginas, tu navegador descarga desde sus servidores
            las miniaturas o el reproductor de YouTube (en su modo de privacidad
            mejorada), esas fotos y el mapa, por lo que esos servicios reciben tu
            dirección IP y la tratan según sus propias políticas de privacidad.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">7. Cookies</h2>
          <p className="text-slate-600 leading-relaxed">
            Este sitio <strong>no utiliza cookies</strong> de rastreo ni publicidad. El
            identificador de sesión se almacena en la memoria temporal del navegador
            (<code>sessionStorage</code>) y se elimina automáticamente al cerrar la
            pestaña; no es una cookie.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">8. Base legal</h2>
          <p className="text-slate-600 leading-relaxed">
            Hoy rige la Ley N° 19.628 sobre protección de la vida privada. Su reforma por la
            Ley N° 21.719 entra en vigencia el 15 de octubre de 2027 (Ley N° 21.855); desde
            entonces aplicaremos el texto reformado.
          </p>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Los datos de navegación son seudónimos (no guardamos tu IP ni datos que te
            identifiquen) y los usamos sólo para estadísticas internas del sitio; con la
            reforma, este registro se basa en nuestro interés legítimo en mejorar el sitio
            (art. 13 letra d) del texto reformado). Los datos que entregas en formularios
            los tratamos con tu consentimiento y sólo para el propósito declarado en cada
            formulario. Los datos sensibles (por ejemplo, de salud o que revelen tus
            creencias religiosas) sólo los tratamos con la autorización que te pide cada
            formulario, junto al botón de envío:
          </p>
          <ul className="mt-3 space-y-1 text-slate-600">
            <li>
              <strong>Peticiones de oración:</strong> te pedimos autorizar que el equipo
              pastoral reciba y lea tu petición, incluidos los datos de salud o de fe que
              compartas, para orar por ti (art. 10 de la Ley N° 19.628).
            </li>
            <li>
              <strong>«Quiero visitar»:</strong> el mensaje es opcional y, como indica el
              formulario, te pedimos no incluir datos de salud ni otros datos sensibles.
              Si igual los compartes, sólo los usaremos para contactarte por tu visita.
            </li>
          </ul>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Desde el 15 de octubre de 2027, el texto reformado exige tu consentimiento
            expreso para tratar datos sensibles (art. 16) y fija reglas más estrictas para
            los datos de salud (art. 16 bis). Puedes retirar tu consentimiento cuando
            quieras, escribiéndonos (sección 9); el retiro no tiene efecto retroactivo.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">9. Tus derechos</h2>
          <p className="text-slate-600 leading-relaxed">
            Tienes derecho a solicitar acceso, rectificación o eliminación de tus datos
            personales (por ejemplo, los que nos enviaste en un formulario, o una foto o
            un testimonio tuyo publicado en el sitio), y a retirar tu
            consentimiento (por ejemplo, para que dejemos de contactarte). Para ejercer
            estos derechos, escríbenos a{" "}
            <a href={`mailto:${s.correo}`} className="text-blue-700">
              {s.correo}
            </a>
            .
          </p>
          <p className="mt-3 text-slate-600 leading-relaxed">
            Hoy, según la Ley N° 19.628, si no nos pronunciamos dentro de 2 días hábiles o
            rechazamos tu solicitud, puedes recurrir al juez de letras en lo civil (art. 16).
            Desde el 15 de octubre de 2027, cuando entra en vigencia la reforma, podrás
            reclamar ante la Agencia de Protección de Datos Personales si no respondemos a
            tiempo o rechazamos tu solicitud, y se suman otros derechos, como la
            portabilidad de tus datos.
          </p>
        </section>

        <section className="mb-10">
          <h2 className="mb-3 text-xl text-slate-900">10. Cambios a esta política</h2>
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

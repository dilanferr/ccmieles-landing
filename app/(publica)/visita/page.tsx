import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/src/utils/settings";
import { IGLESIA, HORARIOS } from "@/app/data/iglesia";
import VisitaForm from "./VisitaForm";

export const metadata: Metadata = {
  title: "Quiero visitar — Centro Cristiano Mieles",
  description:
    "¿Quieres visitar el Centro Cristiano Mieles? Déjanos tu nombre y teléfono y el equipo pastoral se pondrá en contacto contigo para darte la bienvenida.",
  alternates: { canonical: "/visita" },
};

export default async function VisitaPage() {
  const s = await getSettings();

  const dominicales = HORARIOS.filter(
    (h) => h.dia === "Domingo" || h.dia === "Miércoles" || h.dia === "Viernes"
  );

  return (
    <>
      {/* ── Hero ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-950 via-blue-900 to-blue-700 py-24 sm:py-32">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(56,189,248,0.15),_transparent_60%)]" />
        <div className="relative mx-auto max-w-3xl px-6 text-center lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-400/10 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-sky-300">
            Puertas abiertas para ti
          </span>
          <h1 className="mt-5 text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Hay un lugar para ti
          </h1>
          <p className="mt-5 text-lg leading-relaxed text-blue-100">
            Te esperamos con los brazos abiertos. Déjanos tus datos y el equipo
            pastoral se pondrá en contacto contigo para darte la bienvenida
            antes de tu primera visita.
          </p>
        </div>
      </section>

      {/* ── Contenido ── */}
      <section className="bg-slate-50 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16 items-start">

            {/* Columna izquierda — info */}
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                ¿Qué puedes esperar?
              </h2>
              <p className="mt-3 text-slate-600 leading-relaxed">
                Al visitar el {IGLESIA.nombre} encontrarás una familia de fe que
                te recibe tal como eres. Nuestros cultos son momentos de
                adoración, oración y enseñanza de la Palabra en un ambiente
                cálido y familiar.
              </p>

              <ul className="mt-6 space-y-4">
                {[
                  { emoji: "🙏", texto: "Un ambiente de oración y adoración genuina" },
                  { emoji: "📖", texto: "Enseñanza bíblica sencilla y aplicable a tu vida" },
                  { emoji: "👨‍👩‍👧‍👦", texto: "Una comunidad que cuida y acompaña a las familias" },
                  { emoji: "🎵", texto: "Ministerio de música y coro que edifica el alma" },
                  { emoji: "✝️", texto: "El evangelio de Jesucristo predicado con amor" },
                ].map((item) => (
                  <li key={item.texto} className="flex items-start gap-3 text-sm text-slate-700">
                    <span className="text-xl shrink-0">{item.emoji}</span>
                    {item.texto}
                  </li>
                ))}
              </ul>

              {/* Horarios */}
              <div className="mt-8">
                <h3 className="text-base font-bold text-slate-900 mb-3">Nuestros cultos</h3>
                <div className="space-y-2">
                  {dominicales.map((h, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-800">{h.actividad}</p>
                        <p className="text-xs text-slate-500">{h.dia}</p>
                      </div>
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                        {h.hora}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6">
                <Link
                  href={IGLESIA.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-700"
                >
                  <span>📍</span>
                  {s.direccion}
                </Link>
              </div>
            </div>

            {/* Columna derecha — formulario */}
            <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <h2 className="text-xl font-bold text-slate-900 mb-1">
                Avísanos que vienes
              </h2>
              <p className="text-sm text-slate-500 mb-6">
                El equipo pastoral te contactará para darte la bienvenida.
              </p>
              <VisitaForm />
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA final ── */}
      <section className="bg-blue-700 py-16">
        <div className="mx-auto max-w-2xl px-6 text-center lg:px-8">
          <p className="text-xl font-bold text-white">
            ¿Tienes alguna pregunta antes de venir?
          </p>
          <p className="mt-2 text-blue-100 text-sm">
            También puedes enviarnos una petición de oración o escribirnos directamente.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/oracion-peticion"
              className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              Enviar petición de oración
            </Link>
            <Link
              href={`mailto:${IGLESIA.correo}`}
              className="rounded-full border border-white/40 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Escribirnos por correo
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

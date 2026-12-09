import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getNoticias } from "@/src/utils/publico";
import { IGLESIA } from "@/app/data/iglesia";

export const metadata: Metadata = {
  title: "Noticias — Centro Cristiano Mieles",
  description:
    "Noticias, avisos y publicaciones del Centro Cristiano Mieles. Mantente al día con todo lo que Dios está haciendo en nuestra congregación.",
  alternates: { canonical: "/noticias" },
};

export const revalidate = 300;

function formatFecha(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("es-CL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function extracto(contenido: string, max = 160) {
  const limpio = contenido.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return limpio.length > max ? limpio.slice(0, max).trimEnd() + "…" : limpio;
}

export default async function NoticiasPage() {
  const noticias = await getNoticias();

  return (
    <>
      {/* Hero */}
      <section className="bg-gradient-to-br from-blue-950 via-blue-900 to-blue-700 py-20 sm:py-28">
        <div className="mx-auto max-w-3xl px-6 text-center lg:px-8">
          <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">
            Noticias
          </h1>
          <p className="mt-4 text-lg text-blue-100">
            Lo que Dios está haciendo en nuestra congregación.
          </p>
        </div>
      </section>

      {/* Contenido */}
      <section className="bg-slate-50 py-16 sm:py-20">
        <div className="mx-auto max-w-4xl px-6 lg:px-8">
          {noticias.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-16 text-center">
              <p className="text-4xl mb-4">📰</p>
              <p className="font-semibold text-slate-700">No hay publicaciones aún</p>
              <p className="mt-1 text-sm text-slate-500">
                El pastor publicará noticias y avisos desde el panel de administración.
              </p>
            </div>
          ) : (
            <div className="space-y-8">
              {noticias.map((n, i) => (
                <article
                  key={n.id}
                  className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md ${
                    i === 0 ? "ring-2 ring-blue-100" : ""
                  }`}
                >
                  <div className={`flex flex-col ${n.imagen_url ? "sm:flex-row" : ""}`}>
                    {n.imagen_url && (
                      <div className="relative h-52 w-full shrink-0 sm:h-auto sm:w-64 lg:w-80">
                        <Image
                          src={n.imagen_url}
                          alt={n.titulo}
                          fill
                          sizes="(max-width: 640px) 100vw, 320px"
                          className="object-cover"
                        />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-6 sm:p-8">
                      {i === 0 && (
                        <span className="mb-3 inline-flex w-fit rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-blue-700">
                          Más reciente
                        </span>
                      )}
                      <h2 className="text-xl font-bold text-slate-900 leading-snug">
                        {n.titulo}
                      </h2>
                      <p className="mt-3 flex-1 text-sm leading-relaxed text-slate-600">
                        {extracto(n.contenido)}
                      </p>
                      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
                        {n.autor && <span>Por {n.autor}</span>}
                        {n.created_at && <span>{formatFecha(n.created_at)}</span>}
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="mt-12 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-700"
            >
              ← Volver al inicio
            </Link>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-blue-700 py-14">
        <div className="mx-auto max-w-2xl px-6 text-center">
          <p className="text-lg font-bold text-white">
            ¿Quieres estar al día con la iglesia?
          </p>
          <p className="mt-2 text-sm text-blue-100">
            Síguenos en redes sociales para ver las novedades de la congregación.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href={IGLESIA.redes.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
            >
              Facebook
            </a>
            <a
              href={IGLESIA.redes.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-white/40 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
            >
              Instagram
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

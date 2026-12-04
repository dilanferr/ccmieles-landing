import type { Metadata } from "next";
import PageHeader from "@/app/components/PageHeader";
import { PlayIcon } from "@/app/components/icons";
import { ENTREVISTAS } from "@/app/data/iglesia";
import EntrevistaReveal from "./EntrevistaReveal";

export const metadata: Metadata = {
  title: "Entrevistas",
  description:
    "Entrevistas a líderes y hermanos del Centro Cristiano Mieles: conversaciones de fe, visión y servicio.",
  alternates: { canonical: "/entrevistas" },
};

export default function EntrevistasPage() {
  return (
    <>
      <PageHeader
        titulo="Entrevistas"
        descripcion="Charlas cercanas con líderes y hermanos de la congregación, compartiendo su fe, su llamado y su testimonio."
      />

      <section className="bg-white py-24 sm:py-32">
        <div className="mx-auto max-w-6xl px-6 lg:px-8">
          <div className="grid gap-10 md:grid-cols-2">
            {ENTREVISTAS.map((e, i) => (
              <EntrevistaReveal key={e.id} delay={i * 150}>
                <article className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-xl shadow-blue-700/10 ring-1 ring-slate-100 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl hover:shadow-blue-700/20">
                  {/* Reproductor de video */}
                  <div className="relative aspect-video bg-blue-950">
                    <iframe
                      className="absolute inset-0 h-full w-full"
                      src={`https://www.youtube-nocookie.com/embed/${e.youtubeId}`}
                      title={e.titulo}
                      loading="lazy"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>

                  {/* Contenido */}
                  <div className="flex flex-1 flex-col p-8">
                    <div className="inline-flex w-fit items-center gap-2 rounded-full bg-blue-700 px-3 py-1.5 text-xs font-bold text-white">
                      <PlayIcon className="h-3 w-3" />
                      Entrevista
                    </div>
                    <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
                      {e.titulo}
                    </h2>
                    <p className="mt-2 text-base font-bold text-blue-700">
                      {e.entrevistado}
                      {e.cargo && (
                        <span className="font-medium text-slate-500"> · {e.cargo}</span>
                      )}
                    </p>
                    <p className="mt-4 flex-1 text-base leading-relaxed text-slate-600 [text-wrap:pretty]">
                      {e.descripcion}
                    </p>
                  </div>
                </article>
              </EntrevistaReveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

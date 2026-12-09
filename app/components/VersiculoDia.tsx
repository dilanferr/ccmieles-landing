import { getVersiculoSemana } from "@/app/data/versiculos";

export default function VersiculoDia() {
  const v = getVersiculoSemana();

  return (
    <section className="bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 py-16 sm:py-20">
      <div className="mx-auto max-w-3xl px-6 text-center lg:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-sky-400 mb-6">
          Versículo de la semana
        </p>
        <blockquote>
          <p className="text-xl font-semibold leading-relaxed text-white sm:text-2xl">
            &ldquo;{v.texto}&rdquo;
          </p>
          <footer className="mt-5 text-sm font-bold text-sky-300">{v.referencia}</footer>
        </blockquote>
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { MOTIVOS_ORACION } from "@/app/data/iglesia";
import { contactoDePeticion } from "@/app/(admin)/admin/_components/peticion-contacto";
import { CheckIcon, LockIcon, HeartIcon } from "./icons";

type Estado = "idle" | "enviando" | "ok" | "error";

/** Qué corregir del contacto opcional (`grupo`: marcó la casilla sin dejar ninguno). */
type ErroresContacto = { telefono?: string; correo?: string; grupo?: string };

const inputBase =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-blue-400 focus:bg-white focus:ring-4 focus:ring-blue-100";

// Borde y anillo rojos mientras el campo tenga aria-invalid (campos de contacto).
const inputInvalido =
  "aria-invalid:border-red-300 aria-invalid:focus:border-red-400 aria-invalid:focus:ring-red-100";

const ERROR_ENVIO = "No pudimos enviar tu petición. Inténtalo nuevamente.";

// Ejemplos de los placeholders. Además sirven de "otro campo válido" para
// preguntarle a contactoDePeticion por un solo campo a la vez.
const TELEFONO_EJEMPLO = "+56 9 1234 5678";
const CORREO_EJEMPLO = "tu@correo.cl";

// Cómo escribir el número: va en el error del campo y en el rechazo del
// servidor (un número extranjero sin "+" se leería como chileno).
const AYUDA_TELEFONO = `Ej.: ${TELEFONO_EJEMPLO}. Si tu número no es de Chile, escribe el + y el código de país.`;

const MSG_CONTACTO = {
  falta:
    "Escribe tu WhatsApp o tu correo para que podamos contactarte, o desmarca la casilla.",
  telefono: `Revisa el número. ${AYUDA_TELEFONO}`,
  correo: "Revisa el correo: parece incompleto.",
  rechazado: `Revisa tu WhatsApp o tu correo: no parecen válidos. ${AYUDA_TELEFONO}`,
};

// Marcas invisibles de formato (Unicode Cf) que se cuelan al copiar y pegar.
// El servidor las ignora, pero la validación nativa de type="email" no.
const INVISIBLES_RE = /\p{Cf}/gu;

// Ids del bloque de contacto, con prefijo (el formulario de /visita también
// usa "telefono").
const ID = {
  casilla: "peticion-contactar",
  grupo: "peticion-contacto",
  ayuda: "peticion-contacto-ayuda",
  telefono: "peticion-telefono",
  correo: "peticion-correo",
  errTelefono: "peticion-telefono-error",
  errCorreo: "peticion-correo-error",
  errGrupo: "peticion-contacto-error",
  consentimiento: "peticion-consentimiento",
};

/**
 * La misma regla que aplica el servidor (contactoDePeticion en /api/peticion),
 * pero indicando qué campo corregir. null = el contacto se puede enviar.
 * Cada campo se evalúa con el otro fijado en un ejemplo válido: así sólo puede
 * fallar por sí mismo, y el formulario no replica las reglas por su cuenta.
 */
function erroresDeContacto(
  contactar: boolean,
  telefono: string,
  correo: string,
): ErroresContacto | null {
  if (contactoDePeticion({ contactar, telefono, correo }).ok) return null;
  const errores: ErroresContacto = {};
  if (!contactoDePeticion({ contactar, telefono, correo: CORREO_EJEMPLO }).ok) {
    errores.telefono = MSG_CONTACTO.telefono;
  }
  if (!contactoDePeticion({ contactar, telefono: TELEFONO_EJEMPLO, correo }).ok) {
    errores.correo = MSG_CONTACTO.correo;
  }
  // Lo escrito está bien (o no hay nada): falta dejar al menos uno.
  if (!errores.telefono && !errores.correo) errores.grupo = MSG_CONTACTO.falta;
  return errores;
}

/** Mensaje para la persona según la respuesta de /api/peticion. */
function mensajeDeError(status: number, codigo: unknown): string {
  if (status === 429) {
    return "Demasiados envíos. Espera un momento e inténtalo de nuevo.";
  }
  if (status === 400 && codigo === "contacto-invalido") {
    return MSG_CONTACTO.rechazado;
  }
  return ERROR_ENVIO;
}

/**
 * Ms que lleva abierto el formulario (el `dt` del chequeo anti-bot).
 * performance.now() cuenta desde que se empezó a cargar la página y es
 * monótono: incluye lo escrito antes de que cargara el JavaScript, y un ajuste
 * del reloj hacia atrás no puede dar un dt chico o negativo. Se toma el mayor
 * entre eso y la medición de siempre (Date.now() desde el montaje).
 */
function tiempoAbierto(montadoEn: number): number {
  return Math.max(Date.now() - montadoEn, Math.round(performance.now()));
}

/** Valor de aria-describedby con los ids presentes, en orden. */
function describir(...ids: (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

export default function PrayerForm() {
  const [estado, setEstado] = useState<Estado>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  // Contacto opcional (sólo con consentimiento expreso; Ley 19.628 hoy, Ley 21.719 desde el 15-10-2027). Si la
  // persona desmarca la casilla, lo escrito se conserva en pantalla pero no se
  // envía.
  const [contactar, setContactar] = useState(false);
  const [telefono, setTelefono] = useState("");
  const [correo, setCorreo] = useState("");
  const [errores, setErrores] = useState<ErroresContacto>({});
  const telefonoRef = useRef<HTMLInputElement>(null);
  const correoRef = useRef<HTMLInputElement>(null);
  // Marca de tiempo de montaje (en el cliente) para el chequeo anti-bot. No se
  // reinicia con "Enviar otra petición": la segunda ya lleva más de 3 s.
  const montadoEn = useRef(0);
  useEffect(() => {
    montadoEn.current = Date.now();
  }, []);

  /** Muestra los errores del contacto y enfoca el primer campo a corregir. */
  function mostrarErrores(nuevos: ErroresContacto) {
    // Se pintan antes de mover el foco, para que el lector de pantalla lea el
    // mensaje del campo (aria-describedby) al llegar a él.
    flushSync(() => setErrores(nuevos));
    const primero = nuevos.telefono || nuevos.grupo ? telefonoRef : correoRef;
    primero.current?.focus();
  }

  // type="email" trae la validación del navegador, que frenaría el envío con su
  // propio globo; la cambiamos por el mismo mensaje en línea.
  function alInvalidarCorreo(e: React.InvalidEvent<HTMLInputElement>) {
    e.preventDefault();
    mostrarErrores({
      ...erroresDeContacto(contactar, telefono, correo),
      correo: MSG_CONTACTO.correo,
    });
  }

  async function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();

    const erroresContacto = erroresDeContacto(contactar, telefono, correo);
    if (erroresContacto) {
      setEstado("idle");
      setErrorMsg("");
      mostrarErrores(erroresContacto);
      return;
    }

    setEstado("enviando");
    setErrorMsg("");
    setErrores({});

    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload = {
      nombre: String(fd.get("nombre") ?? "").trim(),
      apellido: String(fd.get("apellido") ?? "").trim(),
      motivo: String(fd.get("motivo") ?? ""),
      descripcion: String(fd.get("descripcion") ?? "").trim(),
      website: String(fd.get("website") ?? ""), // honeypot (debe ir vacío)
      // Anti-bot: cuánto estuvo abierto el formulario, medido en este
      // navegador (el servidor no compara relojes distintos). `t` se sigue
      // enviando por compatibilidad.
      t: montadoEn.current,
      dt: tiempoAbierto(montadoEn.current),
      // El contacto sólo viaja si la persona marcó la casilla.
      contactar,
      telefono: contactar ? telefono.trim() : "",
      correo: contactar ? correo.trim() : "",
    };

    try {
      const res = await fetch("/api/peticion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        setEstado("error");
        setErrorMsg(mensajeDeError(res.status, json?.error));
        return;
      }
      setEstado("ok");
      form.reset();
      setContactar(false);
      setTelefono("");
      setCorreo("");
    } catch {
      // Sin conexión: mensaje genérico, nunca el técnico del navegador.
      setEstado("error");
      setErrorMsg(ERROR_ENVIO);
    }
  }

  if (estado === "ok") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-3xl border border-emerald-100 bg-emerald-50/60 p-10 text-center"
      >
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
          <CheckIcon className="h-8 w-8" />
        </div>
        <h3 className="mt-6 text-2xl font-bold text-slate-900">
          Tu petición fue recibida
        </h3>
        <p className="mx-auto mt-3 max-w-md text-slate-600">
          Estamos contigo en oración. Tu mensaje es confidencial y solo será
          leído por el equipo pastoral.
        </p>
        <button
          type="button"
          onClick={() => setEstado("idle")}
          className="mt-6 rounded-full bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
        >
          Enviar otra petición
        </button>
      </div>
    );
  }

  const telefonoInvalido = Boolean(errores.telefono || errores.grupo);
  const correoInvalido = Boolean(errores.correo || errores.grupo);

  return (
    // method="post": si alguien envía antes de que cargue el JavaScript, la
    // petición no queda escrita en la URL (historial, registros del servidor).
    <form
      method="post"
      onSubmit={handleSubmit}
      className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-sky-500/5 sm:p-8"
    >
      <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-blue-50 px-4 py-1.5 text-sm font-semibold text-blue-700">
        <HeartIcon className="h-4 w-4" />
        Petición de oración
      </div>

      {/* Banner de confidencialidad */}
      <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/60 px-4 py-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-700 text-white">
          <LockIcon className="h-5 w-5" />
        </span>
        <p className="text-sm leading-relaxed text-slate-600">
          <span className="font-semibold text-slate-800">
            La descripción es confidencial
          </span>{" "}
          y solo la puede visualizar el Encargado y el Cuerpo Ministerial. Si
          nos dejas tu contacto, alguien del equipo pastoral podrá escribirte.
        </p>
      </div>

      {/* Honeypot anti-bot: oculto para humanos; si se llena, es un bot. */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">No completar este campo</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="nombre" className="text-sm font-medium text-slate-700">
            Nombre
          </label>
          <input
            id="nombre"
            name="nombre"
            required
            maxLength={80}
            autoComplete="given-name"
            placeholder="Tu nombre"
            className={inputBase}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="apellido" className="text-sm font-medium text-slate-700">
            Apellido
          </label>
          <input
            id="apellido"
            name="apellido"
            required
            maxLength={80}
            autoComplete="family-name"
            placeholder="Tu apellido"
            className={inputBase}
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="motivo" className="text-sm font-medium text-slate-700">
            Motivo
          </label>
          <select
            id="motivo"
            name="motivo"
            required
            defaultValue=""
            className={`${inputBase} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 fill=%22none%22 viewBox=%220 0 24 24%22 stroke=%22%2394a3b8%22 stroke-width=%222%22><path stroke-linecap=%22round%22 stroke-linejoin=%22round%22 d=%22M19 9l-7 7-7-7%22/></svg>')] bg-[length:1.25rem] bg-[right_0.85rem_center] bg-no-repeat pr-10`}
          >
            <option value="" disabled>
              Selecciona un motivo…
            </option>
            {MOTIVOS_ORACION.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor="descripcion"
            className="text-sm font-medium text-slate-700"
          >
            Descripción
          </label>
          <textarea
            id="descripcion"
            name="descripcion"
            required
            rows={5}
            maxLength={2000}
            placeholder="Cuéntanos por qué oramos contigo…"
            className={`${inputBase} resize-none`}
          />
        </div>

        {/* Contacto opcional: sólo si la persona lo pide (consentimiento expreso). */}
        <div className="sm:col-span-2">
          <label
            htmlFor={ID.casilla}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 transition-all has-checked:border-blue-200 has-checked:bg-blue-50/60 has-focus-visible:ring-4 has-focus-visible:ring-blue-100"
          >
            <input
              id={ID.casilla}
              name="contactar"
              type="checkbox"
              checked={contactar}
              onChange={(e) => {
                setContactar(e.target.checked);
                setErrores({});
              }}
              aria-controls={ID.grupo}
              aria-expanded={contactar}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            />
            <span className="text-sm font-medium leading-relaxed text-slate-700">
              Me gustaría que me contacten para orar conmigo o acompañarme
            </span>
          </label>

          {/* Sin la casilla queda oculto y deshabilitado: no se valida ni se envía. */}
          <fieldset
            id={ID.grupo}
            hidden={!contactar}
            disabled={!contactar}
            className="mt-4 min-w-0"
          >
            <legend className="sr-only">Tus datos de contacto</legend>
            <p id={ID.ayuda} className="text-sm leading-relaxed text-slate-600">
              Déjanos al menos uno. Sólo lo verá el equipo pastoral y lo usaremos
              únicamente para acompañarte en esta petición.
            </p>

            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor={ID.telefono}
                  className="text-sm font-medium text-slate-700"
                >
                  WhatsApp o celular
                </label>
                <input
                  ref={telefonoRef}
                  id={ID.telefono}
                  name="telefono"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={30}
                  placeholder={TELEFONO_EJEMPLO}
                  value={telefono}
                  onChange={(e) => {
                    setTelefono(e.target.value);
                    setErrores((prev) => ({ correo: prev.correo }));
                  }}
                  aria-invalid={telefonoInvalido || undefined}
                  aria-describedby={describir(
                    errores.telefono && ID.errTelefono,
                    errores.grupo && ID.errGrupo,
                    ID.ayuda,
                  )}
                  className={`${inputBase} ${inputInvalido}`}
                />
                {errores.telefono && (
                  <p id={ID.errTelefono} className="text-sm text-red-700">
                    {errores.telefono}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={ID.correo}
                  className="text-sm font-medium text-slate-700"
                >
                  Correo electrónico
                </label>
                <input
                  ref={correoRef}
                  id={ID.correo}
                  name="correo"
                  type="email"
                  autoComplete="email"
                  maxLength={120}
                  placeholder={CORREO_EJEMPLO}
                  value={correo}
                  onChange={(e) => {
                    setCorreo(e.target.value.replace(INVISIBLES_RE, ""));
                    setErrores((prev) => ({ telefono: prev.telefono }));
                  }}
                  onInvalid={alInvalidarCorreo}
                  aria-invalid={correoInvalido || undefined}
                  aria-describedby={describir(
                    errores.correo && ID.errCorreo,
                    errores.grupo && ID.errGrupo,
                    ID.ayuda,
                  )}
                  className={`${inputBase} ${inputInvalido}`}
                />
                {errores.correo && (
                  <p id={ID.errCorreo} className="text-sm text-red-700">
                    {errores.correo}
                  </p>
                )}
              </div>
            </div>

            {errores.grupo && (
              <p id={ID.errGrupo} className="mt-3 text-sm text-red-700">
                {errores.grupo}
              </p>
            )}
          </fieldset>
        </div>
      </div>

      {estado === "error" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {errorMsg}
        </p>
      )}

      {/* Consentimiento expreso para datos sensibles (salud, fe). La política
          se abre en otra pestaña: aquí, justo antes de enviar, navegar en la
          misma borraría la petición ya escrita. */}
      <p
        id={ID.consentimiento}
        className="mt-6 text-xs leading-relaxed text-slate-500"
      >
        Al enviar, autorizas al equipo pastoral de Centro Cristiano Mieles a
        recibir y leer tu petición (incluidos datos de salud o de fe que
        compartas) para orar por ti. Más detalles en nuestra{" "}
        <Link
          href="/politica-de-privacidad"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 transition-colors hover:text-blue-700"
        >
          Política de privacidad
          <span className="sr-only"> (se abre en una pestaña nueva)</span>
        </Link>
        .
      </p>

      <button
        type="submit"
        disabled={estado === "enviando"}
        aria-describedby={ID.consentimiento}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-blue-700 px-6 py-4 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition-all hover:-translate-y-0.5 hover:bg-blue-800 hover:shadow-blue-600/40 disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
      >
        {estado === "enviando" ? "Enviando…" : "Enviar mi petición"}
      </button>
    </form>
  );
}

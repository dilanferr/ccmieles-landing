import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { IGLESIA } from "@/app/data/iglesia";
import {
  SIN_CONTACTO,
  mensajeWhatsAppPeticion,
  normalizarCorreo,
} from "@/app/(admin)/admin/_components/peticion-contacto";
import { construirAviso, destinatariosAviso, type DatosAviso } from "@/app/api/peticion/aviso";

/*
 * Aviso por correo de cada petición nueva al equipo pastoral (vía Resend).
 * Lleva datos personales y quizás sensibles (Ley 19.628 rige hoy; su reforma
 * (Ley 21.719) rige desde el 15-10-2027 (Ley 21.855)): el asunto no revela
 * nada, el HTML escapa todo lo que escribe
 * la persona y los logs nunca traen el contenido. Ninguna prueba llega a la
 * red: fetch siempre es falso.
 */

const RECIBIDA = new Date("2026-12-13T15:30:00Z"); // 12:30 en Santiago (verano, UTC-3)

function datos(cambios: Partial<DatosAviso> = {}): DatosAviso {
  return {
    nombre: "Marisol",
    apellido: "Quintanilla",
    motivo: "Sanidad",
    descripcion: "A mi hermana le diagnosticaron cáncer; oren por su tratamiento.",
    contacto: { acepta: true, telefono: "56998765432", correo: "marisol.q@ejemplo.cl" },
    recibida: RECIBIDA,
    ...cambios,
  };
}

const ENTIDADES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
};
const desescapar = (s: string) => s.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTIDADES[e]);

/** href (ya sin el escape HTML) del botón con ese texto, o null si no está. */
function hrefDe(html: string, texto: string): string | null {
  const m = new RegExp(`<a href="([^"]*)"[^>]*>${texto}</a>`).exec(html);
  return m ? desescapar(m[1]) : null;
}

/** URL del botón; falla la prueba si el botón no está. */
function urlDe(html: string, texto: string): URL {
  const href = hrefDe(html, texto);
  expect(href, `falta el botón «${texto}»`).not.toBeNull();
  return new URL(String(href));
}

const lineaDe = (text: string, inicio: string) =>
  text.split("\n").find((l) => l.startsWith(inicio)) ?? "";

/** Etiquetas que usa la plantilla: cualquier otra vendría de lo escrito por la persona. */
const ETIQUETAS_PLANTILLA = new Set(["html", "body", "div", "h1", "table", "tr", "td", "p", "strong", "a"]);

describe("destinatariosAviso", () => {
  it("separa por comas, punto y coma, espacios y saltos de línea", () => {
    expect(
      destinatariosAviso(
        "pastor@ccmieles.cl, intercesion@ccmieles.cl;secretaria@ccmieles.cl  oracion@ccmieles.cl\nlider@ccmieles.cl",
      ),
    ).toEqual([
      "pastor@ccmieles.cl",
      "intercesion@ccmieles.cl",
      "secretaria@ccmieles.cl",
      "oracion@ccmieles.cl",
      "lider@ccmieles.cl",
    ]);
  });

  it("descarta los inválidos", () => {
    expect(destinatariosAviso("no-es-correo, ana@, @ccmieles.cl, pastor@ccmieles.cl , ,;")).toEqual([
      "pastor@ccmieles.cl",
    ]);
  });

  it("no repite (sin distinguir mayúsculas)", () => {
    expect(
      destinatariosAviso("Pastor@CCMieles.cl, pastor@ccmieles.cl ; PASTOR@ccmieles.cl, otra@ccmieles.cl"),
    ).toEqual(["pastor@ccmieles.cl", "otra@ccmieles.cl"]);
  });

  it("máximo 10, contando después de quitar repetidos", () => {
    const doce = Array.from({ length: 12 }, (_, i) => `equipo${i}@ccmieles.cl`);
    expect(destinatariosAviso(doce.join(","))).toEqual(doce.slice(0, 10));
    const conRepetidos = ["equipo0@ccmieles.cl", ...doce].join(";");
    expect(destinatariosAviso(conRepetidos)).toEqual(doce.slice(0, 10));
  });

  it('acepta el formato "Nombre <correo>" (el mismo del remitente)', () => {
    expect(
      destinatariosAviso('Pastor Luis <luis@ccmieles.cl>, "Acosta, Paola" <paola@ccmieles.cl>'),
    ).toEqual(["luis@ccmieles.cl", "paola@ccmieles.cl"]);
  });

  it("sin variable o vacía → ninguno", () => {
    expect(destinatariosAviso(undefined)).toEqual([]);
    expect(destinatariosAviso("")).toEqual([]);
    expect(destinatariosAviso(" , ; ")).toEqual([]);
  });
});

describe("construirAviso · privacidad", () => {
  it("el asunto es fijo: nunca lleva el nombre ni la petición", () => {
    const casos = [
      datos(),
      datos({
        nombre: "Pedro",
        apellido: "Soto",
        motivo: "Liberación",
        descripcion: "Mi familia",
        contacto: SIN_CONTACTO,
      }),
    ];
    for (const d of casos) {
      const { subject } = construirAviso(d);
      expect(subject).toBe("🙏 Nueva petición de oración");
      for (const dato of [d.nombre, d.apellido, d.motivo, d.descripcion]) {
        expect(subject).not.toContain(dato);
      }
    }
  });

  it("enlaza al panel y cierra con el aviso de confidencialidad", () => {
    const { html, text } = construirAviso(datos());
    expect(hrefDe(html, "Abrir el panel de peticiones")).toBe(`${IGLESIA.url}/admin`);
    expect(text).toContain(`Panel: ${IGLESIA.url}/admin`);
    for (const s of [html, text]) {
      expect(s).toContain("Confidencial");
      // Sólo la ley vigente: su reforma (Ley 21.719) rige desde el 15-10-2027.
      expect(s).toContain("(Ley N° 19.628)");
      expect(s).not.toContain("21.719");
      expect(s).toContain("No lo reenvíes fuera del equipo pastoral.");
    }
  });
});

describe("construirAviso · escape de HTML", () => {
  const MALICIOSO = datos({
    nombre: '<script>alert("x")</script>',
    apellido: `O'Higgins & "Cía"`,
    motivo: "Sanidad <b>",
    descripcion: `Oren por mí <img src=x onerror=alert(1)> "urgente" & 'pronto'`,
    contacto: { acepta: true, telefono: "56912345678", correo: "o'higgins&cia@ejemplo.cl" },
  });

  it("el correo de la prueba es uno que el formulario acepta", () => {
    expect(normalizarCorreo(MALICIOSO.contacto.correo)).toBe(MALICIOSO.contacto.correo);
  });

  it("escapa nombre, apellido, motivo, petición y correo en el HTML", () => {
    const { html } = construirAviso(MALICIOSO);
    expect(html).toContain(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; O&#39;Higgins &amp; &quot;Cía&quot;",
    );
    expect(html).toContain("Sanidad &lt;b&gt;");
    expect(html).toContain(
      "Oren por mí &lt;img src=x onerror=alert(1)&gt; &quot;urgente&quot; &amp; &#39;pronto&#39;",
    );
    expect(html).toContain("Correo: <strong>o&#39;higgins&amp;cia@ejemplo.cl</strong>");
    expect(html).not.toMatch(/<script|<img|<b>/i);
    expect(html).not.toContain("O'Higgins");
    expect(html).not.toContain('"Cía"');
    // Sólo quedan las etiquetas de la plantilla.
    const etiquetas = [...html.matchAll(/<\/?([a-z][a-z0-9]*)/gi)].map((m) => m[1].toLowerCase());
    expect(etiquetas.filter((e) => !ETIQUETAS_PLANTILLA.has(e))).toEqual([]);
  });

  it("el texto plano conserva lo escrito tal cual", () => {
    const { text } = construirAviso(MALICIOSO);
    expect(lineaDe(text, "Nombre:")).toBe(`Nombre: <script>alert("x")</script> O'Higgins & "Cía"`);
    expect(lineaDe(text, "Motivo:")).toBe("Motivo: Sanidad <b>");
    expect(text).toContain(MALICIOSO.descripcion);
    expect(text).toContain("  Correo: o'higgins&cia@ejemplo.cl");
    expect(text).not.toMatch(/&(?:lt|gt|amp|quot|#39);/);
  });

  it("el nombre no puede romper el enlace de WhatsApp", () => {
    const wa = urlDe(construirAviso(MALICIOSO).html, "Escribir por WhatsApp");
    expect(`${wa.origin}${wa.pathname}`).toBe("https://wa.me/56912345678");
    expect([...wa.searchParams.keys()]).toEqual(["text"]);
    expect(wa.searchParams.get("text")).toBe(mensajeWhatsAppPeticion(MALICIOSO.nombre));
  });

  it("respeta los saltos de línea de la petición", () => {
    const descripcion = "Por mi mamá.\nY por mi trabajo.";
    const { html, text } = construirAviso(datos({ descripcion }));
    expect(html).toContain("white-space:pre-wrap\">Por mi mamá.\nY por mi trabajo.</div>");
    expect(text).toContain(`Petición:\n${descripcion}\n`);
  });
});

describe("construirAviso · nombre", () => {
  it.each([
    { nombre: "", apellido: "" },
    { nombre: "Anónimo", apellido: "Anónimo" },
    { nombre: "anonimo", apellido: "-" },
    { nombre: "N/N", apellido: "N/N" },
    { nombre: "N.N.", apellido: "x" },
    { nombre: "  ", apellido: " - " },
  ])("«$nombre» «$apellido» → Anónimo, y el saludo de WhatsApp va sin nombre", ({ nombre, apellido }) => {
    const { html, text } = construirAviso(datos({ nombre, apellido }));
    expect(lineaDe(text, "Nombre:")).toBe("Nombre: Anónimo");
    expect(html).toContain(">Anónimo</td>");
    const wa = urlDe(html, "Escribir por WhatsApp");
    expect(wa.searchParams.get("text")).toMatch(/^Hola 🙏 /u);
  });

  it("con nombre real: completo en el aviso y el primer nombre en el saludo", () => {
    const { html, text } = construirAviso(datos({ nombre: "María José", apellido: "Pérez Soto" }));
    expect(lineaDe(text, "Nombre:")).toBe("Nombre: María José Pérez Soto");
    expect(html).toContain(">María José Pérez Soto</td>");
    const wa = urlDe(html, "Escribir por WhatsApp");
    expect(wa.searchParams.get("text")).toMatch(/^Hola María 🙏 /u);
  });

  it("omite sólo la parte de relleno", () => {
    const nombre = (n: string, a: string) =>
      lineaDe(construirAviso(datos({ nombre: n, apellido: a })).text, "Nombre:");
    expect(nombre("María", "-")).toBe("Nombre: María");
    expect(nombre("Anónimo", "Pérez")).toBe("Nombre: Pérez");
  });
});

describe("construirAviso · contacto", () => {
  it("con WhatsApp y correo: los datos, el botón de WhatsApp con el saludo y el de correo", () => {
    const { html, text } = construirAviso(datos());
    const saludo = mensajeWhatsAppPeticion("Marisol");
    expect(html).toContain("Pidió que lo contacten");
    expect(html).toContain("WhatsApp / teléfono: <strong>+56 9 9876 5432</strong>");
    expect(html).toContain("Correo: <strong>marisol.q@ejemplo.cl</strong>");
    const wa = urlDe(html, "Escribir por WhatsApp");
    expect(`${wa.origin}${wa.pathname}`).toBe("https://wa.me/56998765432");
    expect(wa.searchParams.get("text")).toBe(saludo);
    expect(hrefDe(html, "Responder por correo")).toBe(
      `mailto:marisol.q@ejemplo.cl?subject=${encodeURIComponent(`Tu petición de oración · ${IGLESIA.nombre}`)}`,
    );
    expect(text).toContain("Pidió que lo contacten:");
    expect(text).toContain(
      `  WhatsApp / teléfono: +56 9 9876 5432 (https://wa.me/56998765432?text=${encodeURIComponent(saludo)})`,
    );
    expect(text).toContain("  Correo: marisol.q@ejemplo.cl");
    expect(text).not.toContain("No dejó datos de contacto.");
  });

  it("sólo correo: sin teléfono ni botón de WhatsApp", () => {
    const { html, text } = construirAviso(
      datos({ contacto: { acepta: true, telefono: null, correo: "ana@ejemplo.cl" } }),
    );
    expect(hrefDe(html, "Escribir por WhatsApp")).toBeNull();
    expect(hrefDe(html, "Responder por correo")).toMatch(/^mailto:ana@ejemplo\.cl\?subject=/);
    for (const s of [html, text]) {
      expect(s).not.toContain("wa.me");
      expect(s).not.toContain("WhatsApp / teléfono");
    }
    expect(text).toContain("  Correo: ana@ejemplo.cl");
  });

  it("sólo WhatsApp: sin correo ni botón de correo", () => {
    const { html, text } = construirAviso(
      datos({ contacto: { acepta: true, telefono: "56912345678", correo: null } }),
    );
    expect(hrefDe(html, "Responder por correo")).toBeNull();
    expect(urlDe(html, "Escribir por WhatsApp").pathname).toBe("/56912345678");
    for (const s of [html, text]) {
      expect(s).not.toContain("mailto:");
      expect(s).not.toContain("Correo:");
      expect(s).toContain("+56 9 1234 5678");
    }
  });

  it.each([
    { caso: "SIN_CONTACTO", contacto: SIN_CONTACTO },
    {
      caso: "datos sin consentimiento",
      contacto: { acepta: false, telefono: "56912345678", correo: "ana@ejemplo.cl" },
    },
  ])("sin consentimiento no muestra ningún dato de contacto ($caso)", ({ contacto }) => {
    const { html, text } = construirAviso(datos({ contacto }));
    for (const s of [html, text]) {
      expect(s).toContain("No dejó datos de contacto.");
      expect(s).not.toContain("Pidió que lo contacten");
      expect(s).not.toContain("wa.me");
      expect(s).not.toContain("mailto:");
      expect(s).not.toContain("56912345678");
      expect(s).not.toContain("1234 5678");
      expect(s).not.toContain("ana@ejemplo.cl");
    }
  });
});

describe("construirAviso · responder por correo", () => {
  it("un correo con ? y & no puede agregar destinatarios ocultos (bcc)", () => {
    const correo = "x?bcc=espia%40malo.cl&a=@b.cl";
    expect(normalizarCorreo(correo)).toBe(correo); // pasa la validación del formulario
    const { html } = construirAviso(datos({ contacto: { acepta: true, telefono: null, correo } }));
    const href = String(hrefDe(html, "Responder por correo"));
    const url = new URL(href);
    expect(url.protocol).toBe("mailto:");
    expect(decodeURIComponent(url.pathname)).toBe(correo);
    expect([...url.searchParams.keys()]).toEqual(["subject"]);
    expect(href).not.toMatch(/[?&]bcc=/i);
  });

  it("codifica el + para que el programa de correo no lo lea como espacio", () => {
    const { html } = construirAviso(
      datos({ contacto: { acepta: true, telefono: null, correo: "ana+ccm@gmail.com" } }),
    );
    const href = String(hrefDe(html, "Responder por correo"));
    expect(href.startsWith("mailto:ana%2Bccm@gmail.com?subject=")).toBe(true);
    expect(decodeURIComponent(new URL(href).pathname)).toBe("ana+ccm@gmail.com");
  });
});

describe("construirAviso · fecha en hora de Chile", () => {
  const recibida = (iso: string) =>
    lineaDe(construirAviso(datos({ recibida: new Date(iso) })).text, "Recibida:");

  it("muestra la hora de Santiago (verano, UTC-3), no la del servidor", () => {
    const linea = recibida("2026-12-13T15:30:00Z");
    expect(linea).toContain("13 de diciembre de 2026");
    expect(linea).toMatch(/\b12:30\b/);
    expect(linea).not.toContain("15:30");
    expect(construirAviso(datos()).html).toContain(linea.replace("Recibida: ", ""));
  });

  it("cerca de la medianoche usa el día de Chile", () => {
    const linea = recibida("2026-12-14T02:05:00Z"); // 23:05 del 13 en Santiago
    expect(linea).toContain("domingo, 13 de diciembre de 2026");
    expect(linea).toMatch(/\b(?:11|23):05\b/);
  });

  it("en invierno usa UTC-4", () => {
    const linea = recibida("2026-06-15T13:07:00Z"); // 9:07 en Santiago
    expect(linea).toContain("15 de junio de 2026");
    expect(linea).toMatch(/\b0?9:07\b/);
  });
});

describe("enviarAvisoPeticion", () => {
  const ENV = {
    RESEND_API_KEY: "re_prueba_123",
    AVISO_PETICIONES_PARA: "pastor@ccmieles.cl, Intercesion@CCMieles.cl; pastor@ccmieles.cl",
  };
  const D = datos();
  const SENSIBLES = [
    D.nombre,
    D.apellido,
    D.descripcion,
    "cáncer",
    "56998765432",
    "9876 5432",
    "marisol.q@ejemplo.cl",
  ];

  // Módulo nuevo en cada prueba: el tope por hora vive en la memoria del módulo.
  async function avisoNuevo() {
    vi.resetModules();
    return import("@/app/api/peticion/aviso");
  }

  const respuestaOk = () =>
    new Response(JSON.stringify({ id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

  const fetchFalso = (responder: () => Response = respuestaOk) =>
    vi.fn<typeof fetch>(async () => responder());

  let espias: Array<{ mock: { calls: unknown[][] } }> = [];

  beforeEach(() => {
    // Red de seguridad: ninguna prueba puede llegar a la API real de Resend.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("fetch real prohibido en las pruebas");
      }),
    );
    espias = [
      vi.spyOn(console, "error").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "info").mockImplementation(() => {}),
      vi.spyOn(console, "debug").mockImplementation(() => {}),
    ];
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  /** Todo lo que se escribió en la consola, como texto. */
  const logueado = () =>
    espias
      .flatMap((s) => s.mock.calls.flat())
      .map((a) => (typeof a === "string" ? a : a instanceof Error ? a.message : JSON.stringify(a)))
      .join("\n");

  function expectLogSinDatosSensibles() {
    const log = logueado();
    for (const dato of SENSIBLES) expect(log, `el log incluye «${dato}»`).not.toContain(dato);
  }

  it.each([
    { caso: "sin clave", env: { AVISO_PETICIONES_PARA: "pastor@ccmieles.cl" } },
    { caso: "clave en blanco", env: { RESEND_API_KEY: "   ", AVISO_PETICIONES_PARA: "pastor@ccmieles.cl" } },
    { caso: "sin destinatarios", env: { RESEND_API_KEY: "re_prueba_123" } },
    {
      caso: "destinatarios inválidos",
      env: { RESEND_API_KEY: "re_prueba_123", AVISO_PETICIONES_PARA: "pastor, ccmieles.cl" },
    },
  ])("$caso → 'sin-configurar' y no llama a Resend", async ({ env }) => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    expect(await enviarAvisoPeticion(D, env, f)).toBe("sin-configurar");
    expect(f).not.toHaveBeenCalled();
    expect(logueado()).toBe("");
  });

  it("por defecto lee la configuración de process.env", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("AVISO_PETICIONES_PARA", "");
    expect(await enviarAvisoPeticion(D, undefined, f)).toBe("sin-configurar");
    expect(f).not.toHaveBeenCalled();

    vi.stubEnv("RESEND_API_KEY", "re_desde_env");
    vi.stubEnv("AVISO_PETICIONES_PARA", "pastor@ccmieles.cl");
    expect(await enviarAvisoPeticion(D, undefined, f)).toBe("enviado");
    expect(new Headers(f.mock.calls[0][1]?.headers).get("authorization")).toBe("Bearer re_desde_env");
  });

  it("envía a Resend con la clave, los destinatarios y el correo armado", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("enviado");
    expect(f).toHaveBeenCalledTimes(1);

    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    const cabeceras = new Headers(init?.headers);
    expect(cabeceras.get("authorization")).toBe("Bearer re_prueba_123");
    expect(cabeceras.get("content-type")).toBe("application/json");
    expect(init?.signal).toBeInstanceOf(AbortSignal);

    const esperado = construirAviso(D);
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "Peticiones CCM <onboarding@resend.dev>",
      to: ["pastor@ccmieles.cl", "intercesion@ccmieles.cl"],
      subject: esperado.subject,
      html: esperado.html,
      text: esperado.text,
    });
    expect(logueado()).toBe("");
  });

  it.each([
    { de: undefined, esperado: "Peticiones CCM <onboarding@resend.dev>" },
    { de: "   ", esperado: "Peticiones CCM <onboarding@resend.dev>" },
    {
      de: "  Peticiones CCM <peticiones@ccmieles.cl> ",
      esperado: "Peticiones CCM <peticiones@ccmieles.cl>",
    },
  ])("remitente con AVISO_PETICIONES_DE=«$de» → $esperado", async ({ de, esperado }) => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    expect(await enviarAvisoPeticion(D, { ...ENV, AVISO_PETICIONES_DE: de }, f)).toBe("enviado");
    expect(JSON.parse(String(f.mock.calls[0][1]?.body)).from).toBe(esperado);
  });

  it("quita los espacios alrededor de la clave", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    await enviarAvisoPeticion(D, { ...ENV, RESEND_API_KEY: "  re_prueba_123\n" }, f);
    expect(new Headers(f.mock.calls[0][1]?.headers).get("authorization")).toBe("Bearer re_prueba_123");
  });

  it("si Resend rechaza el envío devuelve 'error' y loguea su motivo, no la petición", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso(
      () =>
        new Response(
          JSON.stringify({
            statusCode: 422,
            name: "validation_error",
            message:
              "Invalid `to` field. The email address needs to follow the `email@example.com` or `Name <email@example.com>` format.",
          }),
          { status: 422 },
        ),
    );
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("error");
    const errores = vi.mocked(console.error).mock.calls;
    expect(errores).toHaveLength(1);
    expect(errores[0][0]).toBe("[peticion] aviso por correo:");
    expect(errores[0][1]).toBe(422);
    expect(String(errores[0][2])).toContain("validation_error");
    expectLogSinDatosSensibles();
  });

  it("si la respuesta de error repite la clave, la clave no queda en el log", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso(
      () =>
        new Response(`{"name":"invalid_api_key","message":"API key ${ENV.RESEND_API_KEY} is invalid"}`, {
          status: 401,
        }),
    );
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("error");
    expect(logueado()).toContain("invalid_api_key");
    expect(logueado()).not.toContain(ENV.RESEND_API_KEY);
  });

  it("si no se puede leer el cuerpo del error, igual devuelve 'error'", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const roto = {
      ok: false,
      status: 503,
      text: () => Promise.reject(new Error("cuerpo ilegible")),
    } as unknown as Response;
    expect(await enviarAvisoPeticion(D, ENV, fetchFalso(() => roto))).toBe("error");
    expect(vi.mocked(console.error)).toHaveBeenCalledWith("[peticion] aviso por correo:", 503, "");
  });

  it("si la red falla devuelve 'error' y loguea sólo el mensaje del error", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = vi.fn<typeof fetch>(() => Promise.reject(new TypeError("fetch failed")));
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("error");
    expect(vi.mocked(console.error)).toHaveBeenCalledWith("[peticion] aviso por correo:", "fetch failed");
    expectLogSinDatosSensibles();
  });

  it("si se lanza algo que no es un Error, no lo loguea tal cual", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = vi.fn<typeof fetch>(() =>
      Promise.reject({ peticion: D.descripcion, correo: "marisol.q@ejemplo.cl" }),
    );
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("error");
    expect(logueado()).toContain("error desconocido");
    expectLogSinDatosSensibles();
  });

  it("una clave mal pegada (con un salto de línea) no se filtra al log", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const clave = "re_clave\nsecreta";
    // Así falla el fetch de Node (undici): copia el valor de la cabecera en el mensaje.
    const f = vi.fn<typeof fetch>(async (_url, init) => {
      const { Authorization } = init?.headers as Record<string, string>;
      throw new TypeError(`Headers.append: "${Authorization}" is an invalid header value.`);
    });
    expect(await enviarAvisoPeticion(D, { ...ENV, RESEND_API_KEY: clave }, f)).toBe("error");
    expect(logueado()).toContain("[RESEND_API_KEY]");
    expect(logueado()).not.toContain("secreta");
  });

  it("nunca rechaza: si el correo no se puede armar devuelve 'error' sin llamar a Resend", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    await expect(
      enviarAvisoPeticion(datos({ recibida: new Date("no es una fecha") }), ENV, f),
    ).resolves.toBe("error");
    expect(f).not.toHaveBeenCalled();
    expectLogSinDatosSensibles();
  });

  it("tope de 30 avisos por hora: el 31 responde 'limitado' sin llamar a Resend", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-13T15:00:00Z"));
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    for (let i = 0; i < 30; i++) expect(await enviarAvisoPeticion(D, ENV, f)).toBe("enviado");
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("limitado");
    expect(f).toHaveBeenCalledTimes(30);

    vi.setSystemTime(new Date("2026-12-13T15:59:59.999Z"));
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("limitado");
    vi.setSystemTime(new Date("2026-12-13T16:00:00Z")); // pasó una hora
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("enviado");
    expect(f).toHaveBeenCalledTimes(31);
  });

  it("los avisos sin configurar no gastan el tope", async () => {
    const { enviarAvisoPeticion } = await avisoNuevo();
    const f = fetchFalso();
    for (let i = 0; i < 40; i++) expect(await enviarAvisoPeticion(D, {}, f)).toBe("sin-configurar");
    expect(await enviarAvisoPeticion(D, ENV, f)).toBe("enviado");
  });
});

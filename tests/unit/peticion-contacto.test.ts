import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SIN_CONTACTO,
  contactoDePeticion,
  enlaceWhatsAppPeticion,
  formatearTelefono,
  mensajeWhatsAppPeticion,
  nombreParaSaludo,
  normalizarCorreo,
  type ContactoPeticion,
} from "@/app/(admin)/admin/_components/peticion-contacto";
import { MINISTERIO, normalizarTelefono } from "@/app/(admin)/admin/_components/wa";

// Caracteres invisibles que aparecen al pegar un número o un correo. Se
// construyen por código: escritos tal cual en el fuente, GitHub los marca como
// Trojan Source y un editor puede borrarlos sin avisar (y el test dejaría de
// probar lo que dice).
const NBSP = String.fromCharCode(0xa0); // espacio sin quiebre
const ZWSP = String.fromCharCode(0x200b); // espacio de ancho cero
const LRM = String.fromCharCode(0x200e); // marca izquierda a derecha
const LRE = String.fromCharCode(0x202a); // incrustación izquierda a derecha
const PDF = String.fromCharCode(0x202c); // fin de formato direccional
const LRI = String.fromCharCode(0x2066); // aislamiento izquierda a derecha
const PDI = String.fromCharCode(0x2069); // fin de aislamiento direccional

/*
 * Contacto opcional de las peticiones de oración. Dos garantías:
 *  - sólo hay contacto con consentimiento expreso: la petición puede traer
 *    datos sensibles de salud o fe (Ley 19.628 rige hoy; su reforma (Ley
 *    21.719) rige desde el 15-10-2027 (Ley 21.855));
 *  - todo lo que devuelve contactoDePeticion lo acepta la BD. Si no, el insert
 *    falla con un CHECK (23514) y la petición de la persona se pierde.
 */

// ---------- Reglas de la BD, leídas del propio script ----------
// Si alguien cambia un CHECK sin tocar la app (o al revés), esto se rompe.
const SQL = readFileSync(path.join(process.cwd(), "supabase", "peticiones-contacto.sql"), "utf8");

/**
 * Expresión del CHECK `<columna> ~ '…'`, traducida de POSIX a JS. Admite una
 * colación explícita (`correo collate "C" ~ '…'`).
 */
function regexDelCheck(columna: string): RegExp {
  const m = new RegExp(
    `\\b${columna}(?:\\s+collate\\s+[\\w."-]+)?\\s*\\)?\\s*~\\s*\\(?\\s*'([^']+)'`,
    "i",
  ).exec(SQL);
  if (!m) throw new Error(`No se encontró el CHECK de ${columna} en peticiones-contacto.sql`);
  // [:space:] de Postgres (con collate "C", sólo los espacios ASCII) cabe en
  // \s de JS: la traducción es igual o más estricta.
  return new RegExp(m[1].replaceAll("[:space:]", "\\s"));
}

/** Caracteres de control (Unicode Cc), que normalizarCorreo nunca deja pasar. */
const CONTROL_RE = /\p{Cc}/u;

const TELEFONO_BD = regexDelCheck("telefono");
const CORREO_BD = regexDelCheck("correo");
const LARGO_MAX_CORREO_BD = Number(/char_length\(correo\)\s*<=\s*(\d+)/.exec(SQL)?.[1]);

/** Lo que exigen los tres CHECK de peticiones_oracion a una fila con este contacto. */
function cumpleChecksBD(c: ContactoPeticion, entrada = ""): void {
  // peticiones_contacto_consentido: hay contacto si y sólo si lo autorizó.
  expect(c.acepta, entrada).toBe(c.telefono !== null || c.correo !== null);
  if (c.telefono !== null) expect(c.telefono, entrada).toMatch(TELEFONO_BD);
  if (c.correo !== null) {
    // char_length cuenta caracteres (code points), no unidades UTF-16.
    expect([...c.correo].length, entrada).toBeLessThanOrEqual(LARGO_MAX_CORREO_BD);
    expect(c.correo, entrada).toMatch(CORREO_BD);
    // Lo que [:space:] reconozca depende de la colación: sin caracteres de
    // control (un NUL, además, no cabe en un text) la BD siempre lo acepta.
    expect(c.correo, entrada).not.toMatch(CONTROL_RE);
  }
}

/**
 * Formulario con la casilla «Me gustaría que me contacten para orar conmigo o
 * acompañarme» marcada.
 */
const conContacto = (telefono: unknown, correo: unknown = "") =>
  contactoDePeticion({ contactar: true, telefono, correo });

const soloTelefono = (telefono: string) => ({
  ok: true,
  contacto: { acepta: true, telefono, correo: null },
});

describe("contactoDePeticion · consentimiento expreso", () => {
  it("SIN_CONTACTO no trae ningún dato", () => {
    expect(SIN_CONTACTO).toEqual({ acepta: false, telefono: null, correo: null });
  });

  it.each([
    { caso: "sin el campo", contactar: undefined },
    { caso: "false", contactar: false },
    { caso: 'el texto "true"', contactar: "true" },
    { caso: 'el "on" de un checkbox HTML', contactar: "on" },
    { caso: "1", contactar: 1 },
    { caso: '"sí"', contactar: "sí" },
    { caso: "null", contactar: null },
    { caso: "un objeto", contactar: { marcado: true } },
    { caso: "[true]", contactar: [true] },
  ])("contactar = $caso no es consentimiento: no guarda teléfono ni correo", ({ contactar }) => {
    const r = contactoDePeticion({
      contactar,
      telefono: "+56 9 1234 5678",
      correo: "ana@ejemplo.cl",
    });
    expect(r).toEqual({ ok: true, contacto: SIN_CONTACTO });
  });

  it("sin la casilla, lo escrito no se valida ni se guarda (no es un error)", () => {
    const r = contactoDePeticion({ contactar: false, telefono: "123", correo: "no-es-correo" });
    expect(r).toEqual({ ok: true, contacto: SIN_CONTACTO });
  });
});

describe("contactoDePeticion · WhatsApp / celular", () => {
  it.each([
    { caso: "+56 con espacios", entrada: "+56 9 1234 5678", esperado: "56912345678" },
    { caso: "sin código de país", entrada: "9 1234 5678", esperado: "56912345678" },
    { caso: "9 dígitos juntos", entrada: "912345678", esperado: "56912345678" },
    { caso: "+56 junto", entrada: "+56912345678", esperado: "56912345678" },
    { caso: "56 sin +", entrada: "56 9 1234 5678", esperado: "56912345678" },
    { caso: "paréntesis y guion", entrada: "+56 (9) 1234-5678", esperado: "56912345678" },
    { caso: "(+56) entre paréntesis", entrada: "(+56) 9 1234 5678", esperado: "56912345678" },
    { caso: "con guiones", entrada: "9-1234-5678", esperado: "56912345678" },
    { caso: "con 0 troncal", entrada: "09 1234 5678", esperado: "56912345678" },
    { caso: "fijo de Santiago", entrada: "+56 2 2123 4567", esperado: "56221234567" },
    { caso: "fijo regional", entrada: "(32) 212 3456", esperado: "56322123456" },
    { caso: "Argentina con +", entrada: "+54 9 11 2345 6789", esperado: "5491123456789" },
    { caso: "Venezuela con +", entrada: "+58 412 123 4567", esperado: "584121234567" },
    { caso: "Perú con +", entrada: "+51 912 345 678", esperado: "51912345678" },
    { caso: "EE. UU. con +", entrada: "+1 202 555 0143", esperado: "12025550143" },
  ])("$caso: «$entrada» → $esperado", ({ entrada, esperado }) => {
    expect(conContacto(entrada)).toEqual(soloTelefono(esperado));
    expect(esperado).toMatch(TELEFONO_BD);
    // Es justo lo que entrega wa.ts: el control extra no toca números válidos.
    expect(normalizarTelefono(entrada)).toBe(esperado);
  });

  it("lee bien un número copiado de WhatsApp (marcas invisibles alrededor)", () => {
    // Android envuelve el número en U+202A…U+202C; iOS usa U+2066…U+2069.
    expect(conContacto(`${LRE}+56 9 1234 5678${PDF}`)).toEqual(soloTelefono("56912345678"));
    expect(conContacto(`${LRI}+56 9 1234 5678${PDI}`)).toEqual(soloTelefono("56912345678"));
    // Sin quitar las marcas, el "+" no se ve y wa.ts le antepondría 56.
    expect(conContacto(`${LRE}+54 9 11 2345 6789${PDF}`)).toEqual(soloTelefono("5491123456789"));
  });

  it.each([
    { caso: "muy corto", entrada: "123" },
    { caso: "sin dígitos", entrada: "no tengo" },
    // wa.ts deja pasar los siguientes como números equivocados que la BD
    // aceptaría (5691234567, 5612345678, 565491123456789…): aquí se rechazan.
    { caso: "chileno con un dígito de menos", entrada: "+56 9 1234 567" },
    { caso: "chileno con un dígito de más", entrada: "+56 9 1234 56789" },
    { caso: "formato antiguo de 8 dígitos (sin el 9)", entrada: "1234 5678" },
    { caso: "local con un dígito de menos", entrada: "9 1234 567" },
    { caso: "local con un dígito de más", entrada: "9 1234 56789" },
    { caso: "56 sin + y con un dígito de menos", entrada: "56 9 1234 567" },
    { caso: "0 troncal después del +56", entrada: "+56 09 1234 5678" },
    { caso: "prefijo internacional 00", entrada: "0056 9 1234 5678" },
    { caso: "extranjero sin + (Argentina)", entrada: "54 9 11 2345 6789" },
    { caso: "extranjero sin + (Venezuela)", entrada: "0412 1234567" },
    { caso: "texto con más dígitos", entrada: "9 1234 5678 después de las 18" },
    { caso: "dos números", entrada: "+56 9 1234 5678 / +56 9 8765 4321" },
    { caso: "más de 15 dígitos", entrada: "+1234 5678 9012 3456" },
  ])("rechaza $caso («$entrada»), aunque el correo sea válido", ({ entrada }) => {
    expect(conContacto(entrada)).toEqual({ ok: false });
    expect(conContacto(entrada, "ana@ejemplo.cl")).toEqual({ ok: false });
  });
});

describe("contactoDePeticion · correo", () => {
  it.each([
    { caso: "simple", entrada: "ana@ejemplo.cl", esperado: "ana@ejemplo.cl" },
    { caso: "mayúsculas y espacios", entrada: "  Ana.Perez@Gmail.COM  ", esperado: "ana.perez@gmail.com" },
    { caso: "con +", entrada: "ana+iglesia@gmail.com", esperado: "ana+iglesia@gmail.com" },
    { caso: "subdominio", entrada: "maria_jose-2@alumnos.uc.cl", esperado: "maria_jose-2@alumnos.uc.cl" },
    { caso: "con tilde", entrada: "JOSÉ@CORREO.CL", esperado: "josé@correo.cl" },
    { caso: "marcas invisibles al pegar", entrada: `${ZWSP}ana@ejemplo.cl${LRM}`, esperado: "ana@ejemplo.cl" },
  ])("acepta un correo $caso y lo guarda normalizado", ({ entrada, esperado }) => {
    expect(conContacto("", entrada)).toEqual({
      ok: true,
      contacto: { acepta: true, telefono: null, correo: esperado },
    });
  });

  it.each([
    "ana",
    "ana@",
    "@ejemplo.cl",
    "ana@ejemplo",
    "ana@ejemplo.c",
    "ana@ejemplo.cl.",
    "ana@ejemplo..",
    "ana @ejemplo.cl",
    "ana@@ejemplo.cl",
    "Ana <ana@ejemplo.cl>",
    "ana@ejemplo.cl, pedro@ejemplo.cl",
    "ana@ejemplo.cl;",
    '"ana"@ejemplo.cl',
    "ana@ejemplo.123",
  ])("rechaza «%s», aunque el teléfono sea válido", (correo) => {
    expect(conContacto("", correo)).toEqual({ ok: false });
    expect(conContacto("+56 9 1234 5678", correo)).toEqual({ ok: false });
  });

  it.each([
    ["NUL", 0x00],
    ["BEL", 0x07],
    ["tabulación", 0x09],
    ["salto de línea", 0x0a],
    ["ESC", 0x1b],
    ["DEL", 0x7f],
    ["NEL (U+0085)", 0x85],
    ["U+009F", 0x9f],
  ])("rechaza un correo con un carácter de control (%s)", (_, codigo) => {
    const c = String.fromCharCode(codigo);
    const correos = [`ana${c}@ejemplo.cl`, `ana@ejem${c}plo.cl`];
    // Al inicio también, salvo la tabulación y el salto de línea: trim() los quita.
    if (c.trim()) correos.push(`${c}ana@ejemplo.cl`);
    for (const correo of correos) {
      expect(normalizarCorreo(correo), JSON.stringify(correo)).toBeNull();
      expect(conContacto("", correo)).toEqual({ ok: false });
      expect(conContacto("+56 9 1234 5678", correo)).toEqual({ ok: false });
    }
  });

  it("acepta hasta 120 caracteres y rechaza desde 121", () => {
    const dominio = "@ejemplo.cl";
    const de120 = "a".repeat(120 - dominio.length) + dominio;
    expect(de120).toHaveLength(120);
    expect(conContacto("", de120)).toEqual({
      ok: true,
      contacto: { acepta: true, telefono: null, correo: de120 },
    });
    expect(conContacto("", `a${de120}`)).toEqual({ ok: false });
    expect(conContacto("", "a".repeat(300) + dominio)).toEqual({ ok: false });
  });
});

describe("contactoDePeticion · campos vacíos", () => {
  it.each([
    { caso: "ambos vacíos", telefono: "", correo: "" },
    { caso: "ambos ausentes", telefono: undefined, correo: undefined },
    { caso: "ambos null", telefono: null, correo: null },
    { caso: "sólo espacios", telefono: "   ", correo: "\t\n  " },
    { caso: "sólo marcas invisibles", telefono: `${LRE}${PDF}`, correo: ZWSP },
  ])("con la casilla marcada exige al menos un dato ($caso)", ({ telefono, correo }) => {
    expect(contactoDePeticion({ contactar: true, telefono, correo })).toEqual({ ok: false });
  });

  it("un campo con sólo espacios cuenta como vacío", () => {
    expect(conContacto("   ", "ana@ejemplo.cl")).toEqual({
      ok: true,
      contacto: { acepta: true, telefono: null, correo: "ana@ejemplo.cl" },
    });
    expect(conContacto("+56 9 1234 5678", "  ")).toEqual(soloTelefono("56912345678"));
  });

  it("guarda ambos si ambos son válidos", () => {
    expect(conContacto("9 1234 5678", "Ana@Ejemplo.cl")).toEqual({
      ok: true,
      contacto: { acepta: true, telefono: "56912345678", correo: "ana@ejemplo.cl" },
    });
  });

  it("rechaza valores que no son texto en vez de guardarlos", () => {
    expect(conContacto({ n: 912345678 })).toEqual({ ok: false });
    expect(conContacto("", { correo: "ana@ejemplo.cl" })).toEqual({ ok: false });
  });
});

describe("contactoDePeticion ↔ CHECK de supabase/peticiones-contacto.sql", () => {
  it("las reglas del script son las que esta prueba espera", () => {
    expect(TELEFONO_BD.source).toBe("^[0-9]{10,15}$");
    expect(CORREO_BD.source).toBe(String.raw`^[^\s@]+@[^\s@]+\.[^\s@]+$`);
    expect(LARGO_MAX_CORREO_BD).toBe(120);
    expect(SQL).toMatch(/acepta_contacto\s*=\s*\(telefono is not null or correo is not null\)/);
  });

  const TELEFONOS = [
    "", "   ", "+56 9 1234 5678", "9 1234 5678", "912345678", "+54 9 11 2345 6789",
    "+1 202 555 0143", "(32) 212 3456", `${LRE}+56 9 1234 5678${PDF}`, "+56 9 1234 567",
    "1234 5678", "0056 9 1234 5678", "hola", "+1234 5678 9012 3456", "９ １２３４ ５６７８",
  ];
  const CORREOS = [
    "", "  ", "ana@ejemplo.cl", " ANA@EJEMPLO.CL ", "ana+ccm@gmail.com", "josé@correo.cl",
    "o'higgins&cia@ejemplo.cl", "x?bcc=a%40b.cl&c=@d.cl", `${ZWSP}ana@ejemplo.cl`,
    "ana@ejemplo", "ana @ejemplo.cl", "a".repeat(115) + "@b.cl", "a".repeat(116) + "@b.cl",
  ];

  it("toda combinación típica que acepta, la acepta también la BD", () => {
    let conDatos = 0;
    for (const contactar of [true, false]) {
      for (const telefono of TELEFONOS) {
        for (const correo of CORREOS) {
          const r = contactoDePeticion({ contactar, telefono, correo });
          if (!r.ok) continue;
          if (r.contacto.acepta) conDatos++;
          cumpleChecksBD(r.contacto, JSON.stringify({ contactar, telefono, correo }));
        }
      }
    }
    expect(conDatos).toBeGreaterThan(20); // la prueba no es vacía
  });

  it("fuzz: ninguna entrada al azar produce una fila que la BD rechace", () => {
    const azar = generador(21719);
    const elegir = <T,>(xs: readonly T[]): T => xs[Math.floor(azar() * xs.length)];
    const repetir = (n: number, f: () => string) => Array.from({ length: n }, f).join("");

    const DIGITOS = [..."0123456789"];
    const SEPARADORES = [" ", "-", "(", ")", ".", "/", "+", "a", NBSP, LRE, "٣", "５"];
    const telefonoAzar = () =>
      elegir(["", "", "+", "+56 ", "56", "0", "0056 ", "+54 9 ", "(+56) ", `${LRE}+`]) +
      repetir(1 + Math.floor(azar() * 12), () =>
        azar() < 0.8 ? elegir(DIGITOS) : elegir(SEPARADORES),
      ) +
      elegir(["", "", "", PDF, " ", " casa", "9"]);

    const LOCAL = [..."abcxyzñé019._+-'&?=%#AZ"];
    const RIESGOSOS = [" ", "<", '"', "@", ",", NBSP, "\n", ZWSP, "\u0085"];
    const ETIQUETA = [..."abcxyz019-ñ"];
    const correoAzar = () => {
      let local = repetir(Math.floor(azar() * 70), () => elegir(LOCAL));
      if (azar() < 0.25) {
        const p = Math.floor(azar() * (local.length + 1));
        local = local.slice(0, p) + elegir(RIESGOSOS) + local.slice(p);
      }
      const dominio = repetir(1 + Math.floor(azar() * 3), () =>
        `${repetir(1 + Math.floor(azar() * 20), () => elegir(ETIQUETA))}.`,
      ).slice(0, -1);
      const tld = elegir(["cl", "COM", "org", "c", "123", "", "museum", "çl"]);
      return (
        elegir(["", "", " ", ZWSP]) +
        local +
        elegir(["@", "@", "@", "", "@@"]) +
        dominio +
        (tld ? `.${tld}` : "") +
        elegir(["", "", " ", PDF])
      );
    };

    let aceptadas = 0;
    for (let i = 0; i < 5000; i++) {
      const telefono = azar() < 0.35 ? "" : telefonoAzar();
      const correo = azar() < 0.35 ? "" : correoAzar();
      const r = contactoDePeticion({ contactar: true, telefono, correo });
      if (!r.ok) continue;
      aceptadas++;
      const entrada = JSON.stringify({ telefono, correo });
      cumpleChecksBD(r.contacto, entrada);
      // Un número chileno siempre con sus 9 dígitos después del 56.
      if (r.contacto.telefono?.startsWith("56")) expect(r.contacto.telefono, entrada).toHaveLength(11);
    }
    // Que el fuzz no sea vacío: cientos de entradas terminan en una fila válida.
    expect(aceptadas).toBeGreaterThan(300);
  });
});

describe("normalizarCorreo", () => {
  it("pasa a minúsculas y quita espacios y marcas invisibles", () => {
    expect(normalizarCorreo("  Pastor@CCMieles.CL ")).toBe("pastor@ccmieles.cl");
    expect(normalizarCorreo(`${LRE}pastor@ccmieles.cl${PDF}`)).toBe("pastor@ccmieles.cl");
  });

  it("devuelve null si no es un correo válido", () => {
    const de121 = "a".repeat(116) + "@b.cl";
    for (const v of ["", "   ", null, undefined, 123, {}, "ana", "ana@ejemplo", de121]) {
      expect(normalizarCorreo(v), String(v)).toBeNull();
    }
    expect(normalizarCorreo(de121.slice(1))).toBe(de121.slice(1)); // 120: justo en el límite
  });

  it("los espacios y saltos de línea de los extremos se quitan; los de control en medio, no", () => {
    expect(normalizarCorreo("\tana@ejemplo.cl\r\n")).toBe("ana@ejemplo.cl");
    // U+0085 no es espacio para trim(): queda y el correo se rechaza.
    expect(normalizarCorreo(`${String.fromCharCode(0x85)}ana@ejemplo.cl`)).toBeNull();
  });
});

describe("nombreParaSaludo", () => {
  it.each([
    "Anónimo", "anonimo", "ANÓNIMA", "Anónimos", "N/N", "n/n", "NN", "N.N.", "N. N.",
    "-", "---", ".", "x", "XXX", "sin nombre", "Sin  Nombre", "", "   ",
  ])("«%s» → sin nombre", (nombre) => {
    expect(nombreParaSaludo(nombre)).toBeNull();
  });

  it("null o undefined → sin nombre", () => {
    expect(nombreParaSaludo(null)).toBeNull();
    expect(nombreParaSaludo(undefined)).toBeNull();
  });

  it.each([
    ["María José", "María"],
    ["  pedro   pablo  ", "pedro"],
    ["Ana", "Ana"],
    ["Nancy", "Nancy"],
    ["Xavier", "Xavier"],
    ["Nina", "Nina"],
  ])("«%s» → %s", (nombre, esperado) => {
    expect(nombreParaSaludo(nombre)).toBe(esperado);
  });
});

describe("mensajeWhatsAppPeticion", () => {
  it("saluda por el primer nombre y se presenta como el ministerio", () => {
    const m = mensajeWhatsAppPeticion("María José");
    expect(m.startsWith(`Hola María 🙏 Te escribimos de ${MINISTERIO}.`)).toBe(true);
    expect(m).toContain("Recibimos tu petición de oración");
    expect(m).toContain("estamos orando por ti");
  });

  it.each(["Anónimo", "anonimo", "N/N", "-", "x", "", null, undefined])(
    "sin nombre real («%s») saluda sin nombre",
    (nombre) => {
      expect(mensajeWhatsAppPeticion(nombre).startsWith("Hola 🙏 Te escribimos de")).toBe(true);
    },
  );
});

describe("enlaceWhatsAppPeticion", () => {
  it("sin teléfono no hay enlace", () => {
    expect(enlaceWhatsAppPeticion(null, "María")).toBeNull();
    expect(enlaceWhatsAppPeticion(undefined, "María")).toBeNull();
    expect(enlaceWhatsAppPeticion("", "María")).toBeNull();
  });

  it("arma el wa.me con el saludo codificado", () => {
    const enlace = enlaceWhatsAppPeticion("56912345678", "María José");
    const saludo = mensajeWhatsAppPeticion("María José");
    expect(enlace).toBe(`https://wa.me/56912345678?text=${encodeURIComponent(saludo)}`);
    const url = new URL(String(enlace));
    expect(url.searchParams.get("text")).toBe(saludo);
    expect(enlace).not.toMatch(/\s|🙏|á/u);
  });

  it("anónimo: el saludo va sin nombre", () => {
    const url = new URL(String(enlaceWhatsAppPeticion("56912345678", "N/N")));
    expect(url.searchParams.get("text")).toBe(mensajeWhatsAppPeticion(null));
  });

  it("un nombre con símbolos no agrega parámetros al enlace", () => {
    const url = new URL(String(enlaceWhatsAppPeticion("56912345678", "Ana&text=hola#x")));
    expect([...url.searchParams.keys()]).toEqual(["text"]);
    expect(url.hash).toBe("");
    expect(url.searchParams.get("text")).toContain("Hola Ana&text=hola#x 🙏");
  });
});

describe("formatearTelefono", () => {
  it.each([
    ["56912345678", "+56 9 1234 5678"],
    ["56221234567", "+56221234567"],
    ["5491123456789", "+5491123456789"],
    ["12025550143", "+12025550143"],
  ])("%s → %s", (telefono, esperado) => {
    expect(formatearTelefono(telefono)).toBe(esperado);
  });

  it("muestra legible lo que guarda contactoDePeticion", () => {
    const r = conContacto("9 1234 5678");
    expect(r.ok && r.contacto.telefono && formatearTelefono(r.contacto.telefono)).toBe(
      "+56 9 1234 5678",
    );
  });
});

/** Números pseudoaleatorios con semilla (mulberry32): el fuzz es reproducible. */
function generador(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

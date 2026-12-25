/**
 * ¿Es una IP de Cloudflare? Con esto `visitante.ts` decide si puede creer en
 * las cabeceras cf-* de una petición.
 *
 * Vercel reescribe x-real-ip y x-forwarded-for con la IP que se conectó a él.
 * Detrás de Cloudflare es un nodo de Cloudflare; quien entra directo (p. ej.
 * por la URL *.vercel.app) llega con su propia IP, y cualquier cabecera cf-*
 * que mande es inventada.
 *
 * Rangos publicados por Cloudflare, consultados el 2026-12-13 en
 *   https://www.cloudflare.com/ips-v4
 *   https://www.cloudflare.com/ips-v6
 * Cambian muy rara vez. Si Cloudflare agrega uno que no está aquí, las visitas
 * que pasen por él se ubican con los datos de Vercel (los del nodo): si los
 * paneles se llenan de ciudades con nodos de Cloudflare, revisar estas listas.
 *
 * Sin dependencias. Acepta IPv4, IPv6 abreviada con "::", zona
 * ("fe80::1%eth0"), corchetes ("[2606:4700::1]", también con puerto) e IPv4
 * mapeada en IPv6 ("::ffff:162.158.1.1"), que se evalúa como IPv4.
 */

export const RANGOS_CLOUDFLARE_IPV4: readonly string[] = [
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
];

export const RANGOS_CLOUDFLARE_IPV6: readonly string[] = [
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
];

/** IPv4 "a.b.c.d" → entero de 32 bits sin signo; null si no es válida. */
function ipv4(s: string): number | null {
  const partes = s.split(".");
  if (partes.length !== 4) return null;
  let n = 0;
  for (const p of partes) {
    // Decimal estricto: sin ceros a la izquierda (hay quien los lee en octal).
    if (!/^(0|[1-9]\d{0,2})$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

/** Grupos de 16 bits de un tramo de IPv6 ("2606:4700"); null si no es válido. */
function grupos(tramo: string, conIpv4AlFinal: boolean): number[] | null {
  if (tramo === "") return [];
  const partes = tramo.split(":");
  const out: number[] = [];
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i];
    if (conIpv4AlFinal && i === partes.length - 1 && p.includes(".")) {
      // IPv4 incrustada en los últimos 32 bits (::ffff:162.158.1.1).
      const v4 = ipv4(p);
      if (v4 === null) return null;
      out.push(Math.floor(v4 / 0x10000), v4 % 0x10000);
    } else if (/^[0-9a-f]{1,4}$/i.test(p)) {
      out.push(parseInt(p, 16));
    } else {
      return null;
    }
  }
  return out;
}

/** IPv6 → sus 8 grupos de 16 bits; null si no es válida. */
function ipv6(s: string): number[] | null {
  const mitades = s.split("::");
  if (mitades.length > 2) return null;
  if (mitades.length === 1) {
    const g = grupos(s, true);
    return g && g.length === 8 ? g : null;
  }
  // "::" reemplaza uno o más grupos en cero.
  const izq = grupos(mitades[0], false);
  const der = grupos(mitades[1], true);
  if (!izq || !der || izq.length + der.length > 7) return null;
  return [...izq, ...Array<number>(8 - izq.length - der.length).fill(0), ...der];
}

type Rango<T> = { base: T; bits: number };

/**
 * "a.b.c.d/n" → { base, bits }. Un rango mal escrito se descarta (sólo deja
 * de confiar en esas IPs); ip-cloudflare.test.ts verifica que todos se lean.
 */
function rangos<T>(
  lista: readonly string[],
  leer: (s: string) => T | null,
  max: number,
): Rango<T>[] {
  const out: Rango<T>[] = [];
  for (const cidr of lista) {
    const [dir, largo] = cidr.split("/");
    const base = leer(dir);
    const bits = Number(largo);
    if (base !== null && Number.isInteger(bits) && bits >= 0 && bits <= max) {
      out.push({ base, bits });
    }
  }
  return out;
}

const V4 = rangos(RANGOS_CLOUDFLARE_IPV4, ipv4, 32);
const V6 = rangos(RANGOS_CLOUDFLARE_IPV6, ipv6, 128);

function enRangoV4(ip: number, { base, bits }: Rango<number>): boolean {
  // Ojo: en JS `x << 32` es `x << 0`; un /0 abarca todo.
  const mascara = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return ((ip & mascara) >>> 0) === ((base & mascara) >>> 0);
}

function enRangoV6(g: readonly number[], { base, bits }: Rango<number[]>): boolean {
  for (let i = 0, resto = bits; resto > 0; i++, resto -= 16) {
    const mascara = resto >= 16 ? 0xffff : (0xffff << (16 - resto)) & 0xffff;
    if ((g[i] & mascara) !== (base[i] & mascara)) return false;
  }
  return true;
}

const esV4DeCloudflare = (ip: number) => V4.some((r) => enRangoV4(ip, r));

/** true si `ip` pertenece a un rango publicado por Cloudflare. */
export function esIpCloudflare(ip: string): boolean {
  if (typeof ip !== "string") return false;
  let s = ip.trim();

  // [IPv6] o [IPv6]:puerto
  const corchetes = /^\[([^\]]+)\](?::\d{1,5})?$/.exec(s);
  if (corchetes) {
    if (!corchetes[1].includes(":")) return false;
    s = corchetes[1];
  }

  if (!s.includes(":")) {
    const v4 = ipv4(s);
    return v4 !== null && esV4DeCloudflare(v4);
  }

  // Zona de IPv6 (fe80::1%eth0): no es parte de la dirección.
  const zona = s.indexOf("%");
  if (zona !== -1) s = s.slice(0, zona);

  const g = ipv6(s);
  if (!g) return false;

  // IPv4 mapeada en IPv6 (::ffff:a.b.c.d o ::ffff:a29e:101): se evalúa como IPv4.
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    return esV4DeCloudflare(g[6] * 0x10000 + g[7]);
  }
  return V6.some((r) => enRangoV6(g, r));
}

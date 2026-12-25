import { describe, it, expect } from "vitest";
import {
  RANGOS_CLOUDFLARE_IPV4,
  RANGOS_CLOUDFLARE_IPV6,
  esIpCloudflare,
} from "@/src/utils/ip-cloudflare";

describe("esIpCloudflare · IPv4", () => {
  it.each([
    ["104.15.255.255", false],
    ["104.16.0.0", true], // 104.16.0.0/13
    ["104.23.255.255", true],
    ["104.24.0.0", true], // 104.24.0.0/14
    ["104.27.255.255", true],
    ["104.28.0.0", false],
    ["162.157.255.255", false],
    ["162.158.0.0", true], // 162.158.0.0/15
    ["162.159.255.255", true],
    ["162.160.0.0", false],
    ["172.70.1.1", true], // 172.64.0.0/13
    ["131.0.75.255", true], // 131.0.72.0/22
    ["131.0.76.0", false],
    ["203.0.113.7", false],
    ["200.1.2.3", false],
    ["1.1.1.1", false], // el DNS de Cloudflare no es un nodo de su proxy
  ])("%s → %s", (ip, esperado) => {
    expect(esIpCloudflare(ip)).toBe(esperado);
  });
});

describe("esIpCloudflare · IPv6", () => {
  it.each([
    ["2606:4700::1111", true], // 2606:4700::/32
    ["2606:4700::", true],
    ["2606:4700:0000:0000:0000:0000:0000:1111", true], // sin abreviar
    ["2606:4700:ffff:ffff:ffff:ffff:ffff:ffff", true],
    ["2606:4701::1", false],
    ["2606:46ff:ffff:ffff:ffff:ffff:ffff:ffff", false],
    ["2a06:98c0::1", true], // 2a06:98c0::/29 → 2a06:98c0:: … 2a06:98c7:ffff:…
    ["2a06:98c7:ffff::1", true],
    ["2a06:98c8::1", false],
    ["2a06:98bf:ffff::1", false],
    ["2A06:98C0::ABCD", true], // mayúsculas
    ["2c0f:f248:ffff:ffff:ffff:ffff:ffff:ffff", true],
    ["2001:db8::1", false],
    ["::1", false],
    ["::", false],
  ])("%s → %s", (ip, esperado) => {
    expect(esIpCloudflare(ip)).toBe(esperado);
  });
});

describe("esIpCloudflare · formatos", () => {
  it.each([
    ["::ffff:162.158.0.1", true], // IPv4 mapeada: se evalúa como IPv4
    ["::FFFF:162.158.0.1", true],
    ["0:0:0:0:0:ffff:162.158.0.1", true],
    ["::ffff:a29e:1", true], // la misma, en hexadecimal
    ["::ffff:203.0.113.7", false],
    ["::162.158.0.1", false], // no es mapeada (::ffff:…)
    ["[2606:4700::1111]", true],
    ["[2606:4700::1111]:443", true],
    ["[::ffff:162.158.0.1]", true],
    ["2606:4700::1111%eth0", true], // zona
    ["[2606:4700::1111%25eth0]", true],
    ["fe80::1%eth0", false],
    ["  162.158.1.1  ", true],
  ])("%s → %s", (ip, esperado) => {
    expect(esIpCloudflare(ip)).toBe(esperado);
  });

  it.each([
    "",
    "   ",
    "basura",
    "unknown",
    "162.158.1",
    "162.158.1.1.1",
    "162.158.1.256",
    "162.158.01.1", // ceros a la izquierda: algunos los leen en octal
    "-162.158.1.1",
    "162.158.1.1/15",
    "162.158.1.1:443",
    "162.158.1.1%eth0",
    "[162.158.1.1]",
    "[2606:4700::1",
    ":::",
    "1::2::3",
    "2606:4700::1::",
    "2606:4700:0:0:0:0:0:0:1",
    "2606:47000::1",
    "g606:4700::1",
    "2606:4700::1.2.3",
    "162.158.0.1::",
  ])("descarta %j", (ip) => {
    expect(esIpCloudflare(ip)).toBe(false);
  });

  it("no falla con valores que no son texto", () => {
    expect(esIpCloudflare(undefined as unknown as string)).toBe(false);
    expect(esIpCloudflare(null as unknown as string)).toBe(false);
  });
});

describe("esIpCloudflare · listas publicadas", () => {
  const aTexto = (n: number) =>
    [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
  const aNumero = (ip: string) => ip.split(".").reduce((n, p) => n * 256 + Number(p), 0);
  // Referencia aritmética (sin máscaras de bits), para comparar.
  const v4 = RANGOS_CLOUDFLARE_IPV4.map((cidr) => {
    const [dir, bits] = cidr.split("/");
    return { cidr, base: aNumero(dir), tam: 2 ** (32 - Number(bits)) };
  });
  const enAlguno = (n: number) => v4.some((r) => n >= r.base && n < r.base + r.tam);

  it("cada rango IPv4 incluye su primera y su última IP, y no las vecinas", () => {
    for (const { cidr, base, tam } of v4) {
      expect(esIpCloudflare(aTexto(base)), cidr).toBe(true);
      expect(esIpCloudflare(aTexto(base + tam - 1)), cidr).toBe(true);
      // Las vecinas sólo valen si caen en otro rango (104.16/13 sigue en 104.24/14).
      expect(esIpCloudflare(aTexto(base - 1)), cidr).toBe(enAlguno(base - 1));
      expect(esIpCloudflare(aTexto(base + tam)), cidr).toBe(enAlguno(base + tam));
    }
  });

  it("cada rango IPv6 incluye su primera IP", () => {
    for (const cidr of RANGOS_CLOUDFLARE_IPV6) {
      expect(esIpCloudflare(cidr.split("/")[0]), cidr).toBe(true);
    }
  });
});

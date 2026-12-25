import { describe, it, expect } from "vitest";
import { crearLimitador } from "@/src/utils/limite-ip";

/*
 * Rate-limit en memoria por IP de /api/peticion (5/min) y /api/visita (3/min).
 * El Map de IPs tiene que podarse de verdad: con IPs falsas o rotativas
 * (p. ej. IPv6) crecería sin límite en una instancia que nunca se recicla.
 */

const MINUTO = 60_000;
const T = 1_800_000_000_000;

const nuevo = (maxPorVentana = 3) =>
  crearLimitador({ ventanaMs: MINUTO, maxPorVentana, maxClaves: 5000 });

const ipFalsa = (i: number) => `10.9.${Math.floor(i / 250)}.${i % 250}`;

describe("crearLimitador · límite por IP", () => {
  it("deja pasar maxPorVentana envíos por minuto y limita el siguiente", () => {
    const l = nuevo(3);
    const r = [0, 1, 2, 3].map((i) => l.limitado("203.0.113.5", T + i * 1000));
    expect(r).toEqual([false, false, false, true]);
  });

  it("cada IP lleva su propia cuenta", () => {
    const l = nuevo(1);
    expect(l.limitado("203.0.113.5", T)).toBe(false);
    expect(l.limitado("203.0.113.6", T)).toBe(false);
    expect(l.limitado("203.0.113.5", T + 1)).toBe(true);
  });

  it("la ventana es deslizante: pasado un minuto del envío más antiguo, vuelve a poder", () => {
    const l = nuevo(2);
    expect(l.limitado("ip", T)).toBe(false);
    expect(l.limitado("ip", T + 30_000)).toBe(false);
    expect(l.limitado("ip", T + 40_000)).toBe(true);
    // A los 60 s sale de la ventana el de T, pero siguen el de +30 s y el de +40 s.
    expect(l.limitado("ip", T + MINUTO)).toBe(true);
    // A los 100 s quedan dentro sólo el de +60 s y éste: 2, dentro del límite.
    expect(l.limitado("ip", T + 100_000)).toBe(false);
  });

  it("sin hora explícita usa Date.now()", () => {
    const l = nuevo(1);
    expect(l.limitado("ip")).toBe(false);
    expect(l.limitado("ip")).toBe(true);
  });
});

describe("crearLimitador · poda del Map", () => {
  it("no poda mientras no pase maxClaves, aunque las IPs estén vencidas", () => {
    const l = nuevo();
    for (let i = 0; i < 4999; i++) l.limitado(ipFalsa(i), T);
    l.limitado("nueva", T + 2 * MINUTO);
    expect(l.claves()).toBe(5000);
  });

  it("5001 IPs distintas a la vez y un envío 61 s después: queda sólo la última", () => {
    const l = nuevo();
    for (let i = 0; i < 5001; i++) l.limitado(ipFalsa(i), T);
    // Ninguna venció todavía: aunque pasa el tope, no se borra nada vigente.
    expect(l.claves()).toBe(5001);
    l.limitado("198.51.100.1", T + 61_000);
    expect(l.claves()).toBe(1);
  });

  it("una IP activa sobrevive a la poda y conserva su cuenta", () => {
    const l = nuevo(3);
    for (let i = 0; i < 5000; i++) l.limitado(ipFalsa(i), T);
    // 30 s después, la IP activa envía 3 veces (el máximo).
    for (let i = 0; i < 3; i++) expect(l.limitado("198.51.100.23", T + 30_000)).toBe(false);
    // 61 s después del primer lote: se podan las 5000 vencidas, no la activa.
    expect(l.limitado("198.51.100.99", T + 61_000)).toBe(false);
    expect(l.claves()).toBe(2);
    // Sigue en el mismo minuto que sus 3 envíos: el cuarto se limita.
    expect(l.limitado("198.51.100.23", T + 62_000)).toBe(true);
  });

  it("con IPs rotativas sin pausa el Map no pasa de maxClaves + 1", () => {
    const l = crearLimitador({ ventanaMs: MINUTO, maxPorVentana: 3, maxClaves: 100 });
    let mayor = 0;
    // Una IP nueva cada segundo durante 20 minutos: en una ventana caben 60.
    for (let i = 0; i < 1200; i++) {
      l.limitado(ipFalsa(i), T + i * 1000);
      mayor = Math.max(mayor, l.claves());
    }
    expect(mayor).toBeLessThanOrEqual(101);
  });

  it("cada limitador tiene su propio Map", () => {
    const a = nuevo(1);
    const b = nuevo(1);
    expect(a.limitado("ip", T)).toBe(false);
    expect(b.limitado("ip", T)).toBe(false);
    expect(a.claves()).toBe(1);
    expect(b.claves()).toBe(1);
  });
});

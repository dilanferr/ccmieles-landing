import { NextResponse } from "next/server";
import { createPublicClient } from "@/src/utils/supabase-public";

const HITS = new Map<string, number[]>();
const VENTANA_MS = 60_000;
const MAX_POR_VENTANA = 3;

function limitado(ip: string): boolean {
  const ahora = Date.now();
  const previos = (HITS.get(ip) ?? []).filter((t) => ahora - t < VENTANA_MS);
  previos.push(ahora);
  HITS.set(ip, previos);
  return previos.length > MAX_POR_VENTANA;
}

const cap = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

const CUANDO_VALIDOS = [
  "proximo-miercoles",
  "proximo-viernes",
  "proximo-domingo",
  "cualquier-dia",
];

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  // Honeypot
  if (cap(body.website, 100) !== "") return NextResponse.json({ ok: true });

  // Timing (mín 3 s)
  const t0 = Number(body.t);
  const ms = Number.isFinite(t0) && t0 > 0 ? Date.now() - t0 : 0;
  if (ms < 3000 || ms > 2 * 60 * 60 * 1000) return NextResponse.json({ ok: true });

  // Rate limit
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "anon";
  if (limitado(ip)) return NextResponse.json({ error: "rate-limited" }, { status: 429 });

  const nombre = cap(body.nombre, 80);
  const telefono = cap(body.telefono, 20);
  const cuando = cap(body.cuando, 40);
  const mensaje = cap(body.mensaje, 500);

  if (!nombre || !telefono) {
    return NextResponse.json({ error: "campos-incompletos" }, { status: 400 });
  }
  if (cuando && !CUANDO_VALIDOS.includes(cuando)) {
    return NextResponse.json({ error: "cuando-invalido" }, { status: 400 });
  }

  try {
    const supabase = createPublicClient();
    const { error } = await supabase.from("visitas_contacto").insert({
      nombre,
      telefono,
      cuando: cuando || null,
      mensaje: mensaje || null,
      atendido: false,
    });
    if (error) return NextResponse.json({ error: "insert-failed" }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "insert-failed" }, { status: 502 });
  }
}

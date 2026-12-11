import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Centro Cristiano Mieles",
    short_name: "CCMieles",
    description: "Iglesia Evangélica en Quilicura, Santiago de Chile.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#1e3a8a",
    theme_color: "#1e3a8a",
    categories: ["religion", "lifestyle"],
    lang: "es",
    icons: [
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Petición de oración",
        url: "/oracion-peticion",
        description: "Envía una petición de oración",
      },
      {
        name: "Eventos",
        url: "/eventos",
        description: "Próximos eventos de la iglesia",
      },
      {
        name: "Quiero visitar",
        url: "/visita",
        description: "Avísanos que vienes",
      },
    ],
  };
}

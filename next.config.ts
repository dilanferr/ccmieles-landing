import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Protección ante "desfase de versiones" (version skew). Al publicar una
  // versión nueva mientras alguien tiene el sitio abierto, si el cliente detecta
  // un ID de despliegue distinto al del servidor, Next hace una RECARGA COMPLETA
  // limpia en vez de fallar al pedir un archivo JS/CSS viejo (ChunkLoadError).
  // En Vercel, VERCEL_GIT_COMMIT_SHA cambia en cada despliegue; en local queda
  // sin definir y no afecta al desarrollo.
  deploymentId: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 32),

  images: {
    // Formatos modernos: sirve AVIF (más liviano) con fallback a WebP.
    formats: ["image/avif", "image/webp"],
    // Autoriza la optimización de imágenes servidas desde Cloudinary.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },

  // Cabeceras de seguridad HTTP aplicadas a todas las rutas (M6).
  //  · HSTS: fuerza HTTPS (2 años + subdominios + preload).
  //  · X-Frame-Options DENY / X-Content-Type-Options nosniff: anti clickjacking/MIME-sniffing.
  //  · Referrer-Policy: no filtra la ruta completa a terceros.
  //  · Permissions-Policy: desactiva APIs de dispositivo que la app no usa.
  async headers() {
    const securityHeaders = [
      {
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
      },
      // Oculta el stack tecnológico
      { key: "X-Powered-By", value: "" },
      {
        // Content-Security-Policy: restringe qué recursos puede cargar el browser.
        //   script-src: sólo scripts del mismo origen + inline (necesario para Next.js
        //     App Router). En producción Vercel Analytics y Speed Insights se sirven
        //     desde el mismo origen (/_vercel/...); va.vercel-scripts.com sólo lo
        //     usan en desarrollo (script.debug.js).
        //   img-src:    self + Cloudinary + Unsplash (fotos de /departamento-visitas)
        //     + miniaturas de YouTube
        //   font-src:   self (next/font/google descarga Geist al compilar y la
        //     sirve desde el propio sitio)
        //   frame-src:  embeds de YouTube (modo nocookie) + Google Maps: el mapa
        //     de /nosotros (www.google.com/maps/embed) y la vista previa del
        //     evento en el panel (maps.google.com/maps?output=embed, que
        //     redirige a www.google.com/maps; CSP revisa también el destino).
        //   connect-src: API routes propias + Supabase (login y panel) + subida
        //     directa de imágenes a Cloudinary desde Multimedia del panel
        //     (api.cloudinary.com, upload preset sin firma)
        //   object-src / base-uri: bloqueados (previene clickjacking y redirecciones)
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://va.vercel-scripts.com",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https://res.cloudinary.com https://images.unsplash.com https://i.ytimg.com https://img.youtube.com",
          "font-src 'self'",
          "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com",
          "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.cloudinary.com https://va.vercel-scripts.com",
          "object-src 'none'",
          "base-uri 'self'",
          "frame-ancestors 'none'",
        ].join("; "),
      },
    ];
    return [{ source: "/:path*", headers: securityHeaders }];
  },

  // Redirecciones 301/308 permanentes hacia la URL canónica.
  // Limpian URLs viejas/malformadas que Google descubrió por enlaces externos.
  async redirects() {
    return [
      // URL malformada indexada (enlace externo roto) → página real de Entrevistas.
      {
        source: "/entrevistasEntrevistas",
        destination: "/entrevistas",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

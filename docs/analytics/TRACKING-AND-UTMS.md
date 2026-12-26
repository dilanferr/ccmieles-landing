# Tracking interno y convención de UTMs

Guía para el equipo de comunicación: cómo funciona la analítica del sitio y
cómo compartir enlaces para que el panel de **Impacto** atribuya bien el origen.

---

## 1. Cómo funciona el tracking (resumen técnico)

El sitio usa **analítica de primera parte** (propia), privada y sin cookies de
terceros. No se guarda la IP ni datos que identifiquen al visitante.

| Pieza | Rol |
|---|---|
| `PageTracker.tsx` | Registra cada vista de página y el tiempo de permanencia. |
| `track.ts` / `TrackLink.tsx` | Registran eventos de interacción (clics). |
| `/api/signal` (alias `/api/track`) | Endpoint que recibe y guarda vistas/eventos (enriquece con país/ciudad, ver `src/utils/visitante.ts`). |
| RPC `fn_get_impacto_stats` | Agrega todo en la BD para el panel de Impacto. |
| **Vercel Web Analytics + Speed Insights** | Rendimiento y **Core Web Vitals** (LCP/INP/CLS) en el dashboard de Vercel. |

Detalle técnico, pruebas e historial: [`docs/modules/ANALITICA.md`](../modules/ANALITICA.md).

### Eventos que se registran
`page_view` (con `duration`), `visit_plan_click`, `testimonio_play`, `share`,
`social_click`, `contact_click`, `event_interest`, `event_gallery_open`.

### Garantías de calidad de los datos
- **Filtro de bots:** `/api/signal` descarta por `User-Agent` a Googlebot,
  Bingbot, Yandex, Baidu, DuckDuckBot, previews de WhatsApp/Facebook/Telegram,
  headless, monitores, etc. → las "visitas" son de personas reales. Los
  navegadores DuckDuckGo y Pinterest, y los teléfonos Cubot, **no** se
  descartan (son personas).
- **Ubicación real detrás de Cloudflare:** el país sale de `cf-ipcountry` y la
  ciudad de `cf-ipcity` (sólo si Cloudflare tiene activa "Add visitor location
  headers"); sin eso la ciudad queda vacía en vez de mostrar la del servidor de
  Cloudflare. Esas cabeceras sólo se creen si la petición llega de verdad desde
  una IP de Cloudflare (lista en `src/utils/ip-cloudflare.ts`); si no, podrían
  ser inventadas y se usa lo que entrega Vercel. Cada respuesta de
  `/api/signal` dice cuál se usó en la cabecera `x-ccm-geo` (`cloudflare` o
  `vercel`; ver §4.5).
- **Origen mínimo:** del referrer sólo se guarda el sitio
  (`https://www.google.com/`), nunca la dirección completa. Y la ruta tiene que
  ser del propio sitio (`/…`); si no, la señal se descarta.
- **Fechas imposibles bloqueadas:** la fecha de cada registro la pone la base
  de datos. Con la llave pública sólo se pueden enviar las columnas que manda
  `/api/signal` (ni la fecha ni el `id`), y la regla de la BD rechaza además
  cualquier registro con otra fecha (p. ej. 2099).
- **Largos acotados también en la BD:** la base de datos rechaza textos más
  largos que los que recorta `/api/signal` (el JSON de `meta`, con margen:
  4000 caracteres), aunque alguien inserte directo con la llave pública.
- **Retención:** se conservan 12 meses y se borran solos (pg_cron), siempre
  que la fila 11 del diagnóstico diga ✅ (§4.2).
- **Atribución por sesión (no por página):** el origen (referrer/UTM) se envía
  **solo en la primera vista** de la sesión y se cuenta **una vez por sesión**.
  Un visitante que ve 8 páginas cuenta como **1** en "Origen del tráfico".
- **Sin auto-referencias:** si el referrer es el mismo host de la página
  (`www.ccmieles.cl`), se ignora.
- **Duración fiable:** el tiempo de permanencia se envía con `navigator.sendBeacon`
  al ocultar/cerrar la pestaña o navegar → se captura incluso en salidas y rebotes.
- **Serie diaria en hora de Chile** (`America/Santiago`), sin repetir ni
  saltarse días en los cambios de horario.

> Nota: "personas alcanzadas" cuenta **sesiones únicas** (por pestaña), no
> personas físicas únicas. Es una buena aproximación de alcance.

### Terceros que contacta el navegador del visitante

Nuestra analítica no comparte datos con nadie, pero algunas páginas cargan
recursos de terceros, que reciben la IP del visitante. Lo que se puede
cargar lo fija la política de seguridad (CSP) en `next.config.ts`, y
`tests/unit/csp.test.ts` la revisa:

| Tercero | Dónde | Cuándo |
|---|---|---|
| Cloudinary (`res.cloudinary.com`) | Logo de todas las páginas, fondos de cabecera, eventos | Al abrir la página |
| YouTube (`img.youtube.com`) | Miniaturas de testimonios en el inicio y en /testimonios | Al abrir la página |
| YouTube nocookie (`www.youtube-nocookie.com`) | /testimonios (al hacer clic en el video) y /entrevistas (iframes que se cargan solos al acercarse a la pantalla) | Clic o scroll |
| Unsplash (`images.unsplash.com`) | Fondo de /departamento-visitas | Al abrir la página |
| Google Maps (`www.google.com/maps/embed`) | Mapa de /nosotros (y la vista previa del mapa de un evento en el panel) | Al bajar hasta el mapa |

Vercel Web Analytics, Speed Insights, `next/image` y las fuentes van al
mismo dominio del sitio. Desde los iframes, YouTube y Google cargan además
sus propios recursos, que nuestra CSP no controla. La CSP también permite
`https://api.cloudinary.com` en `connect-src`, pero sólo para subir
archivos desde el panel (Multimedia): ningún visitante lo contacta.
**Regla:** si se agrega un dominio a la CSP o un embed nuevo, se actualizan
también la Política de Privacidad (§6) y el RAT (AT-01), que nombran a estos
terceros.

---

## 2. Convención de UTMs (para el equipo de comunicación)

Cuando compartas un enlace del sitio, **agrégale parámetros UTM** para que el
panel sepa de dónde vino la visita. Sin UTM, el tráfico de apps (WhatsApp,
Instagram) suele caer en "Directo" porque no envían referrer.

### Parámetros
| Parámetro | Qué es | Valores sugeridos |
|---|---|---|
| `utm_source` | **De dónde** viene | `whatsapp`, `facebook`, `instagram`, `youtube`, `tiktok` |
| `utm_medium` | **Cómo** se compartió | `grupo`, `estado`, `historia`, `post`, `bio`, `mensaje` |
| `utm_campaign` | **Qué** campaña/objetivo | `invitacion`, `evento-aniversario`, `culto-dominical`, `oracion` |

> El panel prioriza `utm_source` sobre el referrer. Usa **minúsculas y sin
> espacios** (usa guiones: `evento-aniversario`).

Cómo se nombra cada `utm_source` en los paneles (igual en Dashboard e Impacto):

| `utm_source` | Aparece como |
|---|---|
| `whatsapp`, `wa` | WhatsApp |
| `facebook`, `fb` | Facebook |
| `instagram`, `ig` | Instagram |
| `youtube`, `yt` | YouTube |
| `tiktok` | TikTok |
| cualquier otro (`boletin`, `correo`…) | Con mayúscula inicial: Boletin, Correo |

Sin UTM, el origen sale del **dominio** de la página anterior (google.cl →
Google, t.co / x.com → X, youtu.be → YouTube…); si no hay, es "Directo".

### Plantilla
Usa siempre `https://www.ccmieles.cl` (`https://ccmieles.cl` responde con
un 308 hacia `www`: conserva los UTM, pero suma un salto).
```
https://www.ccmieles.cl/?utm_source=FUENTE&utm_medium=MEDIO&utm_campaign=CAMPAÑA
```
Para enlazar una página específica, se agrega **después** de la ruta:
```
https://www.ccmieles.cl/eventos?utm_source=whatsapp&utm_medium=grupo&utm_campaign=aniversario
```

### Ejemplos listos para copiar
| Canal | Enlace |
|---|---|
| WhatsApp (grupo) | `https://www.ccmieles.cl/?utm_source=whatsapp&utm_medium=grupo&utm_campaign=invitacion` |
| WhatsApp (estado) | `https://www.ccmieles.cl/?utm_source=whatsapp&utm_medium=estado&utm_campaign=culto-dominical` |
| Facebook (post) | `https://www.ccmieles.cl/eventos?utm_source=facebook&utm_medium=post&utm_campaign=aniversario` |
| Instagram (historia) | `https://www.ccmieles.cl/?utm_source=instagram&utm_medium=historia&utm_campaign=invitacion` |
| Instagram (bio) | `https://www.ccmieles.cl/?utm_source=instagram&utm_medium=bio&utm_campaign=general` |

### Buenas prácticas
- Usa siempre `utm_source` como mínimo; `medium` y `campaign` son opcionales pero
  recomendables.
- Acorta el enlace resultante con un acortador si te queda largo para WhatsApp
  (la mayoría conserva los parámetros).
- Mantén nombres consistentes (siempre `whatsapp`, no a veces `WhatsApp` o `wsp`).

---

## 3. Dónde ver los resultados
- **Panel → Impacto del Ministerio:** origen del tráfico (con UTMs), dispositivos,
  ciudades, ministerios con más interés, tendencia y el índice de impacto.
- **Vercel → Analytics / Speed Insights:** visitas globales y Core Web Vitals.
- **Google Search Console:** búsquedas, impresiones y posición en Google.

---

## 4. Puesta en marcha (o después de restaurar la base de datos)

> **Orden: SQL → deploy → verificación.** El código nuevo inserta columnas que
> sólo crea el script, y toda prueba hecha antes de que Vercel publique el
> commit nuevo prueba el código anterior.
>
> **Estado:** `supabase/reparacion-2026-12.sql` ya se aplicó en producción el
> 13-12-2026 (su diagnóstico tenía entonces 11 filas, todas ✅). Se vuelve a
> correr **completo** (es idempotente: lo ya aplicado queda igual) para sumar
> lo nuevo: cuentas nuevas que nacen inactivas, largos máximos en
> `visitas_contacto`, `page_views` y `page_events`, el permiso de INSERT por
> columna en la analítica (`page_views`, `page_events`) y en "Quiero
> visitar", la lista de «cuándo» de "Quiero visitar", y las filas 12 a 19
> del diagnóstico.
> En la misma pasada se corre por primera vez `supabase/peticiones-contacto.sql`
> (contacto opcional de las peticiones de oración, ver
> [`PETICIONES.md`](../modules/PETICIONES.md)).
>
> **24-12-2026:** la versión actual ya se corrió en producción: todo como se
> esperaba salvo la fila 16, que encontró cinco políticas creadas a mano
> (entre ellas `site_settings.ss_write`, que dejaba cambiar la configuración
> del sitio sin mirar el rol). Las cierra `supabase/cerrar-politicas-abiertas.sql`,
> que se corre antes de `peticiones-contacto.sql`. Ese mismo día se corrieron
> los dos, y la fila 10 de `peticiones-contacto.sql` salió ❌: otra política
> creada a mano dejaba leer las peticiones a cualquier cuenta con sesión. La
> fila 16 no la ve porque su condición no es literalmente `true`. La cerró la
> versión actual de `cerrar-politicas-abiertas.sql`, corrida el 25-12-2026;
> después, la fila 10 de `peticiones-contacto.sql` salió ✅ (ver
> [`supabase/README.md`](../../supabase/README.md), «Pendientes»).
>
> ⚠️ **Nunca agregues la columna `referrer` a mano ni corras sólo una parte del
> script:** con la función antigua, en cuanto exista la columna, cualquiera sin
> sesión podría leer las estadísticas de las peticiones de oración. Si el panel
> o los logs muestran `42703 … referrer` o `PGRST204 … referrer`, la solución
> es correr el script completo.

### 4.1 Cómo correr un script en Supabase Studio

1. **Proyecto correcto.** El `<ref>` de la URL de Studio
   (`supabase.com/dashboard/project/<ref>`) debe coincidir con
   `NEXT_PUBLIC_SUPABASE_URL` de Vercel → Settings → Environment Variables
   (Production).
2. **SQL Editor** → consulta nueva (rol `postgres`) → pega el archivo
   **completo**.
3. **No dejes nada seleccionado.** Si hay texto seleccionado, Studio corre sólo
   esa parte. Haz clic en cualquier línea para quitar la selección.
4. **Run.** Studio advierte que la consulta trae operaciones destructivas: son
   los `drop policy` / `drop constraint` con que el script reemplaza sus
   propias reglas en la misma ejecución. Es esperado: confirma.
5. Si aparece un error en vez de la tabla de resultados, **no se aplicó nada**:
   copia el error completo. Si una fila dice ❌, copia su texto completo y **no
   sigas con el deploy** hasta resolverlo.

### 4.2 SQL (antes del deploy)

**`reparacion-2026-12.sql`: lee todas las filas.**

- **Error «REPARACIÓN DETENIDA» en vez de la tabla:** no se aplicó nada (ni
  siquiera lo de la analítica). La tabla `perfiles` de producción no calza con
  la función que crea el perfil de cada cuenta nueva, y con ella nadie podría
  crearse una cuenta. Copia el mensaje completo y no sigas.
- **Filas 1 a 11**, igual que en la primera pasada: todas ✅, salvo dos que
  pueden decir ⚠️ y que no se pasan por alto (las pruebas «sin sesión» ahora
  confirman que de verdad actuaron como visitante: si una dice «❌ No se pudo
  actuar como anon», la prueba no se hizo; copia el texto). La **fila 5**
  cambió de nombre y de prueba: «Un visitante no puede elegir la fecha de una
  visita» sólo revisa permisos (ya no inserta una fecha de 2099): ✅ «OK (la
  pone la base de datos)»; ❌ «Pueden enviar la fecha: …» (quedó el INSERT
  de tabla) o «Falta la política que limita la fecha».
  - **Fila 7** (Impacto funciona para un admin): ⚠️ si no hay ningún perfil
    admin o pastor **activo** con el cual probar; la prueba no se hizo.
  - **Fila 11** (borrado automático): ⚠️ si pg_cron no está activo o las
    tareas no quedaron programadas. **Entonces el borrado a los 12 meses NO
    está funcionando** (lo promete el RAT, AT-01): activa pg_cron en
    Integrations → Cron y vuelve a correr el script.
- **Fila 12** (cuentas nuevas inactivas): ✅ si cada cuenta nueva nace sin
  acceso al panel. Un ❌ dice qué falta (el valor por defecto de
  `perfiles.activo`, el trigger de `auth.users`, la función
  `crear_perfil_nuevo()` u otro trigger que también crea perfiles).
- **Fila 13** (solicitud de visita demasiado larga): ✅ OK (rechazada). La
  base de datos aplica los mismos largos máximos que `/api/visita`.
- **Fila 14** (visita con datos demasiado largos): ✅ OK (rechazada). Lo mismo
  para `page_views` y `page_events`, con los topes de `/api/signal`.
- **Fila 15, ℹ️ «Cuentas activas del panel»:** sólo informa. Lista cada
  cuenta con acceso (correo · rol · desde cuándo). Revísala: si no reconoces
  alguna, desactívala en el panel → **Usuarios y Roles**. Una cuenta creada
  por el registro abierto aparecería aquí como `lider`.
- **Fila 16** (Permisos abiertos que no deberían existir): sólo revisa, no
  cambia nada. ✅ si las únicas políticas abiertas a cualquiera son la
  lectura pública de noticias, eventos, clasificados y la configuración del
  sitio. Si `peticiones_insert_publico` sigue en su versión anterior, el ✅
  lo agrega: se cierra volviendo a correr `security-hardening-rls.sql` o
  corriendo `peticiones-contacto.sql` (abajo) o
  `cerrar-politicas-abiertas.sql`. ⚠️ lista las políticas abiertas (o las de
  `audit_log` distintas de `audit_read`) que dejó un script antiguo vuelto a
  correr o que se crearon a mano: ciérralas como dice `supabase/README.md`
  («Nunca en la base actual»). Las cinco que salieron en producción el
  24-12-2026 las cierra `cerrar-politicas-abiertas.sql`. Sólo ve las
  condiciones que son literalmente `true`: las que dejan pasar a cualquier
  cuenta con sesión sin mirar el rol (como `auth.role() = 'authenticated'`)
  las busca la fila 9 de `cerrar-politicas-abiertas.sql`.
- **Fila 17** ("Quiero visitar": un envío directo sólo llena las columnas
  del formulario): ✅ OK (rechazado). Con la llave pública sólo se pueden
  enviar `nombre`, `telefono`, `cuando`, `mensaje` y `atendido`, no el `id`
  ni la fecha. ❌ «Un envío directo puede llenar otras columnas: …» o «… se
  puede elegir el id de una solicitud»: quedó el permiso de INSERT sobre toda
  la tabla.
- **Fila 18** ("Quiero visitar": se rechaza un «cuándo» que el formulario
  no ofrece): ✅ OK (rechazado). La política `visitas_insert_publico` sólo
  acepta un «cuándo» vacío o de `CUANDO_VALIDOS` (`app/api/visita/route.ts`).
  ❌ «Se aceptó cuando = '__proto__'».
- **Fila 19** (Analítica: un envío directo sólo llena las columnas de
  `/api/signal`): ✅ «OK (no elige el id ni la fecha)» si `anon` y
  `authenticated` pueden enviar exactamente las columnas de `/api/signal` en
  `page_views` y `page_events` (ni una de más ni una de menos) y no pueden
  elegir el `id`. ❌ «un envío directo puede llenar otras columnas: …» (quedó
  el INSERT sobre toda la tabla, o alguien dio otra columna a mano; también
  sale con un `id` GENERATED ALWAYS concedido a mano, aunque ése no se pueda
  elegir), «faltan permisos que /api/signal necesita: …» (cada visita
  fallaría con `42501`) o «con la llave pública se puede elegir el id de …».

Resumen: filas 1 a 14 en ✅ (la 7 y la 11 pueden decir ⚠️, como arriba), la
15 en ℹ️ y la 16 a 19 en ✅.

> **Permiso de INSERT por columna.** `page_views` y `page_events` (`anon` y
> `authenticated`), `visitas_contacto` (sólo `anon`) y `peticiones_oracion`
> (`anon` y `authenticated`) aceptan sólo las columnas que mandan
> `/api/signal`, `/api/visita` y `/api/peticion`. Si una ruta empieza a
> enviar una columna nueva, agrégala a su `grant insert (…)` en el script (y
> a la lista de su fila del diagnóstico) antes del deploy: si no, **cada
> envío falla** con `42501` en los logs `[signal]`, `[visita]` o
> `[peticion]` (502 al visitante en los formularios; en la analítica la
> ruta igual responde 204 y la visita se pierde). Los tests
> `signal-columnas`, `visita-route` y `peticion-route` comparan cada grant
> con lo que inserta su ruta y con la lista de su fila del diagnóstico.

**`peticiones-contacto.sql` (primera vez):** las filas 1 a 14 en ✅, la 15
en ℹ️ (cuántas peticiones antiguas superan los topes; siguen funcionando) y
la 16 en ✅ (un envío directo no elige el `id`). La 13 confirma que la
política es `leido is false`: rechaza `leido = true` y `leido = NULL`.
Excepciones: la 8 y la 11 dicen ⚠️ si no hay ningún perfil admin, pastor ni
intercesión activo con el cual probar, y la 12 dice ⚠️ si la tabla tiene
otros triggers propios (revisa qué hace cada uno). Significado de cada fila:
[`PETICIONES.md` §6](../modules/PETICIONES.md#6-base-de-datos).

### 4.3 Cerrar el registro abierto (Supabase → Authentication)

**Hecho el 26-12-2026:** Supabase responde `disable_signup: true` y
`anonymous_users: false` (`GET /auth/v1/settings`). Los pasos quedan por si
hay que revisarlo de nuevo.

- **Authentication → Sign In / Providers:** desactiva **«Allow new users to
  sign up»** y, si estuviera activo, **«Allow anonymous sign-ins»**. Guarda.
  La llave anónima del sitio es pública: con el registro abierto, cualquiera
  puede crearse una cuenta. Desde la re-ejecución del script esas cuentas
  nacen sin acceso, pero igual no deben poder crearse.
- **Cuentas del equipo:** se siguen creando en Authentication → Users → Add
  user. Nacen **inactivas**: un admin las activa y les asigna el rol en el
  panel → **Usuarios y Roles**. Mientras tanto, el login responde que la
  cuenta todavía no está activa.

### 4.4 Deploy

Publica el commit. En Vercel → **Deployments**, espera a que el deploy de
**ese** commit diga **Ready** y esté marcado como **Production** (el actual).
Antes de eso el sitio sigue con el código anterior: no hagas todavía las
pruebas de 4.5.

### 4.5 Verificación de punta a punta (con el commit nuevo ya en Production)

1. **Visitas.** Abre **https://www.ccmieles.cl** (no una URL `*.vercel.app` ni
   `localhost`: esas visitas se descartan) en un navegador normal y recorre 2-3
   páginas. En el panel: **Dashboard** → "Visitas hoy" mayor que 0 y, en
   "Estado del sistema", "Analítica: Operativo"; **Analíticas** → "Visitas
   hoy" mayor que 0; **Impacto del Ministerio** carga sin error.
2. **Cloudflare.** En esa misma pestaña: DevTools (F12) → **Network** →
   filtra por `signal` → abre una petición `POST /api/signal` → **Headers** →
   Response Headers → `x-ccm-geo`:
   - `cloudflare` → la conexión llegó desde una IP de Cloudflare y se usaron
     sus cabeceras (IP real para el rate-limit, país y ciudad). Es lo esperado
     en `www.ccmieles.cl`.
   - `vercel` → se usó lo que entrega Vercel: el dominio está en "DNS only"
     (nube gris), entraste por `*.vercel.app`, o la lista de rangos de
     `src/utils/ip-cloudflare.ts` quedó desactualizada
     ([`ANALITICA.md` §5](../modules/ANALITICA.md#5-cloudflare-delante-de-vercel)).
   - Sin la cabecera → todavía responde el deploy anterior (vuelve a 4.4) o
     la respuesta no viene de Vercel (un bloqueo de Cloudflare, ver 4.6).

   También desde una terminal, sin registrar nada (ese User-Agent se descarta
   como bot): `curl -si -X POST -A verificacion-bot https://www.ccmieles.cl/api/signal`
   (en Windows PowerShell, `curl.exe`). Debe responder 204 con
   `x-ccm-geo: cloudflare`. Sin `www` responde 308 (la redirección al host
   canónico), sin `x-ccm-geo`: no prueba nada. Si responde 403 con
   `cf-mitigated: challenge`, Cloudflare desafió a curl por parecer un bot: no es una falla si DevTools
   ya mostró `x-ccm-geo: cloudflare` desde el navegador.
3. **País** (opcional), en el SQL Editor:
   ```sql
   select count(*) as visitas, max(creado_at) as ultima,
          count(*) filter (where country is not null) as con_pais
   from public.page_views
   where creado_at > now() - interval '15 minutes';
   ```
   `visitas` y `con_pais` deben ser mayores que 0 (si no, ver 4.6).
4. **"Quiero visitar".** En https://www.ccmieles.cl/visita envía una solicitud con
   un nombre de prueba fácil de reconocer (p. ej. `Prueba CCM`). Espera **más
   de 3 segundos** desde que abriste la página antes de enviar: un envío más
   rápido se descarta como bot, aunque la pantalla diga que salió bien, y deja
   en Vercel → Logs la línea `[visita] descarte por tiempo` (en la petición de
   oración, `[peticion] descarte por tiempo`). Debe aparecer en el panel →
   **Quiero visitar**. Después bórrala en el SQL Editor:
   ```sql
   delete from public.visitas_contacto
   where nombre = 'Prueba CCM'
   returning id, nombre, created_at;
   ```
   Debe devolver sólo tu solicitud de prueba.
5. **Petición de oración.** En https://www.ccmieles.cl/oracion-peticion envía una
   petición de prueba (también esperando más de 3 s), si quieres marcando la
   casilla de contacto con tu propio WhatsApp o correo. Debe aparecer en el
   panel → **Peticiones** (con «Pidió contacto» y los botones WhatsApp y
   Correo si dejaste contacto). Si el aviso por correo está configurado
   ([`PETICIONES.md` §5](../modules/PETICIONES.md#5-aviso-por-correo)),
   también llega el correo. Para borrarla:
   ```sql
   delete from public.peticiones_oracion
   where nombre = 'Prueba CCM'
   returning id, nombre;
   ```

### 4.6 Si las visitas siguen en 0

1. **Vercel → Logs**, filtra por `[signal]`. Cada línea es un error, casi
   siempre de la base de datos y con su código:
   - `42703` o `PGRST204` → falta una columna: corre el script completo.
   - `42501` → permisos (RLS o el permiso de INSERT por columna): corre el
     script completo y revisa las filas 5 y 19. Si `/api/signal` envía una
     columna nueva, falta agregarla a su `grant insert (…)` (§4.2).
   - `23514` → un valor superó un largo máximo: copia la línea y avisa.
2. **Sin ninguna línea `[signal]`**, confirma que las señales llegan: filtra
   por `/api/signal` (cada visita deja un `POST /api/signal` con 204). Si no
   aparece ninguna, no están llegando a Vercel:
   - Cloudflare → **Security → Events**: busca eventos sobre `POST
     /api/signal`. Si hay bloqueos o desafíos (Bot Fight Mode, reglas WAF,
     Managed Challenge, "Under Attack"), excluye `/api/*` de esa regla o
     desactívala: el tracker no puede resolver un desafío. Bot Fight Mode no
     admite excepciones (una regla WAF con Skip no lo salta): si es él,
     desactívalo (Security → Settings, filtro «Bot traffic»; en el panel
     antiguo, Security → Bots). En DevTools se ve como un 403 o una respuesta
     con `cf-mitigated: challenge`.
   - Cloudflare → **Caching → Cache Rules** (y Page Rules, si quedan):
     ninguna regla "Cache Everything" puede cubrir `/api/*` ni `/admin*`. Una
     respuesta guardada en caché no llega a Vercel y puede mostrar datos del
     panel a quien no corresponde.
3. **Visitas sin país o sin ciudad.** Cloudflare → **Network → IP
   Geolocation** activa (sin ella `con_pais` queda en 0). La ciudad sólo llega
   con **Managed Transforms → «Add visitor location headers»** (Rules →
   Settings; en el panel antiguo, Rules → Transform Rules); sin ella queda
   vacía, a propósito.
4. **A los 2-3 días**, compara las visitas por día con Vercel → Analytics:
   deben ser del mismo orden. Si quedan muy por debajo, vuelve al punto 1.

> En desarrollo (`next dev`), las visitas locales **no** se registran: `.env.local`
> apunta a la base de producción. Para probar el tracker en local, define
> `TRACK_LOCAL=1`.

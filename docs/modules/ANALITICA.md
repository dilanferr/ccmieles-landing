# Módulo de Analítica (visitas, Dashboard, Analíticas e Impacto)

Analítica de primera parte del sitio público: registra vistas de página y
eventos de interacción sin cookies ni IP, y alimenta tres pantallas del panel.
Guía para el equipo de comunicación (UTMs) y pasos de puesta en marcha:
[`docs/analytics/TRACKING-AND-UTMS.md`](../analytics/TRACKING-AND-UTMS.md).

---

## 1. Flujo

```
PageTracker.tsx / track.ts ──POST──▶ /api/signal ──insert (anon)──▶ page_views / page_events
                                                                        │
          Dashboard, Analíticas ◀── select con sesión (RLS) ────────────┤
          Impacto ◀── /api/impacto ◀── RPC fn_get_impacto_stats ────────┘
                                        (security definer, sólo admin/pastor)
```

- **`app/components/PageTracker.tsx`**: una `page_view` por ruta y el tiempo de
  permanencia como evento `duration` (con `sendBeacon`). El origen (referrer y
  UTM) va **sólo en la primera vista** de la sesión.
- **`app/components/track.ts`**: eventos (`visit_plan_click`, `testimonio_play`,
  `share`…) y el `session_id` por pestaña. Si el navegador bloquea
  `sessionStorage`, todo sigue en memoria: el tracking nunca rompe la página.
- **`app/api/signal/route.ts`** (alias `/api/track`): filtra orígenes, bots y
  abuso, valida la ruta, recorta el referrer al sitio, agrega país/ciudad y
  escribe con el cliente anónimo. Responde 204 aunque falle la BD (429 al
  pasar un límite); los errores quedan en los logs de Vercel con `[signal]`.
  La cabecera `x-ccm-geo` de la respuesta dice de dónde salió la ubicación
  (§5).

### Qué se guarda (minimización)

- **Ruta validada.** `path` tiene que ser una ruta del sitio: empieza con `/` y
  no con `//` (eso sería otro dominio). Si no, la señal se descarta entera
  (además, `__proto__` o `constructor` romperían los paneles, que agrupan por
  ruta; ver §6). Se guardan hasta 200 caracteres.
- **Del referrer, sólo el sitio.** Se guarda `esquema://host/`
  (`https://mail.google.com/`), nunca la ruta ni la consulta, que pueden traer
  búsquedas, correos o tokens de la persona; el origen del tráfico sólo usa el
  dominio. No se usa `URL.origin`: para `android-app://…` vale `"null"`, y
  `fuente-trafico.ts` reconoce las apps por ese host.
- **Sin IP.** La IP sólo sirve para el rate-limit en memoria; no se guarda.
- **Largos máximos también en la BD.** `page_views`, `page_events` y
  `visitas_contacto` tienen un CHECK (`page_views_largos`,
  `page_events_largos`, `visitas_contacto_largos`) con el largo máximo de cada
  texto, el mismo que ya recortan `/api/signal` y `/api/visita`: con la llave
  pública se puede insertar sin pasar por la app. Única holgura: `meta`, que
  la ruta corta en 1000 caracteres de JSON compacto y la BD en 4000 (Postgres
  lo devuelve como texto con espacios). Se crean `NOT VALID`: no revisan las
  filas antiguas, sí todas las nuevas. Las rutas recortan con `recortar()`
  (`src/utils/texto.ts`): quita los espacios de los extremos de todo campo de
  texto (ruta, sesión, dispositivo, nombre del evento, referrer y UTM) y nunca
  corta un emoji por la mitad (un sustituto suelto hace fallar el insert). En
  "Quiero visitar" cada campo tiene además ese tope como `maxLength`
  (nombre 80, teléfono 20, mensaje 500; «cuándo» es una lista cerrada).
- **Vacío es `null`.** En `/api/signal`, un texto opcional (sesión,
  dispositivo, referrer, UTM) que no es texto, o que queda vacío al quitarle
  los espacios de los extremos (también tabs, saltos de línea o NBSP), se
  guarda como `null`, nunca como `""` ni como `String(v)`. Un evento
  (`type: "event"`) cuyo `name` falta, no es texto o queda vacío se descarta
  entero (204, no se guarda) antes del límite por sesión: antes se guardaba
  como `page_view` e inflaba las visitas. La ruta nunca queda vacía (empieza
  con `/`). `session_id` sigue siendo opcional (sin él, sólo aplica el
  límite por IP).
- **Eventos.** `page_view` (y `duration`, el tiempo en la página),
  `visit_plan_click` («Cómo llegar» del footer, de /nosotros y de los
  eventos, y cualquier botón externo de `PageHeader` o del cierre de los
  ministerios, `ministry/CtaFinal.tsx`), `event_interest` (ver un evento o
  agregarlo al calendario), `event_gallery_open` (galería de un evento),
  `testimonio_play`, `share`, `social_click` (redes del footer) y
  `contact_click` (correo del footer). Si se agrega o cambia uno, actualizar
  también el RAT (AT-01) y la Política de Privacidad (§2), que los nombran.

## 2. Lógica pura y pruebas (Vitest)

| Módulo | Qué decide | Prueba |
|---|---|---|
| `src/utils/visitante.ts` | IP para el rate-limit, país/ciudad con la regla de confianza de §5 (`origenGeo`, la rama que informa `x-ccm-geo`), filtro de bots | `visitante.test.ts` |
| `src/utils/ip-cloudflare.ts` | Si la IP que se conectó a Vercel es de Cloudflare: IPv4, IPv6 y sus formatos; que cada rango publicado se lea bien | `ip-cloudflare.test.ts` |
| `_components/fuente-trafico.ts` | Origen de cada sesión (UTM primero, luego el dominio), con las mismas reglas del RPC; `resumenFuentes` (top y total de todas las sesiones; cada `n` pasa por `cuenta()`, así que un `null` o un texto del RPC nunca deja `NaN`) | `fuente-trafico.test.ts` |
| `_components/analitica-estado.ts` | Estado de la analítica (ok / inactiva / sin visitas / sin tabla / error), días calendario de Chile (§6) y la lectura robusta de lo que llega de la BD o del RPC (§6): `cuenta`, `textoDe`, `filasDe`; `paginasMasVistas` (las filas sin ruta se juntan en una con `path: null`, que el panel muestra como `SIN_RUTA`, «(sin ruta)», vía `etiquetaRuta`); `vistasPorRuta` y `sumarPorEtiqueta` (los usa `/api/impacto`); `esMuestraParcial` (la muestra llegó al tope de filas y el conteo es mayor); `agruparDispositivos` (suma los desconocidos en un solo «Otro») y `valorPropio` (sólo claves propias) | `analitica-estado.test.ts` |
| `app/api/impacto/route.ts` | Acceso (401 sin sesión, 403 salvo admin/pastor); que un RPC con `path` null, conteos null o de texto, o listas que no son arreglos responda 200 sin `null`/`NaN`; `data` que no es objeto = sin datos; errores del RPC (`sinTabla` o 500 con el código) | `impacto-route.test.ts` |
| `_components/permisos-panel.ts` | RBAC del panel (`ROLES_TOTALES`, `ACCESO_EXTRA`, `puedeVer`, `esRol`): la única fuente de qué pestañas abre cada rol; la usan el menú de `AdminShell`, los atajos del Dashboard y Usuarios y Roles. También los nombres visibles (`ETIQUETA_ROL`, `ETIQUETA_PESTANA`, en el orden del menú), `pestanasDeRol` y `resumenAcceso` («Acceso total», las pestañas del rol separadas por «·», o «Sin acceso al panel») | `permisos-panel.test.ts`, `usuarios-roles.test.ts` |
| `app/api/signal/route.ts` | Que cada columna que inserta exista en `supabase/*.sql` y que el `grant insert (…)` de `reparacion-2026-12.sql` para `anon` y `authenticated` sea exactamente esas columnas (ni una de más ni una de menos) y las de las dos listas de la fila 19 del diagnóstico, con el INSERT de tabla quitado, nunca devuelto entero ni vuelto a quitar después del grant; ubicación con y sin Cloudflare; `x-ccm-geo` en toda respuesta (descartes y 429 incluidos); filtros (bots, orígenes, rutas, límite por sesión, `meta` grande); limpieza (referrer, UTM, duración, espacios de ruta, nombre, sesión y dispositivo); evento sin nombre descartado; textos opcionales vacíos o que no son texto → `null` | `signal-columnas.test.ts` |
| `app/api/visita/route.ts` | Anti-spam de "Quiero visitar": tiempo de llenado (`dt` ≥ 3 s, sin tope), formularios antiguos sin `dt`, 3 envíos por minuto por IP; topes de largo sin cortar un emoji; «cuándo» fuera de la lista → 400 `cuando-invalido`; que el `grant insert (…)` de `reparacion-2026-12.sql` para `anon` sea exactamente lo que inserta la ruta y la lista de la fila 17 del diagnóstico, y que `visitas_insert_publico` acepte los mismos «cuándo» que `CUANDO_VALIDOS`; logs de un insert fallido sin datos de la persona (`errorParaLog`, `causa`) | `visita-route.test.ts` |
| `src/utils/error-bd.ts` | Qué se loguea de un error de la BD en `/api/visita` y `/api/peticion`: el código y, sólo si no copia valores, el mensaje | `error-bd.test.ts` |
| `src/utils/csv.ts` | CSV del panel ("Quiero visitar" y Peticiones): BOM y celdas neutralizadas contra fórmulas | `csv.test.ts` |
| `src/utils/limite-ip.ts` | `crearLimitador()`, el límite por IP en memoria de `/api/visita` y `/api/peticion` (cada una con el suyo): ventana deslizante y poda del `Map` sobre `maxClaves` | `limite-ip.test.ts` |
| `src/utils/texto.ts` | `recortar()`: quita espacios de los extremos y acota a `n` unidades UTF-16 (como `maxLength`) sin dejar un sustituto suelto | `texto.test.ts` |

**Tiempo de llenado** (`/api/visita` y `/api/peticion`): el formulario manda
`dt` = el mayor entre el tiempo de reloj desde que se montó y
`performance.now()` (desde que empezó a cargar la página; un ajuste del reloj
hacia atrás no lo achica). Bajo 3 s se descarta en silencio y queda en los
logs `[visita] descarte por tiempo` o `[peticion] descarte por tiempo`, sin
datos de la persona.

`fuente-trafico.ts` y el CTE `fuentes` de `fn_get_impacto_stats` deben decir lo
mismo: `fuente-trafico.test.ts` compara ambas listas de reglas y falla si
divergen. Las pruebas de las peticiones de oración están en
[`PETICIONES.md`](PETICIONES.md#9-pruebas).

```
npx vitest run tests/unit/visitante.test.ts tests/unit/ip-cloudflare.test.ts tests/unit/fuente-trafico.test.ts tests/unit/analitica-estado.test.ts tests/unit/impacto-route.test.ts tests/unit/permisos-panel.test.ts tests/unit/usuarios-roles.test.ts tests/unit/signal-columnas.test.ts tests/unit/visita-route.test.ts tests/unit/error-bd.test.ts tests/unit/csv.test.ts tests/unit/limite-ip.test.ts tests/unit/texto.test.ts
```

## 3. Base de datos

Script vigente: **`supabase/reparacion-2026-12.sql`** (idempotente; trae un
diagnóstico al final). Reemplaza a los scripts anteriores de impacto/analítica,
que se eliminaron porque volver a correrlos reabría los problemas de la §4.
En producción se aplicó por primera vez el 13-12-2026, cuando su diagnóstico
tenía 11 filas (todas ✅). La versión actual agrega las cuentas nuevas
inactivas, los largos máximos, el INSERT por columna en la analítica y en
"Quiero visitar", la lista de «cuándo» de "Quiero visitar", y las filas 12 a
19 del diagnóstico (la 5 ahora revisa que no se pueda enviar la fecha);
volver a correrlo es seguro (lo ya aplicado queda igual). Esperado: filas 1
a 14 en ✅ (la 7 y la 11 pueden decir ⚠️), la 15 en ℹ️ y la 16 a 19 en ✅.

- **Orden**: primero el SQL y después el código, que inserta columnas que sólo
  crea el script. Pasos y lectura de cada fila del diagnóstico:
  `TRACKING-AND-UTMS.md` §4.
- ⚠️ **Nunca agregues la columna `referrer` a mano ni corras sólo una parte
  del script**: con la función antigua, en cuanto exista la columna,
  cualquiera sin sesión podría leer las estadísticas de las peticiones de
  oración. Si el panel o los logs muestran `42703 … referrer` o
  `PGRST204 … referrer`, la solución es correr el script completo.
- **`page_views` / `page_events`**: insertar es público pero sólo con la fecha
  actual (`creado_at` lo pone la BD; la RLS rechaza otras). El permiso de
  INSERT es **por columna**, para `anon` y `authenticated`: sólo las que
  envía `/api/signal` (`page_views`: `path`, `session_id`, `referrer`,
  `device`, `country`, `city`, `duration_ms`, `utm_source`, `utm_medium`,
  `utm_campaign`; `page_events`: `path`, `session_id`, `referrer`, `device`,
  `country`, `city`, `name`, `meta`). Con la llave pública no se elige el
  `id` (ocupar los próximos haría que las visitas reales fallaran con 23505
  mientras la ruta responde 204) ni la fecha; lo revisan las filas 5 y 19
  del diagnóstico. Aun así, cualquiera puede insertar directo filas con esas
  columnas sin pasar por `/api/signal` ni por su límite: las cifras sirven
  para ver tendencias, no contra alguien que quiera inflarlas. Leer `page_views`
  requiere un usuario activo del panel (`mi_rol()` no nulo). `page_events` no
  tiene política de lectura: sólo la lee el RPC.
- **`visitas_contacto` ("Quiero visitar")**: insertar sólo como `anon` (la
  ruta no usa sesión) y con la política `visitas_insert_publico`: sin marcar
  como atendida, con la fecha actual (±5 min) y con `cuando` vacío o de la
  lista `CUANDO_VALIDOS` de `app/api/visita/route.ts` (`proximo-miercoles`,
  `proximo-viernes`, `proximo-domingo`, `cualquier-dia`; la ruta responde 400
  `cuando-invalido` con otro valor). Si esa lista cambia, cambia también la
  política. El permiso de INSERT es **por columna** (`nombre`, `telefono`,
  `cuando`, `mensaje`, `atendido`), sólo para `anon`: con la llave pública no
  se elige el `id` ni la fecha. Leen, marcan y borran sólo admin y pastor.
  El formulario pide no incluir datos de salud ni otros datos sensibles en
  el mensaje (texto bajo el campo) y abre la Política en una pestaña nueva
  (navegar desmontaría el formulario). El CSV del panel usa
  `src/utils/csv.ts` y los logs de la ruta, `src/utils/error-bd.ts` (ver
  [`PETICIONES.md`](PETICIONES.md), que comparte ambos).
- **Cuentas del panel**: como basta `mi_rol()` no nulo (cualquier rol, con
  `perfiles.activo = true`) para leer `page_views`, cada cuenta nueva nace
  **inactiva**: `perfiles.activo` es falso por defecto y `crear_perfil_nuevo()`
  lo inserta así (lo verifica la fila 12 del diagnóstico). Antes nacía activa
  como `lider`. Un admin la activa y le da el rol en el panel → Usuarios y
  Roles. Antes de reemplazar esa función, el script revisa que `perfiles`
  calce con ella (columnas, obligatorias sin valor por defecto, un `EXPLAIN`
  del insert); si no, se detiene con «REPARACIÓN DETENIDA» sin aplicar nada,
  porque con una función rota nadie podría crearse una cuenta. La fila 15
  (ℹ️) lista las cuentas activas, para desactivar cualquiera desconocida.
  La fila 16 («Permisos abiertos que no deberían existir») sólo revisa: ⚠️
  lista las políticas abiertas a cualquiera (o de `audit_log` distintas de
  `audit_read`) que dejó un script antiguo vuelto a correr; se cierran como
  dice `supabase/README.md` («Nunca en la base actual»).
  Además, en Supabase → Authentication →
  Sign In / Providers deben estar **desactivados** «Allow new users to sign
  up» y «Allow anonymous sign-ins» (lo están desde el 26-12-2026): la llave
  anónima es pública, así que con el registro abierto cualquiera podría
  crearse una cuenta.
- **`fn_get_impacto_stats(dias)`**: sin `EXECUTE` para `anon` y con
  `coalesce(mi_rol(), '')` en el bloqueo (ver §4).
- **Retención**: tareas `retencion-page-views` y `retencion-page-events` de
  pg_cron borran lo que tenga más de 12 meses (RAT AT-01). Si la fila 11 del
  diagnóstico dice ⚠️, ese borrado **no** está corriendo.
- **Regla**: toda columna nueva que envíe el tracker va en un
  `alter table … add column if not exists`, no sólo en un `create table`. Y si
  cambia un largo en `/api/signal` o `/api/visita`, cambia también su CHECK
  (y las filas 13 y 14 del diagnóstico, que prueban el nombre de 81 y la ruta
  de 201 caracteres). Si `/api/signal`, `/api/visita` (o `/api/peticion`)
  empieza a enviar una columna nueva, agrégala a su `grant insert (…)` en el
  script (`reparacion-2026-12.sql` o `peticiones-contacto.sql`) y a la lista
  de su fila del diagnóstico (la 19 para la analítica, la 17 para "Quiero
  visitar", la 16 de peticiones): si no, cada envío falla con 42501 (en la
  analítica, en silencio: la ruta responde 204 y el error sólo queda en los
  logs `[signal]`). `signal-columnas.test.ts`, `visita-route.test.ts` y
  `peticion-route.test.ts` comparan cada grant con lo que inserta su ruta y
  con la lista de su fila del diagnóstico, y fallan si se desalinean. Si
  cambia `CUANDO_VALIDOS`, cambia también `visitas_insert_publico` (lo
  vigila `visita-route.test.ts`).

## 4. Incidente de diciembre de 2026

- **Qué pasó.** `page_views` en producción nunca tuvo `referrer`; `/api/signal`
  la envía desde agosto. Cada inserción fallaba (PGRST204) y no se guardó
  ninguna visita. Los scripts del repo la declaraban sólo dentro de un
  `create table if not exists`, que no hace nada si la tabla ya existe.
- **Por qué no se notó.** La ruta ignoraba el error y respondía 204; el
  Dashboard decidía "Analítica: Operativo" con un conteo HEAD que no distingue
  error de cero; Impacto convertía cualquier "does not exist" en "Activa el
  tracking".
- **Hallazgos en la misma revisión.** El RPC dejaba pasar a anónimos
  (`NULL not in (...)` no bloquea en un `IF`); `visitas_contacto` ("Quiero
  visitar") no existía; `servicios_semanales` era legible sin sesión; con el
  registro abierto de Supabase Auth cualquiera podía crearse una cuenta, y su
  perfil nacía activo como `lider` (veía la analítica y los servicios); y el
  largo de cada campo de `visitas_contacto`, `page_views` y `page_events` sólo
  lo limitaba la app.
- **Qué evita que se repita.** Los paneles muestran el error con su código
  (nunca "0 visitas"), la fecha de la última visita distingue "sin tráfico" de
  "registro roto", las rutas registran sus errores y `signal-columnas.test.ts`
  cruza el payload con los scripts.

## 5. Cloudflare delante de Vercel

El dominio pasa por el proxy de Cloudflare (proxy/CDN y seguridad). Cloudflare
termina el TLS: recibe la IP de cada visitante y el contenido de los
formularios en claro; por eso figura como procesador en el RAT (AT-01, AT-02 y
AT-09) y en la Política de Privacidad (§6).

Detrás del proxy, `x-real-ip`, `x-forwarded-for` y `x-vercel-ip-*` describen el
nodo de Cloudflare, no al visitante: la IP real llega en `cf-connecting-ip` y
el país en `cf-ipcountry`.

- **Regla de confianza.** `visitante.ts` sólo cree en las cabeceras `cf-*` si
  la IP que se conectó a Vercel (`x-real-ip`, o la primera de
  `x-forwarded-for`: Vercel las reescribe y quien llama no puede fijarlas)
  está en los rangos de Cloudflare y además viene `cf-connecting-ip`. Si no
  (p. ej. alguien que entra directo por `*.vercel.app`), usa lo que entrega
  Vercel: esas `cf-*` podrían ser inventadas, con otro país o con una IP
  distinta en cada envío para esquivar el rate-limit.
- **Cabecera `x-ccm-geo`.** Cada respuesta de `/api/signal`, también las que
  descartan la señal (bot, origen, ruta) y el 429, dice qué rama se usó:
  `cloudflare` (se creyó en las cabeceras `cf-*`) o `vercel`. La calcula
  `origenGeo()`, la misma decisión de `geoVisitante()` e `ipCliente()`. Así se
  comprueba en producción sin mirar la BD: DevTools → Network →
  `POST /api/signal` → Response Headers, o
  `curl -si -X POST -A verificacion-bot https://www.ccmieles.cl/api/signal` (en
  Windows PowerShell, `curl.exe`), que responde 204 y no guarda nada porque
  ese User-Agent se descarta como bot (pasos en
  `TRACKING-AND-UTMS.md` §4.5). No dice nada del visitante, sólo de dónde
  salió la ubicación. En `www.ccmieles.cl` debe decir `cloudflare`; `vercel` ahí
  significa dominio en "DNS only" o lista de rangos desactualizada.
- **Lista de rangos.** `RANGOS_CLOUDFLARE_IPV4` y `RANGOS_CLOUDFLARE_IPV6` en
  `src/utils/ip-cloudflare.ts`, copiados el 13-12-2026 de
  <https://www.cloudflare.com/ips-v4> y <https://www.cloudflare.com/ips-v6>.
  Cambian muy rara vez. **Para actualizarla:** compara ambas páginas con las
  listas, agrega o quita rangos, cambia la fecha del comentario del archivo y
  corre `npx vitest run tests/unit/ip-cloudflare.test.ts` (verifica que todos
  los rangos se lean). Señales de lista desactualizada: `x-ccm-geo: vercel`
  en `www.ccmieles.cl`, o el panel lleno de ciudades de nodos de Cloudflare (esas
  visitas se ubican con los datos de Vercel, que sólo ve el nodo).
- **Ubicación.** El país requiere **IP Geolocation** activa en Cloudflare
  (Network); sin ella `con_pais` queda en 0. La ciudad sólo llega si está
  activa la regla **Managed Transforms → "Add visitor location headers"**
  (Rules → Settings; en el panel antiguo, Rules → Transform Rules); sin ella
  queda vacía (mejor que la ciudad del nodo).
- Con el dominio en "DNS only" se vuelve a usar la geolocalización de Vercel
  sin cambiar código.

## 6. Datos que cualquiera puede escribir

Con la llave pública cualquiera puede registrar visitas, así que rutas, UTM,
dispositivos y `meta` son texto no confiable para los paneles:

- **Claves del prototipo.** Contar o traducir con un objeto `{}` y
  `dic[clave]` fallaba con `__proto__`, `constructor` o `toString`: devolvía
  miembros de `Object.prototype` en vez de un número o un texto, y el
  Dashboard o el ranking de Impacto no se podían dibujar. Ahora se cuenta con
  `Map` (`paginasMasVistas`, `fuentesPorSesion`, `vistasPorRuta`,
  `sumarPorEtiqueta`, `agruparDispositivos`) y se traduce sólo por claves
  propias (`fuenteDe` con los UTM; `valorPropio` con los ministerios de
  `/api/impacto` y los dispositivos; `esRol` con los roles de Usuarios y
  Roles). Además `/api/signal` descarta de entrada las
  rutas que no empiezan con `/`. Lo mismo vale para "Quiero visitar": la
  pestaña traduce el «cuándo» con un `Map` (`etiquetaCuando`), porque una
  fila con `cuando = '__proto__'` tumbaba todo el panel, y la política
  `visitas_insert_publico` ya sólo acepta los valores del formulario (fila 18
  del diagnóstico).
- **Columnas en `null` y conteos raros.** Con la llave pública se pueden
  insertar filas sin `path`, `device`, `city`, UTM, etc., y el RPC puede
  devolver conteos `null` o como texto (bigint). Por eso todo lo que llega de
  la BD o del RPC se lee con `cuenta()` (número finito y positivo; `"12"`
  vale 12; lo demás, 0), `textoDe()` (texto con algo más que espacios, o
  `null`) y `filasDe()` (sólo las filas que son objetos). Antes, una página
  con `path` null hacía lanzar `p.startsWith` en `/api/impacto` (500 en
  Impacto hasta borrar la fila): ahora `vistasPorRuta` la descarta. En
  Dashboard y Analíticas esas visitas se juntan en una fila «(sin ruta)»
  (`SIN_RUTA`); en Impacto, una fuente vacía es «Directo», un motivo vacío
  «Otros» y una ciudad o un día vacíos se descartan (`sumarPorEtiqueta`); un
  dispositivo vacío o desconocido cae en «Otro». Ninguna respuesta lleva
  `null`, `NaN` ni el texto `"null"` donde el panel espera un número o un
  texto (`impacto-route.test.ts`).
- **UTM largos.** `btrim()` recorta con un ciclo, no con una regex que tarda
  en proporción al cuadrado de los espacios seguidos.
- **Serie diaria a prueba de cambios de horario.** `diasCalendario()` (lo usa
  `/api/impacto`) arma los últimos días calendario de Chile avanzando por
  fecha. Restar 24 h repetía un día al terminar el horario de verano (abril:
  ese día dura 25 h) y se saltaba uno al empezar (septiembre: 23 h). Las
  claves `YYYY-MM-DD` son las mismas con que `fn_get_impacto_stats` agrupa en
  `America/Santiago`.

## 7. Marco legal

- La analítica está descrita en el RAT (AT-01) y en la Política de Privacidad
  (§2 y §6): si cambia lo que se guarda, un evento, un procesador o el plazo,
  se actualizan ambos. Lo mismo con los terceros que el navegador contacta
  según la CSP de `next.config.ts` (Cloudinary, YouTube, Unsplash y, desde
  que la CSP permite sus iframes, Google Maps en /nosotros): ver
  `TRACKING-AND-UTMS.md` §1.
- **Ley aplicable.** La Ley 21.719 entra en vigencia el **15-10-2027**: la
  Ley 21.855 (Diario Oficial, 23-11-2026) postergó la fecha original del
  1-12-2026. Hasta entonces rige la Ley 19.628. El diseño ya sigue la 21.719
  (minimización, plazos de retención, procesadores declarados). Los textos
  legales del sitio y del panel ya usan la fecha nueva; cualquier documento
  que diga «vigente desde el 1 de diciembre de 2026» está desactualizado.

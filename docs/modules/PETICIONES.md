# Módulo de Peticiones de Oración (contacto opcional y aviso por correo)

Recibe las peticiones de oración del formulario público
(`/oracion-peticion`), las guarda en `peticiones_oracion` y las muestra al
equipo pastoral en el panel → **Peticiones**. Desde diciembre de 2026 la
persona puede pedir que la contacten (WhatsApp/celular y/o correo), y cada
petición nueva puede avisarse por correo al equipo (vía Resend). Una petición
puede traer datos sensibles (salud, familia, fe): todo el módulo parte de ahí.

---

## 1. Flujo

```
PrayerForm.tsx ──POST──▶ /api/peticion ──insert (anon)──▶ peticiones_oracion
(/oracion-peticion)           │                                   │
                              │                                   ▼
                              │       Panel → Peticiones ◀── select con sesión (RLS:
                              │       (PeticionesModule.tsx)     admin, pastor, intercesión)
                              │
                              └── after() ──▶ aviso.ts ──▶ Resend ──▶ correo al equipo pastoral
```

- **`app/components/PrayerForm.tsx`**: el formulario. La casilla de contacto
  viene desmarcada; al marcarla aparecen los campos WhatsApp/celular y correo.
  Sin ella quedan ocultos y deshabilitados, y no se envían. Valida con la
  misma función que el servidor (§3) e indica qué campo corregir.
- **`app/api/peticion/route.ts`**: anti-spam (§4), validación (§3) e insert
  con el cliente anónimo. Responde `{ ok: true }` o un error: 400
  (`campos-incompletos`, `motivo-invalido`, `contacto-invalido`), 429 o 502
  (`insert-failed`). Sus logs llevan el prefijo `[peticion]` y nunca el
  nombre, la petición ni el contacto: de un error de la BD sólo el código y,
  si es uno cuyo mensaje no copia valores (RLS, CHECK, columna faltante…),
  también el mensaje (`errorParaLog()`); de algo lanzado, sólo el mensaje de
  un `Error` (`causa()`). Ambas están en `src/utils/error-bd.ts`, compartido
  con `/api/visita`. Un descarte por tiempo de llenado (§4) deja la línea
  `[peticion] descarte por tiempo`, sin datos de la persona.
- **Aviso por correo con `after()`** (de `next/server`; en Vercel alarga la
  función con `waitUntil`): corre **después** de responder, así que el correo
  nunca retrasa ni hace fallar el envío. Sólo se avisa una petición guardada
  (ni los descartes anti-spam ni los inserts fallidos). Si `after()` falla, la
  ruta responde ok igual: la petición ya quedó guardada y un error haría que la
  persona la enviara de nuevo.
- **Producción sin las columnas de contacto** (antes de correr el SQL de §6):
  si el insert con contacto falla por columna faltante (`PGRST204`/`42703`), se
  reintenta una sola vez sin el contacto y se loguea
  `[peticion] faltan columnas de contacto…`; el contacto igual llega en el
  correo. Sin contacto, la ruta sólo usa columnas que producción ya tiene.

## 2. Consentimiento

| Regla | Dónde se aplica |
|---|---|
| Sin la casilla marcada no se guarda (ni se valida) ningún dato de contacto | Formulario y `contactoDePeticion()` |
| Sólo `contactar: true` (booleano) es consentimiento: `"true"`, `"on"` o `1` no cuentan | `contactoDePeticion()` |
| Con la casilla, al menos un canal válido; lo que se escriba tiene que ser válido (si no: 400 `contacto-invalido`, sin guardar ni avisar, para que la persona lo corrija) | `contactoDePeticion()` y formulario |
| Hay contacto **si y sólo si** la persona aceptó: `acepta_contacto = (telefono is not null or correo is not null)` | CHECK `peticiones_contacto_consentido` (BD) |
| El equipo sólo puede cambiar `leido` (atendida / reabrir): no puede editar la petición ni agregar un contacto que la persona no dio | Permiso por columna (BD) |
| Leen las peticiones sólo admin, pastor e intercesión; sin sesión sólo se pueden enviar | RLS (`security-hardening-rls.sql`) |

El panel además ignora teléfono y correo de una fila sin `acepta_contacto`, y
el correo de aviso sólo los muestra con consentimiento.

## 3. Validación (`peticion-contacto.ts`)

Lógica pura en `app/(admin)/admin/_components/peticion-contacto.ts`: la usan
el formulario, `/api/peticion`, el aviso por correo y el panel (también arma
el CSV de peticiones, §7, con las celdas de `src/utils/csv.ts`).

- **La petición** (en la ruta): nombre y apellido obligatorios, hasta 80
  caracteres; descripción obligatoria, hasta 2000; motivo de la lista
  `MOTIVOS_ORACION` (Liberación, Sanidad, Consolación). La ruta recorta cada
  campo con `recortar()` de `src/utils/texto.ts`: quita los espacios de los
  extremos y, si el tope cae en medio de un emoji, lo deja fuera completo
  (cortarlo dejaría un sustituto suelto, texto que la BD rechaza en cada
  reintento). En el formulario cada campo tiene el mismo tope como
  `maxLength` (nombre y apellido 80, petición 2000, WhatsApp 30, correo 120),
  así que lo escrito no se corta en silencio.
- **WhatsApp / celular.** Se sanea con `normalizarTelefono()` de `wa.ts` (sólo
  dígitos con código de país; sin `+` se asume Chile: se quita el 0 troncal y
  se antepone 56) y se guarda como `56912345678`, listo para `wa.me`. Un
  número chileno debe quedar con **11 dígitos** (56 + 9): se rechazan un
  dígito de menos o de más, el formato antiguo de 8 dígitos, `0056…` y un
  extranjero escrito sin `+` (wa.ts le antepondría 56). Los extranjeros con
  `+` se aceptan (10 a 15 dígitos en total).
- **Correo.** En minúsculas, hasta 120 caracteres, una sola dirección con
  dominio y extensión de al menos 2 letras. Rechaza `Nombre <correo>`, listas
  separadas por coma o punto y coma, y comillas.
- **Caracteres invisibles y de control.** Antes de validar se quitan las
  marcas de formato Unicode (Cf: WhatsApp envuelve el número copiado en
  U+202A…U+202C o U+2066…U+2069; sin quitarlas, el `+` no se ve). Un correo
  con caracteres de control (Unicode Cc: NUL, DEL, U+0085…) no es válido: el
  CHECK de la BD no los excluye y llegarían a la tabla, al aviso y al CSV (un
  NUL, además, hace fallar el insert y la petición se pierde). Del teléfono
  sólo cuentan los dígitos.
- **Formulario.** Para decir qué campo corregir, evalúa cada uno con el otro
  fijado en un ejemplo válido: no repite las reglas por su cuenta.

## 4. Anti-spam

| Capa | Regla | Si no se cumple |
|---|---|---|
| Campo trampa | El campo oculto `website` debe venir vacío | Éxito falso: no guarda ni avisa |
| Tiempo de llenado | `dt` (cuánto estuvo abierto el formulario) de al menos 3 s; sin tope, porque dejar la pestaña abierta horas es normal. El navegador manda el mayor entre el tiempo de reloj desde que se montó el formulario y `performance.now()` (desde que empezó a cargar la página, inmune a un ajuste del reloj hacia atrás). Un formulario antiguo en caché que sólo manda `t` usa la regla anterior: entre 3 s y 2 h según el reloj del servidor | Éxito falso; log `[peticion] descarte por tiempo` |
| Límite por IP | 5 envíos por minuto por IP, en la memoria de cada instancia (best effort), con `crearLimitador()` de `src/utils/limite-ip.ts` (el mismo de `/api/visita`; poda las IPs vencidas sobre 5000) | 429: «Demasiados envíos…» |
| Largos en la BD | Trigger `peticiones_largos` (función `peticiones_largos_al_insertar()`), sólo al **insertar**, con los topes de la ruta (nombre, apellido y motivo 80; descripción 2000). Las peticiones antiguas más largas se siguen pudiendo marcar y reabrir | Falla el insert directo con la llave pública (23514, regla `peticiones_largos`) |
| Envío ya atendido | La política `peticiones_insert_publico` es `with check (leido is false)`: un envío directo no puede llegar marcado como atendido ni con `leido` vacío (NULL), que también lo dejaría fuera de las pendientes (el panel e Impacto cuentan `leido = false`) | Falla el insert (42501; con `leido` NOT NULL, un NULL da 23502) |
| Columnas del envío | Permiso de INSERT por columna: con la llave pública sólo se llenan las 8 columnas que manda la ruta (no el `id` ni `created_at`; ocupar los próximos `id` haría fallar los envíos reales con 23505) | Falla el insert (42501) |
| Tope de correos | 30 avisos por hora por instancia (§5) | Se guarda, pero sin correo |

Los descartes son silenciosos para no enseñarle la regla a un bot (sólo el de
tiempo deja una línea en los logs, sin datos, para ver si se descartan envíos
reales). La IP sale de `ipCliente()` (la real detrás de Cloudflare, ver
[`ANALITICA.md` §5](ANALITICA.md#5-cloudflare-delante-de-vercel)) y nunca se
guarda.

## 5. Aviso por correo

`app/api/peticion/aviso.ts` envía cada petición guardada al equipo pastoral
con la API de Resend. **Queda inactivo** (resultado `sin-configurar`, sin
logs) mientras falten la clave o los destinatarios.

| Variable (Vercel, Production) | Qué es |
|---|---|
| `RESEND_API_KEY` | Clave de la API de Resend (`re_…`), sólo con permiso de envío |
| `AVISO_PETICIONES_PARA` | Destinatarios separados por coma (también sirven `;`, espacios o saltos de línea). Acepta `Nombre <correo>`. Descarta los inválidos y los repetidos; máximo 10 |
| `AVISO_PETICIONES_DE` | Remitente de un dominio verificado en Resend, p. ej. `Peticiones CCM <contacto@ccmieles.cl>`. El aviso no define otra dirección de respuesta: «Responder» le escribe al remitente, así que conviene un buzón que exista. Si falta se usa `onboarding@resend.dev`, que **sólo entrega al dueño de la cuenta de Resend** |

- **Asunto fijo** (`🙏 Nueva petición de oración`), sin nombre ni contenido:
  el asunto se ve en notificaciones y bandejas compartidas.
- **Cuerpo:** nombre (o «Anónimo» si escribió «Anónimo», «N/N», «-»…),
  motivo, fecha y hora de Chile, la petición (con el HTML escapado) y, sólo si
  aceptó el contacto, su WhatsApp y/o correo con los botones «Escribir por
  WhatsApp» (saludo listo) y «Responder por correo» (la dirección va
  codificada: no puede sumar destinatarios ocultos). Cierra con el enlace al
  panel y una nota de confidencialidad.
- **Tope:** 30 correos por hora por instancia del servidor. Desde el 31 las
  peticiones se guardan igual, sin correo (`limitado`): un ataque al
  formulario no genera cientos de correos.
- **Plazo:** 10 s por envío. Nunca lanza un error (corre en `after()`):
  devuelve `enviado`, `sin-configurar`, `limitado` o `error`.
- **Logs:** nunca el contenido ni la clave. Sólo
  `[peticion] aviso por correo:` con el estado HTTP y el error de Resend (que
  no trae la petición), con la clave reemplazada por `[RESEND_API_KEY]`.

### Configurar Resend (una vez)

0. El RAT (AT-02) y la Política de Privacidad (§5 y §6) ya nombran a Resend
   y el aviso por correo (ver §8). Si cambias de proveedor o lo que se envía,
   actualízalos **antes** de activarlo.
1. Crea una cuenta en <https://resend.com> con un correo institucional de la
   iglesia, no uno personal.
2. **Domains → Add Domain** → `ccmieles.cl`.
3. Resend muestra registros DNS (MX y TXT de SPF en el subdominio `send`, TXT
   de DKIM en `resend._domainkey`). Agrégalos tal cual en Cloudflare →
   **DNS → Records**, con Proxy status **DNS only** (nube gris). No cambies
   los MX ni el SPF que ya tenga `ccmieles.cl` para recibir correo (hoy, los
   de Zoho Mail, que recibe `contacto@ccmieles.cl`): los de Resend van en
   otros nombres.
4. En Resend, **Verify DNS Records**: el dominio debe quedar **Verified**
   (puede tardar de minutos a horas).
5. **API Keys → Create API Key** con permiso **Sending access** (sólo envío),
   limitada al dominio `ccmieles.cl`. Se muestra una sola vez: pégala
   directamente en Vercel, nunca en el repo, chats ni correos.
6. Vercel → Settings → **Environment Variables**, entorno **Production**:
   `RESEND_API_KEY` (marcada como Sensitive), `AVISO_PETICIONES_PARA` =
   `contacto@ccmieles.cl` (lo decidió la iglesia el 25-12-2026) y
   `AVISO_PETICIONES_DE` = `Peticiones CCM <contacto@ccmieles.cl>` (el mismo
   buzón: si alguien responde el aviso, la respuesta vuelve al equipo y no
   rebota en una dirección que no existe en Zoho).
7. **Redeploy:** las variables sólo llegan a deploys nuevos (Deployments → el
   de Production → ⋯ → Redeploy).
8. **Prueba:** envía una petición de prueba
   ([`TRACKING-AND-UTMS.md` §4.5](../analytics/TRACKING-AND-UTMS.md)). Si el
   correo no llega en un par de minutos, revisa el spam, Vercel → Logs con el
   filtro `[peticion] aviso por correo` (p. ej. 403 si el dominio no está
   verificado, 422 si un destinatario no es válido) y Resend → Emails.

## 6. Base de datos

`supabase/peticiones-contacto.sql`, idempotente. Se corre completo, sin nada
seleccionado
([`TRACKING-AND-UTMS.md` §4.1](../analytics/TRACKING-AND-UTMS.md)), antes del
deploy; aun así el código tolera que todavía no se haya corrido (§1 y §7).

- Agrega a `peticiones_oracion` `acepta_contacto` (falso por defecto),
  `telefono` y `correo`, con `add column if not exists`.
- CHECK: `peticiones_contacto_consentido` (contacto ⇔ consentimiento),
  `peticiones_telefono_formato` (`^[0-9]{10,15}$`),
  `peticiones_correo_formato` (hasta 120 caracteres y formato de correo, con
  `collate "C"`: la regla no depende de la configuración regional de la base
  y nunca es más estricta que la app).
- **Largos máximos: trigger, no CHECK.** `peticiones_largos` es un trigger
  `before insert` (función `peticiones_largos_al_insertar()`) con los topes
  de la ruta: nombre, apellido y motivo hasta 80 caracteres, descripción
  hasta 2000. Rechaza con 23514 y la regla `peticiones_largos`, como un
  CHECK. No es un CHECK porque éste (aunque sea `NOT VALID`) se revisa en
  cada `update`: una petición antigua más larga ya no se podría marcar como
  atendida ni reabrir. Si una versión anterior del script creó el CHECK
  `peticiones_largos`, lo borra.
- **Permisos:** quita el `UPDATE` sobre toda la tabla a `anon` y
  `authenticated` y devuelve a `authenticated` sólo el de `leido`. Quién puede
  marcar (admin, pastor e intercesión) lo sigue decidiendo la política
  `peticiones_update_rol`. Quién lee no cambia.
- **Columnas del envío:** quita el `INSERT` sobre toda la tabla a `public`,
  `anon` y `authenticated` y lo devuelve a `anon` y `authenticated` sólo
  sobre las columnas que manda `/api/peticion`: `nombre`, `apellido`,
  `motivo`, `descripcion`, `leido`, `acepta_contacto`, `telefono` y `correo`.
  Así un envío directo no elige el `id` ni la fecha. **Regla:** si la ruta
  algún día envía una columna nueva, hay que agregarla a ese `grant` (si
  no, cada envío falla con 42501) y a la lista de la fila 16 del
  diagnóstico (si no, esa fila sale ❌ aunque todo funcione).
  `peticion-route.test.ts` compara el `grant` con lo que inserta la ruta y
  con la lista de la fila 16, y falla si se desalinean.
- **Envío público:** recrea `peticiones_insert_publico` como
  `with check (leido is false)` (la misma definición que
  `security-hardening-rls.sql`, la canónica: volver a correr ése no la
  abre): sin sesión sólo se envían peticiones pendientes, nunca una ya
  marcada como atendida ni con `leido` vacío (NULL). La ruta siempre manda
  `leido: false`. Antes borra cualquier otra política de INSERT de la tabla:
  se suman (OR), y una con `true`, como «Permitir a cualquiera enviar
  peticiones de oración» (creada a mano en producción, la listó la fila 16
  de `reparacion-2026-12.sql` el 24-12-2026), dejaba pasar lo que ésta
  rechaza y hacía salir ❌ la fila 13. `cerrar-politicas-abiertas.sql` hace
  lo mismo.
- Recarga el caché de la API. No borra peticiones (ver §10).

El diagnóstico revierte sus pruebas (no deja datos). Esperado: las filas 1 a
14 en ✅, la 15 en ℹ️ y la 16 en ✅, con tres excepciones que no se pasan por
alto:

| Fila | Esperado | Si no |
|---|---|---|
| 1. Columnas de contacto en peticiones_oracion | ✅ OK | ❌ «Faltan: …» |
| 2. Petición sin contacto (como hasta hoy) | ✅ OK | ❌ el formulario de siempre no puede guardar |
| 3. Petición con WhatsApp y correo (y un visitante no puede leerla) | ✅ OK | ❌ «Un visitante sin sesión puede leer las peticiones»: grave |
| 4. Se rechaza un teléfono sin consentimiento | ✅ OK (rechazado) | ❌ |
| 5. Se rechaza "contáctenme" sin teléfono ni correo | ✅ OK (rechazado) | ❌ |
| 6. Se rechaza un teléfono con formato inválido | ✅ OK (rechazado) | ❌ |
| 7. Se rechaza un correo con formato inválido | ✅ OK (rechazado) | ❌ |
| 8. El equipo pastoral ve el contacto en el panel | ✅ OK (y los roles probados; avisa si a alguno le falta un perfil activo) | ⚠️ si no hay ningún perfil admin, pastor ni intercesión **activo**: la prueba no se hizo |
| 9. Se rechaza una petición demasiado larga | ✅ OK (rechazada) | ❌ |
| 10. Una cuenta sin rol del panel no ve las peticiones | ✅ OK | ❌ «… puede leer las peticiones y su contacto»: grave. Lo causa otra política de lectura (las políticas se suman). Corre `cerrar-politicas-abiertas.sql`, que deja sólo las tres oficiales, y vuelve a correr este script |
| 11. El panel sólo puede marcar una petición como atendida | ✅ OK (marcan atendida, no editan el contacto) | ⚠️ igual que la 8; ❌ si un rol no puede marcar o sí puede editar el teléfono |
| 12. Ningún trigger copia la petición a otra tabla | ✅ OK (ninguno; no cuenta `peticiones_largos`, el del propio script) | ⚠️ lista los otros triggers propios de la tabla: revisa qué hace cada uno (uno podría copiar la petición o el contacto a otra tabla, o enviarlos fuera; un webhook de Supabase también es un trigger) |
| 13. Un envío directo no puede llegar ya marcado como atendido (ni sin marcar) | ✅ OK (rechazado: leido = true, leido = NULL): 42501 al insertar como visitante (con `leido` NOT NULL, el NULL puede dar 23502: igual de correcto) | ❌ «se guardó una petición ya marcada como atendida» o «… con leido vacío (NULL)»: la política sigue en una versión anterior |
| 14. Una petición antigua más larga se puede marcar y reabrir | ✅ OK (se marca y se reabre) | ❌ «… ya no se puede marcar»: una regla revisa cada update (p. ej. queda el CHECK antiguo) |
| 15. Peticiones antiguas más largas que los topes actuales | ℹ️ sólo informa: «Ninguna» o cuántas son (siguen funcionando: se leen, se marcan y se reabren) | ⚠️ si no se pudo contar |
| 16. Un envío directo sólo llena las columnas del formulario (no elige el id) | ✅ OK (rechazado): 42501, o 428C9 si el `id` es GENERATED ALWAYS | ❌ «Un envío directo puede llenar otras columnas: …» (lista rol y columna) o «Con la llave pública se puede elegir el id de una petición» |

Ante cualquier ❌, copia el texto completo de la fila y no sigas con el deploy.

**Producción, 24-12-2026:** todas las filas salieron como se esperaba menos la
10, que dio ❌. Una política de lectura creada a mano dejaba leer todas las
peticiones, con su contacto, a cualquier cuenta con sesión, y con el registro
abierto de Supabase Auth cualquiera puede crearse una. La fila 16 de
`reparacion-2026-12.sql` no la vio porque su condición no es literalmente
`true`. La cierra la versión actual de `cerrar-politicas-abiertas.sql`: deja en
la tabla sólo `peticiones_insert_publico`, `peticiones_lectura_rol` y
`peticiones_update_rol`, y su fila 11 muestra el nombre y la condición de lo
que borró. Después de correrla, la fila 10 de este script debe salir ✅.

**Producción, 25-12-2026:** se corrió `cerrar-politicas-abiertas.sql`, que
borró la política culpable («SOLO el administrador puede ver las peticiones»:
pese al nombre, su condición era `auth.role() = 'authenticated'`), y después
este script: todas las filas en ✅ (también la 10) y la 15 en ℹ️. Ese mismo
día, la versión siguiente de `cerrar-politicas-abiertas.sql` confirmó que
nadie puede darse un rol del panel ni activarse solo (su fila 14 en ✅): el
contacto sólo lo ven admin, pastor e intercesión.

## 7. Panel (`PeticionesModule.tsx`)

- Lee sólo las columnas que usa (no `*`). Si aún faltan las de contacto,
  muestra las peticiones igual, sin el contacto, con un aviso: «Para ver los
  datos de contacto falta correr supabase/peticiones-contacto.sql».
- Si la lectura falla, muestra el error con su código y «Reintentar»; nunca
  una lista vacía que aparente que no hay peticiones.
- Con contacto: etiqueta **«Pidió contacto»** y un recuadro con el teléfono
  legible (`+56 9 1234 5678`), botón **WhatsApp** (abre `wa.me` con un saludo
  por el primer nombre, o sin nombre si la persona prefirió el anonimato) y
  botón **Correo** (`mailto:` con asunto; la dirección va codificada).
- Filtros: Todas / Nuevas / Atendidas, **«Con contacto»** (con su contador;
  se oculta si aún faltan las columnas de contacto), motivo y búsqueda
  (nombre, petición, correo o teléfono).
- «Marcar como atendida» / «Reabrir»: sólo cambia `leido`. La tarjeta cambia
  sólo si la BD confirma el cambio; si hay error, o la RLS no lo permitió (la
  BD no devuelve la fila), queda como estaba y muestra un aviso.
- **Exportar** (CSV de lo filtrado): Nombre, Apellido, Motivo, Descripción,
  Estado y, si existen las columnas de contacto, Pidió contacto, Teléfono y
  Correo. UTF-8 con BOM para que Excel respete los acentos. El texto lo arma
  `csvPeticiones()` en `peticion-contacto.ts` (lógica pura) con `BOM` y
  `filaCsv()` de `src/utils/csv.ts`, el mismo módulo que usa el CSV de
  "Quiero visitar". **Protección contra fórmulas:** lo que alguien escribe en
  el formulario público termina en la planilla del equipo, así que una celda
  que empieza con `=`, `+`, `-`, `@`, tabulación, retorno o salto de línea se
  exporta con un apóstrofo delante (`celdaCsv()` en `src/utils/csv.ts`):
  Excel, Sheets o LibreOffice la tratan como texto y no la ejecutan (de paso,
  el teléfono `+56 9…` no se ve como `#ERROR!`). El
  archivo trae datos sensibles: bórralo después de usarlo y no lo dejes en
  carpetas compartidas.
- Impacto del Ministerio sólo cuenta las peticiones (total, pendientes y por
  motivo), sin nombres.

## 8. Privacidad

- **Ley aplicable.** Hoy rige la Ley 19.628. La Ley 21.719 entra en vigencia
  el **15-10-2027** (la Ley 21.855 postergó la fecha original del 1-12-2026).
  El módulo ya sigue la 21.719: consentimiento expreso para el contacto y
  resguardo reforzado de datos sensibles.
- **Datos sensibles.** La petición puede revelar salud, situación familiar o
  creencias, y el solo hecho de pedir oración a una iglesia puede revelar
  convicciones religiosas. Por eso: acceso por rol, asunto del correo sin
  datos, logs sin contenido y el CSV tratado como dato sensible.
- **Destinatarios: sólo el equipo pastoral.** En el panel, admin, pastor e
  intercesión. Por correo, sólo direcciones del equipo pastoral en
  `AVISO_PETICIONES_PARA`, de preferencia institucionales: el correo queda en
  buzones fuera de Supabase y no se puede retirar. Cuando alguien deja el
  equipo, sácalo de la variable (y haz Redeploy) y desactiva su cuenta del
  panel.
- **Procesadores.** Supabase, Vercel, Cloudflare y **Resend**, que recibe el
  contenido de cada petición y el contacto si lo hay. El RAT (AT-02) y la
  Política de Privacidad (§5 y §6) ya los nombran, junto con el contacto
  opcional (WhatsApp/celular y correo) y el aviso por correo. Si cambia un
  proveedor, un dato que se guarda o a quién se envía, se actualizan ambos.
- **Derechos.** Se piden a contacto@ccmieles.cl. El panel no borra
  peticiones: una solicitud de eliminación se atiende a mano (SQL Editor).
- **Retención: activa desde el 26-12-2026.** `retencion-peticiones-visitas.sql`
  programó en pg_cron la tarea `retencion-peticiones` (04:21 UTC), que borra
  cada noche las peticiones, con su contacto, con más de 2 años desde
  `created_at`, como dicen el RAT (AT-02) y la Política (§5). Una petición
  atendida antes de los 2 años sigue guardada hasta cumplirlos: borrarla
  antes es manual. No alcanza a los avisos por correo ni a los CSV
  descargados. Para revisar que corre, vuelve a correr ese script: su fila 7
  muestra la última pasada.

## 9. Pruebas

| Prueba | Qué cubre |
|---|---|
| `tests/unit/peticion-contacto.test.ts` | Consentimiento (sólo `contactar === true`); teléfonos chilenos (11 dígitos) y extranjeros, marcas invisibles; correos (formatos, 120 caracteres, caracteres de control); campos vacíos; que todo lo que acepta lo acepte también la BD (lee los CHECK de `peticiones-contacto.sql`, más un fuzz reproducible de 5000 casos); saludo y enlace de WhatsApp; formato del teléfono |
| `tests/unit/peticiones-csv.test.ts` | CSV del panel: apóstrofo ante `=`, `+`, `-`, `@`, tabulación, retorno y salto de línea (y nada si el signo va más adelante); comillas y saltos de línea dentro de la celda; BOM; 8 columnas con contacto y 5 sin ellas; teléfonos como texto; que `peticion-contacto.ts` importe de `src/utils/csv` y no deje un BOM literal en el código |
| `tests/unit/csv.test.ts` | `src/utils/csv.ts` (compartido con "Quiero visitar"): `BOM`, `celdaCsv`, `filaCsv`, `textoCsv`; que `VisitasModule.tsx` importe de ahí y no deje un BOM literal (no lee ningún archivo de este módulo: el chequeo de `peticion-contacto.ts` está en `peticiones-csv.test.ts`) |
| `tests/unit/error-bd.test.ts` | `src/utils/error-bd.ts` (compartido con `/api/visita`): `errorParaLog` (mensaje sólo con los códigos de `MENSAJE_SIN_DATOS`, nunca con 22P02, 22003 o P0001; sin código, «sin-codigo»; mensaje acotado a 300; un código como `toString` no cuenta) y `causa` |
| `tests/unit/peticion-route.test.ts` | La ruta: sin casilla sólo columnas de siempre; con casilla el contacto normalizado; datos inválidos → 400 sin guardar ni avisar; producción sin columnas → un reintento sin contacto; campo trampa; tiempo de llenado (`dt` ≥ 3 s y sin tope: un formulario abierto 4 horas se guarda; formularios antiguos con `t`, entre 3 s y 2 h); topes de largo (80 y 2000, sin cortar un emoji); 5 envíos por minuto y la poda del `Map` con miles de IPs; `after()` que falla (también con algo que no es un `Error`); logs sin datos personales (de un CHECK rechazado, sólo el código y la regla; de un 22P02, 22003 o P0001, sólo el código); que cada columna que inserta exista en `supabase/*.sql`; que el `grant insert (…)` de `peticiones-contacto.sql` para `anon` y `authenticated` sea exactamente lo que inserta la ruta (con y sin contacto) y la lista de la fila 16 del diagnóstico, y que el INSERT de tabla se quite, no se vuelva a dar entero ni se vuelva a quitar después del `grant` |
| `tests/unit/limite-ip.test.ts` | `crearLimitador()` (compartido con `/api/visita`): máximo por ventana, cuenta por IP, ventana deslizante, poda del `Map` sobre `maxClaves` sin perder la cuenta de las IPs activas, un `Map` por limitador |
| `tests/unit/texto.test.ts` | `recortar()`: espacios de los extremos, `null`/`undefined`, corte por unidades UTF-16 como `maxLength`, nunca un emoji cortado ni un sustituto alto suelto al final |
| `tests/unit/aviso-peticion.test.ts` | Destinatarios (separadores, `Nombre <correo>`, repetidos, máximo 10); asunto fijo y nota de confidencialidad; HTML escapado; nombres anónimos; botones de contacto; `mailto:` sin destinatarios ocultos; hora de Chile (verano e invierno); envío a Resend con `fetch` siempre falso; remitente por defecto; la clave nunca en los logs; nunca lanza; tope de 30 por hora |

```
npx vitest run tests/unit/peticion-contacto.test.ts tests/unit/peticiones-csv.test.ts tests/unit/csv.test.ts tests/unit/error-bd.test.ts tests/unit/peticion-route.test.ts tests/unit/aviso-peticion.test.ts tests/unit/limite-ip.test.ts tests/unit/texto.test.ts
```

## 10. Decisiones pendientes

- **Límite por IP entre instancias.** `src/utils/limite-ip.ts` guarda la
  cuenta en la memoria de cada instancia. Si el spam lo justifica, un almacén
  compartido (p. ej. Upstash Redis).

---

## Archivos del módulo

| Tipo | Archivos |
|---|---|
| SQL | `supabase/peticiones-contacto.sql` (contacto, CHECK, trigger de largos, INSERT por columna, envío sólo pendiente con `leido is false`, diagnóstico); políticas de lectura, inserción y marcado (`peticiones_update_rol`) en `supabase/security-hardening-rls.sql` |
| Formulario | `app/components/PrayerForm.tsx` (página `app/(publica)/oracion-peticion/page.tsx`) |
| API | `app/api/peticion/route.ts`, `app/api/peticion/aviso.ts` |
| Lógica pura | `app/(admin)/admin/_components/peticion-contacto.ts` (contacto, saludo de WhatsApp y CSV de peticiones; usa `wa.ts` y `src/utils/csv.ts`) |
| Panel | `app/(admin)/admin/_components/PeticionesModule.tsx` |
| Compartidos | `src/utils/visitante.ts` (`ipCliente`), `src/utils/limite-ip.ts` (`crearLimitador`), `src/utils/texto.ts` (`recortar`), `src/utils/csv.ts` (`celdaCsv`, `filaCsv`, `BOM`), `src/utils/error-bd.ts` (`errorParaLog`, `causa`), `app/data/iglesia.ts` (`MOTIVOS_ORACION`, `IGLESIA`) |
| Tests | `tests/unit/peticion-contacto.test.ts`, `tests/unit/peticiones-csv.test.ts`, `tests/unit/csv.test.ts`, `tests/unit/error-bd.test.ts`, `tests/unit/peticion-route.test.ts`, `tests/unit/aviso-peticion.test.ts`, `tests/unit/limite-ip.test.ts`, `tests/unit/texto.test.ts` |

/**
 * Datos del Registro de Actividades de Tratamiento (RAT). Van en un módulo
 * aparte para que el Centro Legal (/admin/legal) cuente las actividades sin
 * repetir el número a mano: un page.tsx sólo puede exportar su componente y
 * su configuración.
 *
 * Bases legales: `hoy` cita la Ley N° 19.628 vigente; `reforma`, el texto
 * reformado por la Ley N° 21.719, que entra en vigencia el 15 de octubre de
 * 2027 (Ley N° 21.855). Los artículos del texto reformado se citan como
 * "Art. N Ley 19.628 (texto Ley 21.719)".
 */

export interface Actividad {
  id: string;
  nombre: string;
  descripcion: string;
  titulares: string;
  categorias: string[];
  sensibles?: string[];
  baseLegal: {
    /** Ley N° 19.628 vigente (hasta el 14 de octubre de 2027). */
    hoy: string;
    /** Texto reformado por la Ley N° 21.719 (desde el 15 de octubre de 2027). */
    reforma: string;
  };
  finalidad: string;
  destinatarios: string[];
  transferencias: string;
  retencion: string;
  medidas: string[];
  derechos: string;
}

export interface Procesador {
  nombre: string;
  rol: string;
  pais: string;
  contrato: string;
  cert: string;
}

// El sitio y el panel pasan por Cloudflare y corren en Vercel: las acciones
// del panel (fichas, asistencia, finanzas, usuarios…) se ejecutan en su
// servidor.
const PROCESADORES_SITIO =
  "Vercel Inc. y Cloudflare, Inc. (procesadores — hosting y proxy del sitio y del panel, por donde pasan estos datos)";

// Si una actividad se ampara en el art. 16 letra b) (texto Ley 21.719) en vez
// del consentimiento, el art. 15 ter letra d) exige antes una evaluación de
// impacto.
const NOTA_16B =
  "Si se invocara, el art. 15 ter letra d) Ley 19.628 (texto Ley 21.719) exige una evaluación de impacto previa; revisar con un abogado.";

// La bitácora de auditoría (public.audit_log) la escriben triggers de la base
// de datos (supabase/audit-triggers.sql): guarda la fila completa antes y
// después de cada cambio, menos la columna `firma`.
const BITACORA =
  "Bitácora de auditoría (audit_log): guarda una copia completa del registro en cada creación, edición y eliminación (old_record / new_record), sin plazo de eliminación fijo; sólo la leen admin y pastor y nadie puede editarla desde el panel. No registra lecturas.";

// Sólo la server action de la Papelera (papelera-actions.ts) limita el borrado
// definitivo a un admin: las políticas RLS de estas tablas no restringen DELETE.
const BORRADO_PANEL =
  "Borrado en dos pasos en el panel: Papelera (reversible) y borrado definitivo sólo por un admin. Es una regla del panel: la base de datos (RLS) también deja borrar a los demás roles con acceso a la tabla, y la bitácora guarda una copia de lo borrado";

type Proveedor ="Supabase" | "Vercel" | "Cloudflare" | "Resend" | "Cloudinary";

// Estado del acuerdo de tratamiento de datos (DPA) de cada proveedor. Mantener
// en línea con los pendientes del Centro Legal (/admin/legal).
const ESTADO_DPA: Record<Proveedor, string> = {
  Supabase: "pendiente de aceptar (ver Centro Legal)",
  Resend: "pendiente de aceptar (ver Centro Legal)",
  Vercel: "por verificar si ya rige para la cuenta de la iglesia",
  Cloudflare: "por verificar si ya rige para la cuenta de la iglesia",
  Cloudinary: "por verificar (ver Centro Legal)",
};

/** Mismo texto de transferencias internacionales para todas las actividades. */
function transferencias(proveedores: Proveedor[]): string {
  const lista =
    proveedores.length > 1
      ? `${proveedores.slice(0, -1).join(", ")} y ${proveedores[proveedores.length - 1]}`
      : proveedores[0];
  const pais = proveedores.includes("Cloudinary")
    ? "con servidores en Estados Unidos (Cloudinary: región de almacenamiento por verificar)"
    : "con servidores en Estados Unidos";
  const estado = proveedores.map((p) => `${p}, ${ESTADO_DPA[p]}`).join("; ");
  return `${lista}, ${pais}. Estas transferencias se ampararán en el acuerdo de tratamiento de datos (DPA) de cada proveedor, una vez aceptado. Estado de cada DPA: ${estado}. Con la reforma, ese DPA aportaría las cláusulas contractuales con garantías (art. 27 letra b) y art. 28 Ley 19.628, texto Ley 21.719). Hoy la ley vigente no tiene reglas específicas para transferencias internacionales: trata a estos proveedores como mandatarios, cuyo encargo debe constar por escrito con las condiciones de uso de los datos (art. 8 Ley 19.628). Conviene que un abogado revise si esos DPA dan las garantías adecuadas que pide el art. 28 (o adoptar las cláusulas modelo que apruebe la Agencia).`;
}

export const ACTIVIDADES: Actividad[] = [
  {
    id: "AT-01",
    nombre: "Analítica seudónima del sitio web",
    descripcion:
      "Registro técnico de páginas visitadas en ccmieles.cl sin identificar al usuario.",
    titulares: "Visitantes del sitio web (público general)",
    categorias: [
      "Ruta de página visitada",
      "Tipo de dispositivo (móvil / escritorio)",
      "País y ciudad aproximados (los entrega Cloudflare a partir de la IP, o Vercel si la visita no pasa por Cloudflare; la IP no se almacena)",
      "Identificador de sesión (código aleatorio por pestaña; no se cruza con los datos de formularios)",
      "Sitio de origen (sólo el dominio)",
      "Parámetros UTM de campañas",
      "Tiempo de permanencia por página",
      "Interacciones: abrir «Cómo llegar» (mapa del templo o del lugar de un evento), ver el detalle de un evento o agregarlo al calendario, abrir la galería de fotos de un evento, reproducir un testimonio en video, compartir una página y abrir una red social o el correo de contacto",
    ],
    baseLegal: {
      hoy: "La ley vigente no contempla el interés legítimo: el art. 4 Ley 19.628 exige autorización legal o consentimiento, pero su inciso final exime el tratamiento que una persona jurídica privada hace para su uso exclusivo con fines estadísticos. Lectura prudente: esta analítica (seudónima, sin IP y sólo para estadísticas internas) calza en esa excepción; conviene confirmarlo con un abogado.",
      reforma:
        "Art. 13 letra d) Ley 19.628 (texto Ley 21.719) — interés legítimo del responsable (mejora continua del sitio). Datos seudónimos: no identifican por sí solos.",
    },
    finalidad:
      "Conocer qué secciones del sitio son más visitadas para mejorar el contenido y la experiencia de navegación.",
    destinatarios: [
      "Supabase Inc. (procesador — base de datos en la nube, servidores en AWS us-east-1)",
      "Vercel Inc. (procesador — hosting, CDN, Web Analytics y Speed Insights, sin cookies)",
      "Cloudflare, Inc. (procesador — proxy/CDN y seguridad delante de Vercel; recibe la IP y entrega país/ciudad aproximados)",
      "Cloudinary (procesador — entrega las imágenes del sitio, incluido el logo y el ícono que carga cada página, directamente al navegador, por lo que recibe la IP de cada visitante)",
      "YouTube / Google LLC y Unsplash (terceros que no actúan por encargo de la iglesia — el navegador descarga desde ellos las miniaturas y el reproductor de los videos (inicio, /testimonios y /entrevistas) y algunas fotos de /departamento-visitas, por lo que reciben la IP del visitante y la tratan según sus propias políticas)",
      "Google Maps / Google LLC (tercero que no actúa por encargo de la iglesia — la página /nosotros incrusta un mapa de Google Maps: cuando el mapa se carga, el navegador lo descarga desde Google, que recibe la IP del visitante y la trata según su propia política de privacidad)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare", "Cloudinary"]),
    retencion:
      "12 meses desde el registro. Eliminación automática pasado ese plazo (tarea diaria de pg_cron en Supabase).",
    medidas: [
      "Sin almacenamiento de IP (sólo se usa en memoria para limitar abusos)",
      "Sin cookies de rastreo",
      "Session_id en sessionStorage (se elimina al cerrar pestaña)",
      "Del sitio de origen sólo se guarda el dominio, nunca la URL completa",
      "Conexión cifrada HTTPS/TLS 1.3",
      "RLS en Supabase: INSERT anónimo (sólo con la fecha actual); lectura sólo para usuarios activos del panel",
      "Las estadísticas agregadas (panel Impacto) sólo las consultan administradores y pastores",
    ],
    derechos:
      "Datos seudónimos: los derechos de acceso, rectificación, supresión y oposición se atienden si el titular aporta su identificador de sesión (es lo único que permite ubicar sus registros). Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-02",
    nombre: "Peticiones de oración",
    descripcion:
      "Recepción y gestión de solicitudes de oración enviadas por el público a través del formulario en /oracion-peticion. Cada petición nueva se avisa por correo al equipo pastoral.",
    titulares: "Personas que envían voluntariamente una petición de oración",
    categorias: [
      "Nombre y apellido",
      "Motivo de oración (categoría general)",
      "Descripción de la petición (texto libre)",
      "Datos de contacto opcionales (WhatsApp/celular y/o correo), sólo si el titular marca la casilla «Me gustaría que me contacten…»",
      "Autorización para ser contactado (sí/no)",
      "Estado de la petición (nueva / atendida)",
    ],
    sensibles: [
      "Puede contener información de salud, situaciones familiares o espirituales sensibles según lo que el titular decida compartir libremente.",
      "Una petición de oración enviada a una iglesia puede revelar las creencias religiosas de quien la escribe.",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento expreso del titular, que escribe y envía la petición voluntariamente. Justo antes del botón de envío, el formulario le pide autorización para que el equipo pastoral reciba y lea su petición, «incluidos datos de salud o de fe», y enlaza la Política de Privacidad. El contacto sólo se guarda si marca la casilla; sin ella no se guarda ningún dato de contacto.",
      reforma:
        "Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso del titular, también para los datos sensibles. Si la petición trae datos de salud, el art. 16 bis los restringe más: aun con consentimiento, sólo pueden tratarse para los fines que prevén las leyes especiales en materia sanitaria. Revisar con un abogado antes del 15 de octubre de 2027.",
    },
    finalidad:
      "Intercesión pastoral por el titular, seguimiento espiritual por el Cuerpo Ministerial de la iglesia, contacto y acompañamiento pastoral si el titular lo pide (sólo con la casilla marcada) y estadísticas internas agregadas (total y conteo por motivo, sin nombres).",
    destinatarios: [
      "Cuerpo Ministerial de Centro Cristiano Mieles en el panel: usuarios con rol admin, pastor o intercesión y cuenta activa",
      "Equipo pastoral (aviso por correo de cada petición nueva, con su contenido y el contacto si lo dejó; sólo a las direcciones que configura la iglesia)",
      "Supabase Inc. (procesador — base de datos)",
      "Vercel Inc. (procesador — hosting de la aplicación que recibe el formulario)",
      "Cloudflare, Inc. (procesador — proxy/CDN; termina la conexión cifrada, por lo que el envío pasa por sus servidores)",
      "Resend, Inc. (procesador — envío del aviso por correo; EE.UU.)",
      "WhatsApp (Meta Platforms): si un usuario del panel usa «Escribir por WhatsApp» con quien dejó su celular, el número y un saludo prellenado (que nombra a la iglesia y dice que recibimos su petición de oración) se abren en WhatsApp, que los trata según sus propios términos (no por encargo de la iglesia)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare", "Resend"]),
    retencion:
      "Hasta que se atiende la petición, o máximo 2 años desde su recepción. Eliminación automática a los 2 años, con su contacto (tarea diaria de pg_cron en Supabase, activa desde el 26-12-2026); una petición atendida antes se borra a mano (Supabase): marcarla como atendida en el panel no la borra. Los avisos por correo quedan en los buzones del equipo pastoral hasta que cada destinatario los borre, y los CSV exportados desde el panel (incluyen el contacto), en el equipo de quien los descargó.",
    medidas: [
      "Lectura sólo para usuarios autenticados con rol admin, pastor o intercesión y cuenta activa (RLS en Supabase + middleware Next.js)",
      "No se muestra públicamente en ninguna parte del sitio",
      "Conexión cifrada HTTPS",
      "CHECK de consentimiento en la base de datos: sólo hay teléfono o correo si la persona aceptó que la contacten, y si aceptó, al menos uno de los dos (con formato validado)",
      "Desde el panel sólo se puede marcar la petición como leída (atendida); el contacto y el consentimiento no se editan desde el panel",
      "Aviso por correo con un asunto genérico, sin datos personales; la petición, el nombre y el contacto nunca se escriben en los logs",
      "Rate limiting: máx. 5 envíos por IP por minuto y 30 avisos por correo por hora, en memoria por instancia del servidor (best-effort)",
      "Límites de largo en el servidor y en la base de datos: nombre, apellido y motivo 80; descripción 2000; teléfono 10–15 dígitos; correo 120",
      "Honeypot anti-spam en el formulario",
      "Validación de tiempo de llenado (mín. 3 segundos)",
    ],
    derechos:
      "El titular puede solicitar acceso, rectificación o eliminación de su petición y de su contacto, o retirar su autorización para que lo contacten, escribiendo a contacto@ccmieles.cl",
  },
  {
    id: "AT-03",
    nombre: "Registro de miembros de la congregación",
    descripcion:
      "Base de datos interna de los miembros activos e históricos de la iglesia, administrada por el pastor y equipo.",
    titulares: "Miembros de Centro Cristiano Mieles y las personas que cada miembro indica como su contacto de emergencia",
    categorias: [
      "Nombre completo",
      "RUT",
      "Teléfono",
      "Correo electrónico",
      "Dirección",
      "Fecha de nacimiento",
      "Fecha de ingreso a la iglesia",
      "Fecha de bautismo",
      "Contacto de emergencia (nombre y teléfono; el formulario en papel pide también el parentesco)",
    ],
    sensibles: [
      "Pertenencia a la iglesia y fecha de bautismo (revelan creencias religiosas)",
      "Información de salud (campo libre)",
      "Tipo de sangre",
      "Firma digital",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento expreso y por escrito del miembro (Formulario de Consentimiento de Miembro firmado; si es menor de edad, firmado también por su padre, madre o representante legal), con una autorización específica para los datos de salud y el tipo de sangre. A los miembros registrados antes de este formulario se les envía la Carta de Notificación para que lo firmen: mientras no lo devuelvan firmado, falta esa autorización escrita, y conviene no registrar ni usar sus datos de salud y tipo de sangre. Los datos del contacto de emergencia son de otra persona y los entrega el miembro: conviene que el miembro le avise y lo declare en el formulario (la ley vigente no contempla el interés legítimo); revisar con un abogado.",
      reforma: `Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso del miembro. Si es menor de 14 años, lo dan sus padres, representantes legales o quien tenga su cuidado personal, y lo mismo para los datos sensibles de un adolescente menor de 16 años, como su pertenencia a la iglesia o su salud (art. 16 quáter). El art. 16 letra b) permite a una persona jurídica sin fines de lucro con finalidad religiosa tratar datos de sus miembros sin su consentimiento, incluso los sensibles, si cumple sus condiciones i a v (finalidad religiosa, sólo miembros, para sus fines específicos, garantías contra filtraciones o usos no autorizados, y sin comunicar ni ceder los datos a terceros). ${NOTA_16B} Aun así, la iglesia sigue pidiendo el consentimiento expreso, sobre todo para los datos de salud: el art. 16 bis no contempla esa excepción y, aun con consentimiento, limita su tratamiento a los fines que prevén las leyes especiales en materia sanitaria. Revisar con un abogado si conviene seguir registrando datos de salud y tipo de sangre. Para los datos del contacto de emergencia: art. 13 letra d) (interés legítimo en poder avisarle ante una emergencia del miembro); su fuente es el propio miembro.`,
    },
    finalidad:
      "Gestión pastoral, comunicación interna, coordinación de ministerios, registro histórico de la congregación, y atención de emergencias.",
    destinatarios: [
      "Usuarios del panel con rol admin, pastor o secretaría y cuenta activa (módulo Fichas)",
      "Usuarios con rol líder o logística: sólo el nombre y el ID de cada miembro (directorio para asignar turnos, asistencia y préstamos), nunca la ficha",
      "Admin y pastor: bitácora de auditoría con copias de las fichas",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
      "WhatsApp (Meta Platforms): si un usuario del panel abre WhatsApp desde una ficha (sólo con el número) o felicita a un miembro desde Cuidado Pastoral (con un mensaje prellenado que nombra a la iglesia y su cumpleaños o el aniversario de su bautismo), el número y el mensaje se abren en WhatsApp, que los trata según sus propios términos (no por encargo de la iglesia)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Mientras el miembro permanezca activo. Tras baja: 5 años por razones de registro histórico eclesiástico, luego anonimización o eliminación. Hoy nada de esto es automático y la ficha no registra la fecha de baja: anotarla aparte (por ejemplo, en una planilla del pastor) y, cumplido el plazo, purgar la ficha desde la Papelera y anonimizar sus copias en la bitácora. «Eliminar» en el panel envía la ficha a la Papelera (se puede restaurar); sólo un admin la borra definitivamente. Las copias de la ficha en la bitácora de auditoría no tienen plazo fijo: al suprimir una ficha hay que anonimizarlas aparte (ver el Proceso de Atención de Solicitudes ARCO). Si en vez del consentimiento se invocara el art. 16 letra b) (texto Ley 21.719), al dejar de ser miembro los datos deben anonimizarse o suprimirse. La ficha exportada a PDF o impresa desde el panel (incluye salud, tipo de sangre y firma) queda en el equipo o en papel de quien la exportó: guardarla con el mismo cuidado y destruirla cuando ya no se necesite.",
    medidas: [
      "Acceso exclusivo para usuarios autenticados con rol admin, pastor o secretaría y cuenta activa",
      "RLS en Supabase por rol de usuario",
      "No accesible desde la web pública",
      "Los datos sensibles (salud, tipo de sangre) los ven los mismos roles con acceso a Fichas (admin, pastor y secretaría): no hay una restricción adicional por campo",
      "Conexión cifrada HTTPS/TLS 1.3",
      `${BITACORA} Las copias de las fichas incluyen salud, tipo de sangre y demás datos, pero no la firma.`,
      BORRADO_PANEL,
    ],
    derechos:
      "Los miembros tienen derecho a acceder, rectificar, cancelar u oponerse al tratamiento de sus datos, y a retirar su consentimiento. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-04",
    nombre: "Consolidación de visitantes",
    descripcion:
      "Seguimiento pastoral de personas que visitaron la iglesia y requieren acompañamiento (Recibido → Contactado → En proceso → Integrado).",
    titulares: "Visitantes de los cultos en proceso de consolidación espiritual",
    categorias: [
      "Nombre",
      "Teléfono",
      "Correo electrónico",
      "Dirección",
      "Estado de consolidación y fecha de recepción",
      "Origen (check-in de asistencia, ingreso manual o web) y vínculo con su asistencia o su ficha de miembro, si existe",
      "Responsable de seguimiento (usuario del panel)",
      "Bautizado (sí/no) y fecha de bautismo",
      "Notas de seguimiento (texto libre: llamada, visita, oración o general), con su autor y fecha",
    ],
    sensibles: [
      "Estar en un proceso de consolidación (integración a una iglesia), el bautismo y su fecha revelan creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628).",
      "Las notas de seguimiento son texto libre: pueden contener información de salud, familiar o espiritual.",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento expreso de la persona al entregar sus datos (check-in o contacto voluntario con la iglesia), también para los datos sensibles; la ley vigente exige que la autorización conste por escrito. Revisar con un abogado cómo se deja constancia de ese consentimiento.",
      reforma:
        "Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso de la persona, también para los datos sensibles. Quien está en consolidación aún no es miembro, por lo que la excepción del art. 16 letra b) no le aplicaría. Revisar con un abogado.",
    },
    finalidad:
      "Acompañamiento pastoral y espiritual de nuevas personas que se integran a la congregación.",
    destinatarios: [
      "Usuarios del panel con rol admin, pastor, líder o secretaría y cuenta activa (RLS de consolidacion y consolidacion_notas)",
      "Admin y pastor: bitácora de auditoría con copias de los registros y de las notas",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
      "WhatsApp (Meta Platforms): si un usuario del panel usa «Contactar por WhatsApp», el número y el mensaje prellenado de la plantilla elegida (que nombra a la iglesia y, según la plantilla, da la bienvenida, dice que la iglesia ora por la persona, la invita a un culto o a una célula, o la saluda por su cumpleaños o el aniversario de su bautismo) se abren en WhatsApp, que los trata según sus propios términos (no por encargo de la iglesia)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Hasta completar el proceso de consolidación o 1 año sin actividad, lo que ocurra primero. Hoy la eliminación es manual: nada borra estos registros automáticamente. «Eliminar» en el panel envía el registro a la Papelera; sólo un admin lo borra definitivamente. Las copias en la bitácora de auditoría no tienen plazo fijo.",
    medidas: [
      "RLS en Supabase: sólo admin, pastor, líder y secretaría con cuenta activa",
      "No visible públicamente",
      BITACORA,
      BORRADO_PANEL,
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "El titular puede solicitar acceso o eliminación de sus datos. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-05",
    nombre: "Registro de asistencia",
    descripcion: "Control de asistencia a cultos y actividades de la iglesia (check-in por sesión).",
    titulares: "Miembros y visitantes que participan en actividades",
    categorias: [
      "Nombre del visitante (si no es miembro registrado)",
      "Referencia al miembro (ID interno; el panel muestra su nombre)",
      "Tipo de asistente (miembro / visitante)",
      "Fecha y culto o evento al que asistió",
    ],
    sensibles: [
      "La asistencia a cultos y actividades de una iglesia revela creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628), tanto de miembros como de visitantes.",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — por revelar creencias religiosas, se requiere consentimiento del titular (la ley vigente no contempla el interés legítimo). Para los miembros, la base es el Formulario de Consentimiento de Miembro (gestión pastoral y coordinación de actividades); para los visitantes, conviene contar con su consentimiento expreso al registrarlos. Revisar con un abogado.",
      reforma: `Art. 16 Ley 19.628 (texto Ley 21.719): por ser datos sensibles, el interés legítimo (art. 13 letra d)) no basta. Para los miembros: su consentimiento expreso (Formulario de Consentimiento de Miembro) o, como alternativa, el art. 16 letra b) (personas jurídicas sin fines de lucro con finalidad religiosa, sólo respecto de sus miembros). ${NOTA_16B} Para los visitantes: consentimiento expreso (art. 16).`,
    },
    finalidad:
      "Seguimiento de participación en la congregación, identificación de visitantes para consolidación.",
    destinatarios: [
      "Usuarios del panel con rol admin, pastor, líder o secretaría y cuenta activa (RLS de asistencias y eventos_cultos)",
      "Admin y pastor: bitácora de auditoría con copias de cada registro",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "2 años desde el registro. Hoy la eliminación es manual. Deshacer un check-in o eliminar una sesión la envía a la Papelera; sólo un admin la borra definitivamente. Las copias en la bitácora de auditoría no tienen plazo fijo.",
    medidas: [
      "RLS en Supabase: leen y registran asistencia sólo admin, pastor, líder y secretaría con cuenta activa",
      "Los miembros se eligen desde un directorio que sólo expone nombre e ID (sin datos de la ficha)",
      BITACORA,
      BORRADO_PANEL,
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "El titular puede solicitar acceso, rectificación o eliminación de sus registros de asistencia. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-06",
    nombre: "Finanzas (Tesorería)",
    descripcion:
      "Registro de ingresos y egresos de la iglesia (diezmos, ofrendas, aportes, gastos y ayuda social), con su comprobante adjunto si lo hay.",
    titulares:
      "Personas que puedan quedar identificadas en el detalle de un movimiento o en su comprobante (aportantes, proveedores, beneficiarios de ayuda social) y usuarios del panel que registran los movimientos",
    categorias: [
      "Tipo (ingreso / egreso), monto, fecha y método de pago",
      "Categoría (diezmo, ofrenda, pro-templo, evento, arriendo, servicios básicos, mantención, ayuda social u otros)",
      "Descripción (texto libre; puede incluir el nombre de una persona si quien registra lo escribe)",
      "Comprobante adjunto (boleta o factura; puede contener nombre o RUT de quien la emite o recibe)",
      "Usuario del panel que registró el movimiento",
    ],
    sensibles: [
      "Un diezmo u ofrenda atribuido a una persona identificada (por su nombre en la descripción o en el comprobante de una transferencia) revela sus creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628).",
      "Un egreso de ayuda social que identifica a su beneficiario revela su situación socioeconómica, dato sensible desde el 15 de octubre de 2027 (art. 2 letra g) Ley 19.628, texto Ley 21.719).",
    ],
    baseLegal: {
      hoy: "Art. 4 Ley 19.628 — tratamiento autorizado por disposiciones legales (obligaciones tributarias y contables de la iglesia) o consentido por el titular. Lectura prudente: el inciso final del art. 4 también exime el tratamiento que una persona jurídica privada hace para su uso exclusivo y el de sus asociados con fines de beneficio general de aquéllos; revisar con un abogado. Si un movimiento identifica a quien aporta un diezmo u ofrenda, ese dato es sensible y el art. 10 exige además su consentimiento (o una ley que lo autorice): conviene no escribir el nombre de aportantes ni de beneficiarios.",
      reforma: `Art. 13 Ley 19.628 (texto Ley 21.719): letra b) obligación legal (SII, obligaciones contables y tributarias de la organización), letra c) contrato (pagos a proveedores) y letra d) interés legítimo en la gestión financiera. Los datos sensibles (aportantes identificados de diezmos u ofrendas y beneficiarios de ayuda social) necesitan además una base del art. 16: consentimiento expreso o, sólo respecto de los miembros, el art. 16 letra b). ${NOTA_16B}`,
    },
    finalidad:
      "Gestión financiera de la iglesia, cumplimiento tributario y registro contable.",
    destinatarios: [
      "Usuarios del panel con rol admin, pastor o tesorero y cuenta activa (RLS)",
      "Admin y pastor: bitácora de auditoría con copias de cada movimiento",
      "SII en caso de requerimiento legal",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
      "Cloudinary (procesador — guarda los comprobantes adjuntos como archivos privados)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare", "Cloudinary"]),
    retencion:
      "6 años (obligación tributaria según Código Tributario chileno). «Eliminar» en el panel envía el movimiento a la Papelera; sólo un admin lo borra definitivamente. Las copias en la bitácora de auditoría no tienen plazo fijo.",
    medidas: [
      "RLS en Supabase: sólo admin, pastor y tesorero con cuenta activa",
      "Comprobantes en Cloudinary como archivos privados: sólo se entregan a admin, pastor o tesorero a través del panel, con una URL firmada que vence en 60 segundos; el navegador nunca ve la dirección en Cloudinary",
      BITACORA,
      BORRADO_PANEL,
      "No escribir en la descripción el nombre de quien aporta un diezmo u ofrenda ni el de quien recibe ayuda social (basta la categoría y el monto)",
      "Conexión cifrada HTTPS",
    ],
    derechos: "Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-07",
    nombre: "Cuentas de administración del panel",
    descripcion:
      "Gestión de accesos al panel administrativo del sitio web (ccmieles.cl/admin).",
    titulares: "Pastores, líderes y colaboradores con acceso al panel admin",
    categorias: [
      "Nombre (opcional)",
      "Correo electrónico",
      "Contraseña (almacenada como hash bcrypt — nunca en texto plano)",
      "Rol asignado (admin, pastor, tesorero, líder, secretaría, intercesión o logística)",
      "Estado de la cuenta (activa / inactiva)",
      "Fecha de creación",
      "Acciones registradas a su nombre en la bitácora de auditoría (qué registro creó, editó o eliminó y cuándo)",
    ],
    sensibles: [
      "El rol de una cuenta en el panel de una iglesia (pastor, líder, intercesión, etc.) y las acciones registradas a su nombre revelan su participación en ella y, con ello, sus creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628).",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento expreso de cada colaborador, que pide y usa su cuenta del panel; la ley vigente exige que la autorización conste por escrito.",
      reforma: `Art. 13 Ley 19.628 (texto Ley 21.719): letra c) si el colaborador tiene un contrato con la iglesia; si es voluntario, letra d) interés legítimo en la gestión y la seguridad del panel (o su consentimiento, art. 12). Como el rol revela creencias religiosas, para ese dato se necesita además una base del art. 16: consentimiento expreso o, si el colaborador es miembro, el art. 16 letra b). ${NOTA_16B}`,
    },
    finalidad:
      "Control de acceso seguro al panel de administración del sitio web de la iglesia.",
    destinatarios: [
      "Admin y pastor: gestionan las cuentas (Usuarios) y leen la bitácora de auditoría, que guarda copias de cada perfil (nombre, correo, rol y estado)",
      "Usuarios con rol líder o secretaría y cuenta activa: el nombre, el correo y el rol de cada cuenta activa del panel (función fn_servidores, para elegir al responsable de una consolidación)",
      "Supabase Inc. — Supabase Auth (procesador de identidad)",
      "Google Maps / Google LLC (tercero que no actúa por encargo de la iglesia — al crear o editar un evento, el panel muestra una vista previa del mapa del lugar escrito: el navegador del usuario del panel la descarga desde Google, que recibe su IP y la dirección consultada y las trata según su propia política de privacidad)",
      PROCESADORES_SITIO,
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Mientras la cuenta exista: desactivarla bloquea el acceso, pero no borra el perfil. Se elimina a solicitud del titular (Authentication → Users). Las copias del perfil en la bitácora de auditoría (nombre, correo, rol y estado, incluida la que se guarda al eliminar la cuenta) no tienen plazo fijo: anonimizarlas aparte (ver el Proceso de Atención de Solicitudes ARCO).",
    medidas: [
      `${BITACORA} Las copias de los perfiles incluyen nombre y correo.`,
      "Contraseñas hasheadas con bcrypt (nunca texto plano)",
      "Sesiones gestionadas por Supabase Auth (cookies de sesión del navegador)",
      "Las cuentas nuevas se crean inactivas (sin acceso) hasta que un administrador (rol admin o pastor) las activa en el panel (Usuarios)",
      "Pendiente de confirmar (ajuste manual en Supabase → Authentication → Sign In / Providers): apagar «Allow new users to sign up» (y «Allow anonymous sign-ins», si estuviera activo); las cuentas del equipo se crean en Authentication → Users. Mientras siga encendido, cualquiera puede crearse una cuenta (nace inactiva y sin acceso al panel una vez vuelto a correr reparacion-2026-12.sql)",
      "Kill-switch: cuenta desactivada = acceso bloqueado de inmediato",
      "Middleware de autenticación en cada ruta /admin",
      "HTTPS obligatorio",
    ],
    derechos:
      "El titular puede solicitar eliminación de su cuenta. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-08",
    nombre: "Clasificados y avisos comunitarios",
    descripcion:
      "Avisos de servicios y oficios de miembros de la congregación, que la iglesia publica en la sección Comunidad del sitio.",
    titulares:
      "Miembros cuyos avisos de servicios u oficios publica la iglesia en la sección Comunidad (los ingresa un admin o pastor desde el panel)",
    categorias: [
      "Nombre del publicante",
      "Descripción del servicio u oficio",
      "Información de contacto (si el miembro decide incluirla)",
    ],
    sensibles: [
      "La sección Comunidad presenta cada aviso como de un hermano de la congregación: publicarlo con su nombre revela que es miembro de la iglesia y, con ello, sus creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628).",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento expreso y por escrito del miembro que pide publicar su aviso, informado de que será visible para cualquiera en el sitio como aviso de un hermano de la congregación (el art. 4 exige informar la posible comunicación al público). El aviso lo ingresa un admin o pastor desde el panel: conviene guardar esa autorización (por ejemplo, el mensaje o correo con que el miembro lo pidió).",
      reforma:
        "Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso del miembro que pide publicar su aviso, sabiendo que será público y que lo identifica como miembro de la iglesia. Lectura prudente: la excepción del art. 16 letra b) no serviría para publicar, porque exige que los datos no se comuniquen ni cedan a terceros (condición v).",
    },
    finalidad:
      "Facilitar el apoyo mutuo entre miembros de la congregación.",
    destinatarios: [
      "Público general (los avisos son visibles en el sitio web)",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Hasta que el miembro pida retirarlo o un admin o pastor lo elimine. Hoy no se borran solos: conviene revisar y eliminar los avisos con más de 1 año.",
    medidas: [
      "Sólo admin y pastor crean, editan y eliminan avisos (RLS de clasificados); los miembros no publican directamente",
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "El titular puede solicitar eliminación de su aviso. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-09",
    nombre: "Solicitudes de visita («Quiero visitar»)",
    descripcion:
      "Recepción de solicitudes de personas que quieren visitar la iglesia, enviadas por el formulario público en /visita.",
    titulares: "Personas que envían voluntariamente una solicitud de visita",
    categorias: [
      "Nombre",
      "Teléfono",
      "Día preferido para visitar",
      "Mensaje (texto libre, opcional)",
    ],
    sensibles: [
      "La solicitud vincula a una persona identificada (nombre y teléfono) con su interés en asistir a una iglesia cristiana: puede revelar creencias religiosas.",
      "El mensaje libre puede contener información de salud, familiar o espiritual que el titular decida compartir.",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento del titular, que envía el formulario para ser contactado tras leer, junto al botón de envío: «Al enviar, autorizas al equipo pastoral de Centro Cristiano Mieles a usar estos datos (incluido lo que compartas en el mensaje) sólo para contactarte por tu visita.»; la línea enlaza la Política de Privacidad. El formulario, bajo el campo del mensaje (que es opcional), y la Política piden no incluir datos de salud ni otros datos sensibles; si el titular igual los comparte, se usan sólo para contactarlo por su visita. Lectura prudente: la línea de autorización no nombra los datos sensibles; revisar con un abogado si basta.",
      reforma:
        "Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso, también para los datos sensibles; los de salud quedan además sujetos al art. 16 bis. Lectura prudente: esa línea no nombra los datos sensibles (la del formulario de oración sí) y una casilla de aceptación probaría mejor el consentimiento expreso que el solo envío; revisar con un abogado.",
    },
    finalidad:
      "Contactar a la persona para coordinar y acompañar su visita a la iglesia.",
    destinatarios: [
      "Usuarios del panel con rol admin o pastor y cuenta activa",
      "Supabase Inc. (procesador — base de datos)",
      "Vercel Inc. (procesador — hosting de la aplicación que recibe el formulario)",
      "Cloudflare, Inc. (procesador — proxy/CDN; termina la conexión cifrada, por lo que el envío pasa por sus servidores)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Mientras se coordina y acompaña la visita, o antes si el titular lo pide, y como máximo 12 meses desde la solicitud: pasado ese plazo se elimina automáticamente (tarea diaria de pg_cron en Supabase, activa desde el 26-12-2026). Antes de ese plazo la eliminación es manual (Supabase; conviene revisar cada mes las marcadas como contactadas): el panel sólo marca la solicitud como contactada. Los CSV exportados desde el panel (incluyen nombre y teléfono) quedan en el equipo de quien los descargó.",
    medidas: [
      "RLS en Supabase: INSERT anónimo; lectura y gestión sólo para administradores y pastores",
      "Anti-spam del formulario web (campo trampa, tiempo mínimo de llenado, límite por IP en memoria por instancia; best-effort)",
      "Límites de largo en el servidor y en la base de datos: nombre 80; teléfono 20; día preferido 40; mensaje 500",
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "El titular puede solicitar acceso, rectificación o eliminación de su solicitud escribiendo a contacto@ccmieles.cl",
  },
  {
    id: "AT-10",
    nombre: "Turnos de servidores y servicios semanales",
    descripcion:
      "Asignación de miembros a los equipos de servicio (Alabanza, Sonido/Multimedia, Bienvenida, Niños/Escuela Dominical, Protocolo…) por fecha, y pauta semanal de servicios con los encargados de cada rol.",
    titulares:
      "Miembros que sirven en los equipos y en la pauta semanal, y otras personas que se anoten en la pauta (por ejemplo, un predicador invitado)",
    categorias: [
      "Turnos: referencia al miembro (ID interno; el panel muestra su nombre), equipo, fecha, servicio, rol en el equipo y notas (texto libre)",
      "Pauta semanal: día, fecha y hora, actividad y los nombres (texto libre) del encargado, coordinador, lectura bíblica, predicador, ofrenda, portero, dirección de alabanza y encargado de la semana",
    ],
    sensibles: [
      "Servir en los equipos o en la pauta de cultos revela la participación en una iglesia y, con ello, creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628).",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento del miembro en el Formulario de Consentimiento de Miembro (coordinación de ministerios y actividades). Para quien no es miembro y se anota en la pauta, conviene contar con su consentimiento expreso. Revisar con un abogado.",
      reforma: `Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso del miembro o, como alternativa para los miembros, el art. 16 letra b). ${NOTA_16B} Para quien no es miembro: consentimiento expreso (art. 16).`,
    },
    finalidad:
      "Organizar los equipos de servicio y la pauta de cada culto o actividad de la semana.",
    destinatarios: [
      "Turnos y equipos: usuarios del panel con rol admin, pastor o líder y cuenta activa (RLS de equipos y turnos_servidores)",
      "Pauta semanal: la leen todos los usuarios activos del panel (cualquier rol) y la editan admin, pastor, líder y secretaría; no tiene lectura pública",
      "Admin y pastor: bitácora de auditoría con copias de los turnos",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Sin plazo definido hoy: los turnos y las pautas pasadas quedan guardados, y las copias de los turnos en la bitácora de auditoría no tienen plazo fijo. Conviene que la iglesia fije uno (por ejemplo, 1 año) y borre lo anterior.",
    medidas: [
      "RLS en Supabase por rol (turnos: admin, pastor y líder; pauta: lectura para usuarios activos del panel, edición para admin, pastor, líder y secretaría)",
      "Los miembros se eligen desde un directorio que sólo expone nombre e ID (sin datos de la ficha)",
      "La pauta semanal no se puede leer sin sesión (sin acceso anónimo)",
      `${BITACORA} La pauta semanal no tiene bitácora.`,
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "El titular puede solicitar acceso, rectificación o eliminación de sus turnos y de su nombre en la pauta. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-11",
    nombre: "Préstamos de bienes (Inventario)",
    descripcion:
      "Registro de los bienes de la iglesia (instrumentos, audio/video, mobiliario…) y de sus préstamos a miembros, para controlar su devolución.",
    titulares: "Miembros a quienes se presta un bien o que quedan como responsables de un bien",
    categorias: [
      "Préstamo: referencia al miembro (ID interno; el panel muestra su nombre), bien y cantidad prestada",
      "Fecha de préstamo, de devolución esperada y de devolución real",
      "Notas del préstamo (texto libre, opcional)",
      "Responsable de un bien del inventario (ID interno del miembro)",
    ],
    baseLegal: {
      hoy: "Art. 4 Ley 19.628 — consentimiento del miembro, que pide el préstamo sabiendo que se registra; la ley vigente exige que la autorización conste por escrito (por ejemplo, en el Formulario de Consentimiento de Miembro o en un registro firmado del préstamo). Revisar con un abogado.",
      reforma:
        "Art. 13 Ley 19.628 (texto Ley 21.719): letra c) ejecución del acuerdo de préstamo entre el miembro y la iglesia, y letra d) interés legítimo en el cuidado del inventario.",
    },
    finalidad:
      "Controlar qué bienes están prestados, a quién y hasta cuándo, y asegurar su devolución.",
    destinatarios: [
      "Usuarios del panel con rol admin, pastor o logística y cuenta activa (RLS de bienes y prestamos_bienes)",
      "Admin y pastor: bitácora de auditoría con copias de los bienes y préstamos",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare"]),
    retencion:
      "Sin plazo definido hoy: los préstamos devueltos quedan en el historial del bien, y sus copias en la bitácora de auditoría no tienen plazo fijo. Conviene que la iglesia fije uno (por ejemplo, 2 años desde la devolución) y borre o anonimice después.",
    medidas: [
      "RLS en Supabase: sólo admin, pastor y logística con cuenta activa",
      "Los miembros se eligen desde un directorio que sólo expone nombre e ID (logística no ve las fichas)",
      BITACORA,
      "Las fotos de los bienes se guardan en Cloudinary: no deberían mostrar personas",
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "El titular puede solicitar acceso, rectificación o eliminación de sus préstamos. Contacto: contacto@ccmieles.cl",
  },
  {
    id: "AT-12",
    nombre: "Publicación de fotos, testimonios y entrevistas en el sitio",
    descripcion:
      "Publicación en el sitio web de fotos de actividades (eventos, noticias y galerías), fotos con nombre de pastores y encargados de ministerios, testimonios escritos o en video y entrevistas en que aparecen o se identifican personas. Admin y pastor publican noticias, testimonios y eventos desde el panel; las fotos con nombre del equipo y las galerías de los ministerios (entre ellas, la de la Escuela Dominical, con fotos de niños) están en el código del sitio, y los videos están alojados en YouTube.",
    titulares:
      "Miembros, visitantes y otras personas que aparecen en las fotos o videos, o que dan su testimonio o una entrevista, incluidos niños y adolescentes (por ejemplo, en la galería de la Escuela Dominical)",
    categorias: [
      "Imagen (fotos y videos) y voz",
      "Nombre u otro dato que identifique a la persona (por ejemplo, el autor o los «bendecidos» de un testimonio, o el cargo en un ministerio)",
      "Relato personal (texto o video): puede incluir experiencias de fe, de salud o familiares",
    ],
    sensibles: [
      "Aparecer en una actividad de la iglesia o dar un testimonio de fe revela creencias religiosas (dato sensible, art. 2 letra g) Ley 19.628).",
      "Un testimonio puede relatar información de salud.",
    ],
    baseLegal: {
      hoy: "Arts. 4 y 10 Ley 19.628 — consentimiento expreso y por escrito de cada persona identificable, informada de que su imagen o su testimonio se publicará en el sitio y en YouTube (el art. 4 exige informar la posible comunicación al público). Hoy ningún documento del Centro Legal lo pide: conviene preparar una autorización de publicación y guardarla firmada. Si la persona es menor de edad, la autorización la firma su padre, madre o representante legal.",
      reforma:
        "Arts. 12 y 16 Ley 19.628 (texto Ley 21.719) — consentimiento expreso, también para los datos sensibles. Para niños y niñas (menores de 14 años) el consentimiento lo dan sus padres, representantes legales o quien tenga su cuidado personal, y lo mismo para los datos sensibles de adolescentes menores de 16 años, como aparecer en una actividad de la iglesia (art. 16 quáter). Lectura prudente: la excepción del art. 16 letra b) no serviría para publicar, porque exige que los datos no se comuniquen ni cedan a terceros (condición v). Los datos de salud quedan además sujetos al art. 16 bis, por lo que conviene no publicar relatos de salud de personas identificables. Revisar con un abogado.",
    },
    finalidad: "Dar a conocer la vida de la iglesia y compartir testimonios de fe.",
    destinatarios: [
      "Público general (el sitio y los videos son públicos)",
      "Cloudinary (procesador — guarda y entrega las fotos)",
      "YouTube / Google LLC (aloja los videos según sus propios términos, no por encargo de la iglesia)",
      PROCESADORES_SITIO,
      "Supabase Inc. (procesador — guarda noticias, testimonios y eventos)",
    ],
    transferencias: transferencias(["Supabase", "Vercel", "Cloudflare", "Cloudinary"]),
    retencion:
      "Mientras siga publicada; se retira cuando la persona lo pida. Sin plazo definido hoy: conviene revisar cada año lo publicado y retirar lo que ya no se use.",
    medidas: [
      "Pendiente (aún no existe la autorización; ver Centro Legal): publicar sólo con la autorización escrita de cada persona identificable, o de su padre, madre o representante legal si es menor de edad, y guardarla",
      "Sólo admin y pastor crean, editan y eliminan noticias, testimonios y eventos (RLS)",
      "Retirar la foto, el testimonio o el video cuando la persona lo pida",
      "Conexión cifrada HTTPS",
    ],
    derechos:
      "La persona puede pedir que se retire o corrija su foto, testimonio o entrevista. Contacto: contacto@ccmieles.cl",
  },
];

export const PROCESADORES: Procesador[] = [
  {
    nombre: "Supabase Inc.",
    rol: "Base de datos, autenticación y almacenamiento",
    pais: "Estados Unidos (AWS us-east-1)",
    contrato: "Terms of Service + Data Processing Agreement (DPA) disponible en supabase.com/legal/dpa (pendiente de aceptar: ver Centro Legal)",
    cert: "SOC 2 Type II",
  },
  {
    nombre: "Vercel Inc.",
    rol: "Hosting, CDN, funciones serverless, Web Analytics y Speed Insights (sin cookies)",
    pais: "Estados Unidos (AWS us-east-1)",
    contrato: "Terms of Service + Data Processing Agreement en vercel.com/legal/dpa (por verificar si ya rige para la cuenta de la iglesia)",
    cert: "SOC 2 Type II, ISO 27001",
  },
  {
    nombre: "Cloudflare, Inc.",
    rol: "Proxy/CDN, seguridad y geolocalización aproximada por IP",
    pais: "Estados Unidos (red global de centros de datos)",
    contrato: "Terms of Service + Data Processing Agreement (DPA) en https://www.cloudflare.com/cloudflare-customer-dpa/ (por verificar si ya rige para la cuenta de la iglesia)",
    cert: "SOC 2 Type II, ISO 27001",
  },
  {
    nombre: "Resend, Inc.",
    rol: "Envío por correo del aviso de cada petición de oración nueva al equipo pastoral (AT-02)",
    pais: "Estados Unidos",
    contrato: "Terms of Service + Data Processing Agreement (DPA) en https://resend.com/legal/dpa (pendiente: ver Centro Legal)",
    cert: "Por verificar",
  },
  {
    nombre: "Cloudinary",
    rol: "Almacenamiento y entrega de imágenes y archivos: imágenes del sitio (logo, noticias, eventos, galerías y fotos del equipo, que muestran personas; el navegador de cada visitante las descarga directamente, por lo que Cloudinary recibe su IP), fotos del inventario y, como archivos privados, los comprobantes de Tesorería (AT-06)",
    pais: "Por verificar (empresa con sede en EE.UU.; región de almacenamiento de la cuenta por verificar)",
    contrato: "Terms of Service + Data Processing Agreement (DPA) publicado en https://cloudinary.com/gdpr/dpa (por verificar si rige para el plan de la cuenta de la iglesia: ver Centro Legal)",
    cert: "Por verificar",
  },
];

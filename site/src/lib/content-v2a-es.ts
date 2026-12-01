// Version 2-A in Spanish. A first translation that follows the same voice
// rules as the English, and it NEEDS A NATIVE SPEAKER'S REVIEW before launch
// (the messaging guide asks for one).
//
// Word choices, kept the same everywhere:
//   check-in  → consulta          concern  → inquietud
//   address   → atender           next step → siguiente paso
//   record    → registro          payday   → día de pago
//   crew      → cuadrilla         team     → equipo
//   workers   → trabajadores      employer → empleador
// Avoided, as in English: encuesta, auditoría, queja, violación, vigilar, evidencia.
// It speaks to the reader as "tú", as the guide's sample text does.
import { v2, v2a } from "@/lib/content";
import { copyA, type Copy } from "@/lib/content-v2a";

const LWDA = "Agencia de Trabajo y Desarrollo de la Fuerza Laboral de California, 2026";
const AUDITOR = "Auditor del Estado de California, 2024";

const en = { lang: "English", text: "Hi Maria, it's payday. 3 quick questions, all optional." };
const es = { lang: "Español", text: "Hola Maria, hoy es día de pago. 3 preguntas rápidas, todas opcionales." };

export const copyAEs: Copy = {
  ...copyA,

  site: { ...copyA.site, tagline: "Una consulta sencilla de día de pago para tu equipo" },

  nav: [
    { label: "Cómo funciona", href: "#how" },
    { label: "Para quién es", href: "#who" },
    { label: "Gobierno", href: "#agencies" },
    { label: "Preguntas", href: "#faq" },
  ],

  ui: {
    demo: "Agenda una demo",
    never: "Nunca",
    source: "Fuente",
    home: "Inicio de FairShift",
    openMenu: "Abrir menú",
    closeMenu: "Cerrar menú",
    languages: "Funciona en el idioma de tu equipo",
    shots: ["Cuadrillas de cocina", "Cuadrillas de campo", "Choferes y repartidores"],
  },

  heads: {
    ...copyA.heads,
    scenes: { bright: "Tres preguntas.", dim: "Como un minuto. Cada día de pago." },
    who: { bright: "A los trabajadores se les escucha.", dim: "Los empleadores tienen una forma clara de responder." },
    limits: { bright: "Lo que FairShift", dim: "nunca hará." },
    pricing: { bright: "Precio por trabajador,", dim: "por día de pago." },
    faq: { bright: "Respuestas", dim: "claras." },
  },

  v2: {
    ...copyA.v2,
    hero: { ...copyA.v2.hero, primary: "Agenda una demo", secondary: "Mira cómo funciona" },
    closing: {
      ...copyA.v2.closing,
      body: "Una demo toma unos cinco minutos. Te enviamos la consulta por mensaje de texto y luego te mostramos lo que ve un empleador.",
      primary: "Agenda una demo",
      secondary: "Escríbenos",
    },
  },

  v3: {
    ...copyA.v3,
    hero: {
      bright: "Entérate de los problemas de pago el día de pago,",
      dim: "no en un reclamo.",
      body: "FairShift le envía a tu cuadrilla unas preguntas opcionales por mensaje de texto cada día de pago, te avisa cuando algo necesita atención y guarda un registro con fecha de cómo lo atendiste.",
    },
    statement: {
      bright: "La mayoría de los problemas de pago empiezan pequeños.",
      dim: "Faltan horas, se salta un descanso, y nadie dice nada hasta que se vuelve un reclamo o alguien renuncia.",
    },
    loop: {
      title: "Una consulta, cada día de pago.",
      steps: [
        { key: "phone", lead: "Un mensaje", rest: "el día de pago, a cualquier teléfono.", body: "Sin aplicación que descargar y sin iniciar sesión. Cada pregunta es opcional, y va aparte del cheque." },
        { key: "riffle", lead: "Unas respuestas", rest: "en como un minuto.", body: "Responde 1 para sí, 2 para no, o sáltate lo que quieras. En inglés o en español." },
        { key: "settle", lead: "Una inquietud", rest: "te llega con un siguiente paso.", body: "Una frase sencilla sobre qué surgió y dónde, con un siguiente paso sugerido. Se queda en tu lista hasta que la atiendas." },
        { key: "vault", lead: "El registro", rest: "queda guardado, con fecha.", body: "Cada inquietud y cómo se atendió, con la fecha. Márcala como atendida, agrega una nota corta, y FairShift la guarda en tu registro." },
      ],
    },
    gets: {
      title: "Lo que reciben los empleadores.",
      items: [
        { title: "El resumen del día de pago", rows: [["Cada día de pago", "Una lista corta de lo que necesita atención"], ["Muestra", "Cuántos trabajadores respondieron y las inquietudes abiertas"], ["Semana tranquila", "Sin inquietudes este día de pago. Respondieron 47 de 50 trabajadores."]] },
        { title: "Avisos de inquietudes", rows: [["Cuándo", "En cuanto un trabajador menciona algo"], ["Dice", "Qué surgió y dónde, en una frase sencilla"], ["Siguiente paso", "Primero, una forma sugerida de dar seguimiento"]] },
        { title: "Inglés y español", rows: [["Mensajes", "Se envían en el idioma que lee cada trabajador"], ["Respuestas", "Las ves en inglés, y se conserva el original"]] },
        { title: "Seguimiento", rows: [["Cada inquietud", "Se queda en tu lista hasta que la atiendas"], ["Márcala", "Agrega una nota corta de lo que hiciste"], ["A quién llega", "Si una inquietud nombra a un supervisor, le llega al dueño"]] },
        { title: "El registro", rows: [["Guarda", "Cada inquietud y cómo se atendió"], ["Con fecha", "FairShift pone la fecha por ti"], ["Exportar", "Con un clic, cuando necesites una copia"]] },
        { title: "Para empezar", rows: [["Lista", "Sube una hoja de cálculo"], ["Día de pago", "Semanal, cada dos semanas, dos veces al mes o mensual"], ["Primera consulta", "Sale el próximo día de pago"]] },
      ],
    },
    stat: {
      bright: "Los problemas pequeños de pago aparecen el día de pago.",
      dim: "Antes de que crezcan.",
      rest: [0, 1],
    },
    closing: { bright: "Escucha a tu cuadrilla", dim: "cada día de pago." },
  },

  stats: {
    ...copyA.stats,
    items: [
      { value: 8846, prefix: "", suffix: "", label: "avisos PAGA presentados ante el estado en el año fiscal 2024 a 2025", source: LWDA },
      { value: 854, prefix: "", suffix: "", label: "días, la mediana que tardó el Comisionado Laboral de California en resolver un reclamo de salarios en el año fiscal 2022 a 2023", source: AUDITOR },
    ],
  },

  // Spanish first here
  features: { ...copyA.features, greetings: [es, en, es, en] },

  who: {
    ...copyA.who,
    tabs: [
      {
        key: "employers",
        label: "Empleadores",
        title: "Entérate el día de pago. Atiéndelo esa semana.",
        body: "Te enteras de los problemas a tiempo, recibes un siguiente paso claro y puedes mostrar cómo lo atendiste. No hay un tablero que aprender.",
        points: ["Una lista corta de lo que necesita atención", "Un siguiente paso sugerido para cada inquietud", "Un registro con fecha de cómo lo atendiste", "Sirve para una cuadrilla o para cuarenta"],
      },
      {
        key: "workers",
        label: "Trabajadores",
        title: "Toma un minuto. Sáltate lo que quieras.",
        body: "Un mensaje el día de pago, en inglés o en español. Cada pregunta es opcional, va aparte de tu cheque, y alguien sí lo lee.",
        points: ["Sin aplicación y sin iniciar sesión", "Responde 1 o 2, o manda un mensaje", "Responder nunca cambia lo que te pagan", "Responde STOP para dejar de recibirlo"],
      },
    ],
  },

  gov: {
    bright: "Cada trabajador,",
    dim: "escuchado el día de pago.",
    body: "Un mensaje sencillo le da a cada empleado una forma de hablar, y le da a tu agencia un registro de cada inquietud y de cómo se atendió.",
    cta: "Hablemos",
    points: [
      { title: "Llega a todos", body: "El mismo mensaje corto le llega a cada empleado, no solo a quienes ya hablan." },
      { title: "Cada pregunta es opcional", body: "Nadie tiene que responder, y responder nunca cambia lo que se le paga a alguien." },
      { title: "Cada respuesta queda en el registro", body: "Cada inquietud y cómo se atendió, con la fecha, lista para cuando necesites mostrar el seguimiento." },
      { title: "Se prepara con tus propios equipos", body: "Una política de datos por escrito antes del primer mensaje, y ninguna pregunta sobre sindicatos u organización, nunca." },
    ],
  },

  promises: {
    ...copyA.promises,
    body: "FairShift está entre una cuadrilla y la persona que le paga. Los límites son parte del diseño.",
    items: [
      { title: "Atar una respuesta a un cheque", body: "El mismo día, en un mensaje aparte, siempre opcional. Nadie tiene que responder para que le paguen." },
      { title: "Prometer un resultado legal", body: "Te ayudamos a escuchar inquietudes, a responder y a llevar un registro. Eso es lo que hace el producto." },
      { title: "Vigilar a tus trabajadores", body: "FairShift es una voz para tu cuadrilla, nunca una torre de vigilancia. Pregunta. No rastrea." },
      { title: "Preguntar sobre sindicatos u organización", body: "Ni una vez, en ningún idioma, para ningún cliente." },
      { title: "Compartir respuestas fuera de tu negocio", body: "Las respuestas les llegan a los administradores del empleador y a nadie más." },
      { title: "Dejar que el registro se cambie", body: "Cada consulta, inquietud y nota tiene fecha y no se puede editar a escondidas." },
      { title: "Vender datos de los trabajadores", body: "Cifrados, y guardados solo el tiempo que dice la política por escrito." },
      { title: "Hacerse pasar por el gobierno", body: "FairShift es una empresa privada. Sin sellos, sin lenguaje de agencia." },
    ],
  },

  pricing: {
    ...copyA.pricing,
    body: "Cada plan incluye la consulta, la lista corta de lo que necesita atención y el registro con fecha. No hay nada que desbloquear.",
    plans: [
      { key: "small", name: "Cuadrilla pequeña", range: "Menos de 20 trabajadores", price: "$49", unit: "al mes, fijo", body: "Un número sencillo para los equipos más pequeños.", cta: "Agenda una demo", featured: false },
      { key: "standard", name: "Estándar", range: "De 20 a 249 trabajadores", price: "$2.83", unit: "por trabajador, por día de pago", body: "Unos $73.58 al año por cada trabajador que cobra cada dos semanas.", cta: "Agenda una demo", featured: true },
      { key: "large", name: "Grande y público", range: "250 trabajadores o más", price: "Volumen", unit: "precio en conjunto", body: "Para empleadores con varias sedes y agencias de gobierno.", cta: "Hablemos", featured: false },
    ],
    included: ["Mensajes de día de pago en inglés y español", "Un resumen cada día de pago", "Avisos de inquietudes con un siguiente paso sugerido", "Recordatorios de seguimiento", "Un registro con fecha que puedes exportar", "Carga de la lista en hoja de cálculo"],
    note: "Disponible primero en California.",
  },

  faq: {
    ...copyA.faq,
    body: "Si la tuya no está aquí, pregúntanos. Te responde una persona.",
    cta: "Contáctanos",
    items: [
      { q: "¿Los trabajadores tienen que responder?", a: "No. Cada pregunta es opcional, va aparte del cheque, y responder nunca cambia lo que se le paga a alguien. Pueden responder STOP para dejar de recibirlo en cualquier momento." },
      { q: "¿Necesitan una aplicación?", a: "No. Es un mensaje de texto a cualquier teléfono. No hay nada que descargar ni dónde iniciar sesión." },
      { q: "¿Qué pasa cuando llega una inquietud?", a: "Recibes una frase sencilla sobre qué surgió y un siguiente paso sugerido. Cuando la hayas atendido, márcala y agrega una nota corta. FairShift le pone la fecha en tu registro." },
      { q: "¿Quién ve lo que escribió un trabajador?", a: "Los administradores del empleador. Si una inquietud nombra a un supervisor, le llega al dueño y no a ese supervisor." },
      { q: "¿En qué idiomas funciona?", a: "En inglés y en español, lado a lado, para empezar. Después vendrán más idiomas, y cada uno lo revisa primero una persona que lo habla como lengua materna." },
      { q: "Si un trabajador dice que todo está bien, ¿ahí termina el asunto?", a: "No. Una consulta no es una renuncia de derechos, y nunca la presentamos así. FairShift te ayuda a detectar problemas de pago a tiempo y a llevar un registro de cómo los atendiste. No promete resultados legales." },
      { q: "¿Esto es asesoría legal?", a: "No. FairShift sugiere siguientes pasos prácticos, como revisar una hoja de horas o hablar con un jefe de cuadrilla. Para preguntas legales, habla con un abogado laboral." },
      { q: "¿Funciona con mi nómina?", a: "Sí, con cualquiera. Sube tu lista en una hoja de cálculo y elige tu día de pago: semanal, cada dos semanas, dos veces al mes o mensual." },
    ],
  },

  footer: {
    ...copyA.footer,
    blurb: "Una consulta sencilla de día de pago para tu equipo. Primero en California.",
    columns: [
      { title: "Producto", links: [{ label: "Cómo funciona", href: "#how" }, { label: "Preguntas", href: "#faq" }] },
      { title: "Para", links: [{ label: "Empleadores", href: "#who" }, { label: "Trabajadores", href: "#who" }, { label: "Agencias de gobierno", href: "#agencies" }] },
      { title: "Empresa", links: [{ label: "Agenda una demo", href: "#demo" }] },
    ],
    legal: "FairShift es una empresa privada. No es una agencia de gobierno y no está afiliada a ninguna oficina estatal. Nada en este sitio es asesoría legal, y usar FairShift no garantiza ningún resultado legal.",
    sources: `Cifras: ${LWDA}, y ${AUDITOR}.`,
  },
};

const asked = [
  { q: "¿Tu pago coincidió con las horas que trabajaste?", a: "No. Me faltan como cuatro horas." },
  { q: "¿Tuviste tus descansos y tu tiempo de comida?", a: "Sí." },
  { q: "¿Hay algo que quieras que sepa tu empleador?", a: "Hay que arreglar la carpa de sombra del campo norte." },
];

const names = ["Campo", "Cocinas", "Talleres mecánicos", "Obras", "Carpinterías", "Reparto", "Choferes", "Barberías", "Fábricas", "Tiendas"];

/** Photographs and words for version 2-A in Spanish. */
export const variantAEs = {
  scenes: v2.scenes.items.map((s, i) => ({ ...s, ...v2a.scenes[i], ...asked[i] })),
  trades: {
    title: "Primero el campo. Luego todo equipo que cobra por hora.",
    body: "Empezamos con granjas y agricultura, y luego otros equipos que cobran por hora: cocinas, talleres, obras y rutas. Teléfonos antes que computadoras, palabras cortas antes que largas.",
    items: v2a.trades.items.map((x, i) => ({ ...x, name: names[i] ?? x.name })),
  },
  closing: v2a.closing,
  copy: copyAEs,
};

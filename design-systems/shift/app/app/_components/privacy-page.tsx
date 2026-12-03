"use client"

// The privacy notice, in two versions on one public page: plain language for
// workers, and data handling for owners. The retention numbers are a proposal
// for counsel to review; the page says so wherever they appear.
import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { InformationCircleIcon } from "@hugeicons/core-free-icons"

import { HELP_EMAIL, PRIVACY_EMAIL, PRIVACY_LINK } from "../_lib/consent"
import { useLang, useT } from "../_lib/i18n"
import type { MsgLang } from "../_lib/messages"
import { useQuery } from "../_lib/nav"
import { FactRows, PreviewSwitch, useWorkerLang, WorkerFrame } from "./worker-frame"

type Audience = "worker" | "owner"

/** The proposed retention periods, shared by both notices. Pending legal review. */
export const RETENTION = {
  answersYears: 4,
  numberDaysAfterOptOut: 30,
  consentYears: 4,
  voiceDays: 90,
  linkDays: 3,
  accountDays: 90,
  backupDays: 35,
}

export function PrivacyPage() {
  const query = useQuery()
  const ui = useLang()
  const audience: Audience = query.get("for") === "owner" ? "owner" : "worker"
  const lang: MsgLang = (query.get("lang") ?? ui) === "es" ? "es" : "en"
  // keyed: the address is only known once the page is in the browser
  return <PrivacyFor key={`${audience}-${lang}`} initial={audience} lang={lang} />
}

function PrivacyFor({ initial, lang }: { initial: Audience; lang: MsgLang }) {
  const t = useT()
  const [audience, setAudience] = useState<Audience>(initial)
  return (
    <WorkerFrame
      address={PRIVACY_LINK}
      who={t("The privacy notice, a public page", "El aviso de privacidad, una página pública")}
      initialLang={lang}
      controls={
        <PreviewSwitch
          label={t("Which notice", "Qué aviso")}
          value={audience}
          onChange={setAudience}
          options={[
            { value: "worker", label: t("For workers", "Para trabajadores") },
            { value: "owner", label: t("For businesses", "Para negocios") },
          ]}
        />
      }
    >
      {audience === "worker" ? <WorkerNotice /> : <OwnerNotice />}
    </WorkerFrame>
  )
}

function Draft() {
  const { w } = useWorkerLang()
  return (
    <p className="mt-6 flex gap-2 rounded-lg bg-warning/10 p-3 type-small text-warning">
      <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {w(
          "Draft for legal review. The time limits below are a proposal, not yet a policy, and this is not legal advice. Counsel (Ogi) reviews it before any real employee gets a text.",
          "Borrador para revisión legal. Los plazos de abajo son una propuesta, todavía no una política, y esto no es asesoría legal. El abogado (Ogi) lo revisa antes de que cualquier empleado real reciba un mensaje."
        )}
      </span>
    </p>
  )
}

function WorkerNotice() {
  const { w } = useWorkerLang()
  const R = RETENTION
  return (
    <article className="pt-4">
      <h1 className="type-step">
        {w("Your privacy.", "Tu privacidad.")}{" "}
        <span className="text-muted-foreground">{w("In plain words.", "En palabras sencillas.")}</span>
      </h1>
      <Draft />
      <div className="mt-8">
        <FactRows
          collapsible
          rows={[
            {
              title: w("Who we are", "Quiénes somos"),
              body: w(
                "FairShift sends payday check-ins for employers who sign up. We're a private company, not a government agency.",
                "FairShift envía check-ins el día de pago para los empleadores que se inscriben. Somos una empresa privada, no una agencia del gobierno."
              ),
            },
            {
              title: w("What we keep", "Qué guardamos"),
              body: w(
                "From your employer: your name, mobile number, language, work location and manager, and your email if they gave it. From you: your answers, anything you write or record, when you sent it, and your choices (yes, no thanks, STOP, START) with the date and time.",
                "De tu empleador: tu nombre, número de celular, idioma, lugar de trabajo y encargado, y tu correo si lo dio. De ti: tus respuestas, lo que escribas o grabes, cuándo lo enviaste, y tus decisiones (sí, no gracias, STOP, START) con fecha y hora."
              ),
            },
            {
              title: w("Who sees your answers", "Quién ve tus respuestas"),
              body: w(
                "The business owner and the admins they choose. If an answer names your manager, it goes to the owner, not to your manager. Never insurance agents, partner firms or advertisers.",
                "El dueño del negocio y los administradores que elija. Si una respuesta menciona a tu encargado, va al dueño, no a tu encargado. Nunca agentes de seguros, empresas asociadas ni anunciantes."
              ),
            },
            {
              title: w("We never sell your data", "Nunca vendemos tus datos"),
              body: w("Not to anyone, ever. We don't show you ads.", "A nadie, nunca. No te mostramos anuncios."),
            },
            {
              title: w("How long we keep it", "Cuánto tiempo lo guardamos"),
              body: (
                <>
                  {w(
                    `Your answers and what you wrote: ${R.answersYears} years after the payday they belong to, the time you could bring a wage claim in California. Then they're deleted.`,
                    `Tus respuestas y lo que escribiste: ${R.answersYears} años después del día de pago al que pertenecen, el tiempo en que podrías presentar un reclamo de salario en California. Después se borran.`
                  )}{" "}
                  {w(
                    `Voice notes: the recording is deleted ${R.voiceDays} days after it's written down; the words stay with your answer.`,
                    `Notas de voz: la grabación se borra ${R.voiceDays} días después de escribirla; las palabras se quedan con tu respuesta.`
                  )}{" "}
                  {w(
                    `Your number: deleted ${R.numberDaysAfterOptOut} days after you text STOP or leave the roster. We keep only the record that you opted out, so we never text you by mistake.`,
                    `Tu número: se borra ${R.numberDaysAfterOptOut} días después de que envíes STOP o salgas de la lista. Solo guardamos el registro de que te diste de baja, para nunca enviarte mensajes por error.`
                  )}
                </>
              ),
            },
            {
              title: w("Your check-in links", "Tus enlaces de check-in"),
              body: w(
                `Each link is for you and one payday. It stops working ${R.linkDays} days after payday, and it never shows past answers. No login, no account.`,
                `Cada enlace es para ti y un solo día de pago. Deja de funcionar ${R.linkDays} días después del día de pago, y nunca muestra respuestas anteriores. Sin cuenta ni contraseña.`
              ),
            },
            {
              title: w("How to stop", "Cómo dejar de participar"),
              body: w(
                "Text STOP to any message. It works right away and doesn't affect your job. Text START to come back.",
                "Envía STOP a cualquier mensaje. Funciona de inmediato y no afecta tu trabajo. Envía START para volver."
              ),
            },
            {
              title: w("A copy, a fix, or deletion", "Una copia, una corrección o borrar"),
              body: w(
                `Email ${PRIVACY_EMAIL} or text HELP. We'll send you a copy of your answers, fix your details, or delete your answers where the law allows. Some records must be kept by law, for example while a wage claim is open; we'll tell you if so.`,
                `Escribe a ${PRIVACY_EMAIL} o envía HELP. Te enviamos una copia de tus respuestas, corregimos tus datos o borramos tus respuestas cuando la ley lo permita. Algunos registros se deben guardar por ley, por ejemplo mientras haya un reclamo de salario abierto; te avisaremos si es así.`
              ),
            },
            {
              title: w("Keeping it safe", "Cómo lo protegemos"),
              body: w(
                "Everything is encrypted when it's sent and when it's stored. Only people with a reason to see your answers can.",
                "Todo está cifrado cuando se envía y cuando se guarda. Solo quienes tienen una razón para ver tus respuestas pueden verlas."
              ),
            },
            {
              title: w("Questions", "Preguntas"),
              body: w(`Email ${HELP_EMAIL}. We'll text you before any change that affects you.`, `Escribe a ${HELP_EMAIL}. Te avisaremos por mensaje antes de cualquier cambio que te afecte.`),
            },
          ]}
        />
      </div>
    </article>
  )
}

function OwnerNotice() {
  const { w } = useWorkerLang()
  const R = RETENTION
  const rows: [string, string][] = [
    [w("Answers, follow-ups and transcripts", "Respuestas, seguimientos y transcripciones"), w(`${R.answersYears} years after the payday`, `${R.answersYears} años después del día de pago`)],
    [w("Your notes and fixes on concerns", "Tus notas y correcciones de inquietudes"), w(`${R.answersYears} years after the concern`, `${R.answersYears} años después de la inquietud`)],
    [w("Consent records (yes, no, STOP, START)", "Registros de consentimiento (sí, no, STOP, START)"), w(`${R.consentYears} years after the last text`, `${R.consentYears} años después del último mensaje`)],
    [w("Mobile numbers of people who opted out or were removed", "Celulares de quienes se dieron de baja o fueron quitados"), w(`${R.numberDaysAfterOptOut} days, then only the opt-out record`, `${R.numberDaysAfterOptOut} días, luego solo el registro de baja`)],
    [w("Voice recordings", "Grabaciones de voz"), w(`${R.voiceDays} days after transcription`, `${R.voiceDays} días después de transcribir`)],
    [w("Check-in links", "Enlaces de check-in"), w(`Expire ${R.linkDays} days after payday`, `Vencen ${R.linkDays} días después del día de pago`)],
    [w("Your account, after you cancel", "Tu cuenta, después de cancelar"), w(`${R.accountDays} days to export, then deleted`, `${R.accountDays} días para exportar, luego se borra`)],
    [w("Backups", "Copias de seguridad"), w(`Roll off within ${R.backupDays} days`, `Se eliminan en ${R.backupDays} días`)],
  ]
  return (
    <article className="pt-4">
      <h1 className="type-step">
        {w("How FairShift handles your data.", "Cómo FairShift maneja tus datos.")}{" "}
        <span className="text-muted-foreground">{w("For business owners.", "Para dueños de negocios.")}</span>
      </h1>
      <Draft />
      <div className="mt-8">
        <FactRows
          collapsible
          rows={[
            {
              title: w("What we hold", "Qué guardamos"),
              body: w(
                "Your business profile and roster, every text sent, every answer and note, each person's consent history, and the dated record of what you did about each concern.",
                "El perfil de tu negocio y tu lista, cada mensaje enviado, cada respuesta y nota, el historial de consentimiento de cada persona y el registro con fecha de lo que hiciste con cada inquietud."
              ),
            },
            {
              title: w("Consent first", "Primero el consentimiento"),
              body: w(
                "Nobody gets a check-in without saying yes, by text or on the consent page. STOP is honoured at once. You can't sign someone up or back up; only they can.",
                "Nadie recibe un check-in sin decir que sí, por mensaje o en la página de consentimiento. STOP se respeta de inmediato. No puedes inscribir ni volver a inscribir a nadie; solo esa persona puede."
              ),
            },
            {
              title: w("Who can see what", "Quién puede ver qué"),
              body: w(
                "Access is by role. Owners and admins see answers. A manager named in an answer never sees it; it goes to the owner. Insurance agents and partner firms never see employees' answers, only what you choose to share, like that the program is running.",
                "El acceso es por función. Los dueños y administradores ven las respuestas. Un encargado mencionado en una respuesta nunca la ve; va al dueño. Los agentes de seguros y empresas asociadas nunca ven las respuestas de los empleados, solo lo que decidas compartir, como que el programa está en marcha."
              ),
            },
            {
              title: w("An append-only record", "Un registro donde solo se agrega"),
              body: w(
                "Every send, answer, edit and fix is timestamped and kept as written. A correction is a new entry, never a change to an old one. You can export the whole record at any time.",
                "Cada envío, respuesta, edición y corrección lleva fecha y hora y se guarda tal como se escribió. Una corrección es una entrada nueva, nunca un cambio a una anterior. Puedes exportar todo el registro en cualquier momento."
              ),
            },
            {
              title: w("Security", "Seguridad"),
              body: w(
                "Encrypted in transit (TLS 1.2 or later) and at rest (AES-256). Staff access is logged and limited to support you ask for. Data is stored in the United States.",
                "Cifrado en tránsito (TLS 1.2 o superior) y en reposo (AES-256). El acceso del personal queda registrado y se limita al soporte que pidas. Los datos se guardan en Estados Unidos."
              ),
            },
            {
              title: w("No selling, no ads", "Sin venta, sin anuncios"),
              body: w(
                "We never sell data, yours or your employees'. The only outside service that touches messages is the text carrier that delivers them.",
                "Nunca vendemos datos, ni tuyos ni de tus empleados. El único servicio externo que toca los mensajes es el operador que los entrega."
              ),
            },
          ]}
        />
      </div>

      <h2 className="mt-10 type-row">{w("How long we keep it", "Cuánto tiempo lo guardamos")}</h2>
      <p className="mt-2 type-small text-muted-foreground">
        {w(
          `Proposed. ${R.answersYears} years matches California's longest wage-claim lookback (4 years under the Unfair Competition Law). Pending counsel's review.`,
          `Propuesta. ${R.answersYears} años coincide con el plazo más largo para reclamos de salario en California (4 años bajo la Ley de Competencia Desleal). Pendiente de revisión legal.`
        )}
      </p>
      <dl className="mt-4 border-t">
        {rows.map(([what, how]) => (
          <div key={what} className="grid gap-x-4 gap-y-0.5 border-b py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,12rem)]">
            <dt className="type-small">{what}</dt>
            <dd className="type-small text-muted-foreground">{how}</dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

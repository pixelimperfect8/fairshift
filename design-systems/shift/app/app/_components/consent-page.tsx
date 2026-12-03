"use client"

// The consent page: where the link in the invite text and email goes. No
// login: the link carries one person's token. It says who is asking, what
// will be texted and when, that answers never touch pay, who sees them, and
// lets the person pick a language and say yes or no thanks. Their choice is
// recorded with the time, how, the wording version and the language.
import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"

import {
  appendConsent,
  consentLog,
  consentState,
  CONSENT_WORDING,
  optInLink,
} from "../_lib/consent"
import { firstName, languages } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { msgLang, stopReply, yesReply } from "../_lib/messages"
import { Link, useQuery } from "../_lib/nav"
import { setState, usePrototype, type State, type Worker } from "../_lib/store"
import { TextThread } from "./consent-ui"
import { FactRows, PreviewSwitch, useWorkerLang, WorkerFrame } from "./worker-frame"

/** Languages by their own names, for the person choosing. */
export const nativeName: Record<string, string> = {
  English: "English",
  Spanish: "Español",
  Chinese: "中文",
  Tagalog: "Tagalog",
  Vietnamese: "Tiếng Việt",
  Korean: "한국어",
}

/** The person a preview link names (?w=id), or the first on the roster. */
export function usePreviewPerson(): { state: State; worker: Worker | null } {
  const state = usePrototype()
  const id = useQuery().get("w")
  const all = [...state.workers, ...(state.removed ?? [])]
  return { state, worker: all.find((w) => w.id === id) ?? state.workers[0] ?? null }
}

/** When there is no one to show: the preview needs a roster. */
export function NoOne() {
  const t = useT()
  return (
    <main className="fs-wrap py-16">
      <h1 className="type-row">{t("No one to preview yet.", "Aún no hay a quién mostrar.")}</h1>
      <p className="mt-2 type-body text-muted-foreground">
        {t("Add people to the roster first.", "Primero agrega personas a la lista.")}
      </p>
      <Button className="mt-6" nativeButton={false} render={<Link href="/app" />}>
        {t("Go to the dashboard", "Ir al panel")}
      </Button>
    </main>
  )
}

type View = "choose" | "in"

export function ConsentPage() {
  const { state, worker } = usePreviewPerson()
  if (!worker) return <NoOne />
  return <ConsentFor key={worker.id} state={state} worker={worker} />
}

function ConsentFor({ state, worker }: { state: State; worker: Worker }) {
  const t = useT()
  // which page opens is decided once, as the link is opened: choosing on it
  // then shows its confirmation rather than jumping to the other page
  const [shown, setView] = useState<View>(() =>
    consentState(consentLog(state, worker)).state === "opted-in" ? "in" : "choose"
  )
  return (
    <WorkerFrame
      address={optInLink(worker)}
      who={t(`What ${worker.name} sees from the invite`, `Lo que ve ${worker.name} desde la invitación`)}
      initialLang={msgLang(worker.language)}
      controls={
        <PreviewSwitch
          label={t("Which page to show", "Qué página mostrar")}
          value={shown}
          onChange={(v) => setView(v)}
          options={[
            { value: "choose", label: t("Invite page", "Invitación") },
            { value: "in", label: t("Already in", "Ya inscrito") },
          ]}
        />
      }
      note={t(
        "Prototype: choosing here records it on their consent history, as if they did it.",
        "Prototipo: elegir aquí lo registra en su historial de consentimiento, como si lo hubiera hecho."
      )}
    >
      {/* keyed: a fresh page per person and view */}
      <ConsentBody key={`${worker.id}-${shown}`} state={state} worker={worker} shown={shown} />
    </WorkerFrame>
  )
}

function ConsentBody({ state, worker, shown }: { state: State; worker: Worker; shown: "choose" | "in" }) {
  const { w, lang, date } = useWorkerLang()
  const business = state.profile.name
  const owner = state.profile.contactName
  const [textIn, setTextIn] = useState(languages.includes(worker.language) ? worker.language : "English")
  const [done, setDone] = useState<null | "yes" | "no" | "stopped">(null)
  const first = firstName(worker.name)
  const next = date(state.profile.nextPayday)

  const yes = () => {
    if (textIn !== worker.language)
      setState((s) => ({
        ...s,
        workers: s.workers.map((x) => (x.id === worker.id ? { ...x, language: textIn } : x)),
      }))
    appendConsent(setState, worker.id, { kind: "opted-in", how: "link", lang: textIn, wording: CONSENT_WORDING })
    setDone("yes")
  }
  const no = () => {
    appendConsent(setState, worker.id, { kind: "declined", how: "link", lang: textIn, wording: CONSENT_WORDING })
    setDone("no")
  }
  const stop = () => {
    appendConsent(setState, worker.id, { kind: "opted-out", how: "link" })
    setDone("stopped")
  }

  if (done)
    return (
      <div className="pt-6">
        <HugeiconsIcon
          icon={CheckmarkCircle02Icon}
          strokeWidth={1.5}
          aria-hidden
          className="size-10 text-success"
        />
        <h1 className="mt-4 type-step">
          {done === "yes"
            ? w("You're in.", "Listo, ya estás inscrito.")
            : done === "no"
              ? w("Got it. We won't text you.", "Entendido. No te enviaremos mensajes.")
              : w("You're opted out.", "Ya no recibirás mensajes.")}
        </h1>
        <p className="mt-4 type-body text-muted-foreground">
          {done === "yes"
            ? w(
                `Your first check-in comes on ${next}. Answering is always optional, and you can stop anytime by texting STOP.`,
                `Tu primer check-in llega el ${next}. Responder siempre es opcional, y puedes dejar de recibirlos cuando quieras enviando STOP.`
              )
            : w(
                `Nothing changes at work. If you change your mind, text START to FairShift or open this link again.`,
                `Nada cambia en el trabajo. Si cambias de opinión, envía START a FairShift o abre este enlace otra vez.`
              )}
        </p>
        {done !== "no" && (
          <div className="mt-6">
            <p className="mb-2 type-small text-muted-foreground">
              {w("We also sent you this text:", "También te enviamos este mensaje:")}
            </p>
            <TextThread
              caption={w("From FairShift's registered number", "Del número registrado de FairShift")}
              lang={lang}
              lines={[{ from: "fairshift", text: done === "yes" ? yesReply(lang, business) : stopReply(lang, business) }]}
            />
          </div>
        )}
      </div>
    )

  if (shown === "in")
    return (
      <div className="pt-6">
        <h1 className="type-step">
          {w(`You're signed up, ${first}.`, `Ya estás inscrito, ${first}.`)}{" "}
          <span className="text-muted-foreground">
            {w(`Your next check-in comes on ${next}.`, `Tu próximo check-in llega el ${next}.`)}
          </span>
        </h1>
        <p className="mt-5 type-body text-muted-foreground">
          {w(
            `${business} gets 3 quick questions to you each payday. Answering is optional and never affects your pay.`,
            `${business} te envía 3 preguntas rápidas cada día de pago. Responder es opcional y nunca afecta tu pago.`
          )}
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <Button variant="outline" size="lg" className="w-full" onClick={stop}>
            {w("Stop my check-ins", "Dejar de recibir check-ins")}
          </Button>
          <p className="type-small text-muted-foreground">
            {w(
              "Same as texting STOP. It takes effect right away, and nobody at work is asked to follow up.",
              "Es lo mismo que enviar STOP. Aplica de inmediato, y a nadie en el trabajo se le pide dar seguimiento."
            )}
          </p>
        </div>
      </div>
    )

  return (
    <div className="pt-6">
      <p className="type-small text-muted-foreground">{w(`For ${worker.name}`, `Para ${worker.name}`)}</p>
      <h1 className="mt-2 type-step">
        {w(
          `${business} would like to text you 3 questions each payday.`,
          `${business} quiere enviarte 3 preguntas por texto cada día de pago.`
        )}{" "}
        <span className="text-muted-foreground">{w("It's your choice.", "Tú decides.")}</span>
      </h1>

      <div className="mt-8">
        <FactRows
          rows={[
            {
              title: w("What we'll text, and when", "Qué te enviaremos y cuándo"),
              body: w(
                "On each payday, separate from your paycheck: 3 quick questions about breaks, pay and how work is going. About a minute. Reply 1 or 2, or answer on a short web page.",
                "Cada día de pago, aparte de tu cheque: 3 preguntas rápidas sobre descansos, pago y cómo va el trabajo. Más o menos un minuto. Responde 1 o 2, o contesta en una página web corta."
              ),
            },
            {
              title: w("Your answers won't affect your pay", "Tus respuestas no afectan tu pago"),
              body: w(
                "It's voluntary. Saying no, skipping questions or stopping later never affects your pay or your job. You never have to answer to get paid.",
                "Es voluntario. Decir que no, saltar preguntas o dejar de participar nunca afecta tu pago ni tu trabajo. Nunca tienes que responder para recibir tu pago."
              ),
            },
            {
              title: w("Who sees your answers", "Quién ve tus respuestas"),
              body: w(
                `${owner || "The owner"} and the admins they choose at ${business}. If an answer names your manager, it goes to the owner, not to your manager. Never insurance agents or other companies. We never sell your data.`,
                `${owner || "El dueño"} y los administradores que elija en ${business}. Si una respuesta menciona a tu encargado, va al dueño, no a tu encargado. Nunca agentes de seguros ni otras empresas. Nunca vendemos tus datos.`
              ),
            },
            {
              title: w("Stop anytime", "Deja de participar cuando quieras"),
              body: w("Text STOP to any message. Text HELP to learn who we are.", "Envía STOP a cualquier mensaje. Envía HELP para saber quiénes somos."),
            },
          ]}
        />
      </div>

      <fieldset className="mt-8">
        <legend className="type-label">{w("Text me in", "Envíame los mensajes en")}</legend>
        <RadioGroup value={textIn} onValueChange={(v) => setTextIn(String(v))} className="mt-3 grid grid-cols-2 gap-2">
          {languages.map((l) => (
            <Label
              key={l}
              htmlFor={`lang-${l}`}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg bg-foreground/[0.05] px-3 has-data-checked:bg-primary/10"
            >
              <RadioGroupItem id={`lang-${l}`} value={l} />
              <span lang={l === "English" ? "en" : l === "Spanish" ? "es" : undefined}>{nativeName[l] ?? l}</span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>

      <div className="mt-8 flex flex-col gap-3">
        <Button size="lg" className="h-14 w-full text-base" onClick={yes}>
          {w("Yes, text me on payday", "Sí, envíenme mensajes el día de pago")}
        </Button>
        <Button size="lg" variant="outline" className="h-14 w-full text-base" onClick={no}>
          {w("No thanks", "No, gracias")}
        </Button>
      </div>

      <p className="mt-6 type-small text-muted-foreground">
        {w(
          `By choosing Yes, you agree to get up to 6 texts each payday from FairShift for ${business}: the questions and a thank you. Message and data rates may apply. Saying yes is not a condition of your job. Text STOP to stop, HELP for help.`,
          `Al elegir Sí, aceptas recibir hasta 6 mensajes cada día de pago de FairShift para ${business}: las preguntas y un agradecimiento. Pueden aplicar tarifas de mensajes y datos. Decir que sí no es una condición de tu trabajo. Envía STOP para dejar de recibirlos, HELP para ayuda.`
        )}{" "}
        <Link href={`/app/privacy?for=worker&lang=${lang}`} className="text-foreground underline underline-offset-4">
          {w("Privacy notice", "Aviso de privacidad")}
        </Link>
        . {w(`Wording ${CONSENT_WORDING}.`, `Texto ${CONSENT_WORDING}.`)}
      </p>
    </div>
  )
}

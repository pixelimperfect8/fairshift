"use client"

// The answer page: the link in a payday text opens it. One question per
// screen, big targets, Skip everywhere, an optional "what happened?" after a
// problem, and a done screen. No login and no account: the link is a token for
// one person and one payday, it stops working when the check-in closes, and it
// never shows past answers. Answers given here land in the same record as
// answers by text.
import { useEffect, useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  CheckmarkCircle02Icon,
  Clock01Icon,
  Mic01Icon,
  SquareLock02Icon,
  StopCircleIcon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

import { addDaysISO, firstName } from "../_lib/data"
import { checkinLink, consentLog, consentState } from "../_lib/consent"
import { useT } from "../_lib/i18n"
import { msgLang } from "../_lib/messages"
import { Link } from "../_lib/nav"
import type { State, Worker } from "../_lib/store"
import { pageQuestions, type PageQuestion } from "../_lib/worker-status"
import { NoOne, usePreviewPerson } from "./consent-page"
import { PreviewSwitch, useWorkerLang, WorkerFrame } from "./worker-frame"

/** How long a check-in stays open after payday, in days. */
export const OPEN_DAYS = 3

type View = "questions" | "answered" | "expired"

export function CheckinPage() {
  const { state, worker } = usePreviewPerson()
  const t = useT()
  const [view, setView] = useState<View>("questions")
  const questions = useMemo(() => pageQuestions(state, worker ?? undefined), [state, worker])
  if (!worker) return <NoOne />
  const payday = state.profile.nextPayday
  const s = consentState(consentLog(state, worker)).state
  return (
    <WorkerFrame
      address={checkinLink(worker, payday)}
      who={t(`${worker.name}'s check-in page`, `Página del check-in de ${worker.name}`)}
      initialLang={msgLang(worker.language)}
      controls={
        <PreviewSwitch
          label={t("Which state to show", "Qué estado mostrar")}
          value={view}
          onChange={setView}
          options={[
            { value: "questions", label: t("Questions", "Preguntas") },
            { value: "answered", label: t("Already answered", "Ya respondió") },
            { value: "expired", label: t("Link expired", "Enlace vencido") },
          ]}
        />
      }
      note={
        state.live && s !== "opted-in"
          ? t(
              `${firstName(worker.name)} hasn't said yes, so they don't get this link. Shown so you can see the page.`,
              `${firstName(worker.name)} no ha dicho que sí, así que no recibe este enlace. Se muestra para que veas la página.`
            )
          : t(
              "Prototype: answers here aren't saved. In the product they land in the record with the text replies, marked as answered on the page.",
              "Prototipo: las respuestas aquí no se guardan. En el producto llegan al registro junto con las respuestas por texto, marcadas como respondidas en la página."
            )
      }
    >
      <CheckinBody key={`${worker.id}-${view}`} state={state} worker={worker} view={view} questions={questions} />
    </WorkerFrame>
  )
}

type Given = { reply: string | null; said?: string; voice?: number }

function CheckinBody({
  state,
  worker,
  view,
  questions,
}: {
  state: State
  worker: Worker
  view: View
  questions: PageQuestion[]
}) {
  const { w, date, lang } = useWorkerLang()
  const business = state.profile.name
  const payday = state.profile.nextPayday
  const closes = addDaysISO(payday, OPEN_DAYS)
  const [step, setStep] = useState(0)
  const [followUp, setFollowUp] = useState(false)
  const [given, setGiven] = useState<Given[]>([])
  const total = questions.length
  const q = questions[step]

  if (view === "expired")
    return (
      <Message
        icon={Clock01Icon}
        title={w("This check-in has closed.", "Este check-in ya cerró.")}
        body={w(
          `Check-ins stay open for ${OPEN_DAYS} days after payday. Your next one comes by text on ${date(payday)}.`,
          `Los check-ins quedan abiertos ${OPEN_DAYS} días después del día de pago. El próximo te llega por texto el ${date(payday)}.`
        )}
        foot={w(
          "To keep your answers private, old links can't open past check-ins or show your answers.",
          "Para proteger tus respuestas, los enlaces viejos no abren check-ins anteriores ni muestran tus respuestas."
        )}
      />
    )

  if (view === "answered")
    return (
      <Message
        icon={CheckmarkCircle02Icon}
        title={w("You already answered this check-in. Thanks.", "Ya respondiste este check-in. Gracias.")}
        body={w(
          `Your answers went to ${business}. Your next check-in comes on ${date(payday)}.`,
          `Tus respuestas llegaron a ${business}. Tu próximo check-in llega el ${date(payday)}.`
        )}
        foot={w(
          "To keep your answers private, this page doesn't show them again.",
          "Para proteger tus respuestas, esta página no las vuelve a mostrar."
        )}
      />
    )

  if (!q)
    return (
      <Message
        icon={CheckmarkCircle02Icon}
        title={w("Thanks. That's all until next payday.", "Gracias. Eso es todo hasta el próximo día de pago.")}
        body={w(
          `Your answers went to ${business}. They don't affect your pay. If you wrote about a problem, the owner sees it, not your manager.`,
          `Tus respuestas llegaron a ${business}. No afectan tu pago. Si escribiste sobre un problema, lo ve el dueño, no tu encargado.`
        )}
        foot={w(
          `This link stops working on ${date(closes, "short")}. Text STOP anytime to stop getting check-ins.`,
          `Este enlace deja de funcionar el ${date(closes, "short")}. Envía STOP cuando quieras para dejar de recibir check-ins.`
        )}
      />
    )

  const answer = (reply: string | null) => {
    const next = [...given]
    next[step] = { reply }
    setGiven(next)
    const problem = q.kind === "yes-no" ? reply === "2" : reply !== null && Number(reply) <= 2
    if (problem) setFollowUp(true)
    else setStep(step + 1)
  }
  const finishFollowUp = (said?: string, voice?: number) => {
    const next = [...given]
    next[step] = { ...next[step], said, voice }
    setGiven(next)
    setFollowUp(false)
    setStep(step + 1)
  }

  return (
    <div className="pt-4">
      {step === 0 && !followUp && (
        <p className="mb-6 type-body text-muted-foreground">
          {w(
            `Hi ${firstName(worker.name)}. Payday check-in from ${business}, ${date(payday, "short")}. ${total} quick questions, all optional. Your answers won't affect your pay.`,
            `Hola ${firstName(worker.name)}. Check-in del día de pago de ${business}, ${date(payday, "short")}. ${total} preguntas rápidas, todas opcionales. Tus respuestas no afectan tu pago.`
          )}
        </p>
      )}

      {/* progress marks, as the design system draws them: hairlines that fill from the left */}
      <div aria-hidden className="grid gap-2" style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}>
        {questions.map((_, i) => (
          <span key={i} className={cn("block h-0.5", i <= step ? "bg-primary" : "bg-foreground/10")} />
        ))}
      </div>
      <p className="mt-3 type-small text-muted-foreground" aria-live="polite">
        {w(`Question ${step + 1} of ${total}`, `Pregunta ${step + 1} de ${total}`)}
      </p>

      {followUp ? (
        <FollowUp onDone={finishFollowUp} />
      ) : (
        <section aria-labelledby="question">
          <h1 id="question" className="mt-4 type-step" lang={lang}>
            {lang === "es" ? q.es : q.en}
          </h1>
          {q.kind === "yes-no" ? (
            <div className="mt-8 grid grid-cols-2 gap-3">
              <Button size="lg" variant="outline" className="h-16 text-lg" onClick={() => answer("1")}>
                {w("Yes", "Sí")}
              </Button>
              <Button size="lg" variant="outline" className="h-16 text-lg" onClick={() => answer("2")}>
                No
              </Button>
            </div>
          ) : (
            <div className="mt-8">
              <div className="grid grid-cols-5 gap-2" role="group" aria-label={w("1 to 5", "Del 1 al 5")}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Button
                    key={n}
                    size="lg"
                    variant="outline"
                    className="h-16 px-0 text-lg tabular-nums"
                    onClick={() => answer(String(n))}
                    aria-label={
                      n === 1
                        ? w("1, not at all", "1, nada")
                        : n === 5
                          ? w("5, very much", "5, mucho")
                          : String(n)
                    }
                  >
                    {n}
                  </Button>
                ))}
              </div>
              <div className="mt-2 flex justify-between type-small text-muted-foreground">
                <span>{w("1 Not at all", "1 Nada")}</span>
                <span>{w("5 Very much", "5 Mucho")}</span>
              </div>
            </div>
          )}
          <Button variant="ghost" className="mt-6 -ml-3" onClick={() => answer(null)}>
            {w("Skip this question", "Saltar esta pregunta")}
          </Button>
        </section>
      )}
    </div>
  )
}

/** After a problem answer: what happened, in their own words or a voice note. Optional. */
function FollowUp({ onDone }: { onDone: (said?: string, voice?: number) => void }) {
  const { w } = useWorkerLang()
  const [text, setText] = useState("")
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [voice, setVoice] = useState<number | null>(null)
  useEffect(() => {
    if (!recording) return
    const id = setInterval(() => setSeconds((s) => s + 1), 1000)
    return () => clearInterval(id)
  }, [recording])
  const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`

  return (
    <section aria-labelledby="follow-up">
      <h1 id="follow-up" className="mt-4 type-step">
        {w("Thanks. What happened?", "Gracias. ¿Qué pasó?")}
      </h1>
      <p className="mt-3 type-body text-muted-foreground">
        {w(
          "Optional. Write it in your own words, in any language, or leave a voice note. If it's about your manager, it goes to the owner, not to them.",
          "Opcional. Escríbelo con tus palabras, en cualquier idioma, o deja una nota de voz. Si es sobre tu encargado, va al dueño, no a tu encargado."
        )}
      </p>
      <label htmlFor="said" className="sr-only">
        {w("What happened", "Qué pasó")}
      </label>
      <Textarea
        id="said"
        className="mt-5 min-h-32 text-base"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={w("What happened, and when?", "¿Qué pasó y cuándo?")}
      />
      <div className="mt-3">
        {voice !== null ? (
          <div className="flex items-center justify-between gap-3 rounded-lg bg-foreground/[0.05] px-3 py-2">
            <span className="flex items-center gap-2 type-small">
              <HugeiconsIcon icon={Mic01Icon} strokeWidth={1.75} aria-hidden className="size-4" />
              {w(`Voice note, ${clock(voice)}`, `Nota de voz, ${clock(voice)}`)}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setVoice(null)}>
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} data-icon="inline-start" />
              {w("Remove", "Quitar")}
            </Button>
          </div>
        ) : recording ? (
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => {
              setRecording(false)
              setVoice(Math.max(seconds, 1))
            }}
          >
            <HugeiconsIcon icon={StopCircleIcon} strokeWidth={2} data-icon="inline-start" className="text-destructive" />
            <span aria-live="polite">{w(`Recording ${clock(seconds)}. Tap to stop`, `Grabando ${clock(seconds)}. Toca para parar`)}</span>
          </Button>
        ) : (
          <Button
            variant="outline"
            size="lg"
            className="w-full"
            onClick={() => {
              setSeconds(0)
              setRecording(true)
            }}
          >
            <HugeiconsIcon icon={Mic01Icon} strokeWidth={2} data-icon="inline-start" />
            {w("Record a voice note", "Grabar una nota de voz")}
          </Button>
        )}
      </div>
      <div className="mt-8 flex flex-col gap-3">
        <Button size="lg" className="h-14 w-full text-base" onClick={() => onDone(text.trim() || undefined, voice ?? undefined)}>
          {w("Send", "Enviar")}
        </Button>
        <Button variant="ghost" onClick={() => onDone()}>
          {w("Skip", "Saltar")}
        </Button>
      </div>
    </section>
  )
}

function Message({
  icon,
  title,
  body,
  foot,
}: {
  icon: typeof Clock01Icon
  title: string
  body: string
  foot: string
}) {
  const { w, lang } = useWorkerLang()
  return (
    <div className="pt-6">
      <HugeiconsIcon icon={icon} strokeWidth={1.5} aria-hidden className="size-10 text-muted-foreground" />
      <h1 className="mt-4 type-step">{title}</h1>
      <p className="mt-4 type-body text-muted-foreground">{body}</p>
      <p className="mt-6 flex gap-2 type-small text-muted-foreground">
        <HugeiconsIcon icon={SquareLock02Icon} strokeWidth={1.75} aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {foot}{" "}
          <Link href={`/app/privacy?for=worker&lang=${lang}`} className="text-foreground underline underline-offset-4">
            {w("Privacy notice", "Aviso de privacidad")}
          </Link>
        </span>
      </p>
    </div>
  )
}

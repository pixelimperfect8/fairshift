"use client"

// The frame for what a worker sees on their phone: the consent page, the
// check-in page and the privacy notice. It covers the owner's dashboard
// entirely, with a strip across the top that says this is a preview, and why.
// The page itself is plain and calm: FairShift's name, who is asking, the
// worker's own language, big targets, and the privacy notice one tap away.
// No login, no account: the link itself is the key, for one person.
import { createContext, useContext, useEffect, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowDown01Icon, Cancel01Icon, InformationCircleIcon, ViewIcon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import { useT } from "../_lib/i18n"
import type { MsgLang } from "../_lib/messages"
import { goBack, Link, useRouter } from "../_lib/nav"

type WorkerLang = {
  lang: MsgLang
  setLang: (l: MsgLang) => void
  /** English or Spanish, by the page's language (not the owner's) */
  w: (en: string, es: string) => string
  /** a date in the page's language */
  date: (iso: string, style?: "long" | "short") => string
}

const Ctx = createContext<WorkerLang | null>(null)

export function useWorkerLang() {
  const v = useContext(Ctx)
  if (!v) throw new Error("useWorkerLang outside WorkerFrame")
  return v
}

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/**
 * `address` is the link as the worker sees it, `who` says whose view this is,
 * `controls` are the preview's own switches (shown in the strip, not the page).
 */
export function WorkerFrame({
  address,
  who,
  initialLang,
  controls,
  note,
  children,
}: {
  address: string
  who: string
  initialLang: MsgLang
  controls?: React.ReactNode
  /** a note for the reviewer only, shown as the Preview chip's tooltip */
  note?: React.ReactNode
  children: React.ReactNode
}) {
  const t = useT()
  const router = useRouter()
  const [lang, setLang] = useState<MsgLang>(initialLang)
  // a different person or page brings their own language
  useEffect(() => setLang(initialLang), [initialLang])
  const value: WorkerLang = {
    lang,
    setLang,
    w: (en, es) => (lang === "es" ? es : en),
    date: (iso, style = "long") =>
      iso
        ? parse(iso).toLocaleDateString(
            lang === "es" ? "es-US" : "en-US",
            style === "long" ? { weekday: "long", month: "long", day: "numeric" } : { month: "short", day: "numeric" }
          )
        : "",
  }

  return (
    <Ctx.Provider value={value}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(`Preview: ${who}`, `Vista previa: ${who}`)}
        className="fixed inset-0 z-[60] overflow-y-auto bg-background"
      >
        {/* for the reviewer: what this is, and the way back */}
        <div className="sticky top-0 z-10 border-b bg-[var(--band)]">
          <div className="mx-auto flex max-w-[64rem] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
            {/* the reviewer's note is a tooltip on the Preview chip, so the strip stays one line */}
            {note ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary"
                    />
                  }
                >
                  <HugeiconsIcon icon={ViewIcon} strokeWidth={2} aria-hidden className="size-3.5" />
                  {t("Preview", "Vista previa")}
                  <HugeiconsIcon icon={InformationCircleIcon} strokeWidth={2} aria-hidden className="size-3.5 opacity-70" />
                  <span className="sr-only">{note}</span>
                </TooltipTrigger>
                <TooltipContent className="max-w-72">{note}</TooltipContent>
              </Tooltip>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} aria-hidden className="size-3.5" />
                {t("Preview", "Vista previa")}
              </span>
            )}
            <span className="min-w-0 flex-1 basis-40 type-small text-muted-foreground">
              {who} <span className="whitespace-nowrap">· {address}</span>
            </span>
            {controls && <div className="order-last basis-full sm:order-none sm:basis-auto">{controls}</div>}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => goBack(router.push)}
              aria-label={t("Close preview", "Cerrar vista previa")}
            >
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} data-icon="inline-start" />
              <span className="max-sm:sr-only">{t("Close preview", "Cerrar")}</span>
            </Button>
          </div>
        </div>

        <div lang={lang} className="mx-auto flex min-h-[calc(100dvh-3.25rem)] max-w-[30rem] flex-col px-5">
          <header className="flex items-center justify-between gap-3 py-5">
            <span className="text-[1.15rem] font-semibold tracking-[-0.04em]">FairShift</span>
            <PageLanguage />
          </header>
          <main className="flex-1 pb-10">{children}</main>
          <footer className="border-t py-6 type-small text-muted-foreground">
            <p>
              {value.w(
                "FairShift is a private company, not a government agency.",
                "FairShift es una empresa privada, no una agencia del gobierno."
              )}
            </p>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              <Link href={`/app/privacy?for=worker&lang=${lang}`} className="text-foreground underline underline-offset-4">
                {value.w("Privacy notice", "Aviso de privacidad")}
              </Link>
              <span>help@fairshift.co</span>
            </p>
          </footer>
        </div>
      </div>
    </Ctx.Provider>
  )
}

/** English or Español for the page itself, as two squared segments. */
function PageLanguage() {
  const { lang, setLang } = useWorkerLang()
  return (
    <div
      role="radiogroup"
      aria-label={lang === "es" ? "Idioma de la página" : "Page language"}
      className="flex h-10 items-stretch rounded-lg bg-foreground/[0.06] p-0.5"
    >
      {(
        [
          ["en", "English"],
          ["es", "Español"],
        ] as const
      ).map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={lang === v}
          lang={v}
          onClick={() => setLang(v)}
          className={cn(
            "rounded-md px-3 type-small font-medium transition-colors",
            lang === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** A small segmented switch for the preview strip (which state of the page to show). */
export function PreviewSwitch<V extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: V
  onChange: (v: V) => void
  options: { value: V; label: string }[]
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-8 items-stretch rounded-lg bg-foreground/[0.06] p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
            value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/**
 * Ruled rows of plain facts: the page's main way of saying things. A long
 * notice passes `collapsible`: each title is a row that opens in place with a
 * chevron, so a phone shows every heading at once instead of one long page.
 */
export function FactRows({
  rows,
  collapsible,
}: {
  rows: { title: string; body: React.ReactNode }[]
  collapsible?: boolean
}) {
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]))
  if (!collapsible)
    return (
      <dl className="border-t">
        {rows.map((r) => (
          <div key={r.title} className="border-b py-4">
            <dt className="type-label">{r.title}</dt>
            <dd className="mt-1 type-body text-muted-foreground">{r.body}</dd>
          </div>
        ))}
      </dl>
    )
  const all = open.size === rows.length
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(all ? new Set() : new Set(rows.map((_, i) => i)))}
          className="rounded-md px-1 type-small text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          {all ? <CloseAll /> : <OpenAll />}
        </button>
      </div>
      <ul className="border-t">
        {rows.map((r, i) => {
          const on = open.has(i)
          const id = `fact-${i}`
          return (
            <li key={r.title} className="border-b">
              <h2>
                <button
                  type="button"
                  aria-expanded={on}
                  aria-controls={id}
                  onClick={() =>
                    setOpen((prev) => {
                      const next = new Set(prev)
                      if (next.has(i)) next.delete(i)
                      else next.add(i)
                      return next
                    })
                  }
                  className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left type-label"
                >
                  {r.title}
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    strokeWidth={2}
                    aria-hidden
                    className={cn(
                      "size-5 shrink-0 text-muted-foreground transition-transform duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                      on && "rotate-180"
                    )}
                  />
                </button>
              </h2>
              <div
                id={id}
                inert={!on}
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-[350ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none",
                  on ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                )}
              >
                <div className="min-h-0 overflow-hidden">
                  <div className="pb-4 type-body text-muted-foreground">{r.body}</div>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function OpenAll() {
  const { w } = useWorkerLang()
  return <>{w("Open all", "Abrir todo")}</>
}
function CloseAll() {
  const { w } = useWorkerLang()
  return <>{w("Close all", "Cerrar todo")}</>
}

"use client"

// Search the record by person, from anywhere: a search mark in the header (or
// ⌘K / Ctrl+K) opens a dialog. Type a name, pick someone, and see everything
// on record for them: the concerns they raised and every check-in they got,
// with their answers, one conversation open at a time.
import { useEffect, useMemo, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"

import { formatDate, languageLabel, plural } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { buildLedger, checkinThread, type Checkin, type ConcernDetail } from "../_lib/ledger"
import type { State, Worker } from "../_lib/store"
import { AnswerMarks, Collapsible, summaryText, ThreadView } from "./record"

/** What the person viewing may see (see _lib/access.ts); leave out for everything. */
export type SearchAllow = {
  person: (w: Worker) => boolean
  concern: (c: ConcernDetail) => boolean
  checkin: (c: Checkin) => boolean
}

export function PeopleSearch({ state, allow }: { state: State; allow?: SearchAllow }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [person, setPerson] = useState<Worker | null>(null)

  // ⌘K / Ctrl+K opens it from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const close = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setQuery("")
      setPerson(null)
    }
  }

  const q = query.trim().toLowerCase()
  const matches = state.workers.filter(
    (w) =>
      (!allow || allow.person(w)) &&
      (!q || `${w.name} ${w.location} ${w.manager}`.toLowerCase().includes(q))
  )

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("Search people (⌘K)", "Buscar personas (⌘K)")}
        title={t("Search people (⌘K)", "Buscar personas (⌘K)")}
        onClick={() => setOpen(true)}
        className="max-sm:size-9"
      >
        <HugeiconsIcon icon={Search01Icon} strokeWidth={2} aria-hidden />
      </Button>

      <Dialog open={open} onOpenChange={close}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          {person ? (
            <PersonRecord
              state={state}
              person={person}
              allow={allow}
              onBack={() => setPerson(null)}
            />
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t("Search people", "Buscar personas")}
                </DialogTitle>
                <DialogDescription>
                  {t(
                    "Find anyone on the roster to see every check-in and concern on record for them.",
                    "Busca a cualquier persona de la lista para ver cada check-in e inquietud en su registro."
                  )}
                </DialogDescription>
              </DialogHeader>
              <InputGroup>
                <InputGroupInput
                  type="search"
                  autoFocus
                  aria-label={t(
                    "Name, location or manager",
                    "Nombre, lugar o encargado"
                  )}
                  placeholder={t(
                    "Name, location or manager",
                    "Nombre, lugar o encargado"
                  )}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && matches[0]) setPerson(matches[0])
                  }}
                />
                <InputGroupAddon>
                  <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
                </InputGroupAddon>
              </InputGroup>
              {matches.length === 0 ? (
                <p className="py-6 text-center type-small text-muted-foreground">
                  {t(
                    "No one on the roster matches.",
                    "Nadie en la lista coincide."
                  )}
                </p>
              ) : (
                <ul
                  className="-mx-2 max-h-[22rem] overflow-y-auto"
                  aria-label={t("People", "Personas")}
                >
                  {matches.map((w) => (
                    <li key={w.id}>
                      <button
                        type="button"
                        onClick={() => setPerson(w)}
                        className="flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2.5 text-left hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05] focus-visible:outline-none"
                      >
                        <span className="min-w-0">
                          <span className="block truncate type-label">
                            {w.name}
                          </span>
                          <span className="block type-small text-muted-foreground">
                            {w.location} · {languageLabel(w.language)}
                          </span>
                        </span>
                        <HugeiconsIcon
                          icon={ArrowDown01Icon}
                          strokeWidth={2}
                          aria-hidden
                          className="size-4 shrink-0 -rotate-90 text-muted-foreground"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/** Everything on record for one person. */
function PersonRecord({
  state,
  person,
  allow,
  onBack,
}: {
  state: State
  person: Worker
  allow?: SearchAllow
  onBack: () => void
}) {
  const t = useT()
  const { checkins, concerns } = useMemo(() => buildLedger(state), [state])
  const mine = checkins
    .filter((c) => c.worker.name === person.name && (!allow || allow.checkin(c)))
    .sort((a, b) => b.payday.localeCompare(a.payday))
  const raised = concerns.filter(
    (c) =>
      c.threads.some((th) => th.worker.name === person.name) &&
      (!allow || allow.concern(c))
  )
  const answered = mine.filter((c) => c.answered).length
  const [openKey, setOpenKey] = useState<string | null>(null)

  return (
    <>
      <DialogHeader>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 w-fit"
          onClick={onBack}
        >
          <HugeiconsIcon
            icon={ArrowLeft01Icon}
            strokeWidth={2}
            data-icon="inline-start"
          />
          {t("All people", "Todas las personas")}
        </Button>
        <DialogTitle>{person.name}</DialogTitle>
        <DialogDescription>
          {person.location} · {t("reads", "lee")}{" "}
          {t(person.language, languageLabel(person.language).toLowerCase())} ·{" "}
          {t("manager", "encargado")} {person.manager || "—"} ·{" "}
          {t(
            `answered ${answered} of ${mine.length} check-ins`,
            `respondió ${answered} de ${mine.length} check-ins`
          )}
        </DialogDescription>
      </DialogHeader>

      <section aria-labelledby="person-concerns">
        <h3 id="person-concerns" className="type-label">
          {t("Concerns raised", "Inquietudes planteadas")}
        </h3>
        {raised.length === 0 ? (
          <p className="mt-1 type-small text-muted-foreground">
            {t("None.", "Ninguna.")}
          </p>
        ) : (
          <ul className="mt-2 border-t">
            {raised.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-4 border-b py-2.5"
              >
                <span className="min-w-0">
                  <span className="block type-small font-medium">{c.what}</span>
                  <span className="block type-small text-muted-foreground">
                    {formatDate(c.raised, "short")}
                    {c.addressedOn ? ` · ${c.did}` : ""}
                  </span>
                </span>
                <Badge
                  variant={c.addressedOn ? "success" : "warning"}
                  className="shrink-0"
                >
                  {c.addressedOn
                    ? t("Addressed", "Atendida")
                    : t("Open", "Abierta")}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="person-checkins">
        <h3 id="person-checkins" className="type-label">
          {t(
            `Check-ins (${plural(mine.length, "payday", "paydays")})`,
            `Check-ins (${plural(mine.length, "día de pago", "días de pago")})`
          )}
        </h3>
        <ul className="mt-2 border-t">
          {mine.map((c) => {
            const isOpen = openKey === c.payday
            return (
              <li key={c.payday} className="border-b">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenKey(isOpen ? null : c.payday)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-4 rounded-lg px-2 py-2.5 text-left hover:bg-foreground/[0.04]"
                >
                  <span className="w-20 shrink-0 type-small tabular-nums">
                    {formatDate(c.payday, "short")}
                  </span>
                  {c.answered && <AnswerMarks checkin={c} />}
                  <span className="min-w-0 flex-1 truncate type-small text-muted-foreground">
                    {summaryText(c)}
                  </span>
                  <HugeiconsIcon
                    icon={ArrowDown01Icon}
                    strokeWidth={1.75}
                    aria-hidden
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground transition-transform duration-300",
                      isOpen && "rotate-180 text-primary"
                    )}
                  />
                </button>
                <Collapsible open={isOpen}>
                  <div className="mb-3 rounded-lg bg-[var(--paper-soft)] p-4">
                    <ThreadView
                      thread={checkinThread(c, state.profile.name)}
                      date={c.payday}
                      heading={false}
                    />
                  </div>
                </Collapsible>
              </li>
            )
          })}
        </ul>
      </section>
    </>
  )
}

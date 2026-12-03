"use client"

import { useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { toast } from "@/components/ui/toast"

import { appendConsent } from "../_lib/consent"
import {
  formatPhone,
  phoneDigits,
  languageLabel,
  languages,
  validateWorker,
  type WorkerDraft,
} from "../_lib/data"
import { useT } from "../_lib/i18n"
import { newId, setState, usePrototype, type Worker } from "../_lib/store"

/** Add one person by hand, or edit a row. `worker` null means a new person. */
export function WorkerDialog({
  open,
  worker,
  onClose,
}: {
  open: boolean
  worker: Worker | null
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {/* on a phone the form with its messages is taller than the screen: let it scroll */}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {/* keyed so each opening starts from the row it was opened on */}
        {open && <WorkerForm key={worker?.id ?? "new"} worker={worker} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function WorkerForm({
  worker,
  onClose,
}: {
  worker: Worker | null
  onClose: () => void
}) {
  const { profile, workers, live } = usePrototype()
  const locations = profile.locations
  const formRef = useRef<HTMLFormElement>(null)
  const t = useT()
  const [tried, setTried] = useState(worker !== null) // an existing row shows what it needs straight away
  const [draft, setDraft] = useState<WorkerDraft>(() => ({
    name: worker?.name ?? "",
    mobile: worker?.mobile ?? "",
    language: worker?.language ?? "English",
    location: worker?.location ?? (locations.length === 1 ? locations[0].name : ""),
    manager: worker?.manager ?? "",
    email: worker?.email ?? "",
  }))

  const others = workers.filter((w) => w.id !== worker?.id)
  const check = (d: WorkerDraft) => validateWorker(d, others, locations)
  const errors = tried ? check(draft) : {}
  const set = (patch: Partial<WorkerDraft>) => setDraft((d) => ({ ...d, ...patch }))

  // the stored value stays the English name; the label follows the interface
  const languageItems = languages.map((l) => ({ value: l, label: languageLabel(l) }))
  const locationItems = locations.map((l) => ({ value: l.name, label: l.name }))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(check(draft)).length) {
      requestAnimationFrame(() => {
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus()
      })
      return
    }
    const saved: Worker = {
      id: worker?.id ?? newId(),
      name: draft.name.trim(),
      mobile: formatPhone(draft.mobile),
      language: draft.language,
      location: draft.location,
      manager: draft.manager.trim(),
      ...(draft.email?.trim() ? { email: draft.email.trim() } : {}),
    }
    setState((s) => ({
      ...s,
      workers: worker
        ? s.workers.map((w) => (w.id === worker.id ? saved : w))
        : [...s.workers, saved],
    }))
    // once check-ins are on, a new person (or a new number) gets an invite,
    // and texts only after saying yes
    const channels: ("text" | "email")[] = saved.email ? ["text", "email"] : ["text"]
    const by = profile.contactName
    if (live && !worker)
      appendConsent(setState, saved.id, { kind: "invited", how: "owner", by, channels, fresh: true })
    else if (live && worker && phoneDigits(worker.mobile) !== phoneDigits(saved.mobile)) {
      appendConsent(setState, saved.id, { kind: "number-changed", how: "owner", by })
      appendConsent(setState, saved.id, { kind: "invited", how: "owner", by, channels })
    }
    toast.add({
      type: "success",
      title: worker
        ? t(`${saved.name} updated`, `${saved.name}: datos actualizados`)
        : t(
            `${saved.name} added to the roster`,
            `${saved.name} se agregó a la lista de trabajadores`
          ),
    })
    onClose()
  }

  const describe = (id: string, error?: string) => ({
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  })

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="contents">
      <DialogHeader>
        <DialogTitle>
          {worker
            ? t("Edit details", "Editar datos")
            : t("Add a person", "Agregar una persona")}
        </DialogTitle>
        <DialogDescription>
          {worker
            ? t(
                "Changes apply from the next check-in.",
                "Los cambios aplican desde el próximo check-in."
              )
            : live
              ? t(
                  "They get an invite by text right away. Check-ins start only once they say yes.",
                  "Recibirá una invitación por mensaje de texto de inmediato. Los check-ins empiezan solo cuando diga que sí."
                )
              : t(
                  "They get an invite when you turn check-ins on. Answering is always optional.",
                  "Recibirá una invitación cuando actives los check-ins. Responder siempre es opcional."
                )}
        </DialogDescription>
      </DialogHeader>

      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="w-name">{t("Name", "Nombre")}</FieldLabel>
          <Input
            {...describe("w-name", errors.name)}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            autoComplete="off"
          />
          {errors.name && <FieldError id="w-name-error">{errors.name}</FieldError>}
        </Field>

        <Field data-invalid={!!errors.mobile}>
          <FieldLabel htmlFor="w-mobile">{t("Mobile", "Celular")}</FieldLabel>
          <Input
            {...describe("w-mobile", errors.mobile)}
            type="tel"
            inputMode="tel"
            placeholder="(530) 555-0142"
            value={draft.mobile}
            onChange={(e) => set({ mobile: e.target.value })}
            autoComplete="off"
          />
          {errors.mobile && <FieldError id="w-mobile-error">{errors.mobile}</FieldError>}
          {live && worker && (
            <FieldDescription>
              {t(
                "A new number gets a new invite. Texts go to it only after they say yes.",
                "Un número nuevo recibe una invitación nueva. Los mensajes llegan solo después de que diga que sí."
              )}
            </FieldDescription>
          )}
        </Field>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="w-email">
            {t("Email", "Correo")}
            <span className="font-normal text-muted-foreground">
              {t("(optional)", "(opcional)")}
            </span>
          </FieldLabel>
          <Input
            {...describe("w-email", errors.email)}
            type="email"
            inputMode="email"
            value={draft.email ?? ""}
            onChange={(e) => set({ email: e.target.value })}
            autoComplete="off"
          />
          {errors.email ? (
            <FieldError id="w-email-error">{errors.email}</FieldError>
          ) : (
            <FieldDescription>
              {t(
                "If you have one, the invite goes by email too. Check-ins always come by text.",
                "Si lo tienes, la invitación también va por correo. Los check-ins siempre llegan por mensaje de texto."
              )}
            </FieldDescription>
          )}
        </Field>

        <div className="grid gap-5 sm:grid-cols-2">
          <Field data-invalid={!!errors.language}>
            <FieldLabel htmlFor="w-language">{t("Language", "Idioma")}</FieldLabel>
            <Select
              items={languageItems}
              value={languages.includes(draft.language) ? draft.language : null}
              onValueChange={(v) => set({ language: (v as string) ?? "" })}
            >
              <SelectTrigger {...describe("w-language", errors.language)} className="w-full">
                <SelectValue placeholder={t("Choose a language", "Elige un idioma")} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {languageItems.map((l) => (
                    <SelectItem key={l.value} value={l.value}>
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {errors.language && (
              <FieldError id="w-language-error">{errors.language}</FieldError>
            )}
          </Field>

          <Field data-invalid={!!errors.location}>
            <FieldLabel htmlFor="w-location">{t("Location", "Ubicación")}</FieldLabel>
            <Select
              items={locationItems}
              value={locations.some((l) => l.name === draft.location) ? draft.location : null}
              onValueChange={(v) => set({ location: (v as string) ?? "" })}
            >
              <SelectTrigger {...describe("w-location", errors.location)} className="w-full">
                <SelectValue placeholder={t("Choose a location", "Elige una ubicación")} />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {locationItems.map((l) => (
                    <SelectItem key={l.value} value={l.value}>
                      {l.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {errors.location && (
              <FieldError id="w-location-error">{errors.location}</FieldError>
            )}
          </Field>
        </div>

        <Field>
          <FieldLabel htmlFor="w-manager">
            {t("Manager", "Encargado")}
            <span className="font-normal text-muted-foreground">
              {t("(optional)", "(opcional)")}
            </span>
          </FieldLabel>
          <Input
            id="w-manager"
            value={draft.manager}
            onChange={(e) => set({ manager: e.target.value })}
            autoComplete="off"
          />
          <FieldDescription>
            {t(
              "The crew lead or supervisor this person reports to.",
              "El jefe de cuadrilla o supervisor a quien reporta esta persona."
            )}
          </FieldDescription>
        </Field>
      </FieldGroup>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          {t("Cancel", "Cancelar")}
        </DialogClose>
        <Button type="submit">
          {worker
            ? t("Save changes", "Guardar cambios")
            : t("Add to roster", "Agregar a la lista")}
        </Button>
      </DialogFooter>
    </form>
  )
}

"use client"

// Adding another business: name it, choose whether to bring over the settings
// that usually match across businesses (the payday schedule and who hears about
// concerns), then go straight into its setup. Locations and the roster always
// start empty. The business appears in the rail as "setting up" until it goes
// live.
import { useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"

import { useT } from "../_lib/i18n"
import { useRouter } from "../_lib/nav"
import { addBusiness, addSampleBusiness } from "../_lib/org"
import type { State } from "../_lib/store"

export function AddBusinessDialog({
  open,
  onOpenChange,
  state,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** the business on screen, which settings can be copied from */
  state: State
}) {
  const t = useT()
  const router = useRouter()
  const from = state.profile.name
  const canCopy = state.profileSaved && !!from
  const [name, setName] = useState("")
  const [start, setStart] = useState<"copy" | "fresh">("copy")
  const [error, setError] = useState("")

  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) {
      setName("")
      setStart("copy")
      setError("")
    }
  }

  const create = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError(t("Give the business a name.", "Ponle un nombre al negocio."))
      return
    }
    addBusiness(state, { name, copySettings: canCopy && start === "copy" })
    close(false)
    router.push("/app/setup/business")
    // setup starts at its heading, not wherever the dashboard was scrolled
    window.scrollTo({ top: 0, behavior: "instant" })
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={create} noValidate className="flex flex-col gap-6">
          <DialogHeader>
            <DialogTitle>{t("Add a business", "Agregar un negocio")}</DialogTitle>
            <DialogDescription>
              {t(
                "Each business keeps its own locations, roster and record.",
                "Cada negocio tiene sus propios lugares, lista de trabajadores y registro."
              )}
            </DialogDescription>
          </DialogHeader>

          <Field data-invalid={!!error}>
            <FieldLabel htmlFor="new-business-name">
              {t("Business name", "Nombre del negocio")}
            </FieldLabel>
            <Input
              id="new-business-name"
              autoFocus
              value={name}
              aria-invalid={!!error}
              aria-describedby={error ? "new-business-error" : undefined}
              placeholder={t("e.g. Valle Alto Orchards", "p. ej. Huertos Valle Alto")}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError("")
              }}
            />
            {error && <FieldError id="new-business-error">{error}</FieldError>}
          </Field>

          {canCopy && (
            <FieldSet>
              <FieldLegend variant="label">{t("Start from", "Empezar con")}</FieldLegend>
              <RadioGroup
                value={start}
                onValueChange={(v) => setStart(v as "copy" | "fresh")}
                aria-label={t("Start from", "Empezar con")}
              >
                <FieldLabel htmlFor="new-business-copy">
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>
                        {t(`Copy settings from ${from}`, `Copiar la configuración de ${from}`)}
                      </FieldTitle>
                      <FieldDescription>
                        {t(
                          "Payday schedule and who hears about concerns. Locations and roster start empty.",
                          "Calendario de pago y quién recibe las inquietudes. Los lugares y la lista empiezan vacíos."
                        )}
                      </FieldDescription>
                    </FieldContent>
                    <RadioGroupItem value="copy" id="new-business-copy" />
                  </Field>
                </FieldLabel>
                <FieldLabel htmlFor="new-business-fresh">
                  <Field orientation="horizontal">
                    <FieldContent>
                      <FieldTitle>{t("Start fresh", "Empezar desde cero")}</FieldTitle>
                      <FieldDescription>
                        {t("Set everything up from scratch.", "Configura todo desde el principio.")}
                      </FieldDescription>
                    </FieldContent>
                    <RadioGroupItem value="fresh" id="new-business-fresh" />
                  </Field>
                </FieldLabel>
              </RadioGroup>
            </FieldSet>
          )}

          <DialogFooter className="items-center sm:justify-between">
            {/* prototype only: skip setup with a ready-made second business */}
            <button
              type="button"
              className="type-small text-muted-foreground underline underline-offset-4 hover:text-foreground max-sm:order-last"
              onClick={() => {
                addSampleBusiness(state)
                close(false)
                router.push("/app")
              }}
            >
              {t("Try it with a sample business", "Probar con un negocio de muestra")}
            </button>
            <div className="flex gap-2 max-sm:flex-col-reverse max-sm:w-full">
              <Button type="button" variant="ghost" onClick={() => close(false)}>
                {t("Cancel", "Cancelar")}
              </Button>
              <Button type="submit">{t("Create business", "Crear negocio")}</Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

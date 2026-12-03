"use client"

import { useEffect, useState } from "react"
import { useRouter } from "../../_lib/nav"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"

import {
  CheckRows,
  MatchColumns,
  RosterDialogs,
  RosterList,
  UploadChoices,
  useImportLabel,
  useRosterIssues,
  useRosterUpload,
} from "../../_components/roster"
import {
  FinchConnect,
  PayrollChoice,
  PayrollImport,
  PayrollStatus,
  providerOf,
} from "../../_components/payroll-connect"
import type { Provider } from "../../_lib/payroll"
import { SetupFrame, StepActions } from "../../_components/shell"
import { plural } from "../../_lib/data"
import { useT } from "../../_lib/i18n"
import { useHydrated, usePrototype, type Worker } from "../../_lib/store"

type View = "upload" | "map" | "preview" | "payroll" | null // null: roster if there is one, else the ways in

export default function WorkersPage() {
  const router = useRouter()
  const hydrated = useHydrated()
  const state = usePrototype()
  const { profile, workers, profileSaved } = state
  const locations = profile.locations
  const t = useT()

  const [view, setViewRaw] = useState<View>(null)
  // each view is its own screen: start it from the top
  const setView = (next: View) => {
    setViewRaw(next)
    window.scrollTo({ top: 0 })
  }
  const [editing, setEditing] = useState<Worker | "new" | null>(null)
  const [removing, setRemoving] = useState<Worker | null>(null)
  const [blocked, setBlocked] = useState(false)
  // connecting payroll through Finch, then choosing who comes in (payroll-connect.tsx)
  const [connecting, setConnecting] = useState(false)
  const [provider, setProvider] = useState<Provider | null>(null)
  const payrollProvider = provider ?? providerOf(state)

  useEffect(() => {
    if (hydrated && !profileSaved) router.replace("/app/setup/business")
  }, [hydrated, profileSaved, router])

  const screen = view ?? (workers.length ? "roster" : "upload")

  const upload = useRosterUpload({
    workers,
    locations,
    onOpened: () => setView("map"),
    onImported: () => setView(null),
  })
  const importLabel = useImportLabel(upload.preview.length)

  const { issueCount } = useRosterIssues(workers, locations)

  const continueToReview = () => {
    if (issueCount) {
      setBlocked(true)
      return
    }
    router.push("/app/setup/review")
  }

  if (!profileSaved) return null

  return (
    <SetupFrame
      current="workers"
      bright={t("Add your workers.", "Agrega a tus trabajadores.")}
      dim={t(
        "Connect payroll, upload a spreadsheet, or add one person at a time.",
        "Conecta tu nómina, sube una hoja de cálculo o agrega una persona a la vez."
      )}
    >
      {screen === "upload" && (
        <div className="max-w-[44rem]">
          <UploadChoices
            upload={upload}
            onAddOne={() => setEditing("new")}
            lead={
              <PayrollChoice
                onConnect={() => setConnecting(true)}
                onImport={() => setView("payroll")}
              />
            }
          />

          <StepActions
            back={
              workers.length
                ? undefined
                : {
                    href: "/app/setup/business",
                    label: t("Back to business profile", "Volver al perfil del negocio"),
                  }
            }
          >
            {workers.length > 0 && (
              <Button variant="outline" onClick={() => setView(null)}>
                {t("Back to the roster", "Volver a la lista de trabajadores")}
              </Button>
            )}
          </StepActions>
        </div>
      )}

      {screen === "map" && upload.sheet && upload.mapping && (
        <div className="max-w-[44rem]">
          <MatchColumns upload={upload} />

          <StepActions
            back={{
              label: t("Choose a different file", "Elegir otro archivo"),
              onClick: () => {
                upload.clear()
                setView("upload")
              },
            }}
          >
            <Button onClick={() => upload.tryPreview() && setView("preview")}>
              {t("Preview rows", "Ver las filas")}
            </Button>
          </StepActions>
        </div>
      )}

      {screen === "preview" && upload.sheet && (
        <div>
          <CheckRows upload={upload} />

          <StepActions
            back={{ label: t("Change columns", "Cambiar columnas"), onClick: () => setView("map") }}
          >
            <Button onClick={upload.importRows}>{importLabel}</Button>
          </StepActions>
        </div>
      )}

      {screen === "payroll" && payrollProvider && (
        <PayrollImport
          provider={payrollProvider}
          onDone={() => setView(null)}
          onCancel={() => setView(null)}
          actions={(a) => <StepActions back={a.back}>{a.next}</StepActions>}
        />
      )}

      {screen === "roster" && (
        <div>
          <PayrollStatus onConnect={() => setConnecting(true)} onImport={() => setView("payroll")} />
          <RosterList
            workers={workers}
            locations={locations}
            onAdd={() => setEditing("new")}
            onUpload={() => setView("upload")}
            onEdit={setEditing}
            onRemove={setRemoving}
          />

          <StepActions
            back={{
              href: "/app/setup/business",
              label: t("Back to business profile", "Volver al perfil del negocio"),
            }}
            note={
              blocked && issueCount > 0 ? (
                <Alert>
                  <AlertTitle>
                    {t(
                      `${plural(issueCount, "person needs", "people need")} attention first`,
                      `Primero, ${plural(issueCount, "persona necesita", "personas necesitan")} atención`
                    )}
                  </AlertTitle>
                  <AlertDescription>
                    {t(
                      "Edit each row marked above to complete it, or remove the person. Then continue.",
                      "Edita cada fila marcada arriba para completarla o quita a la persona. Luego continúa."
                    )}
                  </AlertDescription>
                </Alert>
              ) : undefined
            }
          >
            <Button onClick={continueToReview}>
              {t("Continue to review", "Continuar a la revisión")}
            </Button>
          </StepActions>
        </div>
      )}

      <FinchConnect
        open={connecting}
        onClose={() => setConnecting(false)}
        onConnected={(p) => {
          setProvider(p)
          setConnecting(false)
          setView("payroll")
        }}
        onUploadInstead={() => setView("upload")}
      />

      <RosterDialogs
        editing={editing}
        onEditClose={() => setEditing(null)}
        removing={removing}
        onRemoveClose={() => setRemoving(null)}
      />
    </SetupFrame>
  )
}

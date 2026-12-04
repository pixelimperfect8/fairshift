"use client"

// The roster, shared by setup step 2 and the dashboard's Roster tab so the two
// stay identical: the list with search and edit/remove per row, the add/edit and
// remove dialogs, and the upload flow (choose a file, match columns, check rows).
// Each page puts its own buttons around the upload steps.
import { useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Delete02Icon,
  FilterHorizontalIcon,
  Undo02Icon,
  PencilEdit02Icon,
  Search01Icon,
  Upload04Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { toast } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

import {
  formatDate,
  guessMapping,
  languageLabel,
  parseCsv,
  plural,
  rosterFields,
  rowsToWorkers,
  sampleCsv,
  sampleFileName,
  workerIssue,
  type Mapping,
  type Sheet,
} from "../_lib/data"
import { useLang, useT } from "../_lib/i18n"
import { accessFor } from "../_lib/access"
import { appendConsent, removalOf, removeWorker, restoreWorker, type RemovedWorker } from "../_lib/consent"
import { newId, setState, usePrototype, type Location, type Worker } from "../_lib/store"
import {
  STATUS_ORDER,
  useWorkerStatuses,
  type StatusInfo,
  type WorkerStatus,
} from "../_lib/worker-status"
import { PersonSheet, StatusBadge, statusLabel, statusLine } from "./consent-ui"
import { WorkerDialog } from "./worker-dialog"

export type RosterRow = Worker & { issue: string | null }

const NONE = "__none__"

// ---- the roster ---------------------------------------------------------------

/** Every worker with what their row still needs, and how many need something. */
export function useRosterIssues(workers: Worker[], locations: Location[]) {
  // the issue labels are text in the current language: recompute when it changes
  const lang = useLang()
  const rows = useMemo<RosterRow[]>(
    () => workers.map((w) => ({ ...w, issue: workerIssue(w, workers, locations) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workers, locations, lang]
  )
  return { rows, issueCount: rows.filter((w) => w.issue).length }
}

/**
 * The live roster: how many people, what needs attention, Add a person and
 * Upload more, a search, and the rows with edit and remove.
 */
export function RosterList({
  workers,
  locations,
  onAdd,
  onUpload,
  onEdit,
  onRemove,
  actionsRef,
}: {
  workers: Worker[]
  locations: Location[]
  /** leave out the four handlers for a read-only list (a role that can't edit) */
  onAdd?: () => void
  onUpload?: () => void
  onEdit?: (w: Worker) => void
  onRemove?: (w: Worker) => void
  /** the Add a person / Upload more buttons, for a page that tracks when they scroll away */
  actionsRef?: React.Ref<HTMLDivElement>
}) {
  const t = useT()
  const state = usePrototype()
  // once check-ins are on, each person has a status (consent.ts, worker-status.ts)
  const live = state.live
  const statuses = useWorkerStatuses(state)
  const { rows, issueCount } = useRosterIssues(workers, locations)
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<WorkerStatus | "all" | "removed">("all")
  const [openId, setOpenId] = useState<string | null>(null)
  // a role that can't change the roster gets no handlers: no owner actions either
  const readOnly = !onEdit || !onRemove
  // removed people follow the same rule as the roster (a location manager sees their locations)
  const access = useMemo(() => accessFor(state), [state])
  const removed = (state.removed ?? []).filter((w) => access.seesWorker(w))
  const q = query.trim().toLowerCase()
  const matches = (w: Worker) =>
    !q ||
    [w.name, w.mobile, w.email ?? "", w.language, languageLabel(w.language), w.location, w.manager]
      .join(" ")
      .toLowerCase()
      .includes(q)
  const counts = new Map<WorkerStatus, number>()
  for (const w of workers) {
    const s = statuses.get(w.id)?.status
    if (s) counts.set(s, (counts.get(s) ?? 0) + 1)
  }
  const getting =
    (counts.get("active") ?? 0) + (counts.get("not-answering") ?? 0) + (counts.get("opted-in") ?? 0)
  const shown = rows.filter(
    (w) => matches(w) && (!live || filter === "all" || statuses.get(w.id)?.status === filter)
  )
  const shownRemoved = removed.filter(matches)
  const open = workers.find((w) => w.id === openId) ?? removed.find((w) => w.id === openId) ?? null
  const openRemoved = !!open && removed.some((w) => w.id === open.id)

  const filters: { value: WorkerStatus | "all" | "removed"; label: string; n: number }[] = live
    ? [
        { value: "all", label: t("Everyone", "Todos"), n: workers.length },
        ...STATUS_ORDER.filter((s) => counts.get(s)).map((s) => ({
          value: s,
          label: statusLabel(t, s),
          n: counts.get(s) ?? 0,
        })),
        ...(removed.length
          ? [{ value: "removed" as const, label: statusLabel(t, "removed"), n: removed.length }]
          : []),
      ]
    : []
  const filterNote: Partial<Record<WorkerStatus | "removed", string>> = {
    invited: t(
      "They get check-ins only after saying yes. You can send the invite again from their details.",
      "Reciben check-ins solo después de decir que sí. Puedes reenviar la invitación desde sus datos."
    ),
    "opted-in": t(
      "Said yes. Their first check-in is next payday.",
      "Dijeron que sí. Su primer check-in es el próximo día de pago."
    ),
    "not-answering": t(
      "No reply to their last 3 check-ins. Answering is optional, so there's nothing you need to do.",
      "Sin respuesta a sus últimos 3 check-ins. Responder es opcional, así que no necesitas hacer nada."
    ),
    "opted-out": t(
      "They texted STOP. Only they can rejoin, by texting START. There's nothing you need to do.",
      "Enviaron STOP. Solo ellos pueden volver, enviando START. No necesitas hacer nada."
    ),
    declined: t(
      "They said no thanks. Check-ins are voluntary, so there's nothing you need to do.",
      "Dijeron que no, gracias. Los check-ins son voluntarios, así que no necesitas hacer nada."
    ),
    failed: t(
      "The carrier couldn't deliver to these numbers. Check each one with the person, then fix it.",
      "El operador no pudo entregar a estos números. Confírmalos con cada persona y corrígelos."
    ),
    removed: t(
      "People you removed get no texts. Their past check-ins stay in the record, and you can restore them.",
      "Las personas que quitaste no reciben mensajes. Sus check-ins anteriores se quedan en el registro, y puedes regresarlas."
    ),
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="type-row">
            {t(
              `${plural(workers.length, "person", "people")} on the roster`,
              `${plural(workers.length, "persona", "personas")} en la lista de trabajadores`
            )}
          </h2>
          {live && (
            <p className="type-small mt-1 text-muted-foreground">
              {t(
                `${plural(getting, "person gets", "people get")} check-ins. Nobody gets them without saying yes.`,
                `${plural(getting, "persona recibe", "personas reciben")} check-ins. Nadie los recibe sin decir que sí.`
              )}
            </p>
          )}
          {issueCount > 0 && (
            <p className="type-small mt-1 text-warning">
              {t(
                `${plural(issueCount, "row needs", "rows need")} attention before the first check-in.`,
                `${plural(issueCount, "fila necesita", "filas necesitan")} atención antes del primer check-in.`
              )}
            </p>
          )}
        </div>
        {onAdd && onUpload && (
          <div ref={actionsRef} className="flex flex-wrap gap-2">
            <AddPersonButton onClick={onAdd} />
            <Button variant="outline" onClick={onUpload}>
              <HugeiconsIcon icon={Upload04Icon} strokeWidth={2} data-icon="inline-start" />
              {t("Upload more", "Subir más")}
            </Button>
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <InputGroup className="max-w-sm flex-1 basis-64">
          <InputGroupInput
            type="search"
            aria-label={t("Search the roster", "Buscar en la lista de trabajadores")}
            placeholder={t(
              "Search by name, number, location or manager",
              "Busca por nombre, número, ubicación o encargado"
            )}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <InputGroupAddon>
            <HugeiconsIcon icon={Search01Icon} strokeWidth={2} />
          </InputGroupAddon>
        </InputGroup>
        {filters.length > 0 && (
          <Select
            value={filter}
            onValueChange={(v) => v != null && setFilter(v as typeof filter)}
          >
            <SelectTrigger
              aria-label={t("Show people by status", "Mostrar personas por estado")}
              className={cn("w-auto min-w-44", filter !== "all" && "bg-primary/10 text-primary")}
            >
              <HugeiconsIcon icon={FilterHorizontalIcon} strokeWidth={2} className="size-4 opacity-70" />
              <span data-slot="select-value" className="flex flex-1 items-center gap-1.5 truncate text-left">
                {filter === "all"
                  ? t("All statuses", "Todos los estados")
                  : filters.find((f) => f.value === filter)?.label}
                <span className="tabular-nums opacity-60">
                  {filters.find((f) => f.value === filter)?.n}
                </span>
              </span>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} align="start" className="w-auto min-w-(--anchor-width)">
              {filters.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  <span className="flex w-full items-center justify-between gap-6">
                    {f.value === "all" ? t("All statuses", "Todos los estados") : f.label}
                    <span className="tabular-nums text-muted-foreground">{f.n}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {filter !== "all" && filterNote[filter] && (
        <p className="type-small mt-3 max-w-[40rem] text-muted-foreground">{filterNote[filter]}</p>
      )}

      <div className="mt-6">
        {filter === "removed" ? (
          <RemovedRows rows={shownRemoved} onOpen={(w) => setOpenId(w.id)} readOnly={readOnly} />
        ) : shown.length ? (
          <RosterRows
            rows={shown}
            onEdit={onEdit}
            onRemove={onRemove}
            statuses={live ? statuses : undefined}
            onOpen={live ? (w) => setOpenId(w.id) : undefined}
          />
        ) : (
          <div className="border-y py-10">
            <p className="type-body">
              {q ? (
                <>
                  {t("No one matches", "Nadie coincide con")} &ldquo;{query.trim()}&rdquo;.
                </>
              ) : (
                t("No one here.", "No hay nadie aquí.")
              )}
            </p>
            <p className="type-small mt-1 text-muted-foreground">
              {t(
                "Check the spelling, or clear the search to see everyone.",
                "Revisa la ortografía o borra la búsqueda para ver a todos."
              )}
            </p>
            <Button
              variant="outline"
              className="mt-4"
              onClick={() => {
                setQuery("")
                setFilter("all")
              }}
            >
              {t("Show everyone", "Ver a todos")}
            </Button>
          </div>
        )}
      </div>

      {live && (
        <PersonSheet
          state={state}
          worker={open}
          info={open ? statuses.get(open.id) : undefined}
          removed={openRemoved}
          onClose={() => setOpenId(null)}
          onEdit={
            onEdit &&
            ((w) => {
              setOpenId(null)
              onEdit(w)
            })
          }
          onRemove={
            onRemove &&
            ((w) => {
              setOpenId(null)
              onRemove(w)
            })
          }
        />
      )}
    </>
  )
}

/** People taken off the roster: when, by whom, and a way to see their details or restore them. */
function RemovedRows({
  rows,
  onOpen,
  readOnly,
}: {
  rows: RemovedWorker[]
  onOpen: (w: RemovedWorker) => void
  /** a role that can't change the roster sees who was removed, but can't restore */
  readOnly?: boolean
}) {
  const t = useT()
  const state = usePrototype()
  const owner = state.profile.contactName
  if (!rows.length)
    return (
      <p className="border-y py-10 type-body text-muted-foreground">
        {t("No one has been removed.", "No se ha quitado a nadie.")}
      </p>
    )
  return (
    <ul className="border-t">
      {rows.map((w) => (
        <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 border-b py-4">
          <button type="button" onClick={() => onOpen(w)} className="min-w-0 text-left">
            <span className="type-label block underline-offset-4 hover:underline">{w.name}</span>
            <span className="type-small block text-muted-foreground">
              {[w.location, languageLabel(w.language)].join(" · ")}
            </span>
            <span className="type-small block text-muted-foreground">
              {t(
                `Removed ${formatDate(removalOf(state, w).on, "short")} by ${removalOf(state, w).by}`,
                `Quitado el ${formatDate(removalOf(state, w).on, "short")} por ${removalOf(state, w).by}`
              )}
            </span>
          </button>
          {!readOnly && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              restoreWorker(setState, w, owner)
              toast.add({
                type: "success",
                title: t(`${w.name} is back on the roster`, `${w.name} regresó a la lista`),
              })
            }}
          >
            <HugeiconsIcon icon={Undo02Icon} strokeWidth={2} data-icon="inline-start" />
            {t("Restore", "Regresar")}
          </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** The quiet Add a person button the roster opens with. */
export function AddPersonButton({
  onClick,
  size,
}: {
  onClick: () => void
  size?: "sm" | "default"
}) {
  const t = useT()
  return (
    <Button variant="outline" size={size} onClick={onClick}>
      <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} data-icon="inline-start" />
      {t("Add a person", "Agregar una persona")}
    </Button>
  )
}

/**
 * The add/edit dialog and the remove confirmation. `editing` "new" adds a
 * person; a worker edits that row. Both save straight to the prototype state.
 */
export function RosterDialogs({
  editing,
  onEditClose,
  removing,
  onRemoveClose,
}: {
  editing: Worker | "new" | null
  onEditClose: () => void
  removing: Worker | null
  onRemoveClose: () => void
}) {
  const t = useT()
  const { live, profile } = usePrototype()
  return (
    <>
      <WorkerDialog
        open={editing !== null}
        worker={editing === "new" ? null : editing}
        onClose={onEditClose}
      />

      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => !open && onRemoveClose()}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t(
                `Remove ${removing?.name || "this person"} from the roster?`,
                `¿Quitar a ${removing?.name || "esta persona"} de la lista de trabajadores?`
              )}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {live
                ? t(
                    "They stop getting texts right away. Their past check-ins stay in the record, and you can restore them from Removed on the roster.",
                    "Deja de recibir mensajes de inmediato. Sus check-ins anteriores se quedan en el registro, y puedes regresarla desde Quitados en la lista."
                  )
                : t(
                    "They will not get payday check-ins. You can add them again at any time.",
                    "No recibirá check-ins el día de pago. Puedes volver a agregarla cuando quieras."
                  )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t("Keep on roster", "Dejar en la lista")}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const gone = removing
                if (!gone) return
                // once check-ins are on, removing keeps the person (and their record) under Removed
                if (live) removeWorker(setState, gone, profile.contactName || t("Owner", "Dueño"))
                else
                  setState((s) => ({
                    ...s,
                    workers: s.workers.filter((w) => w.id !== gone.id),
                  }))
                onRemoveClose()
                toast.add({
                  title: t(
                    `${gone.name || "Row"} removed from the roster`,
                    `${gone.name || "Fila"} quitada de la lista de trabajadores`
                  ),
                })
              }}
            >
              {t("Remove from roster", "Quitar de la lista")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** A table from tablet up, a ruled list on a phone. Same rows, same actions. */
export function RosterRows({
  rows,
  onEdit,
  onRemove,
  statuses,
  onOpen,
}: {
  rows: RosterRow[]
  onEdit?: (w: Worker) => void
  onRemove?: (w: Worker) => void
  /** once check-ins are on: each person's consent status */
  statuses?: Map<string, StatusInfo>
  /** opens a person's details and consent history */
  onOpen?: (w: Worker) => void
}) {
  const t = useT()
  const status = (r: RosterRow) => {
    const info = statuses?.get(r.id)
    return r.issue ? (
      <Badge variant="warning">{r.issue}</Badge>
    ) : info ? (
      // the date and how sit in a tooltip, not under the chip
      <Tooltip>
        <TooltipTrigger render={<span className="inline-flex" tabIndex={0} />}>
          <StatusBadge status={info.status} />
        </TooltipTrigger>
        <TooltipContent>{statusLine(t, info)}</TooltipContent>
      </Tooltip>
    ) : (
      <span className="text-muted-foreground">{t("Ready", "Lista")}</span>
    )
  }
  const name = (r: RosterRow, fallback: React.ReactNode) =>
    onOpen ? (
      <button
        type="button"
        onClick={() => onOpen(r)}
        className="text-left underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        aria-label={t(`${r.name}: details and consent history`, `${r.name}: datos e historial de consentimiento`)}
      >
        {r.name || fallback}
      </button>
    ) : (
      r.name || fallback
    )
  const actions = (r: RosterRow) =>
    onEdit &&
    onRemove && (
      <div className="flex justify-end gap-1">
        <Button
          variant="ghost"
          size="icon"
          aria-label={t(`Edit ${r.name || "this row"}`, `Editar ${r.name || "esta fila"}`)}
          onClick={() => onEdit(r)}
        >
          <HugeiconsIcon icon={PencilEdit02Icon} strokeWidth={2} />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t(`Remove ${r.name || "this row"}`, `Quitar ${r.name || "esta fila"}`)}
          onClick={() => onRemove(r)}
        >
          <HugeiconsIcon icon={Delete02Icon} strokeWidth={2} />
        </Button>
      </div>
    )
  const dash = <span className="text-muted-foreground">{t("Not given", "Sin dato")}</span>

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("Name", "Nombre")}</TableHead>
              <TableHead>{t("Mobile", "Celular")}</TableHead>
              <TableHead>{t("Language", "Idioma")}</TableHead>
              <TableHead>{t("Location", "Ubicación")}</TableHead>
              <TableHead>{t("Manager", "Encargado")}</TableHead>
              <TableHead>{t("Status", "Estado")}</TableHead>
              {onEdit && (
                <TableHead className="text-right">{t("Actions", "Acciones")}</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{name(r, dash)}</TableCell>
                <TableCell className="tabular-nums">{r.mobile || dash}</TableCell>
                <TableCell>{r.language ? languageLabel(r.language) : dash}</TableCell>
                <TableCell>{r.location || dash}</TableCell>
                <TableCell>{r.manager || dash}</TableCell>
                <TableCell>{status(r)}</TableCell>
                {onEdit && <TableCell className="py-1">{actions(r)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="border-t md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 border-b py-4">
            <div className="min-w-0">
              <p className="type-label">{name(r, t("Name not given", "Sin nombre"))}</p>
              <p className="type-small mt-0.5 text-muted-foreground tabular-nums">
                {r.mobile || t("No mobile number", "Sin número de celular")}
              </p>
              <p className="type-small text-muted-foreground">
                {[
                  r.language && languageLabel(r.language),
                  r.location,
                  r.manager && t(`Manager: ${r.manager}`, `Encargado: ${r.manager}`),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {(r.issue || statuses) && <div className="mt-2">{status(r)}</div>}
            </div>
            {actions(r)}
          </li>
        ))}
      </ul>
    </>
  )
}

// ---- uploading a spreadsheet ------------------------------------------------------

export type RosterUpload = ReturnType<typeof useRosterUpload>

/**
 * The state of one upload: the file read, its columns matched, and its rows
 * checked against the roster. `onOpened` runs once a file is read, `onImported`
 * once its rows are on the roster.
 */
export function useRosterUpload({
  workers,
  locations,
  onOpened,
  onImported,
}: {
  workers: Worker[]
  locations: Location[]
  onOpened: () => void
  onImported: () => void
}) {
  const t = useT()
  // the issue labels are text in the current language: recompute when it changes
  const lang = useLang()
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [mapping, setMapping] = useState<Mapping | null>(null)
  const [fileError, setFileError] = useState<"" | "empty" | "type">("")
  const [mapTried, setMapTried] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const openSheet = (fileName: string, text: string) => {
    const { headers, rows } = parseCsv(text)
    if (!headers.length || !rows.length) {
      setFileError("empty")
      return
    }
    setFileError("")
    setSheet({ fileName, headers, rows })
    setMapping(guessMapping(headers))
    setMapTried(false)
    onOpened()
  }

  const onFile = (file: File | undefined) => {
    if (!file) return
    if (!/\.csv$/i.test(file.name)) {
      setFileError("type")
      return
    }
    file.text().then((text) => openSheet(file.name, text))
  }

  const preview = useMemo<RosterRow[]>(() => {
    if (!sheet || !mapping) return []
    let n = 0
    const rows = rowsToWorkers(sheet, mapping, locations, () => `row-${n++}`)
    const everyone = [...workers, ...rows]
    return rows.map((w) => ({ ...w, issue: workerIssue(w, everyone, locations) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheet, mapping, locations, workers, lang])
  const previewIssues = preview.filter((r) => r.issue).length

  /** whether the columns the check-in needs are matched; shows what is missing */
  const tryPreview = () => {
    setMapTried(true)
    return Boolean(mapping?.name && mapping?.mobile)
  }

  const clear = () => {
    setSheet(null)
    setMapping(null)
  }

  const { live } = usePrototype()
  const importRows = () => {
    const added: Worker[] = preview.map((r) => ({
      id: newId(),
      name: r.name,
      mobile: r.mobile,
      language: r.language,
      location: r.location,
      manager: r.manager,
      ...(r.email ? { email: r.email } : {}),
    }))
    setState((s) => ({ ...s, workers: [...s.workers, ...added] }))
    // added after check-ins are on: each gets an invite now, and texts only after a yes
    if (live)
      for (const w of added)
        appendConsent(setState, w.id, {
          kind: "invited",
          how: "owner",
          channels: w.email ? ["text", "email"] : ["text"],
          fresh: true,
        })
    toast.add({
      type: "success",
      title: t(
        `${plural(preview.length, "person", "people")} added to the roster`,
        `${plural(preview.length, "persona agregada", "personas agregadas")} a la lista de trabajadores`
      ),
      description: previewIssues
        ? t(
            `${plural(previewIssues, "row needs", "rows need")} attention before the first check-in.`,
            `${plural(previewIssues, "fila necesita", "filas necesitan")} atención antes del primer check-in.`
          )
        : undefined,
    })
    clear()
    onImported()
  }

  return {
    sheet,
    mapping,
    setMapping,
    fileError,
    mapTried,
    fileRef,
    openSheet,
    onFile,
    preview,
    previewIssues,
    tryPreview,
    clear,
    importRows,
  }
}

/** The ways in: connect payroll (`lead`, when given), upload a spreadsheet, or add one person. */
export function UploadChoices({
  upload,
  onAddOne,
  lead,
}: {
  upload: RosterUpload
  onAddOne: () => void
  /** shown first: the payroll connection (payroll-connect.tsx) */
  lead?: React.ReactNode
}) {
  const t = useT()
  const { fileRef, fileError } = upload
  return (
    <>
      {lead}
      <div className="rounded-xl bg-white shadow-[var(--shadow-soft)] p-6 sm:p-8">
        <h2 className="type-row">{t("Upload a spreadsheet", "Sube una hoja de cálculo")}</h2>
        <p className="type-body mt-2 max-w-[34rem] text-muted-foreground">
          {t(
            "A CSV file with one row per person. It needs a name and a mobile number. Language, location and manager help, and you can add them later.",
            "Un archivo CSV con una fila por persona. Necesita un nombre y un número de celular. El idioma, la ubicación y el encargado ayudan, y puedes agregarlos después."
          )}
        </p>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            upload.onFile(e.target.files?.[0])
            e.target.value = ""
          }}
        />
        <div className="mt-6 flex flex-wrap gap-3">
          {/* with payroll offered first, that is the one blue button */}
          <Button variant={lead ? "outline" : "default"} onClick={() => fileRef.current?.click()}>
            <HugeiconsIcon icon={Upload04Icon} strokeWidth={2} data-icon="inline-start" />
            {t("Choose a file", "Elegir un archivo")}
          </Button>
          <Button
            variant="outline"
            onClick={() => upload.openSheet(sampleFileName, sampleCsv)}
          >
            {t("Use the sample file", "Usar el archivo de muestra")}
          </Button>
        </div>
        {fileError && (
          <p role="alert" className="type-small mt-4 max-w-[34rem] text-destructive">
            {fileError === "empty"
              ? t(
                  "This file has no rows to read. Check that the first row holds the column names and the rows below hold your workers, then choose it again.",
                  "Este archivo no tiene filas para leer. Revisa que la primera fila tenga los nombres de las columnas y las filas de abajo tengan a tus trabajadores, y vuelve a elegirlo."
                )
              : t(
                  "FairShift reads CSV files. In Excel or Google Sheets, choose Download or Save as, pick CSV, then choose that file here.",
                  "FairShift lee archivos CSV. En Excel o Google Sheets, elige Descargar o Guardar como, selecciona CSV y luego elige ese archivo aquí."
                )}
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white shadow-[var(--shadow-soft)] p-6 sm:p-8">
        <div>
          <h2 className="type-row">{t("Add one person", "Agrega una persona")}</h2>
          <p className="type-body mt-2 text-muted-foreground">
            {t(
              "Good for a small crew, or someone who started this week.",
              "Sirve para una cuadrilla pequeña o para alguien que empezó esta semana."
            )}
          </p>
        </div>
        <Button variant="secondary" onClick={onAddOne}>
          <HugeiconsIcon icon={UserAdd01Icon} strokeWidth={2} data-icon="inline-start" />
          {t("Add a person", "Agregar una persona")}
        </Button>
      </div>

      <p className="type-small mt-6 max-w-[38rem] text-muted-foreground">
        {t(
          "Add hourly employees on your payroll. Check-ins are optional for every one of them.",
          "Agrega a los empleados por hora de tu nómina. Los check-ins son opcionales para todos ellos."
        )}
      </p>
    </>
  )
}

/** Which column holds each detail, with the first value found under it. */
export function MatchColumns({ upload }: { upload: RosterUpload }) {
  const t = useT()
  const { sheet, mapping, setMapping, mapTried } = upload
  if (!sheet || !mapping) return null
  return (
    <>
      <h2 className="type-row">{t("Match your columns", "Empareja tus columnas")}</h2>
      <p className="type-body mt-2 text-muted-foreground">
        {t(
          `${sheet.fileName} has ${plural(sheet.rows.length, "row", "rows")}. Tell us which column holds each detail. We matched the ones we could.`,
          `${sheet.fileName} tiene ${plural(sheet.rows.length, "fila", "filas")}. Dinos qué columna tiene cada dato. Emparejamos las que pudimos.`
        )}
      </p>

      <div className="mt-8 border-t">
        {rosterFields.map((f) => {
          const column = mapping[f.key]
          const sample = column
            ? sheet.rows.map((r) => r[sheet.headers.indexOf(column)]).find(Boolean)
            : ""
          const error =
            mapTried && f.required && !column
              ? t(
                  `Choose the column that holds each person's ${f.label.toLowerCase()}. The check-in can't go out without it.`,
                  `Elige la columna que tiene el ${f.label.toLowerCase()} de cada persona. El check-in no puede salir sin ese dato.`
                )
              : ""
          return (
            <div
              key={f.key}
              className="grid items-center gap-x-6 gap-y-2 border-b py-4 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)]"
            >
              <label htmlFor={`map-${f.key}`} className="type-label">
                {f.label}
                {!f.required && (
                  <span className="font-normal text-muted-foreground">
                    {" "}
                    {t("(optional)", "(opcional)")}
                  </span>
                )}
              </label>
              <Select
                items={[
                  { value: NONE, label: t("Not in this file", "No está en este archivo") },
                  ...sheet.headers.map((h) => ({ value: h, label: h })),
                ]}
                value={column || NONE}
                onValueChange={(v) =>
                  setMapping({ ...mapping, [f.key]: v === NONE ? "" : (v as string) })
                }
              >
                <SelectTrigger
                  id={`map-${f.key}`}
                  className="w-full"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `map-${f.key}-error` : undefined}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value={NONE}>
                      {t("Not in this file", "No está en este archivo")}
                    </SelectItem>
                    {sheet.headers.map((h) => (
                      <SelectItem key={h} value={h}>
                        {h}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
              <p className="type-small truncate text-muted-foreground">
                {sample
                  ? t(`First value: ${sample}`, `Primer valor: ${sample}`)
                  : column
                    ? t("No values in this column", "No hay valores en esta columna")
                    : ""}
              </p>
              {error && (
                <p
                  id={`map-${f.key}-error`}
                  role="alert"
                  className="type-small text-destructive sm:col-span-2 sm:col-start-2"
                >
                  {error}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

/** The rows the file will add, each with what it still needs. */
export function CheckRows({ upload }: { upload: RosterUpload }) {
  const t = useT()
  const { preview, previewIssues } = upload
  return (
    <>
      <h2 className="type-row">{t("Check the rows", "Revisa las filas")}</h2>
      <p className="type-body mt-2 max-w-[40rem] text-muted-foreground">
        {previewIssues
          ? t(
              `${plural(preview.length - previewIssues, "row is", "rows are")} ready. ${plural(previewIssues, "needs", "need")} attention. You can add everyone now and finish those on the roster.`,
              `${plural(preview.length - previewIssues, "fila está lista", "filas están listas")}. ${plural(previewIssues, "necesita", "necesitan")} atención. Puedes agregar a todos ahora y completar esas en la lista de trabajadores.`
            )
          : t(
              `All ${preview.length} rows are ready.`,
              `Las ${preview.length} filas están listas.`
            )}
      </p>

      <div className="mt-8">
        <RosterRows rows={preview} />
      </div>
    </>
  )
}

/** The label of the button that adds a checked file's rows. */
export function useImportLabel(count: number) {
  const t = useT()
  return t(
    `Add ${plural(count, "person", "people")} to the roster`,
    `Agregar ${plural(count, "persona", "personas")} a la lista de trabajadores`
  )
}

"use client"

// The page an invitation link opens. There are no real accounts in the
// prototype: the person sets their name, agrees to keep what workers write
// confidential, and accepting switches the dashboard to their view.
import { useState } from "react"
import { HugeiconsIcon } from "@hugeicons/react"
import { Clock01Icon, LinkSquare02Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/toast"

import { formatDate, isPhone } from "../_lib/data"
import { useT } from "../_lib/i18n"
import { inviteContent } from "../_lib/invite"
import { Link, useRouter } from "../_lib/nav"
import { usePrototype } from "../_lib/store"
import {
  acceptInvite,
  aRole,
  ABILITIES,
  can,
  displayName,
  inviteExpires,
  isExpired,
  linkedWorker,
  memberLocations,
  roleName,
  teamOf,
} from "../_lib/team"
import { PrototypeMark, PrototypeTip } from "./prototype-hint"
import { RosterNote } from "./team-parts"

export function JoinPage() {
  const state = usePrototype()
  const t = useT()
  const team = teamOf(state)
  const m = team.members.find((x) => x.id === team.opening)

  if (!m || m.status === "removed")
    return (
      <Gone
        title={t("This invitation isn’t valid any more.", "Esta invitación ya no es válida.")}
        detail={t(
          "It may have been cancelled or already used. Ask whoever invited you to send a new one.",
          "Puede que se haya cancelado o ya se haya usado. Pide a quien te invitó que te mande otra."
        )}
      />
    )
  // just accepted: the dashboard is on its way
  if (m.status === "active" && team.viewingAs === m.id) return null
  if (m.status === "active")
    return (
      <Gone
        title={t(`${displayName(m)} has already joined.`, `${displayName(m)} ya se unió.`)}
        detail={t("This link has been used. Open the dashboard instead.", "Este enlace ya se usó. Abre el panel.")}
      />
    )
  const c = inviteContent(state, m)
  if (isExpired(m))
    return (
      <Gone
        expired
        title={t("This invitation has expired.", "Esta invitación venció.")}
        detail={t(
          `Invitations last 7 days, and this one ended ${formatDate(inviteExpires(m))}. Ask ${c.inviter} to send a new one.`,
          `Las invitaciones duran 7 días, y esta terminó el ${formatDate(inviteExpires(m))}. Pide a ${c.inviter} que te mande otra.`
        )}
      />
    )
  return <Accept key={m.id} memberId={m.id} />
}

function Accept({ memberId }: { memberId: string }) {
  const state = usePrototype()
  const t = useT()
  const router = useRouter()
  const team = teamOf(state)
  const m = team.members.find((x) => x.id === memberId)!
  const c = inviteContent(state, m)
  const places = memberLocations(m, state.profile.locations)
  const worker = linkedWorker(state.workers, m)
  const [name, setName] = useState(m.name)
  const [mobile, setMobile] = useState(m.mobile)
  const [agree, setAgree] = useState(false)
  const [tried, setTried] = useState(false)
  const errors = {
    name: !name.trim() ? t("Enter your name, as your team knows you.", "Escribe tu nombre, como te conoce tu equipo.") : "",
    mobile: mobile.trim() && !isPhone(mobile) ? t("Enter a 10-digit mobile number, or leave it blank.", "Escribe un celular de 10 dígitos o déjalo en blanco.") : "",
    agree: !agree ? t("Agree to this to join.", "Acepta esto para unirte.") : "",
  }
  const shown = tried ? errors : { name: "", mobile: "", agree: "" }

  return (
    <>
      <div className="fs-band-blue">
        <div className="fs-wrap py-12 sm:py-16">
          {/* the prototype note says so in one word; the detail is its tooltip */}
          <PrototypeTip
            text={t(
              "The page the invitation link opens. Accepting switches the dashboard to this person’s view. It won’t be in the product as a preview.",
              "La página que abre el enlace de la invitación. Al aceptar, el panel cambia a la vista de esta persona. No estará así en el producto."
            )}
          >
            <button type="button" className="flex w-fit items-center rounded-md type-small text-muted-foreground">
              <PrototypeMark />
              {t("Prototype: invitation link", "Prototipo: enlace de invitación")}
            </button>
          </PrototypeTip>
          <h1 className="mt-3 max-w-[52rem] type-heading">
            {t(`Join ${c.business}.`, `Únete a ${c.business}.`)}{" "}
            <span className="dim">
              {t(
                `${c.inviter} invited you as ${aRole(m.role)}${places?.length ? ` for ${places.map((l) => l.name).join(" and ")}` : ""}.`,
                `${c.inviter} te invitó como ${roleName(m.role).toLowerCase()}${places?.length ? ` de ${places.map((l) => l.name).join(" y ")}` : ""}.`
              )}
            </span>
          </h1>
        </div>
      </div>
      <main className="fs-wrap grid gap-x-16 gap-y-12 py-12 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form
          noValidate
          className="grid content-start gap-6"
          onSubmit={(e) => {
            e.preventDefault()
            setTried(true)
            if (errors.name || errors.mobile || errors.agree) return
            acceptInvite(m.id, { name, mobile })
            router.push("/app")
            toast.add({
              type: "success",
              title: t(`Welcome, ${name.trim().split(/\s+/)[0]}`, `Bienvenido, ${name.trim().split(/\s+/)[0]}`),
              description: t(
                `You joined ${c.business}. The dashboard now shows what you can see.`,
                `Te uniste a ${c.business}. El panel ahora muestra lo que puedes ver.`
              ),
            })
          }}
        >
          <FieldGroup className="gap-5">
            <Field data-invalid={!!shown.name}>
              <FieldLabel htmlFor="join-name">{t("Your name", "Tu nombre")}</FieldLabel>
              <Input
                id="join-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                aria-invalid={!!shown.name || undefined}
                aria-describedby={shown.name ? "join-name-error" : undefined}
              />
              <FieldDescription>
                {t("It goes on any note you write in the record.", "Aparece en cada nota que escribas en el registro.")}
              </FieldDescription>
              {shown.name && <FieldError id="join-name-error">{shown.name}</FieldError>}
            </Field>
            {m.sentBy === "email" && (
              <Field data-invalid={!!shown.mobile}>
                <FieldLabel htmlFor="join-mobile">
                  {t("Mobile", "Celular")}
                  <span className="font-normal text-muted-foreground">{t("(optional)", "(opcional)")}</span>
                </FieldLabel>
                <Input
                  id="join-mobile"
                  type="tel"
                  inputMode="tel"
                  placeholder="(530) 555-0142"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  autoComplete="tel"
                  aria-invalid={!!shown.mobile || undefined}
                  aria-describedby={shown.mobile ? "join-mobile-error" : undefined}
                />
                <FieldDescription>{t("For concern alerts by text.", "Para avisos de inquietudes por texto.")}</FieldDescription>
                {shown.mobile && <FieldError id="join-mobile-error">{shown.mobile}</FieldError>}
              </Field>
            )}
            <p className="type-small text-muted-foreground">
              {t("Invitation sent to", "Invitación enviada a")} {m.sentBy === "text" ? m.mobile : m.email} ·{" "}
              {t(`works until ${c.until}`, `funciona hasta el ${c.until}`)}
            </p>
            <Field orientation="horizontal" data-invalid={!!shown.agree}>
              <Checkbox
                id="join-agree"
                checked={agree}
                onCheckedChange={(v) => setAgree(v === true)}
                aria-invalid={!!shown.agree || undefined}
                aria-describedby={shown.agree ? "join-agree-error" : undefined}
              />
              <FieldContent>
                <FieldLabel htmlFor="join-agree" className="font-normal">
                  {t(
                    "I’ll keep what workers write confidential and use it only to fix problems, never to find out who said what.",
                    "Mantendré confidencial lo que escriben los trabajadores y lo usaré solo para resolver problemas, nunca para averiguar quién dijo qué."
                  )}
                </FieldLabel>
                {shown.agree && <FieldError id="join-agree-error">{shown.agree}</FieldError>}
              </FieldContent>
            </Field>
          </FieldGroup>
          <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:justify-between">
            <Button variant="ghost" type="button" nativeButton={false} render={<Link href="/app" />}>
              {t("Not now", "Ahora no")}
            </Button>
            <Button type="submit">{t("Accept invitation", "Aceptar invitación")}</Button>
          </div>
        </form>
        <section aria-labelledby="join-can" className="grid content-start gap-5">
          <h2 id="join-can" className="type-row">
            {t(`As ${aRole(m.role)}, you can`, `Como ${roleName(m.role).toLowerCase()}, puedes`)}
          </h2>
          <ul className="border-t">
            {ABILITIES.map((a) => {
              const v = can(m.role, a.key)
              return (
                <li key={a.key} className="flex items-baseline justify-between gap-4 border-b py-3 type-small">
                  <span>{t(a.en, a.es)}</span>
                  <span className={v === false ? "shrink-0 text-muted-foreground" : "shrink-0"}>
                    {v === true ? t("Yes", "Sí") : v === "theirs" ? t("Your locations", "Tus lugares") : t("No", "No")}
                  </span>
                </li>
              )
            })}
          </ul>
          {worker && <RosterNote name={worker.name} self />}
          <p className="type-small text-muted-foreground">
            {t(
              "A concern that names a manager never reaches that manager. Workers never have accounts; they only get the payday text.",
              "Una inquietud que menciona a un encargado nunca le llega a ese encargado. Los trabajadores nunca tienen cuenta; solo reciben el mensaje del día de pago."
            )}
          </p>
        </section>
      </main>
    </>
  )
}

function Gone({ title, detail, expired }: { title: string; detail: string; expired?: boolean }) {
  const t = useT()
  return (
    <main className="fs-wrap py-16 sm:py-24">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <HugeiconsIcon icon={expired ? Clock01Icon : LinkSquare02Icon} strokeWidth={1.75} aria-hidden />
          </EmptyMedia>
          <EmptyTitle>{title}</EmptyTitle>
          <EmptyDescription>{detail}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" nativeButton={false} render={<Link href="/app/team" />}>
            {t("Back to the team (prototype)", "Volver al equipo (prototipo)")}
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}

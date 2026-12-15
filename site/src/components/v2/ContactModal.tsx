"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Mail, X } from "lucide-react";
import { useLang } from "@/lib/lang";
import { useCopy } from "@/components/v2/variant";
import { ease, useStill } from "@/lib/motion";

export type ContactMode = "demo" | "contact";

type CtxValue = {
  openContact: (mode?: ContactMode) => void;
};

const ContactModalCtx = createContext<CtxValue>({ openContact: () => {} });

export const useContactModal = () => useContext(ContactModalCtx);

const COPY = {
  en: {
    tabs: { demo: "Book a demo", contact: "Email us" },
    title: { demo: "Book a demo", contact: "Send us a note" },
    subtitle: {
      demo: "Tell us a little about your team and we'll reach out to schedule a short walkthrough.",
      contact: "Leave your details and we'll reply from hello@fairshift.io.",
    },
    name: "Full name",
    namePlaceholder: "Maria Lopez",
    company: "Company",
    companyPlaceholder: "Lindero Verde Farms",
    email: "Email",
    emailPlaceholder: "you@company.com",
    phone: "Phone number",
    phonePlaceholder: "(555) 123-4567",
    contactHint: "Provide an email, a phone number, or both.",
    message: "Message",
    optional: "optional",
    messagePlaceholder: {
      demo: "Team size, locations, or best time to reach you...",
      contact: "How can we help?",
    },
    submit: { demo: "Request demo", contact: "Send message" },
    submitting: "Sending...",
    errRequired: "Please enter your name and company.",
    errContact: "Please enter an email address or a phone number.",
    errServer: "Something went wrong. You can email us directly below.",
    doneTitle: { demo: "Demo request ready", contact: "Message ready" },
    doneDeliveredTitle: { demo: "We've got your request", contact: "Message sent" },
    doneDeliveredBody: "Thanks for reaching out. Someone from FairShift will follow up shortly.",
    doneMailtoBody: "Your email app should open with your details pre-filled to hello@fairshift.io. If it didn't open, use the button below.",
    openMailApp: "Open in email app",
    close: "Close",
    orEmail: "Or email directly:",
  },
  es: {
    tabs: { demo: "Agenda una demo", contact: "Escríbenos" },
    title: { demo: "Agenda una demo", contact: "Envíanos un mensaje" },
    subtitle: {
      demo: "Cuéntanos un poco sobre tu equipo y nos pondremos en contacto para coordinar una breve llamada.",
      contact: "Déjanos tus datos y te responderemos desde hello@fairshift.io.",
    },
    name: "Nombre completo",
    namePlaceholder: "María López",
    company: "Empresa",
    companyPlaceholder: "Rancho Lindero Verde",
    email: "Correo electrónico",
    emailPlaceholder: "tu@empresa.com",
    phone: "Teléfono",
    phonePlaceholder: "(555) 123-4567",
    contactHint: "Agrega un correo, un teléfono o ambos.",
    message: "Mensaje",
    optional: "opcional",
    messagePlaceholder: {
      demo: "Tamaño del equipo, ubicaciones o mejor horario para contactarte...",
      contact: "¿En qué podemos ayudarte?",
    },
    submit: { demo: "Solicitar demo", contact: "Enviar mensaje" },
    submitting: "Enviando...",
    errRequired: "Por favor escribe tu nombre y empresa.",
    errContact: "Por favor agrega un correo electrónico o un teléfono.",
    errServer: "Ocurrió un error. Puedes escribirnos directamente abajo.",
    doneTitle: { demo: "Solicitud lista", contact: "Mensaje listo" },
    doneDeliveredTitle: { demo: "Recibimos tu solicitud", contact: "Mensaje enviado" },
    doneDeliveredBody: "Gracias por escribirnos. Alguien del equipo de FairShift te contactará pronto.",
    doneMailtoBody: "Se abrirá tu aplicación de correo con tus datos listos para hello@fairshift.io. Si no se abrió, usa el botón de abajo.",
    openMailApp: "Abrir aplicación de correo",
    close: "Cerrar",
    orEmail: "O escríbenos directo:",
  },
} as const;

function buildMailto(to: string, mode: ContactMode, data: { name: string; company: string; email: string; phone: string; message: string }) {
  const subject = mode === "demo" ? `FairShift demo request — ${data.company}` : `FairShift inquiry — ${data.company}`;
  const lines = [
    `Name: ${data.name}`,
    `Company: ${data.company}`,
    data.email ? `Email: ${data.email}` : null,
    data.phone ? `Phone: ${data.phone}` : null,
    data.message ? `\nMessage:\n${data.message}` : null,
  ].filter(Boolean);
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
}

export function ContactModalProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ContactMode>("demo");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<{ delivered: boolean; mailtoUrl: string } | null>(null);

  const lang = useLang();
  const { site } = useCopy();
  const still = useStill();
  const t = COPY[lang];
  const titleId = useId();
  const firstInputRef = useRef<HTMLInputElement>(null);

  const openContact = useCallback((nextMode: ContactMode = "demo") => {
    setMode(nextMode);
    setError(null);
    setDone(null);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => firstInputRef.current?.focus(), 60);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open, close]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload = {
      mode,
      name: name.trim(),
      company: company.trim(),
      email: email.trim(),
      phone: phone.trim(),
      message: message.trim(),
    };
    if (!payload.name || !payload.company) {
      setError(t.errRequired);
      return;
    }
    if (!payload.email && !payload.phone) {
      setError(t.errContact);
      return;
    }

    const mailtoUrl = buildMailto(site.contactEmail, mode, payload);
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; delivered?: boolean } | null;
      if (res.ok && json?.delivered) {
        setDone({ delivered: true, mailtoUrl });
      } else {
        setDone({ delivered: false, mailtoUrl });
        window.location.href = mailtoUrl;
      }
      setName("");
      setCompany("");
      setEmail("");
      setPhone("");
      setMessage("");
    } catch {
      setDone({ delivered: false, mailtoUrl });
      window.location.href = mailtoUrl;
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ContactModalCtx.Provider value={{ openContact }}>
      {children}
      <AnimatePresence>
        {open && (
          <motion.div
            key="contact-backdrop"
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            initial={still ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) close();
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              data-lenis-prevent
              className="relative max-h-[92dvh] w-full max-w-[31rem] overflow-y-auto rounded-xl border border-black/10 bg-[#f8f3f0] p-6 text-[#0a0a0a] shadow-[0_28px_80px_-20px_rgb(10_10_10/0.45)] sm:p-7"
              initial={still ? false : { opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.28, ease }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="inline-flex rounded-lg bg-[#ebe4de] p-1 text-[0.84rem]">
                  {(["demo", "contact"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        setError(null);
                        setDone(null);
                      }}
                      className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === m ? "bg-white text-[#0a0a0a] shadow-xs" : "text-black/60 hover:text-[#0a0a0a]"}`}
                    >
                      {t.tabs[m]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={close}
                  aria-label={t.close}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-black/60 transition-colors hover:bg-black/5 hover:text-[#0a0a0a]"
                >
                  <X size={18} />
                </button>
              </div>

              {done ? (
                <div className="mt-6 py-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2340ff]/10 text-[#2340ff]">
                    {done.delivered ? <Check size={20} /> : <Mail size={20} />}
                  </div>
                  <h2 id={titleId} className="display mt-4 text-[1.75rem] leading-tight">
                    {done.delivered ? t.doneDeliveredTitle[mode] : t.doneTitle[mode]}
                  </h2>
                  <p className="mt-2.5 text-[0.96rem] leading-relaxed text-black/65">
                    {done.delivered ? t.doneDeliveredBody : t.doneMailtoBody}
                  </p>
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {!done.delivered && (
                      <a href={done.mailtoUrl} className="btn btn-blue">
                        {t.openMailApp}
                      </a>
                    )}
                    <button type="button" onClick={close} className={`btn ${done.delivered ? "btn-blue" : "bg-black/[0.07] text-[#0a0a0a] hover:bg-black/[0.12]"}`}>
                      {t.close}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h2 id={titleId} className="display mt-5 text-[clamp(1.6rem,3vw,2rem)] leading-[1.08]">
                    {t.title[mode]}
                  </h2>
                  <p className="mt-2 text-[0.94rem] leading-relaxed text-black/65">{t.subtitle[mode]}</p>

                  <form onSubmit={onSubmit} className="mt-5 space-y-4" noValidate>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-[0.84rem] font-medium text-black/80">{t.name} *</span>
                        <input
                          ref={firstInputRef}
                          type="text"
                          name="name"
                          required
                          autoComplete="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={t.namePlaceholder}
                          className="mt-1.5 block w-full rounded-lg border border-black/15 bg-white px-3.5 py-2.5 text-[0.95rem] text-[#0a0a0a] placeholder:text-black/35 focus:border-[#2340ff] focus:outline-none focus:ring-2 focus:ring-[#2340ff]/20"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[0.84rem] font-medium text-black/80">{t.company} *</span>
                        <input
                          type="text"
                          name="company"
                          required
                          autoComplete="organization"
                          value={company}
                          onChange={(e) => setCompany(e.target.value)}
                          placeholder={t.companyPlaceholder}
                          className="mt-1.5 block w-full rounded-lg border border-black/15 bg-white px-3.5 py-2.5 text-[0.95rem] text-[#0a0a0a] placeholder:text-black/35 focus:border-[#2340ff] focus:outline-none focus:ring-2 focus:ring-[#2340ff]/20"
                        />
                      </label>
                    </div>

                    <div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="text-[0.84rem] font-medium text-black/80">{t.email}</span>
                          <input
                            type="email"
                            name="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={t.emailPlaceholder}
                            className="mt-1.5 block w-full rounded-lg border border-black/15 bg-white px-3.5 py-2.5 text-[0.95rem] text-[#0a0a0a] placeholder:text-black/35 focus:border-[#2340ff] focus:outline-none focus:ring-2 focus:ring-[#2340ff]/20"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[0.84rem] font-medium text-black/80">{t.phone}</span>
                          <input
                            type="tel"
                            name="phone"
                            autoComplete="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder={t.phonePlaceholder}
                            className="mt-1.5 block w-full rounded-lg border border-black/15 bg-white px-3.5 py-2.5 text-[0.95rem] text-[#0a0a0a] placeholder:text-black/35 focus:border-[#2340ff] focus:outline-none focus:ring-2 focus:ring-[#2340ff]/20"
                          />
                        </label>
                      </div>
                      <p className="mt-1.5 text-[0.8rem] text-black/55">{t.contactHint}</p>
                    </div>

                    <label className="block">
                      <span className="text-[0.84rem] font-medium text-black/80">
                        {t.message} <span className="font-normal text-black/45">({t.optional})</span>
                      </span>
                      <textarea
                        name="message"
                        rows={3}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder={t.messagePlaceholder[mode]}
                        className="mt-1.5 block w-full resize-none rounded-lg border border-black/15 bg-white px-3.5 py-2.5 text-[0.95rem] text-[#0a0a0a] placeholder:text-black/35 focus:border-[#2340ff] focus:outline-none focus:ring-2 focus:ring-[#2340ff]/20"
                      />
                    </label>

                    {error && (
                      <p role="alert" className="rounded-lg bg-red-500/10 px-3.5 py-2 text-[0.86rem] font-medium text-red-700">
                        {error}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button type="submit" disabled={submitting} className="btn btn-blue w-full sm:w-auto disabled:opacity-60">
                        {submitting ? t.submitting : t.submit[mode]}
                      </button>
                      <p className="text-[0.82rem] text-black/55">
                        {t.orEmail}{" "}
                        <a href={`mailto:${site.contactEmail}`} className="font-medium text-[#2340ff] hover:underline">
                          {site.contactEmail}
                        </a>
                      </p>
                    </div>
                  </form>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ContactModalCtx.Provider>
  );
}

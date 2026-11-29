// The prototype's interface language: English or Spanish, switched from the
// header. Kept apart from the prototype state so "Start over" leaves it alone.
//
// Strings sit next to their translation where they are used:
//   const t = useT()
//   t("Edit roster", "Editar la lista")
// Any component that calls useT() re-renders when the language changes, and
// helpers that format text (dates, the record) read getLang() as they run.
import { useSyncExternalStore } from "react"

export type Lang = "en" | "es"

const KEY = "fairshift-prototype-lang"
let lang: Lang = "en"
let loaded = false
const listeners = new Set<() => void>()

function load() {
  if (loaded || typeof window === "undefined") return
  loaded = true
  try {
    const stored = window.localStorage.getItem(KEY)
    if (stored === "en" || stored === "es") lang = stored
  } catch {
    // storage blocked: English
  }
  document.documentElement.lang = lang
}

export function getLang(): Lang {
  load()
  return lang
}

export function setLang(next: Lang) {
  lang = next
  try {
    window.localStorage.setItem(KEY, next)
  } catch {
    // keep going in memory
  }
  document.documentElement.lang = next
  listeners.forEach((l) => l())
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    getLang,
    () => "en"
  )
}

/** Picks the English or the Spanish of a pair, for the current language. */
export function useT() {
  const current = useLang()
  return (en: string, es: string) => (current === "es" ? es : en)
}

/** The same, outside React (in helpers that build text). */
export const tr = (en: string, es: string) => (getLang() === "es" ? es : en)

/** The locale for dates and numbers. */
export const locale = () => (getLang() === "es" ? "es-US" : "en-US")

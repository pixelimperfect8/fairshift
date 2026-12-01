"use client";

import { useSyncExternalStore } from "react";

// The EN / ES choice, shared by the toggle and by whatever shows translated
// copy. Kept in localStorage so it survives a reload.
export type Lang = "en" | "es";
const KEY = "fairshift-lang";
const listeners = new Set<() => void>();

const read = (): Lang => {
  try {
    return window.localStorage.getItem(KEY) === "es" ? "es" : "en";
  } catch {
    return "en";
  }
};

export function setLang(lang: Lang) {
  try {
    window.localStorage.setItem(KEY, lang);
  } catch {}
  document.documentElement.lang = lang;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};

/** The chosen language. English while the server-rendered page hydrates, then the saved choice. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, read, () => "en");
}

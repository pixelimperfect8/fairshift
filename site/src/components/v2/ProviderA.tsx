"use client";

import { useEffect } from "react";
import { variantA } from "@/lib/content-v2a";
import { variantAEs } from "@/lib/content-v2a-es";
import { useLang } from "@/lib/lang";
import { VariantProvider } from "@/components/v2/variant";
import { ContactModalProvider } from "@/components/v2/ContactModal";

/** Wraps a page in version 2-A's photographs and words, in the language chosen with the EN / ES toggle. */
export default function ProviderA({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <VariantProvider value={lang === "es" ? variantAEs : variantA}>
      <ContactModalProvider>{children}</ContactModalProvider>
    </VariantProvider>
  );
}

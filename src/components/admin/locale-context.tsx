"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";

import type { Locale } from "@/i18n/config";
import { makeTr, type Tr } from "@/lib/admin/catalogue-core";

const AdminLocale = createContext<Locale>("en");

/** Rendered once in the admin layout so client form components translate like server ones. */
export function AdminLocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <AdminLocale.Provider value={locale}>{children}</AdminLocale.Provider>;
}

export function useAdminTr(): Tr {
  const locale = useContext(AdminLocale);
  return useMemo(() => makeTr(locale), [locale]);
}

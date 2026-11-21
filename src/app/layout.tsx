import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Sinhala } from "next/font/google";
import type { ReactNode } from "react";

import { PwaRegister } from "@/components/site/pwa-register";
import { siteUrl } from "@/lib/env";
import { site } from "@/lib/site";
import { getLocale } from "@/i18n/server";

import "./globals.css";

// Latin and Sinhala are loaded as separate families and combined in the
// --font-sans stack (see globals.css), so each script uses a face designed for it.
const latin = Inter({ subsets: ["latin"], variable: "--font-latin", display: "swap" });
const sinhala = Noto_Sans_Sinhala({
  subsets: ["sinhala"],
  variable: "--font-sinhala",
  display: "swap",
});

const description =
  "Mathematics classes for Grade 6–11 students in Sri Lanka with Supun Karunarathne: clear teaching, regular papers and a student portal.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${site.name} · Grade 6–11`, template: `%s · ${site.name}` },
  description,
  applicationName: site.name,
  keywords: [
    "Supun Karunarathne",
    "Mathematics",
    "Grade 6",
    "Grade 11",
    "O/L Maths",
    "ගණිතය",
    "ගණිත පන්ති",
    "Sri Lanka",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    title: `${site.name} · Grade 6–11`,
    description,
    url: "/",
    locale: "si_LK",
    alternateLocale: ["en_LK"],
  },
  twitter: { card: "summary_large_image", title: site.name, description },
  formatDetection: { telephone: false },
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "SK Maths", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0a1428",
  colorScheme: "light",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${latin.variable} ${sinhala.variable}`}>
      <body className="min-h-dvh antialiased">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}

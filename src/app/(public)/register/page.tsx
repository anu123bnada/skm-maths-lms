import { ArrowRight, Info } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHero, Section } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";
import { pageMetadata } from "@/lib/public-seo";
import { homePathForRole } from "@/lib/auth/roles";
import { getSessionProfile } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

import { GoogleSignInButton } from "../login/google-sign-in-button";

export const metadata: Metadata = pageMetadata({
  title: "Register",
  description: "Register as a student for Grade 6–11 mathematics classes.",
  path: "/register",
});

export default async function RegisterPage() {
  const [{ t }, profile] = await Promise.all([getI18n(), getSessionProfile()]);

  return (
    <>
      <PageHero eyebrow={t.register.eyebrow} title={t.register.title} lead={t.register.lead} />

      <Section>
        <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
          <ol className="space-y-4">
            {t.register.steps.map((step, index) => (
              <li
                key={step.title}
                className="bg-card shadow-card reveal flex gap-5 rounded-2xl border p-6"
              >
                <span className="from-royal to-sky tabular grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-lg font-extrabold text-white">
                  {index + 1}
                </span>
                <div>
                  <h2 className="text-lg font-bold">{step.title}</h2>
                  <p className="text-muted-foreground mt-1 text-sm">{step.body}</p>
                </div>
              </li>
            ))}
            <li className="bg-secondary reveal flex list-none gap-3 rounded-2xl p-5 text-sm">
              <Info className="text-primary mt-0.5 size-5 shrink-0" aria-hidden />
              {t.register.statusNote}
            </li>
          </ol>

          <aside className="bg-card shadow-card reveal h-fit rounded-2xl border p-6 sm:p-8 lg:sticky lg:top-28">
            <h2 className="text-xl font-bold">{t.register.steps[0]?.title}</h2>
            <div className="mt-5">
              {profile ? (
                <>
                  <p className="text-muted-foreground text-sm">{t.register.signedIn}</p>
                  <Button asChild className="mt-4 w-full">
                    <Link href={homePathForRole(profile.role)}>
                      {t.nav.dashboard}
                      <ArrowRight aria-hidden />
                    </Link>
                  </Button>
                </>
              ) : isSupabaseConfigured() ? (
                <GoogleSignInButton
                  next="/student"
                  label={t.login.google}
                  workingLabel={t.login.working}
                  errorLabel={t.login.error}
                />
              ) : (
                <p role="status" className="bg-secondary rounded-xl p-4 text-sm">
                  {t.login.notConfigured}
                </p>
              )}
            </div>
            {!profile && (
              <p className="text-muted-foreground mt-6 border-t pt-5 text-center text-sm">
                {t.register.haveAccount}{" "}
                <Link
                  href="/login"
                  className="text-primary font-semibold underline-offset-4 hover:underline"
                >
                  {t.nav.signIn}
                </Link>
              </p>
            )}
          </aside>
        </div>
      </Section>
    </>
  );
}

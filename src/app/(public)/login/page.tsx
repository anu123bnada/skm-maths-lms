import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { PageHero } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { parseAuthError } from "@/lib/auth/errors";
import { homePathForRole, safeRedirectPath } from "@/lib/auth/roles";
import { getAuthState } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";

import { GoogleSignInButton } from "./google-sign-in-button";
import { PasswordSignInForm } from "./password-sign-in-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const [{ t }, state, params] = await Promise.all([getI18n(), getAuthState(), searchParams]);

  // A deactivated account still holding a session is signed out first, so it
  // cannot loop between a portal and this page.
  if (state.kind === "refused") redirect("/auth/refused");
  if (state.kind === "active") {
    redirect(safeRedirectPath(params.next, homePathForRole(state.profile.role)));
  }

  const next = safeRedirectPath(params.next, "");
  const error = parseAuthError(params.error);

  return (
    <>
      <PageHero eyebrow={t.login.eyebrow} title={t.login.title} lead={t.login.lead} />
      <div className="container-page py-16">
        <div className="bg-card shadow-card mx-auto max-w-md rounded-2xl border p-6 sm:p-8">
          {error && (
            <p
              role="alert"
              className="bg-destructive/10 text-destructive mb-5 rounded-xl px-4 py-3 text-sm font-medium"
            >
              {t.auth.errors[error]}
            </p>
          )}
          {isSupabaseConfigured() ? (
            <GoogleSignInButton
              next={next}
              label={t.login.google}
              workingLabel={t.login.working}
              errorLabel={t.login.error}
            />
          ) : (
            <p role="status" className="bg-secondary rounded-xl p-4 text-sm">
              {t.login.notConfigured}
            </p>
          )}
          {isSupabaseConfigured() && <PasswordSignInForm next={next} copy={t.claim.signin} />}
          <p className="text-muted-foreground mt-6 border-t pt-5 text-center text-sm">
            {t.login.noAccount}{" "}
            <Link
              href="/register"
              className="text-primary font-semibold underline-offset-4 hover:underline"
            >
              {t.cta.primary}
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}

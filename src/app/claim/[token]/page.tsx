import type { Metadata } from "next";

import { PageHero } from "@/components/site/section";
import { getI18n } from "@/i18n/server";
import { invitationStatus } from "@/lib/claims/service";

import { ActivateForm, SendCodeForm, VerifyCodeForm } from "./claim-forms";

// The link is a secret: never send it onward in a Referer header, never index it, never cache it.
export const metadata: Metadata = {
  title: "Activate account",
  robots: { index: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function ClaimPage({ params }: { params: Promise<{ token: string }> }) {
  const [{ t }, { token }] = await Promise.all([getI18n(), params]);
  const c = t.claim;
  const status = await invitationStatus(token);
  const m = {
    errors: c.errors as Record<string, string>,
    mismatch: c.mismatch,
    sendCode: c.sendCode,
    codeSent: c.codeSent,
    code: c.code,
    verify: c.verify,
    email: c.email,
    password: c.password,
    passwordHint: c.passwordHint,
    confirmPassword: c.confirmPassword,
    activate: status.ok && status.reset ? c.resetActivate : c.activate,
  };

  return (
    <>
      <PageHero
        eyebrow={c.moduleName}
        title={status.ok && status.reset ? c.resetTitle : c.title}
        lead={c.lead}
      />
      <div className="container-page py-12">
        <div className="bg-card shadow-card mx-auto max-w-md space-y-8 rounded-2xl border p-6 sm:p-8">
          {!status.ok ? (
            <p
              role="alert"
              className="bg-destructive/10 text-destructive rounded-xl px-4 py-3 text-sm font-medium"
            >
              {c.errors[status.error]}
            </p>
          ) : status.verified ? (
            <section>
              <h2 className="text-lg font-bold">{status.reset ? c.resetStep3 : c.step3}</h2>
              <p className="text-muted-foreground mt-1 mb-4 text-sm">
                {status.reset ? c.resetStep3Lead : c.step3Lead}
              </p>
              <ActivateForm token={token} m={m} reset={status.reset} />
            </section>
          ) : (
            <>
              <section>
                <h2 className="text-lg font-bold">{c.step1}</h2>
                <p className="text-muted-foreground mt-1 mb-4 text-sm">{c.step1Lead}</p>
                <SendCodeForm token={token} m={m} />
              </section>
              <section>
                <h2 className="text-lg font-bold">{c.step2}</h2>
                <div className="mt-3">
                  <VerifyCodeForm token={token} m={m} />
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </>
  );
}

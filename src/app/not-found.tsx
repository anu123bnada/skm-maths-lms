import Link from "next/link";

import { MathBackdrop } from "@/components/site/math-backdrop";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="surface-midnight relative isolate grid min-h-dvh place-items-center overflow-hidden px-6 text-center">
      <MathBackdrop />
      <div className="relative">
        <p className="tabular text-gradient-sky text-8xl font-black">404</p>
        <h1 className="text-title mt-4 font-extrabold">{t.notFound.title}</h1>
        <p className="mt-3 text-white/70">{t.notFound.body}</p>
        <Button asChild variant="sky" size="lg" className="mt-8">
          <Link href="/">{t.notFound.home}</Link>
        </Button>
      </div>
    </main>
  );
}

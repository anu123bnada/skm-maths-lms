import "server-only";

import { getLocale } from "@/i18n/server";

import { makeTr, type Tr } from "./catalogue-core";

/** Server components: `const tr = await adminTr();` then `tr("Students")`. */
export async function adminTr(): Promise<Tr> {
  return makeTr(await getLocale());
}

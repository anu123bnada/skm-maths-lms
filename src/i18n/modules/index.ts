/**
 * Module dictionaries merged into the main one. Owned by Agent 01
 * (integration); module agents edit only their own file, never this one.
 */
import { auth } from "./auth";
import { claim } from "./claim";
import { content } from "./content";
import { payments } from "./payments";
import { practice } from "./practice";
import { studentLms } from "./student-lms";
import { teacherAdmin } from "./teacher-admin";
import { website } from "./website";

const modules = { auth, claim, studentLms, teacherAdmin, content, payments, practice, website };

type Modules = typeof modules;
export type ModuleDictionary = { [K in keyof Modules]: Modules[K]["en"] };

function pick(locale: "en" | "si"): ModuleDictionary {
  return Object.fromEntries(
    Object.entries(modules).map(([name, messages]) => [name, messages[locale]]),
  ) as ModuleDictionary;
}

export const moduleMessages = { en: pick("en"), si: pick("si") };
export const moduleNames = Object.keys(modules);

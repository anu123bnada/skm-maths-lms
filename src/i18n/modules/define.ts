/**
 * Each feature module owns one file in this folder and adds its UI strings
 * there, instead of editing the shared dictionaries.ts. That keeps parallel
 * work from colliding in one file. See AGENTS.md, "Shared interfaces".
 *
 * `si` must have exactly the same keys as `en`; the compiler enforces it.
 */
export function defineMessages<T extends Record<string, unknown>>(en: T, si: NoInfer<T>) {
  return { en, si };
}

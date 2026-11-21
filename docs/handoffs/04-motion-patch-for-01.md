# Motion and glass upgrade: what is done, and the patch for Agent 01

Authorised by the owner on 22 Nov 2026 as a limited, presentation-only exception to the freeze. **Do not deploy automatically.** Merge only if `npm run verify` passes and the checks below pass; otherwise keep the branch and defer.

## Done on this branch (Agent 04 files only)

| File                                                             | What                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/admin/admin-motion.css` (new, imported by admin layout) | Motion tokens; page fade; staggered block entrance; frosted-panel hairline glow on hover; `adm-glow` light sheen on cards; input focus glow; button press; table-row hover; bars that fill from the left; message entrance; CSS-only count-up; sidebar hover lift and focus glow (selector `body:has(.adm-page) aside nav a`, no edit to the shell) |
| `src/app/admin/template.tsx` (new)                               | Re-created on every `/admin` navigation so the entrance replays. No delay: the page renders as before.                                                                                                                                                                                                                                              |
| `src/components/admin/count-up.tsx` (new)                        | Animated count. The real number is always in the DOM and is what screen readers read. Only non-negative integers are animated; anything else shows as is.                                                                                                                                                                                           |
| `src/app/admin/page.tsx`, `layout.tsx`                           | KPI numbers use `CountUp`; KPI links get `adm-glow`; progress bars get `adm-bar`.                                                                                                                                                                                                                                                                   |

Unchanged on purpose: every nav label, order and route, all forms, tables, data, permissions and business logic. No new dependency, no JavaScript animation loop, no blur on moving areas. Everything that moves is inside `prefers-reduced-motion: no-preference`; a reduce block turns it all off, on top of the global rule in `globals.css`. Dialogs remain the native `window.confirm`, so focus handling and Escape are untouched.

## Patch for Agent 01 (files this agent may not edit)

Nothing below is needed for the branch to work; it is the next layer.

1. **`src/components/site/portal-nav.tsx` (rail):** the 4.5 rem navy rail already has a glowing active item. To go further: add `group` to each link and an accessible tooltip, for example `<span role="tooltip" className="pointer-events-none absolute left-full ml-3 ... opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">` using the existing `link.label`, and drop the native `title` so it does not double. Keep the `lg:sr-only` label.
2. **Expand/collapse:** the reference sidebar widens on hover. Suggested: `lg:w-[4.5rem] lg:hover:w-56` on the `nav`, labels switched from `lg:sr-only` to `lg:opacity-0 lg:group-hover/nav:opacity-100`, with `transition-[width]` only on the nav. The grid column in `portal-shell.tsx` must then be fixed at 4.5 rem with the nav overlaying (`lg:absolute z-30`) so the content does not reflow. This changes layout, so it needs a visual check at 1280 px before merging.
3. **Mobile drawer:** below `lg` the nav is a scrolling row of pills. A drawer would be a new component; not attempted.
4. **`src/app/globals.css`:** if you prefer one place for tokens, move `:root` tokens and `@property --count` from `admin-motion.css` there. The `.adm-*` classes can stay where they are.

## What was NOT verified (read before merging)

- **No screenshots or recordings of the real admin.** This worktree has no staging keys or admin session, and the reference videos could not be opened by tools available to this session (no video decoder, no frame extraction). The design follows `docs/admin-ui-spec.md` and the owner's brief, not frame-by-frame measurement.
- **Animation, hover, focus, count-up and reduced-motion behaviour have not been seen running in a browser.** Only the static markup of a demo page was rendered, and the preview pane cannot run page tools on a local file.
- Not checked at 360/390/768/1280 px, in Sinhala or English.
- Count-up relies on `@property` and `animation` of a custom property; browsers without it show the plain number (by design).

## Checks to run before this goes live

1. Open `/admin` in a real admin session: numbers settle on the real values; the page does not jump.
2. Turn on "reduce motion" in the OS: nothing animates and numbers show immediately.
3. Tab through a form: the focus glow shows and keyboard use is unchanged.
4. Click through every nav item: all labels and routes as before.
5. Sinhala and English, phone width: no horizontal scroll.

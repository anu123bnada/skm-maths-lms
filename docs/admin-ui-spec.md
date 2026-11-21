# Admin UI design specification (from the owner's reference video)

Source: `admin-ui-reference.mp4` (5.7 s, 576x1024 portrait showreel titled "Dashboard V35": a
short screen recording of a clinic dashboard above a code card). Frames were inspected in the
browser at 0.3 s, 2.2 s and 4.3 s. The video shows a visual language, not our data, so only the
principles were adapted. Our dashboard shows school data, never clinic data.

## What the video shows

| Aspect      | Observed                                                                                                                                 | Adapted as                                                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Sidebar     | Narrow dark-navy vertical pill, floating inset from the left edge, icon-only, small notification dots, lighter circle on the active item | `PortalNav` on large screens: 4.5 rem navy rail, `size-11` icons, sky glow on the active item, `title` tooltips, labels kept for screen readers |
| Workspace   | Pale lavender-white canvas, soft violet glow bottom-right, soft blue glow top-left                                                       | `PortalShell` root gradients + frosted `bg-white/60 backdrop-blur` panel                                                                        |
| Top bar     | Breadcrumb pill, search field, bell, avatar                                                                                              | Not built (no new workflows after the freeze); existing header kept                                                                             |
| Stat cards  | Row of four white rounded cards: small coloured icon chip, big number, caption                                                           | `KpiGrid`: `rounded-2xl` cards with icon chip and number                                                                                        |
| Lower cards | Larger frosted cards with a percentage/progress figure                                                                                   | Collected-fees bar and the new grade-distribution bars                                                                                          |
| Motion      | Cards fade/slide in; hover lifts a card by about 5 px (`whileHover y:-5` in the code card)                                               | `animate-fade-up` with 60 ms stagger; `hover:-translate-y-0.5` + shadow; the global reduced-motion rule stops them                              |
| Responsive  | Not shown                                                                                                                                | Below `lg` the rail becomes the existing scrolling row of labelled pills                                                                        |

## Rules for new admin screens

1. Surfaces: `bg-card`, `rounded-2xl`, 1 px border, soft shadow; no hard black borders.
2. Accent: royal/sky only. Red is for errors, never decoration.
3. Numbers use `tabular`; every figure comes from the database. An empty state beats a made-up chart.
4. Every new string goes into `src/i18n/modules/teacher-admin.ts` in both languages.
5. Motion is transform/opacity only and must respect `prefers-reduced-motion`.

## Not delivered (honest gaps)

- Search/bell/avatar top bar, charts beyond progress bars, learning-progress analytics.
- The icon rail uses native `title` tooltips, not custom ones.
- Most admin management screens are still English-only (see `docs/admin-upgrade-plan.md`, G11).
- Pixel-level match to the video was not attempted; it is a showreel, not a specification.

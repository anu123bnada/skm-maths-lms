# Handover pack: Supun Karunarathne Mathematics LMS

Production: https://skm-maths-lms.vercel.app · Release `eb95a15` (24 Nov 2026) · Repository: github.com/anu123bnada/skm-maths-lms

| #   | Document                                                                       | For                         |
| --- | ------------------------------------------------------------------------------ | --------------------------- |
| 01  | [Teacher manual (Sinhala)](01-teacher-manual-si.md)                            | The teacher and office team |
| 02  | [Student manual (Sinhala and English)](02-student-manual.md)                   | Students                    |
| 03  | [Guardian report and activation guide](03-guardian-guide.md)                   | Parents and guardians       |
| 04  | [Production configuration checklist](04-production-configuration-checklist.md) | The owner                   |
| 05  | [Monthly operating costs](05-operating-costs.md)                               | The owner                   |
| 06  | [15-minute demonstration script](06-demo-script.md)                            | Whoever presents            |
| 07  | [Backup and recovery](07-backup-and-recovery.md)                               | The owner, technical helper |
| 08  | [Unfinished features, honestly](08-unfinished-features.md)                     | Everyone                    |
| 09  | [Teacher onboarding checklist](09-teacher-onboarding-checklist.md)             | The teacher                 |
| 10  | [Technical handover](10-technical-handover.md)                                 | A developer                 |

## How every feature is labelled

| Label                 | Meaning                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| **DEPLOYED**          | The code is live on production.                                                                                                            |
| **PRODUCTION-TESTED** | Someone used it on the real production site with a real login and saw it work (read-only checks count as "loads", not "works end to end"). |
| **STAGING-TESTED**    | Used end to end in a real browser against the separate staging project with synthetic TEST data, and covered by automated tests.           |
| **UNFINISHED**        | Not built, a placeholder screen, or built but never run against the real outside service.                                                  |

Most features are DEPLOYED and STAGING-TESTED but **not** PRODUCTION-TESTED, because production has no classes, fees,
lessons or bank details yet (those are the owner's to enter; nothing was invented). The first real class is therefore
also the first real production test. Document 09 has the steps.

## What production contains today

1 admin account, 1 student (Sehadu Udumulla, active), 0 classes, 0 fee plans, 0 lessons, 0 invoices, 0 results,
4 empty storage buckets. Live messaging is off. Windows and Android apps are not built (the site installs as an app from
the browser).

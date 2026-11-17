import { BookOpen, CirclePlay, FileText, LayoutDashboard, LineChart } from "lucide-react";

import type { Dictionary } from "@/i18n/dictionaries";

/* Sample bar heights for the illustration only. They are not measurements. */
const SAMPLE_BARS = [38, 62, 45, 80, 56, 92, 30];

/**
 * A drawn mock-up of the planned student dashboard. It is an illustration:
 * hidden from assistive technology as a single labelled image, and captioned
 * on screen as a design preview with sample data.
 */
export function LmsPreview({ t }: { t: Dictionary }) {
  const mock = t.lms.mock;

  return (
    <figure className="reveal">
      <div
        role="img"
        aria-label={t.lms.previewLabel}
        className="glass rounded-[1.75rem] p-2 shadow-[0_40px_90px_-40px_rgb(0_0_0/0.9)]"
      >
        <div aria-hidden className="bg-midnight-deep/80 overflow-hidden rounded-[1.4rem]">
          {/* window bar */}
          <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-3">
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="size-2.5 rounded-full bg-white/20" />
            <span className="ml-3 text-xs font-medium text-white/50">{mock.title}</span>
          </div>

          <div className="grid grid-cols-[3.25rem_minmax(0,1fr)] sm:grid-cols-[3.75rem_minmax(0,1fr)]">
            {/* icon rail */}
            <div className="flex flex-col items-center gap-3 border-r border-white/10 py-5">
              {[LayoutDashboard, CirclePlay, FileText, BookOpen, LineChart].map((Icon, index) => (
                <span
                  key={index}
                  className={
                    index === 0
                      ? "bg-royal grid size-9 place-items-center rounded-xl text-white"
                      : "grid size-9 place-items-center rounded-xl text-white/40"
                  }
                >
                  <Icon className="size-4" />
                </span>
              ))}
            </div>

            <div className="grid min-w-0 gap-3 p-4 sm:grid-cols-5 sm:p-5 [&>*]:min-w-0">
              {/* study-time chart */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:col-span-3">
                <p className="text-xs font-medium text-white/60">{mock.studyTime}</p>
                <div className="mt-4 flex h-28 items-end gap-2">
                  {SAMPLE_BARS.map((height, index) => (
                    <div key={index} className="flex flex-1 flex-col items-center gap-2">
                      <div
                        className="from-royal to-sky w-full rounded-md bg-gradient-to-t"
                        style={{ height: `${height}%` }}
                      />
                      <span className="text-[0.625rem] text-white/40">{mock.days[index]}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* progress ring */}
              <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:col-span-2">
                <svg viewBox="0 0 80 80" className="size-24 -rotate-90">
                  <circle
                    cx="40"
                    cy="40"
                    r="32"
                    stroke="rgb(255 255 255 / 0.1)"
                    strokeWidth="8"
                    fill="none"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r="32"
                    stroke="#38bdf8"
                    strokeWidth="8"
                    strokeLinecap="round"
                    fill="none"
                    pathLength="100"
                    strokeDasharray="64 100"
                  />
                </svg>
                <p className="mt-3 text-xs font-medium text-white/60">{mock.progress}</p>
              </div>

              {/* lesson row */}
              <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 sm:col-span-5">
                <span className="bg-sky text-midnight grid size-10 shrink-0 place-items-center rounded-xl">
                  <CirclePlay className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{mock.nextLesson}</p>
                  <p className="text-xs text-white/50">{mock.sampleUnit}</p>
                </div>
                <div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-white/10 sm:block">
                  <div className="bg-sky h-full w-2/5 rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-xs text-white/50">
        {t.lms.previewLabel}
      </figcaption>
    </figure>
  );
}

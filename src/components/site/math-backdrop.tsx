import { useId } from "react";

import { cn } from "@/lib/utils";

const SYMBOLS = [
  { glyph: "π", className: "left-[6%] top-[22%] text-5xl animate-float" },
  { glyph: "√x", className: "left-[44%] top-[12%] text-3xl animate-float-slow" },
  { glyph: "∑", className: "right-[8%] top-[18%] text-6xl animate-float-slow" },
  { glyph: "θ", className: "left-[14%] bottom-[14%] text-4xl animate-float-slow" },
  { glyph: "x²", className: "right-[30%] bottom-[10%] text-3xl animate-float" },
  { glyph: "∞", className: "right-[4%] bottom-[30%] text-4xl animate-float" },
];

/**
 * Decorative mathematics for the midnight surface: graph-paper grid, a drawn
 * parabola and sine curve, and slowly drifting symbols. Purely decorative, so
 * it is hidden from assistive technology and ignores pointer events. Motion
 * uses transform/opacity only and stops under prefers-reduced-motion.
 */
export function MathBackdrop({
  density = "full",
  className,
}: {
  /** "light" drops the symbols for compact page headers. */
  density?: "full" | "light";
  className?: string;
}) {
  // Unique gradient ids: the backdrop can appear several times on one page.
  const id = useId();

  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
    >
      <div className="grid-paper absolute inset-0" />
      <svg
        className="absolute inset-0 size-full"
        viewBox="0 0 1200 700"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <linearGradient id={`${id}-a`} x1="0" x2="1">
            <stop offset="0" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="0.5" stopColor="#38bdf8" stopOpacity="0.55" />
            <stop offset="1" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`${id}-b`} x1="0" x2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* y = x² */}
        <path
          d="M 150 80 Q 600 1180 1050 80"
          stroke={`url(#${id}-a)`}
          strokeWidth="2"
          pathLength="1"
          strokeDasharray="1"
          className="animate-draw"
        />
        {/* y = sin x */}
        <path
          d="M 0 420 C 100 300 200 300 300 420 S 500 540 600 420 S 800 300 900 420 S 1100 540 1200 420"
          stroke={`url(#${id}-b)`}
          strokeWidth="1.5"
          pathLength="1"
          strokeDasharray="1"
          className="animate-draw"
        />
        {/* axes */}
        <path d="M 600 40 V 660 M 60 630 H 1140" stroke="#ffffff" strokeOpacity="0.07" />
      </svg>
      {density === "full" &&
        SYMBOLS.map((symbol) => (
          <span
            key={symbol.glyph}
            className={cn(
              "font-math absolute text-white/[0.09] select-none max-md:hidden",
              symbol.className,
            )}
          >
            {symbol.glyph}
          </span>
        ))}
    </div>
  );
}

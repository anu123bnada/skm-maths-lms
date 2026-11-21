"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

/**
 * Teacher portrait for the homepage hero. The supplied PNG is transparent and already contains
 * its own glowing halo and orbit, so it is shown without a frame and without another ring.
 *
 * Motion (all CSS transforms, nothing re-lays-out):
 * - a slow float (the `animate-float-slow` utility, which the global reduced-motion rule stops);
 * - a gentle 3D tilt that follows the mouse, only for a fine pointer (mouse/trackpad) and only
 *   when the person has not asked for reduced motion. Touch screens never run it.
 */
export function HeroPortrait({ src, alt }: { src: string; alt: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const tilt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = stage.current;
    const layer = tilt.current;
    if (!host || !layer) return;

    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches || calm.matches) return;

    let frame = 0;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = host.getBoundingClientRect();
        // -1 .. 1 across the stage, measured from its centre.
        const x = ((event.clientX - box.left) / box.width - 0.5) * 2;
        const y = ((event.clientY - box.top) / box.height - 0.5) * 2;
        const cx = Math.max(-1, Math.min(1, x));
        const cy = Math.max(-1, Math.min(1, y));
        layer.style.transform = `rotateY(${cx * 7}deg) rotateX(${cy * -6}deg) translate3d(${cx * 8}px, ${cy * 6}px, 0)`;
      });
    };
    const reset = () => {
      cancelAnimationFrame(frame);
      layer.style.transform = "";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", reset);
    };
  }, []);

  return (
    <div
      ref={stage}
      className="relative mx-auto w-full max-w-md [perspective:1200px] lg:max-w-none"
    >
      {/* Soft ambient glow behind the portrait: blurred gradient, no hard edge */}
      <div
        aria-hidden
        className="from-royal/40 via-sky/25 pointer-events-none absolute inset-[8%] -z-10 rounded-full bg-gradient-to-br to-transparent blur-3xl"
      />
      <div
        ref={tilt}
        className="transition-transform duration-300 ease-out will-change-transform [transform-style:preserve-3d]"
      >
        <div className="animate-float-slow">
          <Image
            src={src}
            alt={alt}
            width={1377}
            height={1142}
            priority
            sizes="(min-width: 1024px) 34rem, 90vw"
            className="h-auto w-full [filter:drop-shadow(0_30px_50px_rgb(2_8_40/0.55))] select-none"
            draggable={false}
          />
        </div>
      </div>
    </div>
  );
}

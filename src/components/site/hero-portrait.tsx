"use client";

import Image from "next/image";
import { useEffect, useRef, type CSSProperties } from "react";

import styles from "./hero-portrait.module.css";

/** Where the owner-supplied portrait (with its own maths halo) lives under /public. */
export const HERO_PORTRAIT_SRC = "/supun-teacher-hero.png";

/** Fixed positions: no Math.random, so server and client markup always match. `size` 0 = a glowing dot. */
const PARTICLES: { g: string; x: number; y: number; d: number; delay: number; size: number }[] = [
  { g: "π", x: 6, y: 18, d: 13, delay: 0, size: 22 },
  { g: "∑", x: 90, y: 12, d: 15, delay: 2, size: 24 },
  { g: "∞", x: 94, y: 62, d: 14, delay: 4, size: 22 },
  { g: "√", x: 3, y: 70, d: 16, delay: 1, size: 22 },
  { g: "+", x: 20, y: 6, d: 12, delay: 5, size: 18 },
  { g: "θ", x: 82, y: 86, d: 17, delay: 3, size: 20 },
  { g: "·", x: 14, y: 44, d: 11, delay: 6, size: 0 },
  { g: "·", x: 88, y: 38, d: 13, delay: 7, size: 0 },
  { g: "÷", x: 30, y: 92, d: 15, delay: 2, size: 18 },
  { g: "·", x: 72, y: 4, d: 12, delay: 8, size: 0 },
  { g: "x²", x: 8, y: 88, d: 18, delay: 5, size: 18 },
  { g: "·", x: 97, y: 88, d: 14, delay: 9, size: 0 },
];

/**
 * The teacher hero: the supplied transparent PNG floating over layered light,
 * a faint maths grid and a few drifting symbols. Pointer movement drives CSS
 * variables from one requestAnimationFrame loop that sleeps once settled, so
 * there are no React re-renders. Touch devices and `prefers-reduced-motion`
 * users get the static composition.
 */
export function HeroPortrait({ alt }: { alt: string }) {
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    if (reduce.matches || !fine.matches) return;

    // Light that follows the pointer is clipped to the portrait's own shape, using the optimised
    // image (same URL family Next serves for the <Image>), never the 2 MB original.
    el.style.setProperty(
      "--mask",
      `url("/_next/image?url=${encodeURIComponent(HERO_PORTRAIT_SRC)}&w=750&q=75")`,
    );

    // The whole hero reacts, not just the picture, so the pointer need not be over the face.
    const area = el.closest("section") ?? el;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    let frame = 0;

    const tick = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      el.style.setProperty("--px", cx.toFixed(4));
      el.style.setProperty("--py", cy.toFixed(4));
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = 0;
      }
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onMove = (event: Event) => {
      const e = event as PointerEvent;
      if (e.pointerType === "touch") return;
      const rect = el.getBoundingClientRect();
      const px = (e.clientX - (rect.left + rect.width / 2)) / (window.innerWidth / 2);
      const py = (e.clientY - (rect.top + rect.height / 2)) / (window.innerHeight / 2);
      tx = Math.max(-1, Math.min(1, px));
      ty = Math.max(-1, Math.min(1, py));
      const lx = ((e.clientX - rect.left) / rect.width) * 100;
      const ly = ((e.clientY - rect.top) / rect.height) * 100;
      el.style.setProperty("--lx", `${Math.max(0, Math.min(100, lx)).toFixed(1)}%`);
      el.style.setProperty("--ly", `${Math.max(0, Math.min(100, ly)).toFixed(1)}%`);
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      el.dataset.active = inside ? "true" : "false";
      wake();
    };
    const onLeave = () => {
      tx = 0;
      ty = 0;
      el.dataset.active = "false";
      wake();
    };

    area.addEventListener("pointermove", onMove, { passive: true });
    area.addEventListener("pointerleave", onLeave);
    return () => {
      area.removeEventListener("pointermove", onMove);
      area.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={stage} className={styles.stage} data-active="false">
      <div aria-hidden className={`${styles.layer} ${styles.glow}`} />
      <div aria-hidden className={`${styles.layer} ${styles.grid}`} />
      <div aria-hidden className={`${styles.layer} ${styles.floor}`} />

      <div className={`${styles.layer} ${styles.figure}`}>
        <div className={styles.tilt}>
          <Image
            src={HERO_PORTRAIT_SRC}
            alt={alt}
            width={1377}
            height={1142}
            priority
            draggable={false}
            sizes="(min-width: 1280px) 600px, (min-width: 1024px) 48vw, 92vw"
            className={styles.image}
          />
          <div aria-hidden className={styles.shine} />
        </div>
      </div>

      <div aria-hidden className={`${styles.layer} ${styles.particles}`}>
        {PARTICLES.map((p, index) => {
          const vars = {
            left: `${p.x}%`,
            top: `${p.y}%`,
            "--d": `${p.d}s`,
            "--delay": `${p.delay}s`,
          } as CSSProperties;
          return p.size === 0 ? (
            <span
              key={index}
              className={`${styles.particle} ${styles.dot}`}
              style={{ ...vars, "--o": 0.8 } as CSSProperties}
            />
          ) : (
            <span
              key={index}
              lang="en"
              className={styles.particle}
              style={{ ...vars, fontSize: p.size }}
            >
              {p.g}
            </span>
          );
        })}
      </div>
    </div>
  );
}

import { ImageResponse } from "next/og";

export const alt = "Supun Karunarathne Mathematics — Grade 6 to 11";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Social sharing card. English only: the image renderer's built-in font has
 * no Sinhala glyphs, and a wrongly shaped Sinhala title would be worse than none.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 72,
        color: "#ffffff",
        background: "linear-gradient(135deg, #0a1428 0%, #101d38 55%, #1d4fd0 130%)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <div
          style={{
            width: 88,
            height: 88,
            borderRadius: 24,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 52,
            fontWeight: 700,
            background: "linear-gradient(135deg, #2563eb, #38bdf8)",
          }}
        >
          Σ
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#38bdf8", letterSpacing: 4 }}>
          MATHEMATICS
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.05 }}>
          Supun Karunarathne
        </div>
        <div style={{ display: "flex", marginTop: 20, fontSize: 38, color: "#c7d6f5" }}>
          Grade 6 – 11 Mathematics · Sri Lanka
        </div>
      </div>
      <div
        style={{
          display: "flex",
          height: 8,
          width: 220,
          borderRadius: 8,
          background: "linear-gradient(90deg, #38bdf8, #2563eb)",
        }}
      />
    </div>,
    size,
  );
}

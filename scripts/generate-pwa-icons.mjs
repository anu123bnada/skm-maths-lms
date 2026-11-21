// Renders the brand "Σ" tile (src/app/icon.svg) to the PNG sizes an installable app needs.
// Run: node scripts/generate-pwa-icons.mjs   (output is committed under public/icons)
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SIGMA =
  '<path d="M44 18H21l13 14-13 14h23" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>';
const GRADIENT =
  '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs>';

// "any" icons: rounded tile, like the favicon.
const any = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${GRADIENT}<rect width="64" height="64" rx="16" fill="url(#g)"/>${SIGMA}</svg>`;
// "maskable" icons: full-bleed square; the glyph is scaled into the central 60% safe zone.
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${GRADIENT}<rect width="64" height="64" fill="url(#g)"/><g transform="translate(32 32) scale(0.78) translate(-32 -32)">${SIGMA}</g></svg>`;

mkdirSync("public/icons", { recursive: true });
const jobs = [
  ["icon-192.png", any, 192],
  ["icon-512.png", any, 512],
  ["maskable-512.png", maskable, 512],
  ["apple-touch-icon.png", maskable, 180],
];
for (const [file, svg, size] of jobs) {
  await sharp(Buffer.from(svg), { density: 384 })
    .resize(size, size)
    .png()
    .toFile(`public/icons/${file}`);
  console.log("wrote", file, size);
}

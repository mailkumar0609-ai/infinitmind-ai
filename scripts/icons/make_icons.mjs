// Draws the app icons from the same geometry as src/app/Logo.tsx (LogoMark, full version), so the icon and the
// logo in the app are the same drawing. Run: node scripts/icons/make_icons.mjs
import sharp from "sharp";
import { writeFileSync } from "node:fs";

// Logo.tsx LogoMark, full (non-simple) geometry, viewBox 0 0 200 100. Colours: light theme.
const mark = () => `
  <path d="M100 50 C 70 80, 30 80, 30 50 C 30 20, 70 20, 100 50" fill="none" stroke-width="9" stroke-linecap="round" stroke="#3A5BFF"/>
  <path d="M100 50 C 130 20, 170 20, 170 50 C 170 80, 130 80, 100 50" fill="none" stroke-width="9" stroke-linecap="round" stroke="#14B89A"/>
  <path d="M133 34 L146 46 L160 40 M146 46 L144 63 M144 63 L129 62" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke="#14B89A"/>
  <circle cx="133" cy="34" r="4.5" fill="#14B89A"/>
  <circle cx="160" cy="40" r="4" fill="#14B89A"/>
  <circle cx="144" cy="63" r="4.5" fill="#14B89A"/>
  <circle cx="129" cy="62" r="3.5" fill="#14B89A"/>
  <circle cx="146" cy="46" r="5.5" fill="#0E1440"/>
  <circle cx="100" cy="50" r="6.5" fill="#0E1440"/>`;

// Mark placed on a square canvas. `scale` sets its width as a share of the canvas (0.8 for maskable, inside the safe zone).
const svg = (size, { scale = 0.82, rx = 0 } = {}) => {
  const w = size * scale;
  const h = w / 2;
  const x = (size - w) / 2;
  const y = (size - h) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" rx="${rx}" fill="#FFFFFF"/>
  <svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 200 100">${mark()}</svg>
</svg>`;
};

const out = {
  "public/icons/icon-192.png": { size: 192, scale: 0.82 },
  "public/icons/icon-512.png": { size: 512, scale: 0.82 },
  "public/icons/maskable-512.png": { size: 512, scale: 0.8 },
  "src/app/apple-icon.png": { size: 180, scale: 0.82 },
};
for (const [file, o] of Object.entries(out)) {
  await sharp(Buffer.from(svg(o.size, o))).png().toFile(file);
  console.log("wrote", file);
}
writeFileSync("src/app/icon.svg", svg(512, { scale: 0.82, rx: 112 }).replace(/\n\s*/g, "\n"));
console.log("wrote src/app/icon.svg");

// Android (capacitor-assets reads these 1024 px sources): full icon, adaptive foreground (transparent, mark inside the
// 66% safe zone) and a plain white background.
const androidOut = {
  "mobile/assets/icon-only.png": { size: 1024, scale: 0.82 },
};
for (const [file, o] of Object.entries(androidOut)) {
  await sharp(Buffer.from(svg(o.size, o))).png().toFile(file);
  console.log("wrote", file);
}
const fg = svg(1024, { scale: 0.66 }).replace('<rect width="1024" height="1024" rx="0" fill="#FFFFFF"/>', "");
await sharp(Buffer.from(fg)).png().toFile("mobile/assets/icon-foreground.png");
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: "#FFFFFF" } }).png().toFile("mobile/assets/icon-background.png");
console.log("wrote mobile/assets/icon-foreground.png and icon-background.png");

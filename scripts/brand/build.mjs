// Draws the Make IT logo and writes every file that shows it. Run with: npm run brand:build
//
// The drawing lives here, once. Everything else is made from it, so the website, Google's consent screen,
// the browser tab and a phone's home screen can never drift apart. The letters are strokes (shapes), not
// text, so the logo looks the same on a computer that has none of our fonts.
//
// Files made:
//   public/brand/make-it-logo.svg            "Make" + the boxed IT, dark lettering, for light backgrounds
//   public/brand/make-it-logo-on-dark.svg    the same with light lettering, for dark backgrounds
//   public/brand/make-it-mark.svg            just the boxed IT (square)
//   public/brand/make-it-google-120.png      120 x 120 picture for Google's consent screen
//   src/app/icon.svg                         the browser tab icon (a pale tile with the boxed IT)
//   src/app/favicon.ico                      the same, 16 + 32 + 48 pixels, for old browsers
//   src/app/apple-icon.png                   180 x 180, for a phone's home screen
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const INK = "#1e1b4b";
const INDIGO = "#4f46e5";
const INDIGO_ON_DARK = "#818cf8";
const PALE_INDIGO = "#eef2ff";
const PALE_INDIGO_EDGE = "#c7d2fe";
const AMBER = "#fbbf24";
const WHITE = "#ffffff";

const SVG_NS = 'xmlns="http://www.w3.org/2000/svg"';

/**
 * The sketched box with IT inside it and an amber spark, drawn in a 100 x 100 space.
 * The line weights can be raised for the tiny tab icon, where thin lines blur.
 */
function markShapes(color, { box = 7, letters = 9, dot = 6.5 } = {}) {
  return (
    `<path d="M10 14 L84 10 Q90 10 90 16 L91 80 Q91 86 85 86 L11 88 Q5 88 5 82 L5 20 Q5 14 10 14 Z" ` +
    `fill="none" stroke="${color}" stroke-width="${box}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M30 32 L31 66 M46 33 L72 32 M59 33 L60 66" ` +
    `fill="none" stroke="${color}" stroke-width="${letters}" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="91" cy="12" r="${dot}" fill="${AMBER}"/>`
  );
}

/** The word "Make", hand-lettered with one marker stroke per letter. Baseline y = 84. */
function makeLetters(color) {
  const d = [
    "M12 84 L13 24 L38 62 L63 23 L64 84", // M
    "M105 67 C105 52 82 52 82 66 C82 80 105 81 105 67 M105 47 L106 84", // a
    "M124 20 L125 84 M150 47 L127 67 M135 64 L152 84", // k
    "M167 66 L196 65 C197 48 168 44 166 66 C165 86 188 90 198 78", // e
  ].join(" ");
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function logoSvg({ letters, box }) {
  return (
    `<svg ${SVG_NS} viewBox="0 0 312 104" role="img"><title>Make IT</title>` +
    makeLetters(letters) +
    `<g transform="translate(211.25 6.5) scale(0.95)">${markShapes(box)}</g></svg>\n`
  );
}

function markSvg() {
  return `<svg ${SVG_NS} viewBox="0 0 100 100" role="img"><title>Make IT</title>${markShapes(INDIGO)}</svg>\n`;
}

/** The tab icon's drawing: the logo's box and IT, with heavier lines so it holds up at 16 pixels. 64 x 64 space. */
function tileShapes() {
  return `<g transform="translate(4.2 3.6) scale(0.58)">${markShapes(INDIGO, { box: 12, letters: 15, dot: 8 })}</g>`;
}

/** The tab icon: a pale tile with a thin edge (so it shows on a white tab) and the sketched box. */
function iconSvg() {
  return (
    `<svg ${SVG_NS} viewBox="0 0 64 64" role="img"><title>Make IT</title>` +
    `<rect x="1" y="1" width="62" height="62" rx="13" fill="${PALE_INDIGO}" stroke="${PALE_INDIGO_EDGE}" stroke-width="2"/>` +
    `${tileShapes()}</svg>\n`
  );
}

/** A phone rounds the corners itself, so the home-screen picture is a full square. */
function appleIconSvg() {
  return (
    `<svg ${SVG_NS} width="180" height="180" viewBox="0 0 180 180">` +
    `<rect width="180" height="180" fill="${PALE_INDIGO}"/>` +
    `<g transform="scale(2.8125)">${tileShapes()}</g></svg>`
  );
}

/** Google wants a square 120 x 120 picture: the boxed IT on white, with a little room around it. */
function googleSvg() {
  return (
    `<svg ${SVG_NS} width="120" height="120" viewBox="0 0 120 120">` +
    `<rect width="120" height="120" fill="${WHITE}"/>` +
    `<g transform="translate(15 15) scale(0.9)">${markShapes(INDIGO)}</g></svg>`
  );
}

/** Turns an SVG into a PNG of a given size, using the same browser the tests use. */
async function toPng(browser, svg, size) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const url = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  await page.setContent(
    `<!doctype html><body style="margin:0;background:transparent">` +
      `<img src="${url}" width="${size}" height="${size}" style="display:block"></body>`,
  );
  await page.waitForFunction(() => document.images[0].complete);
  const png = await page.screenshot({ omitBackground: true, type: "png" });
  await page.close();
  return png;
}

/** Packs PNG pictures into one .ico file (every browser that matters reads PNG inside an .ico). */
function packIco(pictures) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2); // 1 = an icon file
  header.writeUInt16LE(pictures.length, 4);
  let offset = 6 + pictures.length * 16;
  const entries = pictures.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size;
    entry[1] = size;
    entry.writeUInt16LE(1, 4); // colour planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...pictures.map(({ png }) => png)]);
}

async function write(file, data) {
  const target = join(root, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, data);
  console.log(`wrote ${file}`);
}

await write("public/brand/make-it-logo.svg", logoSvg({ letters: INK, box: INDIGO }));
await write(
  "public/brand/make-it-logo-on-dark.svg",
  logoSvg({ letters: WHITE, box: INDIGO_ON_DARK }),
);
await write("public/brand/make-it-mark.svg", markSvg());
await write("src/app/icon.svg", iconSvg());

const browser = await chromium.launch();
try {
  await write("public/brand/make-it-google-120.png", await toPng(browser, googleSvg(), 120));
  await write("src/app/apple-icon.png", await toPng(browser, appleIconSvg(), 180));
  const sizes = [16, 32, 48];
  const pictures = [];
  for (const size of sizes) pictures.push({ size, png: await toPng(browser, iconSvg(), size) });
  await write("src/app/favicon.ico", packIco(pictures));
} finally {
  await browser.close();
}

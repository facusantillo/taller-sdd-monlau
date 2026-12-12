// Builds a self-contained copy of a deck (CSS and JS inlined, one file to carry)
// and its PDF backup, one slide per page.
// Usage (from the repository root): node decks/build.mjs master
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2] ?? "master";
const dir = join(here, name);
const src = readFileSync(join(dir, "index.html"), "utf8");
// Fonts go inside the file as data URIs, so the built deck needs nothing next to it.
const css = readFileSync(join(here, "assets", "deck.css"), "utf8").replace(
  /url\("fonts\/([^"]+\.woff2)"\)/g,
  (_, f) => `url("data:font/woff2;base64,${readFileSync(join(here, "assets", "fonts", f)).toString("base64")}")`,
);
const js = readFileSync(join(here, "assets", "deck.js"), "utf8");

const html = src
  .replace('<link rel="stylesheet" href="../assets/deck.css">', () => `<style>\n${css}\n</style>`)
  .replace('<script src="../assets/deck.js"></script>', () => `<script>\n${js}\n</script>`);
if (html.includes("../assets/")) throw new Error("an asset link was not inlined");

const out = join(dir, `deck-${name}.html`);
writeFileSync(out, html);
console.log(`HTML: ${out}`);

const require = createRequire(join(resolve(here, ".."), "package.json"));
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(pathToFileURL(out).href, { waitUntil: "load" });
const pdf = join(dir, `deck-${name}.pdf`);
await page.pdf({ path: pdf, width: "1280px", height: "720px", printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log(`PDF: ${pdf}`);

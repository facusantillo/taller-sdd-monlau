// Builds the PDF of each guide (teoria.md and paso-a-paso.md) as an A4 ebook:
// cover, table of contents, one chapter per page opening, PDF bookmarks.
// Uses the system Edge through playwright-core, like the decks.
// Usage (from the repository root): node docs/guide/build.mjs
//
// The Markdown converter covers only what the guides use: headings, paragraphs,
// nested lists, tables, fenced code, quotes and inline code, bold, italics and
// links. No new dependency. Links to repository files point to GitHub, so they
// work outside the repository; links inside the guide stay inside the PDF.
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const REPO_URL = "https://github.com/facusantillo/taller-sdd-monlau";
const GUIDES = ["teoria", "paso-a-paso"];

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const slug = (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");

function href(url) {
  if (/^https?:/.test(url) || url.startsWith("#")) return url;
  const [path, hash] = url.split("#");
  const name = path.replace(/\.md$/, "");
  if (GUIDES.includes(name)) return hash ? `${REPO_URL}/blob/main/docs/guide/${path}#${hash}` : `${REPO_URL}/blob/main/docs/guide/${path}`;
  const target = posix.normalize(posix.join("docs/guide", path));
  const kind = path.endsWith("/") ? "tree" : "blob";
  return `${REPO_URL}/${kind}/main/${target.replace(/\/$/, "")}${hash ? "#" + hash : ""}`;
}

function inline(text) {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = esc(s)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${href(u)}">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(«])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[i])}</code>`);
}

const indentOf = (l) => l.match(/^ */)[0].length;
const ITEM = /^( *)([-*]|\d+\.) +(.*)$/;

function blocks(lines, ids) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const fence = line.match(/^(`{3,})(\w*)/);
    if (fence) {
      const end = lines.findIndex((l, j) => j > i && l.startsWith(fence[1]));
      out.push(`<pre><code>${esc(lines.slice(i + 1, end).join("\n"))}</code></pre>`);
      i = end + 1; continue;
    }
    const h = line.match(/^(#{1,6}) +(.*)$/);
    if (h) {
      let id = slug(h[2].replace(/`/g, ""));
      const n = ids.get(id) ?? 0; ids.set(id, n + 1); if (n) id += `-${n}`;
      out.push(`<h${h[1].length} id="${id}">${inline(h[2])}</h${h[1].length}>`);
      i++; continue;
    }
    if (/^---+$/.test(line.trim())) { out.push("<hr>"); i++; continue; }
    if (line.startsWith(">")) {
      const q = [];
      while (i < lines.length && lines[i].startsWith(">")) q.push(lines[i++].replace(/^> ?/, ""));
      out.push(`<blockquote>${blocks(q, ids)}</blockquote>`); continue;
    }
    if (line.startsWith("|") && /^\|[\s:|-]+\|$/.test(lines[i + 1]?.trim() ?? "")) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => inline(c.trim()));
      const head = cells(line); i += 2;
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(cells(lines[i++]));
      out.push(`<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    const item = line.match(ITEM);
    if (item) {
      const base = item[1].length;
      const ordered = /\d/.test(item[2]);
      const start = ordered ? parseInt(item[2], 10) : 1;
      const items = [];
      while (i < lines.length) {
        const m = lines[i].match(ITEM);
        if (!m || m[1].length !== base) break;
        const content = m[1].length + m[2].length + 1;
        const body = [m[3]];
        i++;
        while (i < lines.length) {
          const l = lines[i];
          if (!l.trim()) {
            const next = lines.slice(i + 1).find((x) => x.trim());
            if (next !== undefined && indentOf(next) >= content) { body.push(""); i++; continue; }
            break;
          }
          if (indentOf(l) < content && (ITEM.test(l) || indentOf(l) <= base)) break;
          body.push(l.slice(Math.min(content, indentOf(l)))); i++;
        }
        let first = body[0];
        let box = "";
        const check = first.match(/^\[( |x)\] (.*)$/);
        if (check) { box = check[1] === "x" ? "☑ " : "☐ "; first = check[2]; }
        const rest = body.slice(1);
        const restHtml = blocks(rest, ids);
        const tight = !rest.some((l) => !l.trim()) && !/^<(p|pre|table)/.test(restHtml);
        items.push(`<li${check ? ' class="task"' : ""}>${tight ? box + inline(first) + restHtml : `<p>${box}${inline(first)}</p>${restHtml}`}</li>`);
        while (i < lines.length && !lines[i].trim() && lines.slice(i).find((x) => x.trim())?.match(ITEM)?.[1].length === base) i++;
      }
      out.push(ordered ? `<ol${start !== 1 ? ` start="${start}"` : ""}>${items.join("")}</ol>` : `<ul>${items.join("")}</ul>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6} |```|>|\|)/.test(lines[i]) && !ITEM.test(lines[i])) para.push(lines[i++].trim());
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return out.join("\n");
}

// ---------- Book layout ----------

const font = (f) => `url("data:font/woff2;base64,${readFileSync(join(root, "decks/assets/fonts", f)).toString("base64")}") format("woff2")`;
const CSS = `
@font-face { font-family: "Hanken Grotesk"; src: ${font("hanken-grotesk-latin.woff2")}; font-weight: 100 900; unicode-range: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD; }
@font-face { font-family: "Hanken Grotesk"; src: ${font("hanken-grotesk-latin-ext.woff2")}; font-weight: 100 900; unicode-range: U+0100-02AF, U+0304, U+0308, U+0329, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF; }
@page { size: A4; margin: 24mm 22mm 24mm 22mm; }
@page :first { margin: 0; }
:root { --blue: #08539D; --blue-deep: #063F78; --tint: #EAF0F7; --ink: #1B1F24; --muted: #5A616B; --rule: #D6DDE6; --sans: "Hanken Grotesk", "Segoe UI", Arial, sans-serif; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 10.6pt/1.6 Georgia, Cambria, "Times New Roman", serif; color: var(--ink); hyphens: auto; text-align: justify; }
p { margin: 0 0 0.75em; orphans: 3; widows: 3; }
a { color: var(--blue); text-decoration: none; }
strong { font-weight: 700; }
em { font-style: italic; }
code { font-family: "Cascadia Mono", Consolas, Menlo, monospace; font-size: 0.84em; background: var(--tint); color: var(--blue-deep); padding: 0.05em 0.3em; border-radius: 3px; hyphens: none; overflow-wrap: break-word; }
pre { font: 8.6pt/1.5 "Cascadia Mono", Consolas, Menlo, monospace; background: #0E2742; color: #E6EEF7; padding: 10px 13px; border-radius: 5px; white-space: pre-wrap; text-align: left; break-inside: avoid; margin: 0.5em 0 1em; hyphens: none; }
pre code { background: none; color: inherit; padding: 0; font-size: inherit; }
h3, h4, .kicker, .label, th, .toc, .cover, .meta { font-family: var(--sans); }
h3 { font-size: 13.5pt; font-weight: 700; color: var(--blue); margin: 1.5em 0 0.45em; line-height: 1.25; text-align: left; break-after: avoid; }
h4 { font-size: 10pt; font-weight: 700; text-transform: uppercase; letter-spacing: .07em; color: var(--muted); margin: 1.3em 0 0.35em; break-after: avoid; }
ul, ol { margin: 0 0 0.85em; padding-left: 1.4em; }
li { margin-bottom: 0.3em; }
li > p { margin-bottom: 0.35em; }
ul { list-style: none; }
ul > li { position: relative; }
ul > li::before { content: ""; position: absolute; left: -1.05em; top: .5em; width: .42em; height: .58em; background: var(--blue); transform: skewX(-24deg); border-radius: 1px; }
ul > li.task::before { display: none; }
ol > li::marker { font-family: var(--sans); font-weight: 700; color: var(--blue); }
blockquote { margin: 0.8em 0 1.1em; padding: 8px 14px; border-left: 4px solid var(--blue); background: var(--tint); text-align: left; }
blockquote p:last-child { margin: 0; }
table { width: 100%; border-collapse: collapse; margin: 0.6em 0 1.2em; font: 9pt/1.42 var(--sans); text-align: left; hyphens: none; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th { background: var(--blue); color: #fff; font-weight: 600; padding: 6px 8px; vertical-align: bottom; }
td { padding: 6px 8px; border-bottom: 1px solid var(--rule); vertical-align: top; overflow-wrap: break-word; }
tr:nth-child(even) td { background: #F7F9FC; }
th code { background: rgba(255,255,255,.16); color: #fff; }
hr { border: 0; border-top: 1px solid var(--rule); margin: 1.5em 0; }

/* Cover */
.cover { position: relative; width: 210mm; height: 297mm; background: var(--blue); color: #fff; padding: 40mm 24mm 26mm; overflow: hidden; break-after: page; text-align: left; hyphens: none; }
.cover::before { content: ""; position: absolute; right: -40mm; top: -30mm; width: 120mm; height: 200mm; background: rgba(255,255,255,.07); transform: skewX(-24deg); border-radius: 14mm; }
.cover .kicker { font-size: 9.5pt; letter-spacing: .24em; text-transform: uppercase; color: #CFE0F2; }
.cover h1 { font-family: var(--sans); font-size: 46pt; line-height: 1.04; font-weight: 300; margin: 12mm 0 7mm; }
.cover h1 b { font-weight: 800; display: block; }
.cover .sub { font-size: 15pt; line-height: 1.4; color: #E4EEF8; max-width: 135mm; }
.cover .bars { position: absolute; right: 26mm; bottom: 52mm; height: 70mm; display: flex; align-items: flex-end; gap: 5mm; }
.cover .bars span { width: 9mm; background: rgba(255,255,255,.2); transform: skewX(-24deg); border-radius: 1.5mm; }
.cover .bars span:last-child { background: #fff; }
.cover .meta { position: absolute; left: 24mm; bottom: 24mm; font-size: 9.5pt; line-height: 1.7; color: #DCE8F5; }
.cover .meta strong { color: #fff; font-weight: 700; }

/* Table of contents */
.toc { break-after: page; text-align: left; }
.toc h2 { font: 300 26pt/1.1 var(--sans); color: var(--blue); margin: 0 0 10mm; }
.toc a { display: flex; align-items: baseline; gap: 5mm; padding: 3.2mm 0; border-bottom: 1px solid var(--rule); color: var(--ink); }
.toc .n { flex: none; width: 24mm; font-size: 8.5pt; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; color: var(--blue); }
.toc .t { font-size: 12pt; }
.toc .d { display: block; font-size: 9pt; color: var(--muted); margin-top: .6mm; }

/* Chapters */
.chapter { break-before: page; }
.chapter > header { margin: 6mm 0 9mm; padding-bottom: 6mm; border-bottom: 1px solid var(--rule); text-align: left; hyphens: none; }
.chapter .kicker { display: flex; align-items: center; gap: 3mm; font-size: 9pt; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; color: var(--blue); }
.chapter .kicker::before { content: ""; width: 5mm; height: 6.5mm; background: var(--blue); transform: skewX(-24deg); border-radius: 1px; }
.chapter h2 { font: 300 27pt/1.12 var(--sans); color: var(--ink); margin: 4mm 0 0; }
.chapter h2 b { font-weight: 800; color: var(--blue); }

/* Boxes */
.box { border-radius: 5px; padding: 10px 14px 4px; margin: 1.1em 0 1.2em; break-inside: avoid; text-align: left; }
.box .label { display: block; font-size: 7.8pt; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; margin-bottom: 4px; }
.box.summary { background: var(--tint); border-left: 4px solid var(--blue); }
.box.summary .label, .box.goal .label { color: var(--blue); }
.box.goal { background: #fff; border: 1.5px solid var(--blue); padding-bottom: 8px; }
.box.goal p { margin: 0; font-size: 11.5pt; }
`;

function chaptersOf(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const t = lines.findIndex((l) => l.startsWith("# "));
  const [kicker, rest] = lines[t].slice(2).split(/:\s+/);
  const sections = [];
  let cur = { heading: null, lines: [] };
  for (const l of lines.slice(t + 1)) {
    if (l.startsWith("## ")) { sections.push(cur); cur = { heading: l.slice(3).trim(), lines: [] }; } else cur.lines.push(l);
  }
  sections.push(cur);
  return { title: kicker, subtitle: rest ? rest[0].toUpperCase() + rest.slice(1) : "", sections };
}

function book(name, { label, intro }) {
  const { title, subtitle, sections } = chaptersOf(readFileSync(join(here, `${name}.md`), "utf8"));
  const ids = new Map();
  const front = [];
  const chapters = [];
  for (const s of sections) {
    if (s.heading === "Índice") continue;
    const num = s.heading?.match(/^(\d+)\.\s+(.*)$/);
    if (!s.heading || (!num && !chapters.length)) {
      if (s.heading && s.heading !== intro.skipHeading) front.push(`### ${s.heading}`);
      front.push(...s.lines, "");
      continue;
    }
    chapters.push({ id: slug(s.heading.replace(/`/g, "")), kicker: num ? `${label} ${num[1]}` : "Anexo", title: num ? num[2] : s.heading, lines: s.lines });
  }
  const all = [{ id: "introduccion", kicker: "Introducción", title: intro.title, lines: front }, ...chapters];
  const desc = (c) => (c.lines.join("\n").match(/^\*\*Qué vas a conseguir:\*\*\s*(.+)$/m)?.[1] ?? "").replace(/[`*]/g, "");
  const toc = `<section class="toc"><h2>Índice</h2>${all
    .map((c) => `<a href="#${c.id}"><span class="n">${esc(c.kicker)}</span><span class="t">${inline(c.title)}${desc(c) ? `<span class="d">${esc(desc(c))}</span>` : ""}</span></a>`)
    .join("")}</section>`;
  const body = all
    .map((c) => {
      let html = blocks(c.lines, ids)
        .replace(/<p><strong>Qué vas a conseguir:<\/strong>\s*([\s\S]*?)<\/p>/, (_, g) => `<div class="box goal"><span class="label">Qué vas a conseguir</span><p>${g[0].toUpperCase() + g.slice(1)}</p></div>`)
        .replace(/<h3 id="resumen[^"]*">Resumen<\/h3>\s*(<ul>[\s\S]*?<\/ul>)/, '<aside class="box summary"><span class="label">En resumen</span>$1</aside>');
      const words = c.title.split(" ");
      const h2 = words.length > 2 ? `${esc(words.slice(0, -2).join(" "))} <b>${esc(words.slice(-2).join(" "))}</b>` : `<b>${esc(c.title)}</b>`;
      return `<section class="chapter"><header><div class="kicker">${esc(c.kicker)}</div><h2 id="${c.id}">${h2}</h2></header>${html}</section>`;
    })
    .join("\n");
  const bars = [22, 36, 52, 66, 82, 100].map((h) => `<span style="height:${h}%"></span>`).join("");
  const words = title.split(" ");
  const cover = `<section class="cover"><div class="kicker">Taller SDD · Monlau</div><h1>${esc(words[0])}<b>${esc(words.slice(1).join(" "))}</b></h1><div class="sub">${inline(subtitle)}.</div><div class="bars" aria-hidden="true">${bars}</div><div class="meta"><strong>Spec-Driven Development con agentes de IA</strong><br>Facundo Santillo Alarcón · diciembre de 2026<br>github.com/facusantillo/taller-sdd-monlau</div></section>`;
  return { title: `${title} · Taller SDD`, html: `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)} · Taller SDD</title><style>${CSS}</style></head><body>${cover}${toc}${body}</body></html>` };
}

const BOOKS = {
  teoria: { label: "Capítulo", intro: { title: "Las tres ideas", skipHeading: "Las tres ideas que tienes que llevarte" } },
  "paso-a-paso": { label: "Paso", intro: { title: "Antes de empezar", skipHeading: "Antes de empezar" } },
};

const require = createRequire(join(root, "package.json"));
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ channel: "msedge" });
for (const name of GUIDES) {
  const { title, html } = book(name, BOOKS[name]);
  const tmp = join(here, `.${name}.tmp.html`);
  writeFileSync(tmp, html);
  const page = await browser.newPage();
  await page.goto(pathToFileURL(tmp).href, { waitUntil: "load" });
  await page.pdf({
    path: join(here, `${name}.pdf`),
    format: "A4",
    preferCSSPageSize: true,
    printBackground: true,
    outline: true,
    tagged: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      `<div style="width:100%;font-family:Segoe UI,Arial,sans-serif;font-size:7.5px;color:#7A828C;padding:0 22mm;display:flex;justify-content:space-between">` +
      `<span>${esc(title)}</span><span class="pageNumber"></span></div>`,
  });
  await page.close();
  if (!process.env.KEEP_HTML) rmSync(tmp);
  console.log(`PDF: ${join(here, `${name}.pdf`)}`);
}
await browser.close();

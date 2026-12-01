// Robert's World — generador del blog.
// Uso: node build.mjs   →  crea la carpeta dist/ lista para publicar.
// No necesita instalar nada: solo Node.js 18 o superior.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "./lib/marked.esm.js";
import { prepareAnime, renderAnime, makeAnimeHtml } from "./lib/anime.mjs";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, "dist");
const site = JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8"));
const baseUrl = site.url.replace(/\/$/, "");

// ---------- utilidades ----------
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const slugify = (s) =>
  String(s)
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Markdown: subtítulos con enlace directo (#ancla) e imágenes con carga diferida.
let headingIds = new Set();
marked.use({
  gfm: true,
  renderer: {
    heading({ tokens, depth, text }) {
      const inner = this.parser.parseInline(tokens);
      if (depth < 2 || depth > 3) return `<h${depth}>${inner}</h${depth}>\n`;
      let id = slugify(text) || "seccion", n = 2;
      while (headingIds.has(id)) id = `${slugify(text)}-${n++}`;
      headingIds.add(id);
      return `<h${depth} id="${id}">${inner}<a class="anchor" href="#${id}" aria-label="Enlace a esta sección">#</a></h${depth}>\n`;
    },
    image({ href, title, text }) {
      return `<img src="${esc(href)}" alt="${esc(text)}"${title ? ` title="${esc(title)}"` : ""} loading="lazy" decoding="async">`;
    },
  },
});
const md = (body) => {
  headingIds = new Set();
  return marked.parse(body)
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, "</table></div>");
};

const fmtDate = (d) =>
  new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d);

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function copyDir(src, dest, skip = () => false) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    if (skip(e.name)) continue;
    e.isDirectory() ? copyDir(s, d, skip) : fs.copyFileSync(s, d);
  }
}

// Cabecera YAML (la parte entre ---). Entiende lo que escribes a mano y lo que guarda el panel /admin:
//   clave: valor · "texto con: dos puntos" · tags: [uno, dos] · listas con guiones · textos | y > de varias líneas
function yamlScalar(v) {
  v = v.trim();
  if (v.startsWith('"') && v.endsWith('"') && v.length > 1) {
    try { return JSON.parse(v); } catch { return v.slice(1, -1); }
  }
  if (v.startsWith("'") && v.endsWith("'") && v.length > 1) return v.slice(1, -1).replace(/''/g, "'");
  v = v.replace(/\s+#.*$/, "");
  if (v === "true") return true;
  if (v === "false") return false;
  if (v === "" || v === "~" || v === "null") return "";
  return v;
}
function splitFlow(s) {
  const out = []; let cur = "", q = "";
  for (const c of s) {
    if (q) { cur += c; if (c === q) q = ""; }
    else if (c === '"' || c === "'") { q = c; cur += c; }
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out.map(yamlScalar).filter((x) => x !== "");
}
function parseYaml(text) {
  const lines = text.split(/\r?\n/), data = {};
  const indentOf = (l) => l.match(/^ */)[0].length;
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([A-Za-z_][\w-]*)\s*:(?:\s+(.*))?\s*$/);
    if (!kv) continue;
    const key = kv[1].toLowerCase(), rest = (kv[2] || "").trim();
    if (/^[|>][+-]?$/.test(rest)) {                       // texto de varias líneas
      const block = [];
      while (i + 1 < lines.length && (lines[i + 1].trim() === "" || indentOf(lines[i + 1]) > 0)) block.push(lines[++i]);
      const ind = Math.min(...block.filter((l) => l.trim()).map(indentOf), 99);
      const body = block.map((l) => l.slice(ind));
      data[key] = (rest[0] === "|" ? body.join("\n") : body.join("\n").replace(/([^\n])\n(?=[^\n])/g, "$1 ")).replace(/\s+$/, "");
    } else if (rest.startsWith("[") && rest.endsWith("]")) {
      data[key] = splitFlow(rest.slice(1, -1));
    } else if (rest === "" && i + 1 < lines.length && /^\s*- /.test(lines[i + 1])) {   // lista con guiones
      const list = [];
      while (i + 1 < lines.length && /^\s*- /.test(lines[i + 1])) list.push(yamlScalar(lines[++i].replace(/^\s*- /, "")));
      data[key] = list.filter((x) => x !== "");
    } else {
      data[key] = yamlScalar(rest);
    }
  }
  return data;
}

function parseFile(raw) {
  const m = raw.replace(/^﻿/, "").match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: raw };
  return { data: parseYaml(m[1]), body: m[2] };
}

// ---------- plantilla ----------
const icons = {
  github: '<path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2Z"/>',
  x: '<path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.5l11.2 14.5Z"/>',
  youtube: '<path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15V9l5.8 3-5.8 3Z"/>',
  instagram: '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4ZM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM12 2.8c2.5 0 2.8 0 3.8.1 2.5.1 3.7 1.3 3.8 3.8.1 1 .1 1.3.1 3.8v1c0 2.5 0 2.8-.1 3.8-.1 2.5-1.3 3.7-3.8 3.8-1 .1-1.3.1-3.8.1s-2.8 0-3.8-.1c-2.5-.1-3.7-1.3-3.8-3.8-.1-1-.1-1.3-.1-3.8v-1c0-2.5 0-2.8.1-3.8.1-2.5 1.3-3.7 3.8-3.8 1-.1 1.3-.1 3.8-.1ZM12 1C9.4 1 9 1 8 1.1 4.4 1.2 2.2 3.4 2.1 7 2 8 2 8.4 2 11v2c0 2.6 0 3 .1 4 .1 3.6 2.3 5.8 5.9 5.9 1 .1 1.4.1 4 .1s3 0 4-.1c3.6-.1 5.8-2.3 5.9-5.9.1-1 .1-1.4.1-4v-2c0-2.6 0-3-.1-4C21.8 3.4 19.6 1.2 16 1.1 15 1 14.6 1 12 1Z"/>',
  rss: '<path d="M4 4a16 16 0 0 1 16 16h-3A13 13 0 0 0 4 7V4Zm0 6a10 10 0 0 1 10 10h-3a7 7 0 0 0-7-7v-3Zm2 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">${icons[name]}</svg>`;

// Menú principal. Las secciones de etiqueta (como Anime) se configuran en site.config.json.
const SECTIONS = site.sections || [];
const NAV = [
  ...SECTIONS.map((s) => [`/${s.slug}/`, s.title]),
  ["/wallpapers/", "Wallpapers"],
  ["/descargas/", "Descargas"],
  ["/tags/", "Temas"],
  ["/about/", "Sobre mí"],
];

function layout({ title, description = site.description, body, urlPath = "/", type = "website", image, head = "" }) {
  const fullTitle = title ? `${title} · ${site.title}` : site.title;
  const canonical = baseUrl + urlPath;
  const socials = Object.entries(site.social || {})
    .filter(([, href]) => href)
    .map(([k, href]) => `<a href="${esc(href)}" aria-label="${k}" rel="me noopener" target="_blank">${svg(k)}</a>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="${site.language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title || site.title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:site_name" content="${esc(site.title)}">
${image ? `<meta property="og:image" content="${esc(image.startsWith("http") ? image : baseUrl + image)}">` : ""}
<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
<meta name="theme-color" content="#ffffff">
${head}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="/rss.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<script>try{const t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
</head>
<body>
<a class="skip" href="#main">Saltar al contenido</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/" aria-label="${esc(site.title)}: inicio">${esc(site.title).replace(/(\S+)$/, "<em>$1</em>")}</a>
    <nav class="nav" aria-label="Secciones">
      ${NAV.map(([href, label]) => `<a href="${href}"${urlPath.startsWith(href) ? ' aria-current="page"' : ""}>${label}</a>`).join("\n      ")}
    </nav>
    <button class="theme-toggle" type="button" aria-label="Cambiar tema claro/oscuro">
        <svg class="i-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <svg class="i-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>
    </button>
  </div>
</header>
<main id="main" class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <div><a class="brand small" href="/">${esc(site.title).replace(/(\S+)$/, "<em>$1</em>")}</a><p>${esc(site.description)}</p></div>
    <nav class="foot-nav" aria-label="Pie de página">${NAV.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}</nav>
    <p class="copy">© ${new Date().getFullYear()} ${esc(site.title)} · Hecho con café y curiosidad.</p>
    <div class="socials">${socials}<a href="/rss.xml" aria-label="RSS">${svg("rss")}</a></div>
  </div>
</footer>
<script src="/theme.js" defer></script>
</body>
</html>`;
}

const tagLinks = (tags) =>
  tags.map((t) => `<a class="tag" href="/tags/${slugify(t)}/">#${esc(t)}</a>`).join("");

// Portadas sin imagen: bloque de color de revista con el tema en grande.
const covers = [["#e8eef5", "#2c4a6b"], ["#eef0f2", "#3b424b"], ["#2f3a47", "#e8eef5"], ["#e7f0ef", "#2d5250"]];
const pick = (s) => covers[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % covers.length];
const FX_DEFAULTS = { focus: "centro", zoom: "100", effect: "ninguno" };
const cvAttrs = (p) => Object.entries(p.coverFx || {})
  .filter(([k, v]) => v && String(v) !== FX_DEFAULTS[k])
  .map(([k, v]) => ` data-${k}="${esc(v)}"`).join("");
const coverImg = (p, eager = false, alt = "") =>
  `<img class="cv" src="${esc(p.cover)}" alt="${esc(alt)}"${cvAttrs(p)}${eager ? "" : ' loading="lazy"'}>`;
const coverInner = (p, eager = false) => {
  if (p.cover) return coverImg(p, eager);
  const [c1, c2] = pick(p.slug);
  const label = p.tags[0] || "Blog";
  const longest = Math.max(...label.split(/\s+/).map((w) => w.length));
  const fs = Math.min(11, 130 / longest).toFixed(1);   // la palabra más larga siempre cabe en una línea
  return `<span class="ph" style="--c1:${c1};--c2:${c2};--fs:${fs}cqi"><b>${esc(label.charAt(0).toUpperCase() + label.slice(1))}</b></span>`;
};
const coverHtml = (p) => `<a class="card-cover" href="${p.url}" tabindex="-1" aria-hidden="true">${coverInner(p)}</a>`;
const kicker = (p) => p.tags[0] ? `<a class="kicker" href="/tags/${slugify(p.tags[0])}/">${esc(p.tags[0])}</a>` : `<span class="kicker">Blog</span>`;
const timeTag = (p) => `<time datetime="${p.date.toISOString().slice(0, 10)}">${fmtDate(p.date)}</time>`;

const postCard = (p) => `
<article class="card">
  ${coverHtml(p)}
  <div class="card-body">
    ${kicker(p)}
    <h2><a href="${p.url}">${esc(p.title)}</a></h2>
    <p>${esc(p.description)}</p>
    <div class="meta">${timeTag(p)}<span>${p.minutes} min</span></div>
  </div>
</article>`;

// Fila compacta para el archivo de la portada y los resultados de búsqueda.
const postRow = (p) => `
<article class="row-item">
  <a class="row-thumb" href="${p.url}" tabindex="-1" aria-hidden="true">${coverInner(p)}</a>
  <div>${kicker(p)}<h3><a href="${p.url}">${esc(p.title)}</a></h3><p>${esc(p.description)}</p></div>
  <div class="meta">${timeTag(p)}<span>${p.minutes} min</span></div>
</article>`;

// ---------- leer contenido ----------
const postsDir = path.join(ROOT, "content", "posts");
const posts = fs.readdirSync(postsDir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    const { data, body } = parseFile(fs.readFileSync(path.join(postsDir, f), "utf8"));
    if (data.draft === true) return null;
    const slug = data.slug || f.replace(/\.md$/, "").replace(/^\d{4}-\d{2}-\d{2}-/, "");
    const dateStr = data.date || (f.match(/^(\d{4}-\d{2}-\d{2})/) || [])[1];
    const date = dateStr ? new Date(dateStr + (dateStr.length === 10 ? "T00:00:00Z" : "")) : new Date();
    if (isNaN(date)) throw new Error(`Fecha inválida en ${f}: "${dateStr}"`);
    const tags = Array.isArray(data.tags) ? data.tags : data.tags ? [data.tags] : [];
    const text = body.replace(/```[\s\S]*?```/g, "").replace(/<[^>]+>/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, " ").replace(/[#>*_`\[\]()!-]/g, " ");
    const words = text.split(/\s+/).filter(Boolean).length;
    const plain = text.replace(/\s+/g, " ").trim();
    // Portada: la elegida en el panel o, si no hay, la primera imagen del artículo.
    const firstImg = (body.match(/<img src="([^"]+)"/) || body.match(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/) || [])[1] || "";
    return {
      file: f,
      slug: slugify(slug),
      title: data.title || slug,
      description: data.description || plain.slice(0, 160) + (plain.length > 160 ? "…" : ""),
      date, tags,
      cover: data.cover || firstImg,
      coverOwn: Boolean(data.cover),
      coverAlt: data.cover_alt || "",
      coverFull: data.cover_completa === true,
      coverSize: ["texto", "mediana", "pequena"].includes(data.cover_size) ? data.cover_size : "",
      coverFx: { focus: data.cover_focus, zoom: data.cover_zoom, effect: data.cover_effect },
      anime: data.anime || "",
      html: md(body),
      minutes: Math.max(1, Math.round(words / 220)),
      url: `/posts/${slugify(slug)}/`,
    };
  })
  .filter(Boolean)
  .sort((a, b) => b.date - a.date);

// ---------- wallpapers y descargas ----------
const fmtSize = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const titleFromFile = (f) => f.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\b\p{L}/gu, (c) => c.toUpperCase());

// Lee ancho y alto de PNG, JPEG y WebP sin librerías.
function imageSize(buf) {
  if (buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2;
    while (o < buf.length) {
      if (buf[o] !== 0xff) { o++; continue; }
      const m = buf[o + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: buf.readUInt16BE(o + 5), w: buf.readUInt16BE(o + 7) };
      o += 2 + buf.readUInt16BE(o + 2);
    }
  }
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
    const kind = buf.toString("ascii", 12, 16);
    if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  }
  return null;
}

// Control de calidad: avisa si una portada o imagen de artículo es chica o de forma rara
// (se vería borrosa, pixelada o estirada). Regla: portadas ≥ 1600 px y cerca de 16:9; imágenes ≥ 800 px.
const imgWarnings = [];
const localImg = (src) => {
  const m = /^\/images\/(.+)$/.exec(src || "");
  if (!m) return null;
  const f = path.join(ROOT, "content", "images", decodeURIComponent(m[1]));
  return fs.existsSync(f) ? imageSize(fs.readFileSync(f)) : null;
};
for (const p of posts) {
  const c = p.coverOwn ? localImg(p.cover) : null;
  if (c) {
    const r = c.w / c.h;
    if (c.w < 1600) imgWarnings.push(`${p.file}: portada de ${c.w}×${c.h} px (mínimo 1600 de ancho)`);
    if (!p.coverFull && (r < 1.3 || r > 2.2)) imgWarnings.push(`${p.file}: portada con proporción ${r.toFixed(2)} (lo ideal es 16:9 = 1.78; se recortará mucho)`);
  }
  for (const [, src] of p.html.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    const s = localImg(src);
    if (s && s.w < 800) imgWarnings.push(`${p.file}: imagen ${src} de ${s.w}×${s.h} px (mínimo 800 de ancho)`);
  }
}

// content/wallpapers/[categoría/]imagen.jpg  → galería en /wallpapers/
const wallDir = path.join(ROOT, "content", "wallpapers");
const wallpapers = [];
// Fichas .md (las crea el panel /admin): title, category, image: /wallpapers/archivo.jpg
const wallInfo = new Map();
if (fs.existsSync(wallDir)) for (const f of fs.readdirSync(wallDir).filter((f) => f.endsWith(".md"))) {
  const { data } = parseFile(fs.readFileSync(path.join(wallDir, f), "utf8"));
  if (!data.image) continue;
  const file = path.join(wallDir, decodeURIComponent(data.image.replace(/^\/?wallpapers\//, "")));
  wallInfo.set(path.resolve(file), { ...data, mtime: fs.statSync(path.join(wallDir, f)).mtimeMs });
}
(function scan(dir, cat) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) { scan(full, e.name); continue; }
    if (!/\.(jpe?g|png|webp)$/i.test(e.name)) continue;
    const info = wallInfo.get(path.resolve(full)) || (wallInfo.size ? null : {});
    // Con fichas del panel, solo se muestran las imágenes que tienen ficha (así, borrar en el panel la quita).
    if (!info) continue;
    if (info?.draft === true) continue;
    const buf = fs.readFileSync(full);
    const rel = path.relative(wallDir, full).split(path.sep).map(encodeURIComponent).join("/");
    wallpapers.push({
      title: info.title || titleFromFile(e.name),
      cat: info.category || (cat ? titleFromFile(cat) : "General"),
      url: `/wallpapers/${rel}`,
      size: fmtSize(buf.length), dim: imageSize(buf), ext: path.extname(e.name).slice(1).toUpperCase(),
      mtime: info.mtime || fs.statSync(full).mtimeMs,
    });
  }
})(wallDir, "");
wallpapers.sort((a, b) => b.mtime - a.mtime);

// content/descargas/*.md (cabecera con title, description, file, version...) → /descargas/
const dlDir = path.join(ROOT, "content", "descargas");
const downloads = !fs.existsSync(dlDir) ? [] : fs.readdirSync(dlDir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    const { data, body } = parseFile(fs.readFileSync(path.join(dlDir, f), "utf8"));
    if (data.draft === true || !data.file) return null;
    const local = !/^https?:\/\//.test(data.file);
    const localPath = local ? path.join(ROOT, "content", data.file.replace(/^\//, "")) : null;
    if (local && !fs.existsSync(localPath)) throw new Error(`En ${f}: no encuentro el archivo "${data.file}" (ponlo en content/files/)`);
    return {
      title: data.title || titleFromFile(f), description: data.description || "",
      file: data.file, local, version: data.version || "", category: data.category || "",
      size: local ? fmtSize(fs.statSync(localPath).size) : (data.size || ""),
      ext: (path.extname(data.file).slice(1) || "link").toUpperCase(),
      date: new Date(data.date || fs.statSync(path.join(dlDir, f)).mtime),
      html: body.trim() ? md(body) : "",
    };
  })
  .filter(Boolean)
  .sort((a, b) => b.date - a.date);

// ---------- anime (datos de AniList) ----------
const ANIME_SECTION = SECTIONS.find((s) => s.slug === "anime");
const anime = ANIME_SECTION
  ? await prepareAnime({ ROOT, site, slugify, parseFile, posts })
  : { ok: false, media: [], byId: new Map(), postIds: new Map() };
const animeHtml = makeAnimeHtml({ esc });
const animeOfPost = (p) => [...anime.postIds.entries()].filter(([, ps]) => ps.includes(p)).map(([id]) => anime.byId.get(id)).filter(Boolean);

// ---------- generar ----------
fs.rmSync(OUT, { recursive: true, force: true });
copyDir(path.join(ROOT, "public"), OUT);
copyDir(path.join(ROOT, "content", "images"), path.join(OUT, "images"));
copyDir(wallDir, path.join(OUT, "wallpapers"), (n) => n.endsWith(".md"));
copyDir(path.join(ROOT, "content", "files"), path.join(OUT, "files"));

// Accesos directos a las secciones (portada)
const postsWithTag = (tag) => posts.filter((p) => p.tags.some((t) => slugify(t) === slugify(tag)));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const tileIcons = {
  anime: '<path d="M12 2 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-4Z"/><path d="m9 12 2 2 4-4"/>',
  wallpapers: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  descargas: '<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
};
const tileSvg = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tileIcons[k] || tileIcons.anime}</svg>`;
const sectionStrip = `<nav class="sections" aria-label="Secciones">
${SECTIONS.map((s) => `<a href="/${s.slug}/"><strong>${esc(s.title)}</strong><small>${s === ANIME_SECTION && anime.ok ? `${plural(anime.media.length, "serie", "series")} · ` : ""}${plural(postsWithTag(s.tag).length, "artículo", "artículos")}</small></a>`).join("")}
<a href="/wallpapers/"><strong>Wallpapers</strong><small>${plural(wallpapers.length, "fondo", "fondos")}</small></a>
<a href="/descargas/"><strong>Descargas</strong><small>${plural(downloads.length, "archivo", "archivos")}</small></a>
</nav>`;
const searchBox = `<label class="search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="search" type="search" placeholder="Buscar (tecla /)" aria-label="Buscar artículos" autocomplete="off"></label>`;
const pageHead = (kick, title, dek = "") => `<header class="page-head">${kick ? `<p class="kicker">${kick}</p>` : ""}<h1>${esc(title)}</h1>${dek ? `<p class="dek">${esc(dek)}</p>` : ""}</header>`;

// Diseño de la portada (editable en el panel → «Diseño de la portada»)
const HOME = { latest: true, latestTitle: "Lo último", latestCount: 4, about: true, aboutText: "", sections: true, archiveTitle: "Todos los artículos", search: true, ...(site.home || {}) };
const homeWeek = () => { const w = anime.media.find((m) => m.mine.semana); return w ? `<link rel="stylesheet" href="/anime.css"><div class="a-home-week">${animeHtml.weekBox(w, "Anime de la semana")}</div>` : ""; };

// Inicio con paginación
const per = site.postsPerPage || 10;
const pages = Math.max(1, Math.ceil(posts.length / per));
for (let i = 0; i < pages; i++) {
  const slice = posts.slice(i * per, (i + 1) * per);
  const urlPath = i === 0 ? "/" : `/page/${i + 1}/`;
  const prev = i === 0 ? "" : i === 1 ? "/" : `/page/${i}/`;
  const next = i + 1 < pages ? `/page/${i + 2}/` : "";
  const [top, ...rest] = posts;
  const aside = i === 0 && top ? [
    HOME.latest ? `<h2 class="rule-title">${esc(HOME.latestTitle || "Lo último")}</h2>
    ${rest.slice(0, Math.max(1, +HOME.latestCount || 4)).map((p) => `<a class="mini" href="${p.url}"><span class="mini-thumb">${coverInner(p)}</span><span><small>${esc(p.tags[0] || "Blog")}</small><strong>${esc(p.title)}</strong></span></a>`).join("") || `<p class="empty">Pronto habrá más artículos.</p>`}` : "",
    homeWeek(),
    HOME.about ? `<p class="about-box"><b>${esc(site.title)}</b> ${esc(HOME.aboutText || site.description)} <a href="/about/">Sobre mí →</a></p>` : "",
  ].filter(Boolean).join("\n    ") : "";
  const front = i === 0 && top ? `
<section class="front${aside ? "" : " solo"}">
  <article class="lead-story">
    <a class="lead-cover" href="${top.url}" tabindex="-1" aria-hidden="true">${coverInner(top, true)}</a>
    ${kicker(top)}
    <h1><a href="${top.url}">${esc(top.title)}</a></h1>
    <p class="dek">${esc(top.description)}</p>
    <div class="meta"><span>Por <b>${esc(site.author)}</b></span>${timeTag(top)}<span>${top.minutes} min de lectura</span></div>
  </article>
  ${aside ? `<aside class="latest">
    ${aside}
  </aside>` : ""}
</section>
${HOME.sections ? sectionStrip : ""}` : "";
  const body = `${front}
<section class="archive">
  <div class="archive-head"><${i === 0 ? "h2" : "h1"} class="rule-title">${i === 0 ? esc(HOME.archiveTitle || "Todos los artículos") : `Artículos · página ${i + 1}`}</${i === 0 ? "h2" : "h1"}>${HOME.search ? searchBox : ""}</div>
  <div class="rows" id="post-list">${slice.map(postRow).join("") || `<p class="empty">Aún no hay artículos. ¡Pronto!</p>`}</div>
  <p class="empty" id="no-results" hidden>No encontré artículos con esa búsqueda.</p>
</section>
${pages > 1 ? `<nav class="pager">${prev ? `<a href="${prev}">← Más recientes</a>` : "<span></span>"}${next ? `<a href="${next}">Anteriores →</a>` : ""}</nav>` : ""}`;
  write(urlPath + "index.html", layout({ body, urlPath }));
}

// Artículos
// Relacionados: los que comparten más etiquetas (y luego los más recientes).
const related = (p) => posts
  .filter((o) => o !== p)
  .map((o) => ({ o, score: o.tags.filter((t) => p.tags.map(slugify).includes(slugify(t))).length }))
  .filter((x) => x.score > 0)
  .sort((a, b) => b.score - a.score || b.o.date - a.o.date)
  .slice(0, 3)
  .map((x) => x.o);

posts.forEach((p, i) => {
  const newer = posts[i - 1], older = posts[i + 1];
  const rel = related(p);
  const iso = p.date.toISOString();
  const jsonLd = {
    "@context": "https://schema.org", "@type": "BlogPosting",
    headline: p.title, description: p.description,
    datePublished: iso, dateModified: iso,
    author: { "@type": "Person", name: site.author },
    mainEntityOfPage: baseUrl + p.url, keywords: p.tags.join(", "),
    ...(p.cover ? { image: p.cover.startsWith("http") ? p.cover : baseUrl + p.cover } : {}),
  };
  const head = `<meta property="article:published_time" content="${iso}">
${p.tags.map((t) => `<meta property="article:tag" content="${esc(t)}">`).join("\n")}
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`;
  const body = `
<article class="post">
  <header class="post-header">
    ${kicker(p)}
    <h1>${esc(p.title)}</h1>
    <p class="dek">${esc(p.description)}</p>
    <div class="byline"><span>Por <b>${esc(site.author)}</b></span>${timeTag(p)}<span>${p.minutes} min de lectura</span></div>
  </header>
  ${p.coverOwn ? `<figure class="post-cover${p.coverFull ? " full" : ""}"${p.coverSize ? ` data-size="${p.coverSize}"` : ""}>${coverImg(p, true, p.coverAlt || p.title)}</figure>` : ""}
  <div class="prose">${p.html}</div>
  <footer class="post-footer">
    ${animeHtml.postBox(animeOfPost(p))}
    ${p.tags.length ? `<div class="tags"><span>Temas:</span>${tagLinks(p.tags)}</div>` : ""}
    <p class="share">Compártelo: <a href="https://x.com/intent/post?url=${encodeURIComponent(baseUrl + p.url)}&text=${encodeURIComponent(p.title)}" target="_blank" rel="noopener">X</a> · <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(baseUrl + p.url)}" target="_blank" rel="noopener">Facebook</a> · <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(p.title + " " + baseUrl + p.url)}" target="_blank" rel="noopener">WhatsApp</a></p>
    <nav class="post-nav">
      ${older ? `<a href="${older.url}"><small>← Anterior</small><span>${esc(older.title)}</span></a>` : "<span></span>"}
      ${newer ? `<a class="right" href="${newer.url}"><small>Siguiente →</small><span>${esc(newer.title)}</span></a>` : "<span></span>"}
    </nav>
  </footer>
</article>
${(() => {
  const more = rel.length ? rel : posts.filter((o) => o !== p).slice(0, 3);
  return more.length ? `<section class="related"><h2 class="rule-title">${rel.length ? "También te puede interesar" : "Sigue leyendo"}</h2><div class="cards">${more.map(postCard).join("")}</div></section>` : "";
})()}`;
  write(p.url + "index.html", layout({ title: p.title, description: p.description, body, urlPath: p.url, type: "article", image: p.cover, head }));
});

// Temas (etiquetas)
const tagMap = new Map();
for (const p of posts) for (const t of p.tags) {
  const k = slugify(t);
  if (!tagMap.has(k)) tagMap.set(k, { name: t, posts: [] });
  tagMap.get(k).posts.push(p);
}
const tagsSorted = [...tagMap.entries()].sort((a, b) => b[1].posts.length - a[1].posts.length || a[1].name.localeCompare(b[1].name));
write("tags/index.html", layout({
  title: "Temas", urlPath: "/tags/",
  body: `${pageHead("Índice", "Temas", "Todos los temas del blog y cuántos artículos tiene cada uno.")}
<div class="tag-cloud">${tagsSorted.map(([k, t]) => `<a class="tag big" href="/tags/${k}/">#${esc(t.name)} <span>${t.posts.length}</span></a>`).join("") || "<p class='empty'>Aún no hay temas.</p>"}</div>`,
}));
for (const [k, t] of tagsSorted) {
  write(`tags/${k}/index.html`, layout({
    title: `#${t.name}`, urlPath: `/tags/${k}/`,
    body: `${pageHead(`<a href="/tags/">Temas</a>`, t.name, plural(t.posts.length, "artículo", "artículos"))}
<section class="cards">${t.posts.map(postCard).join("")}</section>`,
  }));
}

// Secciones por etiqueta (Anime, etc.)
let animeOut = { urls: [], count: 0 };
for (const s of SECTIONS) {
  const list = postsWithTag(s.tag);
  if (s === ANIME_SECTION) {
    animeOut = renderAnime(anime, { site, esc, slugify, write, layout, pageHead, postCard, md, section: s, sectionPosts: list, baseUrl });
    continue;
  }
  write(`${s.slug}/index.html`, layout({
    title: s.title, description: s.description, urlPath: `/${s.slug}/`,
    body: `${pageHead("Sección", s.title, s.description || "")}
<section class="cards">${list.map(postCard).join("") || `<div class="empty-box"><strong>¡Muy pronto!</strong><p>Todavía no hay artículos aquí. Para que aparezcan, agrega la etiqueta <code>${esc(s.tag)}</code> a un artículo.</p></div>`}</section>`,
  }));
}

// Wallpapers
const wallCats = [...new Set(wallpapers.map((w) => w.cat))];
write("wallpapers/index.html", layout({
  title: "Wallpapers", urlPath: "/wallpapers/",
  description: "Fondos de pantalla para descargar gratis.",
  body: `${pageHead("Galería", "Wallpapers", "Fondos de pantalla para tu compu y tu celular. Haz clic para verlos en grande o descárgalos directo.")}
${wallCats.length > 1 ? `<div class="filters" role="toolbar" aria-label="Filtrar por categoría"><button type="button" class="chip" aria-pressed="true" data-filter="*">Todos</button>${wallCats.map((c) => `<button type="button" class="chip" aria-pressed="false" data-filter="${esc(c)}">${esc(c)}</button>`).join("")}</div>` : ""}
<section class="wall-grid">${wallpapers.map((w) => `
<figure class="wall" data-cat="${esc(w.cat)}">
  <a class="wall-img" href="${w.url}" target="_blank" rel="noopener"><img src="${w.url}" alt="${esc(w.title)}" loading="lazy" decoding="async"${w.dim ? ` width="${w.dim.w}" height="${w.dim.h}"` : ""}></a>
  <figcaption>
    <div><strong>${esc(w.title)}</strong><small>${w.dim ? `${w.dim.w}×${w.dim.h} · ` : ""}${w.ext} · ${w.size}</small></div>
    <a class="dl-btn" href="${w.url}" download aria-label="Descargar ${esc(w.title)}">${tileSvg("descargas")}</a>
  </figcaption>
</figure>`).join("") || `<div class="empty-box"><strong>¡Muy pronto!</strong><p>Pon imágenes en <code>content/wallpapers/</code> y aparecerán aquí.</p></div>`}</section>`,
}));

// Descargas
write("descargas/index.html", layout({
  title: "Descargas", urlPath: "/descargas/",
  description: "Archivos, plantillas y recursos gratis para descargar.",
  body: `${pageHead("Recursos", "Descargas", "Plantillas, guías y recursos gratis que preparo para la comunidad.")}
<section class="dl-list">${downloads.map((d) => `
<article class="dl">
  <div class="dl-ext">${esc(d.ext.slice(0, 4))}</div>
  <div class="dl-body">
    <h2>${esc(d.title)}</h2>
    ${d.description ? `<p>${esc(d.description)}</p>` : ""}
    <div class="meta">${[d.category, d.version && `v${d.version}`, d.size, fmtDate(d.date)].filter(Boolean).map(esc).join("<span>·</span>")}</div>
    ${d.html ? `<details><summary>Más información</summary><div class="prose">${d.html}</div></details>` : ""}
  </div>
  <a class="button dl-go" href="${esc(d.file)}"${d.local ? " download" : ' target="_blank" rel="noopener"'}>${tileSvg("descargas")}<span>Descargar</span></a>
</article>`).join("") || `<div class="empty-box"><strong>¡Muy pronto!</strong><p>Todavía no hay descargas.</p></div>`}</section>`,
}));

// Sobre mí
const aboutFile = path.join(ROOT, "content", "about.md");
if (fs.existsSync(aboutFile)) {
  const { data, body } = parseFile(fs.readFileSync(aboutFile, "utf8"));
  write("about/index.html", layout({
    title: data.title || "Sobre mí", urlPath: "/about/",
    body: `<article class="post"><header class="post-header"><h1>${esc(data.title || "Sobre mí")}</h1></header><div class="prose">${md(body)}</div></article>`,
  }));
}

// 404
write("404.html", layout({
  title: "Página no encontrada", urlPath: "/404.html",
  body: `${pageHead("Error 404", "Esta página se perdió en el multiverso.", "Puede que la dirección esté mal escrita o que el artículo se haya movido.")}<p><a class="button" href="/">Volver al inicio</a></p>`,
}));

// Índice de búsqueda
write("search.json", JSON.stringify(posts.map((p) => ({ t: p.title, d: p.description, g: p.tags, h: postRow(p) }))));

// RSS
const rssItems = posts.slice(0, 20).map((p) => `<item>
<title>${esc(p.title)}</title>
<link>${baseUrl}${p.url}</link>
<guid>${baseUrl}${p.url}</guid>
<pubDate>${p.date.toUTCString()}</pubDate>
<description>${esc(p.description)}</description>
${p.tags.map((t) => `<category>${esc(t)}</category>`).join("")}
</item>`).join("\n");
write("rss.xml", `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${esc(site.title)}</title>
<link>${baseUrl}/</link>
<atom:link href="${baseUrl}/rss.xml" rel="self" type="application/rss+xml"/>
${posts[0] ? `<lastBuildDate>${posts[0].date.toUTCString()}</lastBuildDate>` : ""}
<description>${esc(site.description)}</description>
<language>${site.language}</language>
${rssItems}
</channel></rss>`);

// Sitemap y robots
const day = (d) => d.toISOString().slice(0, 10);
const latest = posts[0] ? day(posts[0].date) : "";
const urls = [
  ["/", latest], ["/about/", ""], ["/tags/", latest], ["/wallpapers/", ""], ["/descargas/", ""],
  ...SECTIONS.map((s) => [`/${s.slug}/`, ""]),
  ...animeOut.urls.filter((u) => u !== `/${ANIME_SECTION?.slug}/`).map((u) => [u, ""]),
  ...posts.map((p) => [p.url, day(p.date)]),
  ...tagsSorted.map(([k, t]) => [`/tags/${k}/`, day(t.posts[0].date)]),
];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, m]) => `<url><loc>${baseUrl}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ""}</url>`).join("\n")}
</urlset>`);
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${baseUrl}/sitemap.xml\n`);

console.log(`✔ ${site.title}: ${posts.length} artículos, ${tagMap.size} temas, ${wallpapers.length} wallpapers, ${downloads.length} descargas${anime.ok ? `, ${animeOut.count} fichas de anime (${anime.source})` : ""} → dist/`);
if (imgWarnings.length) console.warn(`⚠ Imágenes de baja calidad (se verán borrosas o estiradas):
${imgWarnings.map((w) => "  - " + w).join("\n")}`);

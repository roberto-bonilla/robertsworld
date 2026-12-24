// Robert's World — generador del blog.
// Uso: node build.mjs   →  crea la carpeta dist/ lista para publicar.
// No necesita instalar nada: solo Node.js 18 o superior.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { marked } from "./lib/marked.esm.js";
import { loadSeries, catalogSection, catalogStrip, recentRow, renderSeries } from "./lib/catalogo.mjs";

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

// Versión de cada CSS/JS (según su contenido): las páginas piden /estilos.css?v=abc123, así el navegador
// nunca mezcla una página nueva con un archivo viejo guardado en caché.
const VERSION_ASSET = {};
for (const f of fs.readdirSync(path.join(ROOT, "public"))) {
  if (/\.(css|js)$/.test(f)) VERSION_ASSET[f] = createHash("sha1").update(fs.readFileSync(path.join(ROOT, "public", f))).digest("hex").slice(0, 8);
}
const conVersion = (html) => html.replace(/(href|src)="\/([\w.-]+\.(?:css|js))"/g, (m, attr, f) => VERSION_ASSET[f] ? `${attr}="/${f}?v=${VERSION_ASSET[f]}"` : m);

// Imágenes livianas: scripts/miniaturas.py deja versiones de 480 y 960 px en content/images/_480 y _960.
// Cada <img src="/images/..."> recibe srcset para que el navegador baje solo el tamaño que necesita,
// y las que no son la portada principal se cargan al acercarse (loading="lazy").
const ANCHOS_IMG = [160, 480, 960], anchoCache = new Map();
const anchoImg = (rel) => {
  if (!anchoCache.has(rel)) { let w = 0; try { w = imageSize(fs.readFileSync(path.join(ROOT, "content", "images", rel)))?.w || 0; } catch {} anchoCache.set(rel, w); }
  return anchoCache.get(rel);
};
const SIZES_TARJETA = "(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 640px";
const conImagenesLivianas = (html) => html.replace(/<img\b[^>]*>/g, (tag) => {
  const m = tag.match(/\ssrc="\/images\/([^"?#]+\.(?:webp|jpe?g|png))"/i);
  let t = tag;
  if (m && !/\ssrcset=/.test(t)) {
    const rel = decodeURIComponent(m[1]);
    const vs = ANCHOS_IMG.filter((w) => fs.existsSync(path.join(ROOT, "content", "images", `_${w}`, rel.replace(/\.[^.]+$/, ".webp"))));
    const W = vs.length ? anchoImg(rel) : 0;
    if (vs.length && W) {
      const sizes = /\ssizes=/.test(t) ? "" : ` sizes="${/^series\//.test(rel) && !/banner/.test(rel) ? "(max-width: 700px) 45vw, 300px" : /^temporada\//.test(rel) ? "(max-width: 700px) 45vw, 240px" : /class="cv"/.test(t) ? SIZES_TARJETA : "(max-width: 800px) 100vw, 760px"}"`;
      const srcset = vs.map((w) => `/images/_${w}/${encodeURI(rel.replace(/\.[^.]+$/, ".webp"))} ${w}w`).concat(`/images/${m[1]} ${W}w`).join(", ");
      t = t.replace(/<img\b/, `<img srcset="${srcset}"${sizes}`);
    }
  }
  if (m && !/\sloading=/.test(t) && !/\sfetchpriority=/.test(t)) t = t.replace(/<img\b/, '<img loading="lazy"');
  if (m && !/\sdecoding=/.test(t)) t = t.replace(/<img\b/, '<img decoding="async"');
  return t;
});

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, /\.html$/.test(rel) ? conImagenesLivianas(conVersion(content)) : content);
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
  facebook: '<path d="M14 22v-8h2.7l.4-3.2H14V8.8c0-.9.3-1.6 1.6-1.6h1.6V4.4c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.5-4 4.1v2.4H8.1V14h2.7v8H14Z"/>',
  github: '<path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.5-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.6-1.4-2.2-.3-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.8 1a9.6 9.6 0 0 1 5 0c1.9-1.3 2.8-1 2.8-1 .5 1.4.2 2.4.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9V21c0 .3.2.6.7.5A10 10 0 0 0 12 2Z"/>',
  x: '<path d="M17.8 3h3.1l-6.8 7.7L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.2-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.5l11.2 14.5Z"/>',
  youtube: '<path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15V9l5.8 3-5.8 3Z"/>',
  instagram: '<path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 8.2a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4ZM17.3 5.5a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM12 2.8c2.5 0 2.8 0 3.8.1 2.5.1 3.7 1.3 3.8 3.8.1 1 .1 1.3.1 3.8v1c0 2.5 0 2.8-.1 3.8-.1 2.5-1.3 3.7-3.8 3.8-1 .1-1.3.1-3.8.1s-2.8 0-3.8-.1c-2.5-.1-3.7-1.3-3.8-3.8-.1-1-.1-1.3-.1-3.8v-1c0-2.5 0-2.8.1-3.8.1-2.5 1.3-3.7 3.8-3.8 1-.1 1.3-.1 3.8-.1ZM12 1C9.4 1 9 1 8 1.1 4.4 1.2 2.2 3.4 2.1 7 2 8 2 8.4 2 11v2c0 2.6 0 3 .1 4 .1 3.6 2.3 5.8 5.9 5.9 1 .1 1.4.1 4 .1s3 0 4-.1c3.6-.1 5.8-2.3 5.9-5.9.1-1 .1-1.4.1-4v-2c0-2.6 0-3-.1-4C21.8 3.4 19.6 1.2 16 1.1 15 1 14.6 1 12 1Z"/>',
  rss: '<path d="M4 4a16 16 0 0 1 16 16h-3A13 13 0 0 0 4 7V4Zm0 6a10 10 0 0 1 10 10h-3a7 7 0 0 0-7-7v-3Zm2 6a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/>',
};
// Iconos de la barra inferior del celular
const NAV_ICONS = {
  inicio: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
  articulos: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h7"/>',
  wallpapers: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  tienda: '<path d="M5 8h14l-1 13H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  whatsapp: '<path d="M3.5 20.5 5 16a8.5 8.5 0 1 1 3.2 3.1z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .9a5 5 0 0 1-2.3-2.3l.9-1-1-2z"/>',
  enlace: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  compartir: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
};
const navSvg = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICONS[k]}</svg>`;
const svg = (name) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor">${icons[name]}</svg>`;

// ---------- diseño (panel → «Diseño del sitio», archivo content/design.json) ----------
const designFile = path.join(ROOT, "content", "design.json");
const D = fs.existsSync(designFile) ? JSON.parse(fs.readFileSync(designFile, "utf8").replace(/^﻿/, "")) : {};
const DT = D.tema || {}, DC = D.colores || {}, DF = D.tipografia || {}, DS = D.forma || {};
const DH = D.cabecera || {}, DA = D.aviso || {}, DP = D.articulo || {}, DFo = D.pie || {};
const on = (v) => v !== false; // las casillas vacías cuentan como «sí»
const FONTS = {
  "Inter": "Inter:wght@400;500;600;700", "Roboto": "Roboto:wght@400;500;700", "Open Sans": "Open+Sans:wght@400;600;700",
  "Lato": "Lato:wght@400;700", "Montserrat": "Montserrat:wght@400;500;600;700", "Poppins": "Poppins:wght@400;500;600;700",
  "Nunito": "Nunito:wght@400;600;700", "Raleway": "Raleway:wght@400;600;700", "Work Sans": "Work+Sans:wght@400;500;600;700",
  "DM Sans": "DM+Sans:wght@400;500;700", "Manrope": "Manrope:wght@400;600;700", "Space Grotesk": "Space+Grotesk:wght@400;500;700",
  "IBM Plex Sans": "IBM+Plex+Sans:wght@400;500;700", "Oswald": "Oswald:wght@400;500;700", "Bebas Neue": "Bebas+Neue",
  "Playfair Display": "Playfair+Display:wght@400;700", "Merriweather": "Merriweather:wght@400;700", "Lora": "Lora:wght@400;600;700",
  "Source Serif 4": "Source+Serif+4:wght@400;600;700", "Roboto Slab": "Roboto+Slab:wght@400;600;700",
};
const SERIF = new Set(["Playfair Display", "Merriweather", "Lora", "Source Serif 4", "Roboto Slab"]);
const fontStack = (f) => `"${f}", ${SERIF.has(f) ? 'Georgia, "Times New Roman", serif' : 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'}`;
const fTitle = FONTS[DF.titulos] ? DF.titulos : "Inter", fText = FONTS[DF.texto] ? DF.texto : "Inter";
const fontsHref = `https://fonts.googleapis.com/css2?${[...new Set([fTitle, fText])].map((f) => "family=" + FONTS[f]).join("&")}&family=JetBrains+Mono:wght@400;600&display=swap`;
const hex = (v) => (/^#[0-9a-f]{3,8}$/i.test(String(v || "").trim()) ? String(v).trim() : "");
const num = (v, min, max) => (v === "" || v == null || isNaN(+v) ? null : Math.min(max, Math.max(min, +v)));
const designCss = (() => {
  const decl = (pairs) => pairs.filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(";");
  const acc = hex(DC.acento), accD = hex(DC.acentoOscuro);
  const light = decl([
    ["--accent", acc], ["--accent-soft", acc && `color-mix(in srgb, ${acc} 12%, var(--bg))`],
    ["--bg", hex(DC.fondo)], ["--surface", hex(DC.fondo)], ["--ink", hex(DC.texto)], ["--muted", hex(DC.secundario)],
    ["--soft", hex(DC.suave)], ["--code-bg", hex(DC.suave)], ["--line", hex(DC.lineas)],
    ["--display", DF.titulos && fontStack(fTitle)], ["--font", DF.texto && fontStack(fText)],
    ["--radius", num(DS.bordes, 0, 30) != null && `${num(DS.bordes, 0, 30)}px`],
    ["--footer", hex(DC.pie)],
  ]);
  const dark = decl([
    ["--accent", accD], ["--accent-soft", accD && `color-mix(in srgb, ${accD} 18%, var(--bg))`],
    ["--bg", hex(DC.fondoOscuro)], ["--surface", hex(DC.fondoOscuro)], ["--soft", hex(DC.fondoOscuro) && `color-mix(in srgb, ${hex(DC.fondoOscuro)} 88%, #fff)`],
  ]);
  const out = [];
  if (light) out.push(`:root{${light}}`);
  if (dark) out.push(`:root[data-theme="dark"]{${dark}}`);
  if (num(DF.tamano, 14, 22)) out.push(`body{font-size:${num(DF.tamano, 14, 22)}px}`);
  if (num(DF.pesoTitulos, 400, 800)) out.push(`h1,h2,h3,.lead-story h1,.post-header h1{font-weight:${num(DF.pesoTitulos, 400, 800)}}`);
  if (DF.mayusculas === true) out.push(`.post-header h1,.lead-story h1,.page-head h1{text-transform:uppercase;letter-spacing:0}`);
  if (num(DS.ancho, 800, 1600)) out.push(`.wrap{width:min(100% - 2.5rem, ${num(DS.ancho, 800, 1600)}px)}`);
  if (num(DS.anchoArticulo, 560, 1100)) out.push(`.post{max-width:${num(DS.anchoArticulo, 560, 1100)}px}`);
  if (DS.sombras === true) out.push(`.card,.row-thumb,.lead-cover,.post-cover,.sections a,.dl{box-shadow:0 6px 20px rgb(0 0 0 / .08)}`);
  if (DH.fija === false) out.push(`.site-header{position:static}`);
  if (hex(DH.fondo)) out.push(`.site-header{background:${hex(DH.fondo)}}`);
  if (DC.pie) out.push(`.site-footer{background:var(--footer)}`);
  if (D.css) out.push(String(D.css));
  return out.length ? `<style id="diseno">${out.join("\n").replace(/<\/style/gi, "<\\/style")}</style>` : "";
})();
const themeBoot = (() => {
  const m = DT.modo === "oscuro" ? '"dark"' : DT.modo === "sistema" ? '(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"")' : '""';
  return `<script>try{var t=localStorage.getItem("theme")||${m};if(t)document.documentElement.dataset.theme=t}catch(e){}</script>`;
})();
const brandHtml = (() => {
  const text = esc(DH.texto || site.title);
  const label = on(DH.resaltar) ? text.replace(/(\S+)$/, "<em>$1</em>") : text;
  const logo = DH.logo ? `<img class="brand-logo" src="${esc(DH.logo)}" alt="" style="height:${num(DH.logoAlto, 16, 80) || 32}px">` : "";
  return logo ? `${logo}${on(DH.logoYTexto) ? `<span>${label}</span>` : ""}` : label;
})();

// Ko-fi (site.config.json › social.kofi): botón en el pie, al final de cada artículo y en Sobre mí
const KOFI = site.kofi || "";
const KOFI_CUP = `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 9h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3v2M12 3v2"/></svg>`;

// Menú principal. Las secciones de etiqueta (como Anime) se configuran en site.config.json.
const SECTIONS = site.sections || [];
const NAV = Array.isArray(D.menu) && D.menu.some((m) => m && m.texto && m.enlace)
  ? D.menu.filter((m) => m && m.texto && m.enlace).map((m) => [m.enlace, m.texto])
  : [
    ...SECTIONS.map((s) => [`/${s.slug}/`, s.title]),
    ["/articulos/", "Artículos"],
    ["/proximamente/", "Próximamente"],
    ["/serie/que-ver-en-netflix/", "Qué ver"],
    ["/videojuegos/", "Videojuegos"],
    ["/descargas/", "Descargas"],
    ["/7f/", "7F"],
    ["/tienda/", "Tienda"],
    ["/enlaces/", "Sobre mí"],
  ];

// Nombre del sitio para Google (solo en la portada)
const SITIO_LD = `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "WebSite", name: site.title, alternateName: ["Robert's World CR", "robertsworldcr.com"],
  url: `${baseUrl}/`, description: site.description, inLanguage: site.language,
}).replace(/</g, "\\u003c")}</script>`;

function layout({ title, description = site.description, body, urlPath = "/", type = "website", image, head = "", bodyClass = "" }) {
  image = image || "/og-default.jpg";
  const esPortada = urlPath === "/";
  const fullTitle = title ? `${title} · ${site.title}` : (esPortada && site.homeTitle) || site.title;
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
${image ? `<meta property="og:image" content="${esc(image.startsWith("http") ? image : baseUrl + image)}">
<meta name="twitter:image" content="${esc(image.startsWith("http") ? image : baseUrl + image)}">
<meta property="og:image:alt" content="${esc(fullTitle)}">` : ""}
${/^\/og-[a-z-]+\.jpg$/.test(image) ? `<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">` : ""}
<meta property="og:locale" content="es_CR">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${hex(DC.fondo) || "#080b14"}">
${esPortada ? SITIO_LD : ""}
${head}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="/rss.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="${fontsHref}">
<link href="${fontsHref}" rel="stylesheet" media="print" onload="this.media='all'">
<noscript><link href="${fontsHref}" rel="stylesheet"></noscript>
<link rel="stylesheet" href="/styles.css">
${designCss}
${themeBoot}
${D.head || ""}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
<a class="skip" href="#main">Saltar al contenido</a>
${DA.mostrar === true && DA.texto ? `<div class="announce"${hex(DA.color) ? ` style="background:${hex(DA.color)}"` : ""}><div class="wrap">${esc(DA.texto)}${DA.enlace ? ` <a href="${esc(DA.enlace)}">${esc(DA.textoEnlace || "Ver más")} →</a>` : ""}</div></div>` : ""}
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand${DH.lema ? " has-lema" : ""}" href="/" aria-label="${esc(site.title)}: inicio">${DH.lema ? `<span class="brand-main">${brandHtml}</span><small class="brand-lema">${esc(DH.lema)}</small>` : brandHtml}</a>
    <nav class="nav" aria-label="Secciones">
      ${NAV.map(([href, label]) => `<a href="${esc(href)}"${href !== "/" && (urlPath.startsWith(href) || (href === "/descargas/" && urlPath.startsWith("/wallpapers/"))) ? ' aria-current="page"' : ""}>${esc(label)}</a>`).join("\n      ")}
    </nav>
    <button class="search-btn" type="button" aria-label="Buscar en el sitio" aria-haspopup="dialog" aria-keyshortcuts="Control+K">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <span class="sb-label">Buscar</span><kbd class="sb-kbd">Ctrl K</kbd>
    </button>
    ${on(DT.boton) ? `<button class="theme-toggle" type="button" aria-label="Cambiar tema claro/oscuro">
        <svg class="i-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <svg class="i-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>
    </button>` : ""}
  </div>
</header>
<main id="main" class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <p class="copy">© ${new Date().getFullYear()} ${esc(site.title)} · ${esc(DFo.texto || "Hecho con café y curiosidad.")} · <a href="/enlaces/">Sobre mí</a></p>
    ${on(DFo.redes) ? `<div class="socials">${socials}<a href="/rss.xml" aria-label="RSS">${svg("rss")}</a></div>` : ""}
    ${KOFI ? `<a class="foot-kofi" href="${esc(KOFI)}" target="_blank" rel="noopener">${KOFI_CUP}<span>Apoya Robert's World en Ko-fi</span></a>` : ""}
  </div>
</footer>
<button class="to-top" type="button" aria-label="Volver arriba" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg></button>
<nav class="bottom-nav" aria-label="Navegación rápida">
  ${[["/", "Inicio", "inicio"], ["/articulos/", "Artículos", "articulos"], ["/wallpapers/", "Wallpapers", "wallpapers"], ["/tienda/", "Tienda", "tienda"]].map(([href, label, k]) => `<a href="${href}"${(href === "/" ? urlPath === "/" : urlPath.startsWith(href) || (href === "/articulos/" && urlPath.startsWith("/posts/"))) ? ' aria-current="page"' : ""}>${navSvg(k)}<span>${label}</span></a>`).join("")}
  <button type="button" class="bn-buscar" aria-label="Buscar en el sitio">${navSvg("buscar")}<span>Buscar</span></button>
</nav>
<script src="/theme.js" defer></script>
<script src="/buscar.js" defer></script>
<script src="/mejoras.js" defer></script>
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
const coverImg = (p, eager = false, alt = p.title || "", sizes = "") =>
  `<img class="cv" src="${esc(p.cover)}" alt="${esc(alt)}"${cvAttrs(p)}${sizes ? ` sizes="${sizes}"` : ""}${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
const coverInner = (p, eager = false, sizes = "") => {
  if (p.cover) return coverImg(p, eager, p.title || "", sizes);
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
  <a class="row-thumb" href="${p.url}" tabindex="-1" aria-hidden="true">${coverInner(p, false, "180px")}</a>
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
      pinned: data.fijado === true,
      serie: data.serie ? String(data.serie).trim() : "",
      parte: Number(data.parte) || 0,
      updated: data.actualizado ? new Date(String(data.actualizado) + (String(data.actualizado).length === 10 ? "T00:00:00Z" : "")) : null,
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
    if (e.isDirectory()) { if (e.name !== "thumbs") scan(full, e.name); continue; }
    if (!/\.(jpe?g|png|webp)$/i.test(e.name)) continue;
    const info = wallInfo.get(path.resolve(full)) || (wallInfo.size ? null : {});
    // Con fichas del panel, solo se muestran las imágenes que tienen ficha (así, borrar en el panel la quita).
    if (!info) continue;
    if (info?.draft === true) continue;
    const buf = fs.readFileSync(full);
    const rel = path.relative(wallDir, full).split(path.sep).map(encodeURIComponent).join("/");
    wallpapers.push({
      title: info.title || titleFromFile(e.name),
      credito: info.credito || "", creditoEnlace: info.creditoEnlace || "",
      orden: Number(info.orden) || 9999,
      estilo: String(info.estilo || "").trim(), ambiente: String(info.ambiente || "").trim(), variante: String(info.variante || "").trim(), fecha: String(info.fecha || "").replace(" ", "T").slice(0, 16),
      thumb: fs.existsSync(path.join(path.dirname(full), "thumbs", e.name.replace(/\.[^.]+$/, ".webp")))
        ? `/wallpapers/${path.relative(wallDir, path.join(path.dirname(full), "thumbs", e.name.replace(/\.[^.]+$/, ".webp"))).split(path.sep).map(encodeURIComponent).join("/")}` : "",
      cat: info.category || (cat ? titleFromFile(cat) : "General"),
      url: `/wallpapers/${rel}`,
      size: fmtSize(buf.length), dim: imageSize(buf), ext: path.extname(e.name).slice(1).toUpperCase(),
      mtime: info.mtime || fs.statSync(full).mtimeMs,
    });
  }
})(wallDir, "");
for (const w of wallpapers) { w.thumb ||= w.url; w.formato = w.dim && w.dim.w > w.dim.h ? "pc" : "celular"; }
// Enlace propio para compartir cada wallpaper: /w/<id>/
for (const w of wallpapers) w.id = slugify(decodeURIComponent(w.url.split("/").pop()).replace(/\.[^.]+$/, "").replace(/^robertsworld[_-]/, ""));
// De lo más nuevo a lo más viejo según «fecha» (sin fecha, al final). Si se publicaron juntas, decide «orden».
const masNuevo = (a, b) => b.fecha.localeCompare(a.fecha) || (a.orden - b.orden) || a.url.localeCompare(b.url);
wallpapers.sort(masNuevo);
// Tarjeta de wallpaper (galerías): miniatura liviana, visor, favoritos, etiqueta «Nuevo»
const HOY_ISO = new Date().toISOString().slice(0, 10);
const esNuevo = (w) => w.fecha && (Date.parse(HOY_ISO) - Date.parse(w.fecha.slice(0, 10))) / 864e5 <= 7;
const ESTILOS = { realista: "Realista", semirrealista: "Semi-realista", pintado: "Pintado", anime: "Anime / Cómic" };
const wallFig = (w) => `
  <figure class="wall" data-cat="${esc(w.cat)}" data-estilo="${esc(w.estilo)}" data-ambiente="${esc(w.ambiente)}" data-formato="${w.formato}" data-id="${esc(w.id)}" data-full="${w.url}" data-title="${esc(w.title)}" data-meta="${w.dim ? `${w.dim.w}×${w.dim.h} · ` : ""}${w.ext} · ${w.size}" data-cred="${esc(w.credito)}" data-credurl="${esc(w.creditoEnlace)}">
    <a class="wall-img" href="${w.url}" target="_blank" rel="noopener"><img src="${w.thumb}" alt="${esc(w.title)}" loading="lazy" decoding="async"${w.dim ? ` width="${w.dim.w}" height="${w.dim.h}"` : ""}>${esNuevo(w) ? `<span class="wall-new">Nuevo</span>` : ""}<span class="wall-fmt" title="${w.formato === "pc" ? "Para PC" : "Para celular"}">${w.formato === "pc" ? "🖥️" : "📱"}</span></a>
    <figcaption>
      <div><strong>${esc(w.title)}</strong><small>${w.dim ? `${w.dim.w}×${w.dim.h} · ` : ""}${w.ext} · ${w.size}</small>${w.credito ? `<small class="wall-cred">Arte: ${w.creditoEnlace ? `<a href="${esc(w.creditoEnlace)}" target="_blank" rel="noopener">${esc(w.credito)}</a>` : esc(w.credito)}</small>` : ""}</div>
      <span class="wall-acts"><button type="button" class="fav-btn" aria-pressed="false" aria-label="Agregar a favoritos" title="Favorito">♥</button><button type="button" class="share-btn" aria-label="Compartir ${esc(w.title)}" title="Compartir">${tileSvg("compartir")}</button><a class="dl-btn" href="${w.url}" download aria-label="Descargar ${esc(w.title)}">${tileSvg("descargas")}</a></span>
    </figcaption>
  </figure>`;
const wallFilters = (ws, nombres = {}, ambientes = {}) => {
  // Chips en orden alfabético por su nombre visible; «otros» siempre al final
  const alfa = (dic) => (a, b) => (a === "otros") - (b === "otros") || String(dic[a]).localeCompare(String(dic[b]), "es", { sensitivity: "base" });
  const amb = Object.keys(ambientes).filter((k) => ws.some((w) => w.ambiente === k)).sort(alfa(ambientes));
  const est = [...new Set([...Object.keys(nombres), ...Object.keys(ESTILOS)])].filter((k) => ESTILOS[k] && ws.some((w) => w.estilo === k)).sort(alfa(Object.fromEntries(Object.keys(ESTILOS).map((k) => [k, nombres[k] || ESTILOS[k]]))));
  // Galerías con nombres propios de estilo (p. ej. Hechas por mí): sin «Todos», abre en la primera categoría
  const sinTodos = Object.keys(nombres).length > 0 && est.length > 1;
  const fmts = ["celular", "pc"].filter((k) => ws.some((w) => w.formato === k));
  if (est.length < 2 && fmts.length < 2 && amb.length < 2) return "";
  return `<div class="wall-filters" role="toolbar" aria-label="Filtrar wallpapers">
    ${est.length > 1 ? `<div class="wf-group"><span>Estilo</span>${sinTodos ? "" : `<button type="button" class="chip" data-f="estilo" data-v="*" aria-pressed="true">Todos</button>`}${est.map((k, i) => `<button type="button" class="chip" data-f="estilo" data-v="${k}" aria-pressed="${sinTodos && i === 0}">${esc(nombres[k] || ESTILOS[k])}</button>`).join("")}</div>` : ""}
    ${amb.length > 1 ? `<div class="wf-group wf-sub" role="group" aria-label="Ambiente"><button type="button" class="chip" data-f="ambiente" data-v="*" aria-pressed="true">Todos</button>${amb.map((k) => `<button type="button" class="chip" data-f="ambiente" data-v="${k}" aria-pressed="false">${esc(ambientes[k])}</button>`).join("")}</div>` : ""}
    ${fmts.length > 1 ? `<div class="wf-group"><span>Formato</span><button type="button" class="chip" data-f="formato" data-v="*" aria-pressed="true">Todos</button><button type="button" class="chip" data-f="formato" data-v="celular" aria-pressed="false">📱 Celular</button><button type="button" class="chip" data-f="formato" data-v="pc" aria-pressed="false">🖥️ PC</button></div>` : ""}
    <span class="wf-count" aria-live="polite"></span>
  </div>`;
};
const GALERIA_JS = `${KOFI ? `<script>window.RW_KOFI=${JSON.stringify(KOFI)}</script>` : ""}<script src="/galeria.js" defer></script>`;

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
      file: data.file, local, version: data.version || "", category: data.category || "", serie: data.serie || "",
      size: local ? fmtSize(fs.statSync(localPath).size) : (data.size || ""),
      ext: (path.extname(data.file).slice(1) || "link").toUpperCase(),
      date: new Date(data.date || fs.statSync(path.join(dlDir, f)).mtime),
      html: body.trim() ? md(body) : "",
    };
  })
  .filter(Boolean)
  .sort((a, b) => b.date - a.date);


// ---------- generar ----------
fs.rmSync(OUT, { recursive: true, force: true });
copyDir(path.join(ROOT, "public"), OUT);
copyDir(path.join(ROOT, "content", "images"), path.join(OUT, "images"));
copyDir(wallDir, path.join(OUT, "wallpapers"), (n) => n.endsWith(".md"));
copyDir(path.join(ROOT, "content", "files"), path.join(OUT, "files"));

// Catálogo de series (se usa en la portada y en Descargas)
const SERIES = loadSeries({ ROOT, slugify });
// Descargas se divide en dos pestañas: anime y caricaturas (series animadas que no son anime).
const ANIME = SERIES.filter((s) => s.categoria !== "caricaturas");
const CARICATURAS = SERIES.filter((s) => s.categoria === "caricaturas");
// «Lo que viene»: estrenos de la próxima temporada (se actualiza con node scripts/temporada.mjs).
const TEMPORADA = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/temporada.json"), "utf8")); } catch { return null; } })();
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaCorta = (f) => { const [y, m, d] = String(f || "").split("-").map(Number); return m ? (d ? `${d} ${MESES[m - 1]}` : `${MESES[m - 1]} ${y}`) : "Por confirmar"; };

// Accesos directos a las secciones (portada)
const postsWithTag = (tag) => posts.filter((p) => p.tags.some((t) => slugify(t) === slugify(tag)));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const tileIcons = {
  anime: '<path d="M12 2 4 6v6c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-4Z"/><path d="m9 12 2 2 4-4"/>',
  wallpapers: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  compartir: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  descargas: '<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
};
const tileSvg = (k) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${tileIcons[k] || tileIcons.anime}</svg>`;
const sectionStrip = `<nav class="sections" aria-label="Secciones">
${SECTIONS.map((s) => `<a href="/${s.slug}/"><strong>${esc(s.title)}</strong><small>${plural(postsWithTag(s.tag).length, "artículo", "artículos")}</small></a>`).join("")}
<a href="/wallpapers/"><strong>Wallpapers</strong><small>${plural(wallpapers.length, "fondo", "fondos")}</small></a>
<a href="/descargas/"><strong>Descargas</strong><small>${plural(downloads.length, "archivo", "archivos")}</small></a>
</nav>`;
const searchBox = `<label class="search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="search" type="search" placeholder="Buscar (tecla /)" aria-label="Buscar artículos" autocomplete="off"></label>`;
const pageHead = (kick, title, dek = "") => `<header class="page-head">${kick ? `<p class="kicker">${kick}</p>` : ""}<h1>${esc(title)}</h1>${dek ? `<p class="dek">${esc(dek)}</p>` : ""}</header>`;

// ---------- Portada armada por bloques (panel → «Diseño del sitio» → «Portada») ----------
// Cada bloque tiene un «tipo»: destacado, secciones, articulos, texto, banner, wallpapers, espacio.
const HOME_OLD = { latest: true, latestTitle: "Lo último", latestCount: 4, about: true, aboutText: "", sections: true, archiveTitle: "Todos los artículos", search: true, ...(site.home || {}) };
const BLOCKS = (Array.isArray(D.portada?.bloques) && D.portada.bloques.filter((b) => b && b.tipo).length)
  ? D.portada.bloques.filter((b) => b && b.tipo && b.ocultar !== true)
  : [
    { tipo: "destacado", loUltimo: HOME_OLD.latest, tituloLoUltimo: HOME_OLD.latestTitle, cantidad: HOME_OLD.latestCount, sobreMi: HOME_OLD.about, textoSobreMi: HOME_OLD.aboutText },
    ...(HOME_OLD.sections ? [{ tipo: "secciones" }] : []),
    { tipo: "articulos", titulo: HOME_OLD.archiveTitle, buscador: HOME_OLD.search },
  ];
const byline = (p, long = true) => [
  on(DP.autor) ? `<span>Por <b>${esc(site.author)}</b></span>` : "",
  on(DP.fecha) ? timeTag(p) : "",
  on(DP.lectura) ? `<span>${p.minutes} min${long ? " de lectura" : ""}</span>` : "",
].join("");
const per = site.postsPerPage || 10;
const pages = Math.max(1, Math.ceil(posts.length / per));
const archiveBlock = BLOCKS.find((b) => b.tipo === "articulos") || { tipo: "articulos" };

const renderBlock = {
  destacado(b) {
    const top = posts.find((p) => p.pinned) || posts[0];
    if (!top) return "";
    const others = posts.filter((p) => p !== top);
    const nBelow = b.debajo === undefined ? 2 : Math.max(0, Math.min(4, Number(b.debajo) || 0));
    const below = others.slice(0, nBelow);
    const rest = others.slice(nBelow);
    const aside = [
      on(b.loUltimo) ? `<h2 class="rule-title">${esc(b.tituloLoUltimo || "Otras publicaciones")}</h2>
    ${rest.slice(0, num(b.cantidad, 1, 10) || 4).map((p) => `<a class="mini" href="${p.url}"><span class="mini-thumb">${coverInner(p, false, "96px")}</span><span><small>${esc(p.tags[0] || "Blog")}</small><strong>${esc(p.title)}</strong></span></a>`).join("") || `<p class="empty">Pronto habrá más artículos.</p>`}
    <a class="more-link" href="/articulos/">Ver todos los artículos →</a>` : "",
      on(b.loQueViene) && TEMPORADA?.items?.length ? (() => {
        const [t1, t2] = String(TEMPORADA.titulo || "Lo que viene").split(/:\s*/);
        const list = TEMPORADA.items.filter((x) => x && x.titulo && x.poster).slice(0, num(b.cantidadLoQueViene, 3, 12) || 6);
        return `<div class="tp-side"><h2 class="rule-title">${esc(t1)}${t2 ? ` <span>${esc(t2)}</span>` : ""}</h2>
    ${list.map((x) => `<a class="tp-mini" href="${esc(x.trailer || x.enlace || "#")}" target="_blank" rel="noopener"><span class="tp-mini-img"><img src="${esc(x.poster)}" sizes="64px" alt="${esc(x.titulo)}" loading="lazy" decoding="async"></span><span><small class="${x.secuela ? "seq" : ""}">${x.secuela ? "Secuela" : x.formato === "Película" ? "Película" : "Nuevo"} · ${esc(fechaCorta(x.estreno))}</small><strong>${esc(x.titulo)}</strong>${x.estudio ? `<em>${esc(x.estudio)}${x.trailer ? " · ▶ Tráiler" : ""}</em>` : ""}</span></a>`).join("")}</div>`;
      })() : "",
      b.sobreMi === true ? `<p class="about-box"><b>${esc(site.title)}</b> ${esc(b.textoSobreMi || site.description)}</p>` : "",
    ].filter(Boolean).join("\n    ");
    return `<section class="front${aside ? "" : " solo"}${b.lado === "izquierda" ? " left" : ""}">
  <div class="front-main">
  <article class="lead-story">
    <a class="lead-cover" href="${top.url}" tabindex="-1" aria-hidden="true">${coverInner(top, true)}</a>
    ${kicker(top)}
    <h1><a href="${top.url}">${esc(top.title)}</a></h1>
    <p class="dek">${esc(top.description)}</p>
    ${(() => {
      // Primeros párrafos del artículo, hasta unos 700 caracteres (se ajusta en el panel)
      const max = num(b.textoPortada, 0, 3000) ?? 700;
      if (!max) return "";
      // Se saltan tablas (y la nota que va justo debajo), listas y citas
      const intro = top.html.replace(/<table[\s\S]*?<\/table>\s*(<p>[\s\S]*?<\/p>)?|<(ul|ol|blockquote)[\s>][\s\S]*?<\/\2>/g, "");
      const paras = [...intro.matchAll(/<p>([\s\S]*?)<\/p>/g)].filter((m) => !/^<em>[\s\S]*<\/em>$/.test(m[1].trim())).map((m) => m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()).filter((t) => t.length > 40 && t !== top.description);
      const out = []; let n = 0;
      for (const t of paras) { if (n >= max) break; const cut = n + t.length > max && out.length ? null : t.length > max ? t.slice(0, t.lastIndexOf(" ", max)) + "…" : t; if (!cut) break; out.push(cut); n += cut.length; }
      return out.length ? `<div class="lead-text">${out.map((t) => `<p>${t}</p>`).join("")}<a class="lead-more" href="${top.url}">Seguir leyendo →</a></div>` : "";
    })()}
    <div class="meta">${byline(top)}</div>
  </article>
  ${below.length ? `<div class="front-below" style="--n:${Math.min(below.length, 3)}">${below.map((p) => `<article class="fb-card"><a class="fb-cover" href="${p.url}" tabindex="-1" aria-hidden="true">${coverInner(p)}</a>${kicker(p)}<h2><a href="${p.url}">${esc(p.title)}</a></h2><div class="meta">${timeTag(p)}<span>${p.minutes} min</span></div></article>`).join("")}</div>` : ""}
  ${(() => {
    // Relleno: si la columna lateral es más alta, se muestran más artículos aquí
    // hasta ocupar el espacio libre (los que no caben completos quedan ocultos por CSS).
    if (!aside) return "";
    const shownAside = on(b.loUltimo) ? (num(b.cantidad, 1, 10) || 4) : 0;
    const extra = rest.slice(shownAside, shownAside + 6);
    return extra.length ? `<div class="front-fill">${extra.map((p) => `<a class="ff-row" href="${p.url}"><span class="ff-thumb">${coverInner(p, false, "120px")}</span><span><small>${esc(p.tags[0] || "Blog")}</small><strong>${esc(p.title)}</strong><em>${timeTag(p)} · ${p.minutes} min</em></span></a>`).join("")}</div>` : "";
  })()}
  </div>
  ${aside ? `<aside class="latest">
    ${aside}
  </aside>` : ""}
</section>`;
  },
  secciones: () => sectionStrip,
  articulos(b, i = 0, first = true) {
    const slice = posts.slice(i * per, (i + 1) * per);
    const grid = b.estilo === "cuadricula";
    const ids = first ? ' id="post-list"' : "";
    return `<section class="archive">
  <div class="archive-head"><${i === 0 ? "h2" : "h1"} class="rule-title">${i === 0 ? esc(b.titulo || "Todos los artículos") : `Artículos · página ${i + 1}`}</${i === 0 ? "h2" : "h1"}>${first && on(b.buscador) ? searchBox : ""}</div>
  <div class="${grid ? "cards" : "rows"}"${ids}>${slice.map(grid ? postCard : postRow).join("") || `<p class="empty">Aún no hay artículos. ¡Pronto!</p>`}</div>
  ${first ? `<p class="empty" id="no-results" hidden>No encontré artículos con esa búsqueda.</p>` : ""}
</section>`;
  },
  texto: (b) => `<section class="hb-text">${b.titulo ? `<h2 class="rule-title">${esc(b.titulo)}</h2>` : ""}<div class="prose">${md(b.texto || "")}</div></section>`,
  banner: (b) => {
    const inner = `<div class="hb-banner-in">${b.titulo ? `<h2>${esc(b.titulo)}</h2>` : ""}${b.texto ? `<p>${esc(b.texto)}</p>` : ""}${b.boton && b.enlace ? `<span class="button">${esc(b.boton)}</span>` : ""}</div>`;
    const style = `${b.imagen ? `--img:url('${esc(b.imagen)}');` : ""}${hex(b.color) ? `--tint:${hex(b.color)};` : ""}`;
    const cls = `hb-banner size-${["chico", "grande"].includes(b.alto) ? b.alto : "mediano"} align-${["izquierda", "centro"].includes(b.alinear) ? b.alinear : "izquierda"}`;
    return b.enlace ? `<a class="${cls}" href="${esc(b.enlace)}" style="${style}">${inner}</a>` : `<div class="${cls}" style="${style}">${inner}</div>`;
  },
  wallpapers: (b) => wallpapers.length ? `<section class="hb-walls"><div class="archive-head"><h2 class="rule-title">${esc(b.titulo || "Wallpapers")}</h2><a class="more" href="/wallpapers/">Ver todos →</a></div>
  <div class="hb-walls-grid">${wallpapers.slice(0, num(b.cantidad, 2, 12) || 4).map((w) => `<a href="/wallpapers/" title="${esc(w.title)}"><img src="${w.thumb}" alt="${esc(w.title)}" loading="lazy"></a>`).join("")}</div></section>` : "",
  temporada: (b) => {
    const T = TEMPORADA;
    const items = (T?.items || []).filter((x) => x && x.titulo && x.poster).slice(0, num(b.cantidad, 4, 30) || 12);
    if (!items.length) return "";
    const play = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>`;
    return `<section class="ct ct-strip tp" aria-labelledby="tp-title">
  <div class="ct-top"><div><h2 id="tp-title" class="ct-title">${esc(b.titulo || T.titulo || "Lo que viene")}</h2>${(b.subtitulo || T.subtitulo) ? `<p class="tp-sub">${esc(b.subtitulo || T.subtitulo)}</p>` : ""}</div><span class="tp-note">Toca un póster para ver su tráiler</span></div>
  <div class="ct-row">${items.map((x) => `<a class="ct-card" href="${esc(x.trailer || x.enlace || "#")}" target="_blank" rel="noopener">
  <span class="ct-poster"><img src="${esc(x.poster)}" alt="${esc(x.titulo)}" loading="lazy" decoding="async" width="360" height="540"><span class="ct-badge">${esc(fechaCorta(x.estreno))}</span><span class="tp-tag${x.secuela ? " seq" : ""}">${x.secuela ? "Secuela" : x.formato === "Película" ? "Película" : "Nuevo"}</span>${x.trailer ? `<span class="tp-play">${play}</span>` : ""}</span>
  <strong>${esc(x.titulo)}</strong>${x.estudio ? `<span class="ct-year">${esc(x.estudio)}</span>` : ""}
</a>`).join("")}</div>
</section>`;
  },
  catalogo: (b) => catalogStrip(SERIES, { esc, titulo: b.titulo, cantidad: num(b.cantidad, 4, 30) || 12, orden: b.orden }),
  // Banner de 7F (personaje propio): imagen pública y no sensual, completa (sin recortes), con enlace a /7f/
  f7: (b) => fs.existsSync(path.join(ROOT, "content/7f.json")) ? `<a class="hb-f7" href="/7f/"><span class="hb-f7-img" style="--bg:url('/images/7t-black-lotus-portada.webp')"><img src="/images/7f/7f-424.webp" alt="7F, androide YoRHa de pelo blanco con venda y guanteletes rojos frente a un reactor Mako en ruinas" loading="lazy" decoding="async" width="1000" height="1250"></span><span class="hb-f7-txt"><span class="hb-f7-tag">// Personaje original · RBonillaF</span><strong>${esc(b.titulo || "7F: la séptima unidad")}</strong><span>${esc(b.texto || "2B, Tifa, EVE y Maiden en una sola androide. Conoce su historia, el expediente de su diseño y sus wallpapers para celular y PC.")}</span><span class="button">Entrar al archivo de 7F →</span></span></a>` : "",
  espacio: (b) => `<div class="hb-space size-${["chico", "grande"].includes(b.alto) ? b.alto : "mediano"}"></div>`,
};

for (let i = 0; i < pages; i++) {
  const urlPath = i === 0 ? "/" : `/page/${i + 1}/`;
  const prev = i === 0 ? "" : i === 1 ? "/" : `/page/${i}/`;
  const next = i + 1 < pages ? `/page/${i + 2}/` : "";
  let firstArchive = true;
  const blocks = i === 0
    ? BLOCKS.map((b) => {
      const fn = renderBlock[b.tipo];
      if (!fn) return "";
      if (b.tipo === "articulos") { const h = fn(b, 0, firstArchive); firstArchive = false; return h; }
      return fn(b);
    })
    : [renderBlock.articulos(archiveBlock, i, true)];
  if (i === 0 && !BLOCKS.some((b) => b.tipo === "articulos")) firstArchive = false;
  const body = `${blocks.filter(Boolean).map((h) => `<div class="hb">${h}</div>`).join("\n")}
${pages > 1 && (i > 0 || BLOCKS.some((b) => b.tipo === "articulos")) ? `<nav class="pager">${prev ? `<a href="${prev}">← Más recientes</a>` : "<span></span>"}${next ? `<a href="${next}">Anteriores →</a>` : ""}</nav>` : ""}`;
  write(urlPath + "index.html", layout({ body, urlPath, head: i === 0 && BLOCKS.some((b) => b.tipo === "catalogo" || b.tipo === "temporada") ? `<link rel="stylesheet" href="/catalogo.css">` : "" }));
}

// Series de artículos: front matter «serie: Nombre» (y opcional «parte: 2»); se ordenan por parte y luego por fecha
const SERIES_ART = new Map();
for (const p of [...posts].reverse()) if (p.serie) { const k = slugify(p.serie); if (!SERIES_ART.has(k)) SERIES_ART.set(k, { name: p.serie, posts: [] }); SERIES_ART.get(k).posts.push(p); }
for (const s of SERIES_ART.values()) s.posts.sort((a, b) => (a.parte || 99) - (b.parte || 99) || a.date - b.date);
const serieDe = (p) => p.serie ? SERIES_ART.get(slugify(p.serie)) : null;
const serieBox = (p) => {
  const s = serieDe(p); if (!s || s.posts.length < 2) return "";
  const i = s.posts.indexOf(p);
  return `<details class="serie-box"${i === 0 ? " open" : ""}><summary><span class="serie-kick">Serie · Parte ${i + 1} de ${s.posts.length}</span><strong>${esc(s.name)}</strong></summary><a class="serie-all" href="/serie/${slugify(s.name)}/">Ver toda la sección →</a><ol>${s.posts.map((o) => `<li${o === p ? ' aria-current="page"' : ""}>${o === p ? `<span>${esc(o.title)}</span>` : `<a href="${o.url}">${esc(o.title)}</a>`}</li>`).join("")}</ol></details>`;
};
const serieSigue = (p) => {
  const s = serieDe(p); if (!s || s.posts.length < 2) return "";
  const i = s.posts.indexOf(p), n = s.posts[i + 1];
  return n ? `<a class="serie-next" href="${n.url}"><small>Sigue la serie «${esc(s.name)}» · Parte ${i + 2} de ${s.posts.length}</small><span>${esc(n.title)} →</span></a>` : "";
};

// Sígueme: al final de cada artículo
const IG = (() => { try { return (fs.readFileSync(path.join(ROOT, "content/enlaces.json"), "utf8").match(/https:\/\/www\.instagram\.com\/[\w.]+\/?/) || [""])[0]; } catch { return ""; } })();
const sigueme = `<aside class="sigueme" aria-label="Sigue a ${esc(site.title)}">
  <div><strong>¿Te gustó? No te pierdas lo próximo</strong><p>Publico artículos nuevos casi todos los días: anime, videojuegos, cine y coleccionismo.</p></div>
  <div class="sg-acts">${site.social?.facebook ? `<a class="sg-btn sg-fb" href="${esc(site.social.facebook)}" target="_blank" rel="noopener">${svg("facebook")}<span>Facebook</span></a>` : ""}${IG ? `<a class="sg-btn sg-ig" href="${esc(IG)}" target="_blank" rel="noopener">${svg("instagram")}<span>Instagram</span></a>` : ""}<a class="sg-btn sg-rss" href="/rss.xml">${svg("rss")}<span>RSS</span></a></div>
  ${KOFI ? `<p class="sg-kofi">¿Te sirvió este artículo? <a href="${esc(KOFI)}" target="_blank" rel="noopener">${KOFI_CUP}Invítame un café en Ko-fi</a></p>` : ""}
</aside>`;
const PUBLISHER = { "@type": "Organization", name: site.title, url: `${baseUrl}/`, logo: { "@type": "ImageObject", url: `${baseUrl}/icon-512.png`, width: 512, height: 512 } };
const ldJson = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const migas = (items) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([name, u], i) => ({ "@type": "ListItem", position: i + 1, name, item: baseUrl + u })) });

// Artículos
// Relacionados: los que comparten más etiquetas (y luego los más recientes).
const related = (p) => posts
  .filter((o) => o !== p)
  .map((o) => ({ o, score: o.tags.filter((t) => p.tags.map(slugify).includes(slugify(t))).length }))
  .filter((x) => x.score > 0)
  .sort((a, b) => b.score - a.score || b.o.date - a.o.date)
  .slice(0, num(DP.cantidadRelacionados, 1, 9) || 3)
  .map((x) => x.o);

posts.forEach((p, i) => {
  const newer = posts[i - 1], older = posts[i + 1];
  const rel = related(p);
  const iso = p.date.toISOString(), isoMod = (p.updated && !isNaN(p.updated) && p.updated > p.date ? p.updated : p.date).toISOString();
  const imgsArt = [...new Set([p.cover, ...[...p.html.matchAll(/<img[^>]+src="(\/[^"]+)"/g)].map((m) => m[1])].filter(Boolean))].slice(0, 6).map((u) => u.startsWith("http") ? u : baseUrl + u);
  const s = serieDe(p);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "BlogPosting",
    headline: p.title, description: p.description, inLanguage: "es",
    datePublished: iso, dateModified: isoMod,
    author: { "@type": "Person", name: site.author, url: `${baseUrl}/enlaces/` },
    publisher: PUBLISHER,
    mainEntityOfPage: { "@type": "WebPage", "@id": baseUrl + p.url }, keywords: p.tags.join(", "),
    wordCount: p.minutes * 220, timeRequired: `PT${p.minutes}M`,
    ...(p.tags[0] ? { articleSection: p.tags[0] } : {}),
    ...(imgsArt.length ? { image: imgsArt } : {}),
    ...(s && s.posts.length > 1 ? { isPartOf: { "@type": "CreativeWorkSeries", name: s.name } } : {}),
  };
  const head = `<meta property="article:published_time" content="${iso}">
${isoMod !== iso ? `<meta property="article:modified_time" content="${isoMod}">\n` : ""}${p.tags.map((t) => `<meta property="article:tag" content="${esc(t)}">`).join("\n")}
${ldJson(jsonLd)}
${ldJson(migas([["Inicio", "/"], ...(p.tags[0] ? [[p.tags[0].replace(/^\p{L}/u, (c) => c.toUpperCase()), `/tags/${slugify(p.tags[0])}/`]] : [["Artículos", "/articulos/"]]), [p.title, p.url]]))}`;
  const body = `
<article class="post">
  <header class="post-header">
    ${kicker(p)}
    <h1>${esc(p.title)}</h1>
    <p class="dek">${esc(p.description)}</p>
    ${byline(p) ? `<div class="byline">${byline(p)}</div>` : ""}
  </header>
  ${p.coverOwn ? `<figure class="post-cover${p.coverFull ? " full" : ""}"${(p.coverSize || DP.portada) ? ` data-size="${p.coverSize || DP.portada}"` : ""}>${coverImg(p, true, p.coverAlt || p.title, "(max-width: 1140px) 100vw, 1100px")}</figure>` : ""}
  ${(() => {
    if (DP.indice === false) return "";
    const hs = [...p.html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)];
    const label = (h) => h.replace(/<a[\s>][\s\S]*?<\/a>/g, "").replace(/<[^>]+>/g, "").trim();
    return hs.length >= 3 ? `<nav class="toc" aria-label="En este artículo"><strong>En este artículo</strong><ol>${hs.map(([, id, h]) => `<li><a href="#${id}">${label(h)}</a></li>`).join("")}</ol></nav>` : "";
  })()}
  ${serieBox(p)}
  <div class="prose">${p.html}</div>
  ${serieSigue(p)}
  <footer class="post-footer">
    ${on(DP.temas) && p.tags.length ? `<div class="tags"><span>Temas:</span>${tagLinks(p.tags)}</div>` : ""}
    ${on(DP.compartir) ? (() => {
      const u = encodeURIComponent(baseUrl + p.url), t = encodeURIComponent(p.title);
      return `<div class="share-bar"><span class="share-lbl">Compártelo</span>
      <a class="sh-btn sh-wa" href="https://api.whatsapp.com/send?text=${t}%20${u}" target="_blank" rel="noopener">${navSvg("whatsapp")}<span>WhatsApp</span></a>
      <a class="sh-btn sh-fb" href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener">${svg("facebook")}<span>Facebook</span></a>
      <a class="sh-btn sh-x" href="https://x.com/intent/post?url=${u}&text=${t}" target="_blank" rel="noopener">${svg("x")}<span>X</span></a>
      <button type="button" class="sh-btn sh-copy" data-url="${esc(baseUrl + p.url)}">${navSvg("enlace")}<span>Copiar enlace</span></button>
      <button type="button" class="sh-btn sh-native" data-url="${esc(baseUrl + p.url)}" data-title="${esc(p.title)}" hidden>${navSvg("compartir")}<span>Compartir</span></button>
    </div>`;
    })() : ""}
    ${sigueme}
    ${on(DP.navegacion) ? `<nav class="post-nav">
      ${older ? `<a href="${older.url}"><small>← Anterior</small><span>${esc(older.title)}</span></a>` : "<span></span>"}
      ${newer ? `<a class="right" href="${newer.url}"><small>Siguiente →</small><span>${esc(newer.title)}</span></a>` : "<span></span>"}
    </nav>` : ""}
  </footer>
</article>
${on(DP.comentarios) ? `<section class="comentarios" id="comentarios" data-post="${esc(p.slug)}" hidden>
  <h2 class="rule-title">Comentarios<span class="cm-n"></span></h2>
  <p class="cm-vacio">Todavía no hay comentarios. ¡Escribe el primero!</p>
  <ol class="cm-lista"></ol>
  <form class="cm-form">
    <label>Nombre<input name="nombre" required minlength="2" maxlength="40" autocomplete="nickname"></label>
    <label>Comentario<textarea name="texto" required minlength="2" maxlength="2000" rows="4"></textarea></label>
    <label class="cm-trampa" aria-hidden="true">No llenes este campo<input name="sitio" tabindex="-1" autocomplete="off"></label>
    <div class="cm-pie"><button class="button" type="submit">Enviar comentario</button><small>Tu nombre y tu comentario serán públicos cuando se aprueben.</small></div>
    <p class="cm-aviso" role="status"></p>
  </form>
</section>
<script src="/comentarios.js" defer></script>` : ""}
${(() => {
  if (!on(DP.relacionados)) return "";
  const more = rel.length ? rel : posts.filter((o) => o !== p).slice(0, num(DP.cantidadRelacionados, 1, 9) || 3);
  return more.length ? `<section class="related"><h2 class="rule-title">${esc(DP.tituloRelacionados || (rel.length ? "También te puede interesar" : "Sigue leyendo"))}</h2><div class="cards">${more.map(postCard).join("")}</div></section>` : "";
})()}`;
  write(p.url + "index.html", layout({ title: p.title, description: p.description, body: (DP.progreso === false ? "" : `<div class="read-progress" aria-hidden="true"><span></span></div>`) + body, urlPath: p.url, type: "article", image: p.cover, head }));
});

// Artículos que aceptan comentarios (lo consulta functions/api/comentarios.js)
write("comentarios.json", JSON.stringify(on(DP.comentarios) ? Object.fromEntries(posts.map((p) => [p.slug, p.title])) : {}));

// Todos los artículos (archivo con buscador)
write("articulos/index.html", layout({
  title: "Artículos", urlPath: "/articulos/",
  description: `Todos los artículos de ${site.title}: anime, videojuegos, cine, coleccionismo y tecnología.`,
  body: `${pageHead("Archivo", "Todos los artículos", `${posts.length} ${posts.length === 1 ? "artículo" : "artículos"} sobre anime, videojuegos, cine, coleccionismo y tecnología.`)}
<section class="archive">
  <div class="archive-head"><h2 class="rule-title">Buscar</h2>${searchBox}</div>
  <div class="arch-tags">${[...new Set(posts.flatMap((p) => p.tags))].map((t) => `<a class="tag" href="/tags/${slugify(t)}/">#${esc(t)}</a>`).join("")}</div>
  <div class="rows" id="post-list">${posts.map(postRow).join("") || `<p class="empty">Aún no hay artículos.</p>`}</div>
  <p class="empty" id="no-results" hidden>No encontré artículos con esa búsqueda.</p>
</section>`,
}));

// Temas (etiquetas)
const tagMap = new Map();
for (const p of posts) for (const t of p.tags) {
  const k = slugify(t);
  if (!tagMap.has(k)) tagMap.set(k, { name: t, posts: [] });
  tagMap.get(k).posts.push(p);
}
const tagsSorted = [...tagMap.entries()].sort((a, b) => b[1].posts.length - a[1].posts.length || a[1].name.localeCompare(b[1].name));
// Descripción de cada tema (se usa en la página del tema y en Google)
const TEMA_INFO = {
  anime: "Estrenos, reseñas, finales explicados y lo mejor de cada temporada de anime, clásico y moderno.",
  videojuegos: "Noticias, guías y curiosidades de videojuegos: Nintendo, PlayStation, PC, recomps y más.",
  coleccionismo: "Figuras, réplicas y piezas de colección: qué comprar, qué vale la pena y cómo cuidarlas.",
  figuras: "Figuras de escala, articuladas y de colección: reseñas, lanzamientos y las más buscadas.",
  cine: "Estrenos, tráilers y noticias de cine, con foco en lo geek y lo fantástico.",
  series: "Series recomendadas y reseñas sin spoilers de lo mejor del streaming.",
  "reseñas": "Reseñas honestas de anime, series y películas, sin spoilers salvo que se avise.",
  netflix: "Lo que vale la pena ver en Netflix: estrenos, reseñas y noticias.",
  noticias: "Las noticias más importantes del mundo geek, explicadas sin rodeos.",
  "final fantasy": "Todo sobre la saga Final Fantasy: juegos, personajes, crossovers y fan art.",
  recomps: "Recompilaciones nativas para PC de clásicos de N64 y otras consolas.",
  autos: "Autos que marcaron época y los nuevos modelos que los fans esperan.",
};
const temaDesc = (t) => TEMA_INFO[t.name.toLowerCase()] || `Artículos sobre ${t.name} en ${site.title}.`;
for (const [k, t] of tagsSorted) {
  const otros = tagsSorted.filter(([k2]) => k2 !== k).slice(0, 14);
  const [prim, ...resto] = t.posts;
  write(`tags/${k}/index.html`, layout({
    title: `${t.name.replace(/^\p{L}/u, (c) => c.toUpperCase())}: artículos y novedades`, urlPath: `/tags/${k}/`, description: temaDesc(t),
    image: prim.cover || undefined,
    head: ldJson({ "@context": "https://schema.org", "@type": "CollectionPage", name: t.name, description: temaDesc(t), url: `${baseUrl}/tags/${k}/`, inLanguage: "es", isPartOf: { "@type": "WebSite", name: site.title, url: `${baseUrl}/` }, mainEntity: { "@type": "ItemList", itemListElement: t.posts.slice(0, 20).map((p, i) => ({ "@type": "ListItem", position: i + 1, url: baseUrl + p.url })) } }) + ldJson(migas([["Inicio", "/"], ["Artículos", "/articulos/"], [t.name, `/tags/${k}/`]])),
    body: `${pageHead(`<a href="/articulos/">Temas</a>`, t.name.replace(/^\p{L}/u, (c) => c.toUpperCase()), `${temaDesc(t)} ${plural(t.posts.length, "artículo", "artículos")}.`)}
<section class="tema-dest">${postCard(prim)}</section>
${resto.length ? `<section class="cards">${resto.map(postCard).join("")}</section>` : ""}
${otros.length ? `<nav class="tema-otros" aria-label="Otros temas"><h2 class="rule-title">Otros temas</h2><div class="arch-tags">${otros.map(([k2, t2]) => `<a class="tag" href="/tags/${k2}/">#${esc(t2.name)} <small>${t2.posts.length}</small></a>`).join("")}</div></nav>` : ""}`,
  }));
}

// Páginas de las series de artículos: /serie/<nombre>/ (por ejemplo «Qué ver en Netflix»)
const SERIE_INFO = {
  "que-ver-en-netflix": "Mis recomendaciones del catálogo de Netflix, nuevas o no tan nuevas: series, anime y doramas que valen la pena de verdad.",
};
const serieUrls = [];
for (const [k, s] of SERIES_ART) {
  if (s.posts.length < 2) continue;
  const lista = [...s.posts].sort((a, b) => b.date - a.date);
  const tipo = (p) => p.tags.includes("dorama") || p.tags.includes("doramas") ? "Doramas" : p.tags.includes("anime") ? "Anime" : p.tags.includes("series") ? "Series" : "Más";
  const grupos = ["Series", "Anime", "Doramas", "Más"].map((g) => [g, lista.slice(1).filter((p) => tipo(p) === g)]).filter(([, l]) => l.length);
  const desc = SERIE_INFO[k] || `Todos los artículos de la serie «${s.name}» en ${site.title}.`;
  const url = `/serie/${k}/`;
  serieUrls.push([url, lista[0].date.toISOString().slice(0, 10)]);
  write(`serie/${k}/index.html`, layout({
    title: s.name, urlPath: url, description: desc, image: lista[0].cover || undefined,
    head: ldJson({ "@context": "https://schema.org", "@type": "CollectionPage", name: s.name, description: desc, url: baseUrl + url, inLanguage: "es", mainEntity: { "@type": "ItemList", itemListElement: lista.map((p, n) => ({ "@type": "ListItem", position: n + 1, url: baseUrl + p.url })) } }) + ldJson(migas([["Inicio", "/"], ["Artículos", "/articulos/"], [s.name, url]])),
    body: `${pageHead("Sección", s.name, `${desc} ${plural(lista.length, "recomendación", "recomendaciones")}.`)}
<section class="tema-dest">${postCard(lista[0])}</section>
${grupos.length > 1
  ? grupos.map(([g, l]) => `<h2 class="rule-title serie-grupo">${esc(g)}</h2><section class="cards">${l.map(postCard).join("")}</section>`).join("\n")
  : lista.length > 1 ? `<section class="cards">${lista.slice(1).map(postCard).join("")}</section>` : ""}`,
  }));
}

// Secciones por etiqueta
for (const s of SECTIONS) {
  const list = postsWithTag(s.tag);
  write(`${s.slug}/index.html`, layout({
    title: s.title, description: s.description, urlPath: `/${s.slug}/`,
    body: `${pageHead("Sección", s.title, s.description || "")}
<section class="cards">${list.map(postCard).join("") || `<div class="empty-box"><strong>¡Muy pronto!</strong><p>Todavía no hay artículos aquí. Para que aparezcan, agrega la etiqueta <code>${esc(s.tag)}</code> a un artículo.</p></div>`}</section>`,
  }));
}

// Próximamente: películas en imagen real (content/proximamente.json) y anime (content/temporada.json)
{
  const P = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/proximamente.json"), "utf8")); } catch { return {}; } })();
  const hoy = new Date().toISOString().slice(0, 10);
  const MES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  const pelis = (P.peliculas || []).filter((x) => x && x.titulo && (!x.fecha || x.fecha >= hoy)).sort((a, b) => String(a.fecha || "9999").localeCompare(String(b.fecha || "9999")));
  // Series de televisión: se ocultan solas cuando ya se estrenaron (una fecha solo con mes vale hasta fin de ese mes)
  const vigenteP = (x) => x && x.titulo && (!x.fecha || (String(x.fecha).length === 7 ? x.fecha >= hoy.slice(0, 7) : x.fecha >= hoy));
  const porFechaP = (a, b) => String(a.fecha || "9999").localeCompare(String(b.fecha || "9999"));
  const series = (P.series || []).filter(vigenteP).sort(porFechaP);
  // Caricaturas: películas y series animadas que no son anime
  const caric = (P.caricaturas || []).filter(vigenteP).sort(porFechaP);
  const porMes = {};
  for (const x of pelis) { const k = x.fecha ? x.fecha.slice(0, 7) : "pendiente"; (porMes[k] ||= []).push(x); }
  const mesTitulo = (k) => k === "pendiente" ? "Fecha por confirmar" : `${MES_LARGO[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
  // Reseñas: cada tarjeta abre una ventana con la reseña completa (public/proximamente.js).
  // El texto va en el HTML (oculto) para que Google también lo lea.
  const parrafos = (t) => String(t || "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("");
  const primeraFrase = (t) => { const p = String(t || "").split(/\n/)[0].trim(); const m = p.match(/^.{60,220}?[.!?](?=\s|$)/); return m ? m[0] : p.length > 200 ? p.slice(0, 197).replace(/\s+\S*$/, "") + "…" : p; };
  const fechaLarga = (f) => { const [y, m, d] = String(f || "").split("-").map(Number); return !m ? "Fecha por confirmar" : d ? `${d} de ${MES_LARGO[m - 1]} de ${y}` : `${MES_LARGO[m - 1]} de ${y}`; };
  const usados = new Set();
  const rvId = (t) => { let id = "rv-" + slugify(t).slice(0, 50), i = 2; while (usados.has(id)) id = `rv-${slugify(t).slice(0, 46)}-${i++}`; usados.add(id); return id; };
  const meta = (pares) => `<dl class="rv-meta">${pares.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
  const TIPOS = { peliculas: "Película", series: "Serie", caricaturas: "Caricatura", anime: "Anime" };
  // Plataformas para el filtro: «AMC / AMC+» cuenta como AMC+, «Adult Swim / HBO Max» como las dos
  const plataformas = (x) => [...new Set(String(x.plataforma || "Cines").split("/").map((s) => s.trim().replace(/^AMC$/, "AMC+")).filter(Boolean))];
  const tarjeta = ({ id, poster, titulo, badge, tag, tagCls = "", play = false, teaser, full, tipo, generos = [], plats = [], conResena = true }) => `<article class="ct-card rv-card" id="${id}" data-tipo="${tipo}" data-gen="${esc(generos.join("|"))}" data-plat="${esc(plats.join("|"))}">
  <button type="button" class="px-hit" aria-haspopup="dialog" aria-label="Leer la reseña de ${esc(titulo)}">
  <span class="ct-poster">${poster ? `<img src="${esc(poster)}" alt="${esc(titulo)}, póster" loading="lazy" decoding="async" width="360" height="540">` : `<span class="px-ph"><b>${esc(titulo)}</b></span>`}<span class="ct-badge">${esc(badge)}</span><span class="tp-tag${tagCls}">${esc(tag)}</span>${play ? `<span class="tp-play"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>` : ""}</span>
  <span class="px-kind k-${tipo}">${TIPOS[tipo]}</span><strong>${esc(titulo)}</strong>${teaser ? `<span class="px-desc">${esc(teaser)}</span>` : ""}<span class="px-more">${conResena ? "Leer reseña" : "Ver ficha"} →</span>
  </button>
  <div class="px-full" hidden>${full}</div>
</article>`;
  // Cada estreno: su tarjeta más lo que necesitan «Esta semana» y la lista por mes
  const entrada = (fecha, x, tipo, datos) => ({ fecha: String(fecha || ""), tipo, id: datos.id, titulo: x.titulo, poster: x.poster, donde: tipo === "anime" ? x.estudio || "" : x.plataforma || "Cines", generos: datos.generos, plats: datos.plats || [], html: tarjeta(datos) });
  const acciones = (links) => { const l = links.filter((x) => x && x.href); return l.length ? `<p class="rv-actions">${l.map((x, i) => `<a class="${i ? "rv-btn alt" : "rv-btn"}" href="${esc(x.href)}"${/^https?:/.test(x.href) ? ' target="_blank" rel="noopener"' : ""}>${x.txt}</a>`).join("")}</p>` : ""; };
  const peliCard = (x, seccion) => {
    const stream = /prime|netflix|disney|max|apple|streaming|paramount|peacock|hulu/i.test(x.plataforma || "");
    const [y] = String(x.fecha || "").split("-");
    const ext = x.enlace && /^https?:/.test(x.enlace);
    const tipo = x.tipo || "";
    const full = `<header class="rv-head">${x.poster ? `<img src="${esc(x.poster)}" alt="${esc(x.titulo)}, póster" loading="lazy" decoding="async" width="360" height="540">` : ""}<div>
  <p class="rv-kick">${esc(fechaLarga(x.fecha))} · ${esc(x.plataforma || "Cines")}</p><h2>${esc(x.titulo)}</h2>${x.descripcion ? `<p class="rv-dek">${esc(x.descripcion)}</p>` : ""}
  ${meta([["Estreno", fechaLarga(x.fecha)], ["Dónde", x.plataforma || "Cines"], ["Formato", tipo]])}</div></header>
  ${x.resena ? `<div class="rv-body"><h3>Reseña</h3>${parrafos(x.resena)}</div>` : ""}
  ${acciones([x.enlace && { href: x.enlace, txt: ext ? "▶ Ver tráiler ↗" : "Leer la nota completa →" }])}`;
    return entrada(x.fecha, x, seccion, { id: rvId(x.titulo), tipo: seccion, conResena: !!x.resena, generos: x.generos || [], plats: plataformas(x), poster: x.poster, titulo: x.titulo, badge: fechaCorta(x.fecha) + (y && String(x.fecha).length === 10 ? " " + y : ""), tag: x.plataforma || "Cines", tagCls: " px-plat" + (stream ? " stream" : ""), teaser: x.descripcion || primeraFrase(x.resena), full });
  };
  const T = TEMPORADA || {};
  const anime = (T.items || []).filter((x) => x && x.titulo && x.poster);
  // Anime: reseñas escritas a mano en content/resenas-anime.json (por número de AniList); si un título nuevo
  // todavía no tiene, se arma una ficha en español con los datos de AniList.
  const RA = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/resenas-anime.json"), "utf8")); } catch { return {}; } })();
  const GEN = { Action: "Acción", Adventure: "Aventura", Comedy: "Comedia", Drama: "Drama", Ecchi: "Ecchi", Fantasy: "Fantasía", Horror: "Terror", "Mahou Shoujo": "Chicas mágicas", Mecha: "Mecha", Music: "Música", Mystery: "Misterio", Psychological: "Psicológico", Romance: "Romance", "Sci-Fi": "Ciencia ficción", "Slice of Life": "Vida cotidiana", Sports: "Deportes", Supernatural: "Sobrenatural", Thriller: "Suspenso" };
  const FUENTE = { MANGA: "el manga", LIGHT_NOVEL: "la novela ligera", WEB_NOVEL: "la novela web", NOVEL: "la novela", VIDEO_GAME: "el videojuego", VISUAL_NOVEL: "la novela visual", GAME: "el juego", ORIGINAL: "", WEB_MANGA: "el manga web", MULTIMEDIA_PROJECT: "el proyecto multimedia" };
  const FUENTE_CORTA = { MANGA: "Manga", LIGHT_NOVEL: "Novela ligera", WEB_NOVEL: "Novela web", NOVEL: "Novela", VIDEO_GAME: "Videojuego", VISUAL_NOVEL: "Novela visual", GAME: "Juego", ORIGINAL: "Historia original", WEB_MANGA: "Manga web" };
  const anilistId = (x) => x.id || Number(String(x.enlace || "").match(/anime\/(\d+)/)?.[1]) || 0;
  const generosEs = (x) => (x.generos || []).map((g) => GEN[g] || g);
  // Géneros de AniList → los mismos del filtro
  const GEN_FILTRO = { Horror: "Terror", "Sci-Fi": "Ciencia ficción", Mecha: "Ciencia ficción", Fantasy: "Fantasía", "Mahou Shoujo": "Fantasía", Supernatural: "Fantasía", Action: "Acción y aventura", Adventure: "Acción y aventura", Sports: "Acción y aventura", Comedy: "Comedia", Romance: "Romance", Music: "Musical", Drama: "Drama y suspenso", Mystery: "Drama y suspenso", Psychological: "Drama y suspenso", Thriller: "Drama y suspenso" };
  const generosAnime = (x) => [...new Set((x.generos || []).map((g) => GEN_FILTRO[g]).filter(Boolean))];
  const fichaAuto = (x) => {
    const fuente = x.fuente === "ORIGINAL" ? "una historia original" : FUENTE[x.fuente] ? `${FUENTE[x.fuente]}${x.autor ? ` de ${x.autor}` : ""}` : "";
    const g = generosEs(x).map((t) => t.toLowerCase());
    return [`${x.formato === "Película" ? "Película" : x.secuela ? "Nueva temporada" : "Serie nueva"}${fuente ? ` basada en ${fuente}` : ""}${x.estudio ? `, producida por el estudio ${x.estudio}` : ""}${x.director ? ` y dirigida por ${x.director}` : ""}.`,
      g.length ? `Mezcla ${g.length > 1 ? g.slice(0, -1).join(", ") + " y " + g.at(-1) : g[0]}${x.estreno ? `, y se estrena el ${fechaLarga(x.estreno)}` : ""}.` : ""].filter(Boolean).join(" ");
  };
  const llamas = (n) => `<p class="rv-hype" aria-label="Expectativa: ${n} de 5"><span>Expectativa</span>${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}<b>${["", "Curiosidad", "Interesante", "Muy prometedor", "Muy esperado", "Imperdible"][n] || ""}</b></p>`;
  const animeCard = (x) => {
    const r = RA[anilistId(x)] || null;
    const g = generosEs(x);
    const full = `<header class="rv-head"><img src="${esc(x.poster)}" alt="${esc(x.titulo)}, póster del anime" loading="lazy" decoding="async" width="360" height="540"><div>
  <p class="rv-kick">${esc(fechaLarga(x.estreno))} · ${esc(x.secuela ? "Secuela" : x.formato === "Película" ? "Película" : "Estreno nuevo")}</p><h2>${esc(x.titulo)}</h2>
  ${g.length ? `<p class="rv-tags">${g.map((t) => `<span>${esc(t)}</span>`).join("")}</p>` : ""}
  ${meta([["Estreno", fechaLarga(x.estreno)], ["Estudio", x.estudio], ["Dirección", x.director], ["Basado en", FUENTE_CORTA[x.fuente] ? FUENTE_CORTA[x.fuente] + (x.autor && x.fuente !== "ORIGINAL" ? ` de ${x.autor}` : "") : ""], ["Formato", (x.formato === "ONA" ? "Serie de streaming" : x.formato) + (x.episodios ? ` · ${x.episodios} episodios` : "")]])}
  ${r?.hype ? llamas(r.hype) : ""}</div></header>
  <div class="rv-body"><h3>${r ? "Reseña" : "Ficha"}</h3>${r ? parrafos(r.resena) : `<p>${esc(fichaAuto(x))}</p>`}</div>
  ${r?.claves?.length ? `<div class="rv-claves"><h3>Por qué esperarlo</h3><ul>${r.claves.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div>` : ""}
  ${r?.ideal ? `<p class="rv-ideal"><b>Te va a gustar si…</b> ${esc(r.ideal)}</p>` : ""}
  ${acciones([x.trailer && { href: x.trailer, txt: "▶ Ver tráiler ↗" }, x.enlace && { href: x.enlace, txt: "Ficha en AniList ↗" }])}`;
    return entrada(x.estreno, x, "anime", { id: rvId(x.titulo), tipo: "anime", conResena: !!r, generos: generosAnime(x), poster: x.poster, titulo: x.titulo, badge: fechaCorta(x.estreno), tag: x.secuela ? "Secuela" : x.formato === "Película" ? "Película" : "Nuevo", tagCls: x.secuela ? " seq" : "", play: false, teaser: r ? r.gancho || primeraFrase(r.resena) : fichaAuto(x), full });
  };
  // Todo junto, por fecha; los que solo tienen mes van al final de ese mes
  const orden = (f) => !f ? "9999" : f.length === 7 ? f + "-99" : f;
  const todos = [...pelis.map((x) => peliCard(x, "peliculas")), ...series.map((x) => peliCard(x, "series")), ...caric.map((x) => peliCard(x, "caricaturas")),
    ...anime.filter((x) => !x.estreno || x.estreno.length < 10 || x.estreno >= hoy).map(animeCard)].sort((a, b) => orden(a.fecha).localeCompare(orden(b.fecha)));
  const meses = {};
  for (const e of todos) (meses[e.fecha ? e.fecha.slice(0, 7) : "pendiente"] ||= []).push(e);
  const cuenta = (tipo) => todos.filter((e) => e.tipo === tipo).length;
  // «Esta semana»: se mandan los de 30 días y el navegador deja los de los próximos 14 (public/proximamente.js),
  // así sigue bien aunque el sitio no se publique ese día.
  const limite = (n) => new Date(Date.parse(hoy) + n * 864e5).toISOString().slice(0, 10);
  const pronto = todos.filter((e) => e.fecha.length === 10 && e.fecha <= limite(30));
  const genUsados = ["Acción y aventura", "Ciencia ficción", "Comedia", "Drama y suspenso", "Fantasía", "Musical", "Romance", "Superhéroes", "Terror"].filter((g) => todos.some((e) => e.generos.includes(g)));
  const nPlat = {};
  for (const e of todos) for (const p of e.plats) nPlat[p] = (nPlat[p] || 0) + 1;
  const platUsadas = Object.keys(nPlat).sort((a, b) => (b === "Cines") - (a === "Cines") || a.localeCompare(b));
  write("proximamente/index.html", layout({
    title: "Próximamente", urlPath: "/proximamente/",
    description: "Estrenos que vienen: películas, series de televisión, caricaturas y anime, mes por mes.",
    head: `<link rel="stylesheet" href="/catalogo.css"><script src="/proximamente.js" defer></script>`,
    body: `${pageHead("Agenda", P.titulo || "Próximamente", P.subtitulo || "")}
${pronto.length ? `<section class="px-soon" id="pronto" aria-labelledby="px-soon-t"><h2 id="px-soon-t">Esta semana y la próxima</h2>
  <div class="px-soon-row">${pronto.map((e) => `<button type="button" class="px-soon-c" data-open="${e.id}" data-fecha="${e.fecha}"${e.fecha > limite(14) ? " hidden" : ""} aria-haspopup="dialog"><span class="px-soon-p">${e.poster ? `<img src="${esc(e.poster)}" sizes="76px" alt="${esc(e.titulo)}, póster" loading="lazy" decoding="async" width="76" height="114">` : ""}</span><span class="px-soon-x"><b class="px-left">${esc(fechaCorta(e.fecha))}</b><strong>${esc(e.titulo)}</strong><small>${TIPOS[e.tipo]}${e.donde ? ` · ${esc(e.donde)}` : ""}</small><small>${esc(fechaLarga(e.fecha))}</small></span></button>`).join("")}</div></section>` : ""}
<div class="px-bar" id="filtros">
  <nav class="px-tabs" aria-label="Tipo de estreno"><a href="#todo" data-t="" aria-current="true">Todo <i>${todos.length}</i></a><a href="#peliculas" data-t="peliculas">🎬 Películas <i>${cuenta("peliculas")}</i></a><a href="#series" data-t="series">📺 Series <i>${cuenta("series")}</i></a><a href="#caricaturas" data-t="caricaturas">🎨 Caricaturas <i>${cuenta("caricaturas")}</i></a><a href="#anime" data-t="anime">✨ Anime <i>${cuenta("anime")}</i></a></nav>
  <div class="px-sels"><label class="px-sel"><span>Género</span><select id="px-gen"><option value="">Todos</option>${genUsados.map((g) => `<option>${esc(g)}</option>`).join("")}</select></label>
  <label class="px-sel"><span>Dónde</span><select id="px-plat"><option value="">Todos</option>${platUsadas.map((p) => `<option>${esc(p)}</option>`).join("")}</select></label></div>
  <p class="px-status" id="px-status" role="status" hidden></p>
</div>
<div id="lista">
${Object.entries(meses).map(([k, l], i) => `<details class="ct ct-strip tp px-mes" id="mes-${k}"${i < 2 ? " open" : ""}><summary><h2 class="ct-title">${mesTitulo(k)}</h2><span class="px-n">${l.length} ${l.length === 1 ? "estreno" : "estrenos"}</span></summary>
  <div class="ct-grid">${l.map((e) => e.html).join("")}</div><button type="button" class="px-mas" hidden></button></details>`).join("\n") || `<p class="empty">Pronto agregaremos los próximos estrenos.</p>`}
</div>
<p class="px-vacio" id="px-vacio" hidden>No hay estrenos con esos filtros por ahora.</p>
<p class="px-fuente">Toca un póster para leer su reseña. Las listas se actualizan solas cada 4 horas; fuentes: Wikipedia, IMDb, <a href="https://www.tvmaze.com" target="_blank" rel="noopener">TVmaze</a> y <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a>.</p>
<dialog class="rv" id="rv" aria-label="Reseña"><button type="button" class="rv-x" aria-label="Cerrar">✕</button><div class="rv-c"></div></dialog>`,
  }));
  // Tienda (content/tienda.json)
  const TI = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/tienda.json"), "utf8")); } catch { return {}; } })();
  // Lo disponible primero; lo vendido al final (en el orden del panel)
  const prods = (TI.productos || []).filter((x) => x && x.titulo && x.slug).map((x, i) => [x, i]).sort((a, b) => (a[0].vendido === true) - (b[0].vendido === true) || a[1] - b[1]).map(([x]) => x);
  const precio = (x) => x.precio ? `${esc(x.moneda || "₡")}${String(Math.round(Number(x.precio))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}` : "Consultar";
  const contacto = TI.contacto || {};
  // En WhatsApp, el mensaje llega ya escrito con el nombre del artículo y su enlace
  const contactoUrl = (x) => /wa\.me\//.test(contacto.enlace || "") ? `${contacto.enlace}?text=${encodeURIComponent(`¡Hola! Me interesa «${x.titulo}» (${x.vendido ? "" : precio(x).replace(/&#\d+;|&\w+;/g, "")}) que vi en tu tienda: ${baseUrl}/tienda/${x.slug}/`)}` : contacto.enlace;
  const waIcon = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.1-1.2-.2-.2-.5-.3Z"/></svg>`;
  const btn = (x) => x.vendido ? `<span class="sh-sold">Vendido</span>` : contacto.enlace ? `<a class="button sh-buy${/wa\.me\//.test(contacto.enlace) ? " wa" : ""}" href="${esc(contactoUrl(x))}" target="_blank" rel="noopener">${/wa\.me\//.test(contacto.enlace) ? waIcon : ""}${esc(contacto.texto || "Me interesa")}</a>` : "";
  // «Cómo comprar»: WhatsApp → SINPE Móvil → entrega (content/tienda.json › pago)
  const pago = TI.pago || {};
  const sinpeNum = String(pago.sinpe || "").replace(/\D/g, "");
  const comoComprar = sinpeNum ? `<section class="sh-how" aria-label="Cómo comprar"><h2>Cómo comprar</h2><ol>
  <li><strong>Escríbeme por WhatsApp</strong><span>Toca «${esc(contacto.texto || "Me interesa")}» y te confirmo que está disponible.</span></li>
  <li><strong>Paga por SINPE Móvil</strong><span>Al <b class="sh-sinpe">${esc(pago.sinpe)}</b> <button type="button" class="sh-copy-num" data-copiar="${esc(sinpeNum)}">Copiar número</button></span></li>
  <li><strong>Recibe tu artículo</strong><span>${esc(pago.entrega || "Coordinamos la entrega por WhatsApp.")}</span></li>
</ol></section>` : "";
  const card = (x) => `<a class="sh-card${x.vendido ? " sold" : ""}" href="/tienda/${esc(x.slug)}/">
  <span class="sh-img"${x.imagenes?.[0] ? ` style="--bg:url('${esc(x.imagenes[0])}')"` : ""}>${x.imagenes?.[0] ? `<img src="${esc(x.imagenes[0])}" alt="${esc(x.titulo)}" loading="lazy" decoding="async">` : ""}${x.vendido ? `<span class="sh-flag">Vendido</span>` : ""}</span>
  <span class="sh-info"><small>${esc(x.estado || "")}</small><strong>${esc(x.titulo)}</strong>${x.subtitulo ? `<em>${esc(x.subtitulo)}</em>` : ""}<b class="sh-price">${precio(x)}</b></span>
</a>`;
  write("tienda/index.html", layout({
    title: "Tienda", urlPath: "/tienda/", image: "/og-tienda.jpg",
    description: TI.subtitulo || "La tienda de Robert's World.",
    body: `${pageHead("Tienda", TI.titulo || "Tienda", TI.subtitulo || "")}
${(() => { const v = prods.filter((x) => x.vendido).length, d = prods.length - v; return v && d ? `<div class="sh-filtros" role="toolbar" aria-label="Filtrar productos"><button type="button" class="chip" data-sh="*" aria-pressed="false">Todos <small>${prods.length}</small></button><button type="button" class="chip" data-sh="disp" aria-pressed="true">Disponibles <small>${d}</small></button><button type="button" class="chip" data-sh="sold" aria-pressed="false">Vendidos <small>${v}</small></button></div>` : ""; })()}
${prods.some((x) => !x.vendido) ? comoComprar : ""}
${prods.length ? `<section class="sh-grid">${prods.map(card).join("")}</section>` : `<div class="shop-soon"><span class="shop-ico" aria-hidden="true">🛒</span><h2>Estamos preparando algo especial</h2><p>Muy pronto vas a encontrar aquí figuras y coleccionables.</p></div>`}`,
  }));
  for (const x of prods) {
    const imgs = x.imagenes || [];
    const prodLd = { "@context": "https://schema.org", "@type": "Product", name: x.titulo, description: String(x.descripcion || x.subtitulo || x.titulo).replace(/[*_#>\[\]]/g, "").slice(0, 500),
      ...(imgs.length ? { image: imgs.map((u) => u.startsWith("http") ? u : baseUrl + u) } : {}),
      ...(x.precio ? { offers: { "@type": "Offer", url: `${baseUrl}/tienda/${x.slug}/`, priceCurrency: (x.moneda || "₡") === "₡" ? "CRC" : "USD", price: Math.round(Number(x.precio)), availability: x.vendido ? "https://schema.org/SoldOut" : "https://schema.org/InStock", itemCondition: /nuev|sellad/i.test(x.estado || "") ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition", seller: PUBLISHER } } : {}) };
    write(`tienda/${x.slug}/index.html`, layout({
      title: x.titulo, urlPath: `/tienda/${x.slug}/`, image: imgs[0], head: ldJson(prodLd) + ldJson(migas([["Inicio", "/"], ["Tienda", "/tienda/"], [x.titulo, `/tienda/${x.slug}/`]])),
      description: `${x.titulo}. ${x.estado || ""}. ${x.vendido ? "Vendido" : precio(x)}.`,
      body: `<nav class="crumbs"><a href="/tienda/">← Volver a la Tienda</a></nav>
<article class="sh-prod">
  <div class="sh-gallery">${imgs.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(x.titulo)}${imgs.length > 1 ? ` (foto ${i + 1})` : ""}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async"></a>`).join("") || `<div class="sh-noimg"><span aria-hidden="true">📷</span>Foto muy pronto</div>`}</div>
  <div class="sh-side">
    <p class="kicker">${esc(x.estado || "En venta")}</p>
    <h1>${esc(x.titulo)}</h1>
    ${x.subtitulo ? `<p class="sh-sub">${esc(x.subtitulo)}</p>` : ""}
    <div class="sh-pricebox"><b>${x.vendido ? "Vendido" : precio(x)}</b>${x.precioNota && !x.vendido ? `<span>${esc(x.precioNota)}</span>` : ""}</div>
    ${(x.destacados || []).length ? `<ul class="sh-points">${x.destacados.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
    ${btn(x)}
    ${!x.vendido && contacto.nota ? `<p class="sh-contact">${esc(contacto.nota)}</p>` : ""}
    ${!x.vendido ? comoComprar : ""}
  </div>
  <div class="sh-body prose">
    ${md(x.descripcion || "")}
    ${(x.incluye || []).length ? `<h2>Qué incluye</h2><ol class="sh-list">${x.incluye.map((d) => `<li>${esc(d)}</li>`).join("")}</ol>` : ""}
    ${x.aviso ? `<div class="sh-warn"><strong>Detalle a tomar en cuenta</strong>${md(x.aviso)}</div>` : ""}
    ${(x.referencias || []).length ? `<h2>Fotos de referencia</h2><p>Para ver cada figura en detalle, estas galerías muestran la línea completa:</p><ul>${x.referencias.map((r) => `<li><a href="${esc(r.enlace)}" target="_blank" rel="noopener">${esc(r.texto)} ↗</a></li>`).join("")}</ul>` : ""}
  </div>
</article>`,
    }));
  }
}

// Videojuegos: tops de Nintendo, PlayStation y Steam + recomps (content/juegos.json, se actualiza con scripts/juegos.mjs)
{
  const J = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/juegos.json"), "utf8")); } catch { return {}; } })();
  const fechaLarga = (f) => { const [y, m, d] = String(f || "").split("-").map(Number); return m ? `${d} ${MESES[m - 1]} ${y}` : ""; };
  const dias = (f) => (Date.now() - new Date(f + "T12:00:00Z")) / 864e5;
  const top = (key, cls, icon) => {
    const T = J[key]; const items = (T?.items || []).filter((x) => x && x.titulo).slice(0, 5);
    if (!items.length) return "";
    return `<section id="${key}" class="gm-top ${cls}">
  <div class="gm-head"><span class="gm-ico" aria-hidden="true">${icon}</span><div><h2>${esc(T.titulo)}</h2>${T.fuente ? `<p>${esc(T.fuente)}</p>` : ""}</div></div>
  <ol class="gm-row">${items.map((x, i) => { const tag = x.enlace ? "a" : "div"; return `<li><${tag} class="gm-card"${x.enlace ? ` href="${esc(x.enlace)}" target="_blank" rel="noopener"` : ""}><span class="gm-cover">${x.imagen ? `<img src="${esc(x.imagen)}" alt="" loading="lazy" decoding="async" width="460" height="690">` : ""}<b class="gm-rank">${i + 1}</b></span><strong>${esc(x.titulo)}</strong></${tag}></li>`; }).join("")}</ol>
</section>`;
  };
  const R = J.recomps || {};
  // Variedad: se alternan las consolas (el avance más reciente de cada una primero) en vez de amontonar las de N64
  const avances = (() => {
    const grupos = new Map();
    for (const a of (R.avances || []).filter((a) => a && a.juego && a.consola !== "Herramienta" && !a.inactivo)) {
      const k = a.consola || "Otra"; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(a);
    }
    // Puntos = novedades + demanda (los calcula scripts/juegos.mjs); si no hay, se usa la fecha
    const fecha = (a) => a.fechaVersion || a.actividad || "";
    const pts = (a) => a.puntos ?? 0;
    const cmp = (a, b) => (pts(b) - pts(a)) || fecha(b).localeCompare(fecha(a));
    const gs = [...grupos.values()].map((g) => g.sort(cmp));
    const out = [];
    while (out.length < 16 && gs.some((g) => g.length)) {
      gs.sort((a, b) => (a[0] && b[0] ? cmp(a[0], b[0]) : a[0] ? -1 : 1));
      for (const g of gs) if (g.length && out.length < 16) out.push(g.shift());
    }
    return out;
  })();
  const recomps = avances.length ? `<section id="recomps" class="gm-recomps">
  <div class="archive-head"><h2 class="rule-title">${esc(R.titulo || "Recomps")}</h2></div>
  ${R.intro ? `<p class="gm-intro">${esc(R.intro)}</p>` : ""}
  <div class="gm-rgrid">${avances.map((a) => { const f = a.fechaVersion || a.actividad; const nuevo = f && dias(f) <= 14; return `<a class="gm-rc${a.imagen ? " has-img" : ""}" href="${esc(a.enlace)}" target="_blank" rel="noopener">
    ${a.imagen ? `<span class="gm-rc-img"><img src="${esc(a.imagen)}" alt="${esc(a.juego)}" loading="lazy" decoding="async" width="460" height="690"></span>` : ""}<span class="gm-rc-txt">
    <span class="gm-rc-top"><span class="gm-con">${esc(a.consola || "")}</span>${(a.ganadas7 || 0) >= 25 ? `<span class="gm-new hot" title="+${a.ganadas7} estrellas esta semana">🔥 En tendencia</span>` : nuevo ? `<span class="gm-new">Nuevo</span>` : ""}</span>
    <strong>${esc(a.juego)}</strong>
    <span class="gm-rc-meta">${a.version ? `Versión <b>${esc(a.version)}</b> · ${esc(fechaLarga(a.fechaVersion))}` : `Último avance: ${esc(fechaLarga(a.actividad))}`}</span>
    <span class="gm-rc-foot"><span>★ ${a.estrellas || 0}</span><span>Ver en GitHub ↗</span></span>
  </span></a>`; }).join("")}</div>
  <p class="gm-note">Se actualiza solo cada día: descubre proyectos nuevos, los ordena por novedades y popularidad, y oculta los que llevan más de un año sin actividad.</p>
</section>` : "";
  const notas = posts.filter((p) => p.tags.some((t) => /videojuego|recomp|gaming|nintendo|playstation|steam/i.test(t))).slice(0, 6);
  write("videojuegos/index.html", layout({
    title: "Videojuegos", urlPath: "/videojuegos/",
    description: "Top 5 de Nintendo, PlayStation 5 y Steam, y las novedades de los recomps.",
    body: `${pageHead("Sección", J.titulo || "Videojuegos", J.subtitulo || "")}
<nav class="px-tabs" aria-label="Secciones"><a href="#nintendo">Nintendo</a><a href="#playstation">PlayStation 5</a><a href="#steam">Steam</a><a href="#recomps">Recomps</a>${notas.length ? `<a href="#noticias">Noticias</a>` : ""}</nav>
<div class="gm-tops">${top("nintendo", "nin", "🎮")}${top("playstation", "ps", "🎮")}${top("steam", "stm", "🖥️")}</div>
${recomps}
${notas.length ? `<section id="noticias" class="archive"><div class="archive-head"><h2 class="rule-title">Noticias de videojuegos</h2></div><div class="cards">${notas.map(postCard).join("")}</div></section>` : ""}`,
  }));
}

// Aviso de contenido sensible (Wallpapers): verificación de edad antes de mostrar las imágenes.
// La elección se recuerda en el navegador (localStorage «rw-edad»).
const gateHead = (clave = "rw-edad") => `<script>try{if(localStorage.getItem("rw-edad")!=="ok"||localStorage.getItem(${JSON.stringify(clave)})!=="ok")document.documentElement.classList.add("gate")}catch(e){document.documentElement.classList.add("gate")}</script>`;
const GATE_HEAD = gateHead();
// Aviso propio de una galería (campo «aviso» del .json): mismo formato que el general, con su propia clave
const avisoTxt = (a, l) => `<div class="ag-txt" lang="${l}"${l === "en" ? " hidden" : ""}>
      <h2${l === "es" ? ' id="ag-t"' : ""}>${esc(a.titulo)}</h2>
      ${(a.parrafos || []).map((t) => `<p>${md(t).replace(/^<p>|<\/p>\s*$/g, "")}</p>`).join("")}
      ${(a.puntos || []).length ? `<ul>${a.puntos.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
      <p class="ag-q">${md(a.pregunta).replace(/^<p>|<\/p>\s*$/g, "")}</p>
      <div class="ag-btns"><button type="button" class="button ag-ok">${esc(a.boton)}</button><a class="ag-no" href="/">${l === "es" ? "Salir" : "Leave"}</a></div>
      <small>${l === "es" ? "Recordaremos tu elección en este navegador." : "We'll remember your choice in this browser."}</small>
    </div>`;
const gateBox = (completo, aviso) => `<div class="age-gate${completo ? " full" : ""}" role="dialog" aria-modal="${completo}" aria-labelledby="ag-t" data-clave="${aviso ? esc(aviso.clave) : "rw-edad"}">
  <div class="ag-card">
    <div class="ag-top"><span class="ag-ico" aria-hidden="true">18+</span>
      <div class="ag-lang" role="group" aria-label="Idioma / Language"><button type="button" data-l="es" aria-pressed="true">ES</button><button type="button" data-l="en" aria-pressed="false">EN</button></div></div>
    ${aviso ? avisoTxt(aviso.es, "es") + avisoTxt(aviso.en, "en") : `    <div class="ag-txt" lang="es">
      <h2 id="ag-t">Aviso de contenido sensible</h2>
      <p>Esta galería contiene <strong>ilustraciones y arte digital con alto contenido sensual</strong>: personajes con ropa reveladora, lencería, trajes ajustados y poses provocativas. Algunas imágenes pueden incluir <strong>desnudez parcial</strong>.</p>
      <ul>
        <li>Es arte de ficción, en su mayoría creado con inteligencia artificial por creadores de contenido.</li>
        <li>Todos los personajes representados son adultos.</li>
        <li>No es apto para menores de edad ni recomendable para verlo en el trabajo o en lugares públicos.</li>
      </ul>
      <p class="ag-q">Al continuar, confirmas que tienes <strong>18 años o más</strong> y que deseas ver este contenido.</p>
      <div class="ag-btns"><button type="button" class="button ag-ok">Tengo 18 años o más, ver galería</button><a class="ag-no" href="/">Salir</a></div>
      <small>Recordaremos tu elección en este navegador.</small>
    </div>
    <div class="ag-txt" lang="en" hidden>
      <h2>Sensitive content warning</h2>
      <p>This gallery contains <strong>illustrations and digital art with highly sensual content</strong>: characters in revealing outfits, lingerie, tight suits and provocative poses. Some images may include <strong>partial nudity</strong>.</p>
      <ul>
        <li>This is fictional art, mostly created with artificial intelligence by content creators.</li>
        <li>All characters depicted are adults.</li>
        <li>Not suitable for minors, and not recommended for viewing at work or in public places.</li>
      </ul>
      <p class="ag-q">By continuing, you confirm that you are <strong>18 years of age or older</strong> and wish to view this content.</p>
      <div class="ag-btns"><button type="button" class="button ag-ok">I'm 18 or older, view gallery</button><a class="ag-no" href="/">Leave</a></div>
      <small>We'll remember your choice in this browser.</small>
    </div>`}
  </div>
</div>
<script>(function(){
  var gates=document.querySelectorAll(".age-gate");
  function lang(l){gates.forEach(function(g){g.querySelectorAll(".ag-txt").forEach(function(t){t.hidden=t.lang!==l});g.querySelectorAll(".ag-lang button").forEach(function(b){b.setAttribute("aria-pressed",b.dataset.l===l)})});try{localStorage.setItem("rw-edad-lang",l)}catch(e){}}
  var pref;try{pref=localStorage.getItem("rw-edad-lang")}catch(e){}
  lang(pref||(/^es/i.test(navigator.language||"es")?"es":"en"));
  document.querySelectorAll(".ag-lang button").forEach(function(b){b.addEventListener("click",function(){lang(b.dataset.l)})});
  document.querySelectorAll(".ag-ok").forEach(function(b){b.addEventListener("click",function(){try{localStorage.setItem("rw-edad","ok");localStorage.setItem(b.closest(".age-gate").dataset.clave,"ok")}catch(e){}document.documentElement.classList.remove("gate")})});
})()</script>`;

// Personajes: galería + ficha en /wallpapers/<slug>/ (content/personajes/*.json)
const PERSONAJES = (() => {
  const dir = path.join(ROOT, "content", "personajes");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); } catch { return null; } })
    .filter((p) => p && p.nombre && p.slug && p.ocultar !== true)
    .map((p) => ({ ...p, categoria: p.categoria || p.nombre, portada: p.portada || (wallpapers.find((w) => w.cat === (p.categoria || p.nombre)) || {}).url || "" }))
    // Primero la galería con el wallpaper publicado más recientemente
    .map((p) => ({ ...p, reciente: (wallpapers.find((w) => w.cat === p.categoria) || {}).fecha || "" }))
    .sort((a, b) => b.reciente.localeCompare(a.reciente) || a.nombre.localeCompare(b.nombre, "es"));
})();
const thumbDe = (u) => (wallpapers.find((w) => w.url === u) || {}).thumb || u;
const pjCard = (p) => `<a class="pj-card" href="/wallpapers/${esc(p.slug)}/"><span class="pj-img" style="--bg:url('${esc(thumbDe(p.portada))}')"><img src="${esc(thumbDe(p.portada))}" alt="${esc(p.nombre)}" loading="lazy" decoding="async"></span><span class="pj-txt"><small>${esc(p.franquicia || "")}</small><strong>${esc(p.nombre)}</strong><em>${plural(wallpapers.filter((w) => w.cat === p.categoria).length, "wallpaper", "wallpapers")} · Ver galería →</em></span></a>`;
for (const p of PERSONAJES) {
  const walls = wallpapers.filter((w) => w.cat === p.categoria); // ya vienen de lo más nuevo a lo más viejo
  write(`wallpapers/${p.slug}/index.html`, layout({
    title: `${p.nombre}: wallpapers y ficha`, urlPath: `/wallpapers/${p.slug}/`, image: p.portada,
    description: `${p.nombre} (${p.franquicia || ""}): ficha del personaje y ${walls.length} wallpapers en alta calidad para descargar.`,
    // adulto: avisa a Google (SafeSearch) que esta galería es para adultos, para que no filtre el resto del sitio
    head: (p.adulto ? '<meta name="rating" content="adult">\n' : "") + gateHead(p.aviso ? p.aviso.clave : undefined) + GALERIA_JS, bodyClass: "gated",
    body: `${gateBox(true, p.aviso)}<nav class="crumbs"><a href="/descargas/">Descargas</a> / <a href="/wallpapers/">Wallpapers</a></nav>
<article class="pj">
  <div class="pj-hero">
    <a class="pj-hero-img" href="${esc(p.portada)}" target="_blank" rel="noopener" style="--bg:url('${esc(thumbDe(p.portada))}')"><img src="${esc(thumbDe(p.portada))}" alt="${esc(p.nombre)}, ${esc(p.franquicia || "")}" fetchpriority="high" decoding="async"></a>
    <div class="pj-side">
      <p class="kicker">${esc(p.franquicia || "Personaje")}</p>
      <h1>${esc(p.nombre)}</h1>
      ${p.japones ? `<p class="pj-jp" lang="ja">${esc(p.japones)}</p>` : ""}
      ${p.frase ? `<p class="pj-frase">${esc(p.frase)}</p>` : ""}
      ${(p.datos || []).length ? `<dl class="pj-ficha">${p.datos.filter((d) => d && d.dato).map((d) => `<div><dt>${esc(d.dato)}</dt><dd>${esc(d.valor || "")}</dd></div>`).join("")}</dl>` : ""}
    </div>
  </div>
  ${p.descripcion ? `<div class="pj-body prose">${md(p.descripcion)}</div>` : ""}
  ${p.tituloLista && (p.apariciones || []).length ? `<h2 class="rule-title">${esc(p.tituloLista || "Apariciones")}</h2><ul class="pj-apps">${p.apariciones.map((a) => `<li>${esc(a)}</li>`).join("")}</ul>` : ""}
  <h2 class="rule-title">Galería · ${plural(walls.length, "wallpaper", "wallpapers")}</h2>
  ${wallFilters(walls, p.estilos || {}, p.ambientes || {})}
  <section class="wall-grid pj-walls${p.sinTitulos ? " sin-titulos" : ""}">${walls.map(wallFig).join("")}</section>
  <p class="pj-nota">${p.nota ? esc(p.nota) : "Las imágenes son arte original de creadores de contenido, en su mayoría hecho con inteligencia artificial. Cuando traen la firma de su autor, la conservamos y la indicamos como crédito. Los derechos pertenecen a sus creadores; aquí solo mejoramos la resolución, la nitidez y el color."}</p>
</article>`,
  }));
}

// 7F: página propia del crossover (Final Fantasy VII × NieR: Automata). Usa el aviso de edad de «Hechas por mí»
// porque muestra imágenes de esa galería.
const PAGINAS_EXTRA = [];
{
  // /7f/: la sección de 7F, el personaje propio de RBonillaF. Textos en content/7f.json (editables desde /admin).
  const H = PERSONAJES.find((p) => p.slug === "hechas-por-mi");
  const art = posts.find((p) => p.slug === "7f-crossover");
  const w7 = H ? wallpapers.filter((w) => w.cat === H.categoria && w.ambiente === "7f") : [];
  const F = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/7f.json"), "utf8")); } catch { return null; } })();
  if (H && w7.length && F) {
    const galeria = `/wallpapers/hechas-por-mi/?ambiente=7f`;
    // Imagen en tamaño medio (content/images/7f/7f-<n>.webp); si no existe, la miniatura del wallpaper
    const wDe = (base) => w7.find((w) => w.url.includes(base + ".")) || wallpapers.find((w) => w.url.includes(base + "."));
    const img = (base) => {
      const n = (base.match(/(\d+)$/) || [])[1];
      const local = n && fs.existsSync(path.join(ROOT, "content", "images", "7f", `7f-${n}.webp`)) ? `/images/7f/7f-${n}.webp` : "";
      const w = wDe(base);
      return { src: local || (w ? w.thumb || w.url : ""), alt: w ? w.title : "7F", w, vertical: w && w.dim ? w.dim.h > w.dim.w : false };
    };
    const parrafos = (t) => String(t || "").split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join("");
    const movil = w7.filter((w) => w.formato !== "pc"), pc = w7.filter((w) => w.formato === "pc");
    const VARS = (F.variantes && F.variantes.length ? F.variantes : [{ id: "original", nombre: "Original YoRHa" }, { id: "tifa", nombre: "Modelo Tifa" }, { id: "eve", nombre: "Modelo 2B/EVE" }, { id: "maiden", nombre: "Variante Maiden" }]).filter((v) => v && v.id);
    for (const w of w7) if (!VARS.some((v) => v.id === w.variante)) w.variante = VARS[0].id; // sin variante → Original
    const hero = img(F.expediente?.imagen || "robertsworld_hechas-por-mi424");
    const infl = F.influencias || [];
    const ficha = [["Designación", F.designacion || "YoRHa No. 7 Type F"], ["Origen", infl.map((i) => i.nombre).join(" · ")], ["Modelos", "Original YoRHa · Tifa · 2B/EVE · Maiden"], ["Proyecto", "PROJECT REBIRTH"], ["Creador", "RBonillaF 🇨🇷"]];
    const desc = `7F es mi personaje original: una androide que combina a 2B, Tifa Lockhart, EVE y Maiden. Su historia en capítulos, el expediente del diseño y ${w7.length} wallpapers para celular y PC.`;
    const exp = F.expediente || { puntos: [] };
    const nav = [["f7-influencias", "Las cuatro almas"], ["f7-expediente", "Expediente"], ["f7-historia", "Historia"], ["f7-galeria", "Galería"], ["f7-proceso", "Cómo se hizo"]];

    PAGINAS_EXTRA.push(["/7f/", w7[0].fecha ? w7[0].fecha.slice(0, 10) : ""]);
    write("7f/index.html", layout({
      title: "7F: la androide que une a 2B, Tifa, EVE y Maiden", urlPath: "/7f/", image: art?.cover || hero.src, description: desc,
      head: (H.adulto ? '<meta name="rating" content="adult">\n' : "") + gateHead(H.aviso ? H.aviso.clave : undefined) + GALERIA_JS + `<script src="/7f.js" defer></script>`
        + ldJson({ "@context": "https://schema.org", "@type": "CollectionPage", name: "7F", description: desc, url: `${baseUrl}/7f/`, inLanguage: "es", creator: { "@type": "Person", name: "RBonillaF" } }),
      bodyClass: "gated f7-page",
      body: `${gateBox(true, H.aviso)}
<div class="f7-boot" hidden aria-hidden="true"><div class="f7-boot-in">${(F.arranque || []).map((l, i) => `<p style="--i:${i}">${esc(l)}</p>`).join("")}<span class="f7-boot-bar"></span><small>Toca para continuar</small></div></div>
<nav class="crumbs"><a href="/wallpapers/">Wallpapers</a> / <a href="/wallpapers/hechas-por-mi/">Hechas por mí</a> / 7F</nav>
<article class="f7 f7x">
  <header class="f7-hero">
    <figure class="f7-img" style="--bg:url('${esc(hero.src)}');aspect-ratio:${hero.w && hero.w.dim ? `${hero.w.dim.w} / ${hero.w.dim.h}` : "4 / 5"}"><img src="${esc(hero.src)}" alt="${esc(hero.alt)}" fetchpriority="high" decoding="async"></figure>
    <div class="f7-side">
      <p class="kicker">Personaje original · ${infl.map((i) => esc(i.nombre)).join(" × ")}</p>
      <h1>${esc(F.titulo || "7F")}</h1>
      <p class="f7-sub">${esc(F.designacion || "")}</p>
      <p class="f7-lema">${esc(F.lema || "")}</p>
      <p class="f7-frase">${esc(F.intro || "")}</p>
      <dl class="pj-ficha">${ficha.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <p class="f7-acts"><a class="button" href="#f7-historia">Leer su historia</a><a class="button alt" href="#f7-galeria">Ver los ${w7.length} wallpapers</a></p>
    </div>
  </header>

  <nav class="f7-nav" aria-label="Secciones de 7F">${nav.map(([id, t], i) => `<a href="#${id}"><span>0${i + 1}</span>${t}</a>`).join("")}</nav>

  <section id="f7-influencias" class="f7-sec">
    <p class="f7-tag">// Archivo 01 · Origen</p>
    <h2>Las cuatro almas de 7F</h2>
    <p class="f7-lead">7F no es una copia de nadie: toma una parte esencial de cuatro guerreras y las une en una sola. Esto es lo que aporta cada una, y por qué está ahí.</p>
    <div class="f7-almas">${infl.map((x) => { const im = img(x.imagen); return `
      <article class="f7-alma" style="--c:${esc(x.color || "#c0392b")}">
        <span class="f7-alma-img" style="--bg:url('${esc(im.src)}')"><img src="${esc(im.src)}" alt="${esc(im.alt)}" loading="lazy" decoding="async"></span>
        <div class="f7-alma-txt"><p class="f7-alma-saga">${esc(x.saga)}</p><h3>${esc(x.nombre)}</h3>
        <p><strong>Aporta:</strong> ${esc(x.aporta)}</p><p class="f7-alma-pq">${esc(x.por_que)}</p></div>
      </article>`; }).join("")}</div>
    <p class="f7-siete"><strong>¿Por qué «7»?</strong> Tifa viene de Final Fantasy <b>VII</b>, EVE pertenece al <b>7.º Escuadrón</b> y su historia empieza en <b>Eidos 7</b>. 7F es la séptima unidad de PROJECT REBIRTH: el número que une a todas.</p>
  </section>

  <section id="f7-expediente" class="f7-sec">
    <p class="f7-tag">// Archivo 02 · Diseño</p>
    <h2>Expediente del diseño</h2>
    <p class="f7-lead">Toca cada punto de la imagen para ver de dónde viene cada detalle del diseño original.</p>
    <div class="f7-exp">
      <figure class="f7-exp-img"><img src="${esc(hero.src)}" alt="${esc(hero.alt)}" loading="lazy" decoding="async">
        ${(exp.puntos || []).map((p, i) => `<button type="button" class="f7-dot" style="left:${+p.x}%;top:${+p.y}%" data-i="${i}" aria-controls="f7-p${i}" aria-label="${esc(p.titulo)}">${i + 1}</button>`).join("")}
      </figure>
      <ol class="f7-exp-list">${(exp.puntos || []).map((p, i) => `<li id="f7-p${i}" data-i="${i}"><button type="button" class="f7-exp-h" data-i="${i}"><span class="f7-n">${i + 1}</span><strong>${esc(p.titulo)}</strong><em>${esc(p.origen)}</em></button><p>${esc(p.texto)}</p></li>`).join("")}</ol>
    </div>
  </section>

  <section id="f7-historia" class="f7-sec f7-historia">
    <p class="f7-tag">// Archivo 03 · Registros de misión</p>
    <h2>La historia de 7F</h2>
    ${(F.capitulos || []).map((c) => { const ims = (c.imagenes || []).map(img).filter((x) => x.src); return `
    <section class="f7-cap${ims.length > 1 ? "" : " solo"}">
      <header class="f7-cap-h"><span class="f7-cap-n">${esc(c.numero)}</span><div><p class="f7-reg">${esc(c.registro)}</p><h3>${esc(c.titulo)}</h3><p class="f7-mod">${esc(c.modelo)}</p></div></header>
      <div class="f7-cap-body">
        <div class="f7-cap-txt">${parrafos(c.texto)}</div>
        <div class="f7-cap-imgs n${Math.min(ims.length, 3)}">${ims.map((x) => `<figure class="f7-ci${x.vertical ? " v" : ""}" style="--bg:url('${esc(x.src)}')"><img src="${esc(x.src)}" alt="${esc(x.alt)}" loading="lazy" decoding="async"></figure>`).join("")}</div>
      </div>
    </section>`; }).join("")}
    ${F.monologo ? `<blockquote class="f7-mono"><p class="f7-tag">// Transmisión recuperada · Unidad 7F</p>${String(F.monologo).split("\n").map((l, i) => `<span style="--i:${i}">${esc(l)}</span>`).join("")}</blockquote>` : ""}
  </section>

  <section id="f7-galeria" class="f7-sec">
    <p class="f7-tag">// Archivo 04 · Galería</p>
    <h2>Wallpapers de 7F</h2>
    <p class="f7-lead">Todas en alta resolución y con mi firma. Cada variante de 7F tiene su propia galería: escoge una y si las quieres para la computadora o para el celular.</p>
    <div class="f7-tabs f7-vars" role="tablist" aria-label="Variante">${VARS.map((v, i) => `<button type="button" role="tab" class="chip" data-f7var="${v.id}" aria-selected="${i === 0}">${esc(v.nombre)} <small>${w7.filter((w) => w.variante === v.id).length}</small></button>`).join("")}</div>
    <div class="f7-tabs" role="tablist" aria-label="Formato">
      <button type="button" role="tab" class="chip" data-f7tab="pc" aria-selected="true">🖥️ Para PC</button>
      <button type="button" role="tab" class="chip" data-f7tab="movil" aria-selected="false">📱 Para celular</button>
    </div>
    ${VARS.map((v, i) => ["pc", "movil"].map((f) => { const ws = (f === "pc" ? pc : movil).filter((w) => w.variante === v.id); return `<section id="f7-g-${v.id}-${f}" class="wall-grid pj-walls f7-g" role="tabpanel" aria-label="${esc(v.nombre)}, ${f === "pc" ? "para PC" : "para celular"}"${i === 0 && f === "pc" ? "" : " hidden"}>${ws.length ? ws.map(wallFig).join("") : `<p class="f7-vacio">Todavía no hay wallpapers de ${esc(v.nombre)} ${f === "pc" ? "para PC" : "para celular"}. Pronto habrá más.</p>`}</section>`; }).join("")).join("\n    ")}
    <p class="f7-mas"><a class="button alt" href="${galeria}">Ver 7F en la galería de Hechas por mí →</a></p>
  </section>

  <section id="f7-proceso" class="f7-sec">
    <p class="f7-tag">// Archivo 05 · Proceso</p>
    <h2>Cómo se hizo 7F</h2>
    <ol class="f7-time">${(F.proceso || []).map((p) => `<li><time>${esc(p.fecha)}</time><strong>${esc(p.titulo)}</strong><p>${esc(p.texto)}</p></li>`).join("")}</ol>
    ${F.herramientas ? `<p class="f7-tools">${esc(F.herramientas)}</p>` : ""}
    ${art ? `<p class="f7-mas"><a class="button alt" href="${art.url}">Lee cómo nació la idea →</a></p>` : ""}
  </section>

  ${KOFI ? `<aside class="f7-kofi"><p><strong>¿Te gusta 7F?</strong> Cada imagen lleva horas de trabajo. Si quieres apoyar para que su historia siga creciendo, puedes invitarme un café.</p><a class="button" href="${esc(KOFI)}" target="_blank" rel="noopener">${KOFI_CUP} Invítame un café en Ko-fi</a></aside>` : ""}
  <p class="pj-nota">7F es un personaje propio creado por RBonillaF con inteligencia artificial, como homenaje de fan y sin fines comerciales. 2B y NieR: Automata, y Tifa Lockhart y Final Fantasy VII, son marcas de Square Enix; EVE y Stellar Blade, de Shift Up y Sony Interactive Entertainment; Sword Maiden y Goblin Slayer, de Kumo Kagyu, SB Creative y sus licenciatarios.</p>
</article>`,
    }));
  }
}

// Compartir: /w/<id>/ muestra en WhatsApp, Facebook, etc. el logo del sitio (no la imagen, por el aviso de edad) y lleva a la persona
// a su galería con el visor abierto (después del aviso de edad, si todavía no lo aceptó).
{
  const vistos = new Set();
  for (const p of PERSONAJES) for (const w of wallpapers.filter((x) => x.cat === p.categoria)) {
    if (vistos.has(w.id)) throw new Error(`Dos wallpapers con el mismo enlace para compartir: ${w.id}`);
    vistos.add(w.id);
    const url = `${baseUrl}/w/${w.id}/`, destino = `/wallpapers/${p.slug}/#w=${w.id}`, desc = `Wallpaper de la galería ${p.nombre} en ${site.title}. Descárgalo gratis en alta calidad.`;
    write(`w/${w.id}/index.html`, `<!DOCTYPE html>
<html lang="${site.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(w.title)} · ${esc(site.title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex, follow">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(site.title)}"><meta property="og:locale" content="es_CR">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(w.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${baseUrl}/og-default.jpg"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Logo de ${esc(site.title)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${baseUrl}/og-default.jpg">
<script>location.replace(${JSON.stringify(destino)})</script>
</head><body><p><a href="${esc(destino)}">Ver el wallpaper en la galería ${esc(p.nombre)}</a></p></body></html>`);
  }
}

// Wallpapers (índice): personajes, recién agregados, favoritos y otros fondos
{
  const catsPj = new Set(PERSONAJES.map((p) => p.categoria));
  const recientes = [...wallpapers].filter((w) => catsPj.has(w.cat)).sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || b.mtime - a.mtime).slice(0, 12);
  const otros = wallpapers.filter((w) => !catsPj.has(w.cat));
  const favData = JSON.stringify(wallpapers.map((w) => ({ i: w.id, u: w.url, t: w.thumb, n: w.title, c: w.cat }))).replace(/</g, "\\u003c");
  write("wallpapers/index.html", layout({
    title: "Wallpapers", urlPath: "/wallpapers/",
    description: "Fondos de pantalla en alta calidad para celular y PC: galerías de personajes de anime y videojuegos.",
    head: GATE_HEAD + GALERIA_JS, bodyClass: "gated",
    body: `${gateBox(true)}<nav class="crumbs"><a href="/descargas/">← Volver a Descargas</a></nav>
${pageHead("Descargas", "Wallpapers", `${wallpapers.length} fondos de pantalla en alta calidad para tu celular y tu PC. Casi todos son arte original de creadores de contenido hecho con IA; cuando el autor firma, lo indicamos como crédito.`)}
${PERSONAJES.length ? `<section class="pj-strip"><h2 class="rule-title">Galerías de personajes</h2><div class="pj-grid big">${PERSONAJES.map(pjCard).join("")}</div></section>` : ""}
<section id="favoritos" class="wall-sec" hidden><h2 class="rule-title">❤ Mis favoritos</h2><div class="wall-grid fav-grid"></div></section>
<script type="application/json" id="wall-data">${favData}</script>`,
  }));
}

// Descargas: catálogo de series (content/series) + archivos (content/descargas)
const dlItem = (d) => `
<article class="dl">
  <div class="dl-ext">${esc(d.ext.slice(0, 4))}</div>
  <div class="dl-body">
    <h2>${esc(d.title)}</h2>
    ${d.description ? `<p>${esc(d.description)}</p>` : ""}
    <div class="meta">${[d.category, d.version && `v${d.version}`, d.size, fmtDate(d.date)].filter(Boolean).map(esc).join("<span>·</span>")}</div>
    ${d.html ? `<details><summary>Más información</summary><div class="prose">${d.html}</div></details>` : ""}
  </div>
  <a class="button dl-go" href="${esc(d.file)}"${d.local ? " download" : ' target="_blank" rel="noopener"'}>${tileSvg("descargas")}<span>Descargar</span></a>
</article>`;
write("descargas/index.html", layout({
  title: "Descargas", urlPath: "/descargas/",
  description: "Catálogo de descargas: anime clásico, caricaturas y recursos gratis para descargar: wallpapers, guías y plantillas.",
  head: GATE_HEAD + '<link rel="stylesheet" href="/catalogo.css">',
  body: `${pageHead("Recursos", "Descargas", "Acá tienes todas aquellas series que nunca nos cansaremos de volver a ver, y fondos de pantalla en alta calidad. ¡Que los disfrutes!")}
<nav class="px-tabs dl-tabs" role="tablist" aria-label="Secciones"><a href="#anime" role="tab" aria-selected="true">📼 Anime</a>${CARICATURAS.length ? `<a href="#caricaturas" role="tab" aria-selected="false">📺 Caricaturas</a>` : ""}<a href="#wallpapers" role="tab" aria-selected="false">🖼️ Wallpapers</a></nav>
<section id="anime" class="px-sec">
${recentRow(ANIME, { esc })}
${catalogSection(ANIME, { esc, titulo: "Catálogo de anime" })}
</section>
${CARICATURAS.length ? `<section id="caricaturas" class="px-sec">
${recentRow(CARICATURAS, { esc, id: "cc" })}
${catalogSection(CARICATURAS, { esc, id: "cc", titulo: "Catálogo de caricaturas" })}
</section>` : ""}
${wallpapers.length ? `<section id="wallpapers" class="px-sec dl-walls">${gateBox(false)}
  <div class="archive-head"><h2 class="rule-title">Wallpapers</h2><a class="more" href="/wallpapers/">Ver todos (${wallpapers.length}) →</a></div>
  ${PERSONAJES.length ? `<div class="pj-grid">${PERSONAJES.map(pjCard).join("")}</div>` : ""}
  
</section>` : ""}
<script>
(() => {
  const tabs = [...document.querySelectorAll(".dl-tabs a")];
  const show = (id) => {
    if (!document.getElementById(id)) id = "anime";
    for (const t of tabs) {
      const on = t.hash === "#" + id;
      t.setAttribute("aria-selected", on);
      document.getElementById(t.hash.slice(1)).hidden = !on;
    }
  };
  tabs.forEach((t) => t.addEventListener("click", (e) => { e.preventDefault(); history.replaceState(null, "", t.hash); show(t.hash.slice(1)); }));
  show(location.hash.slice(1));
})();
</script>
${downloads.length ? `<section class="dl-files"><h2 class="rule-title">Archivos</h2>
<div class="dl-list">${downloads.map(dlItem).join("")}</div></section>` : ""}`,
}));
const seriesOut = renderSeries(SERIES, { esc, write, slugify, md, downloads, wallpapers, dlItem, baseUrl,
  layout: (o) => layout({ ...o, head: '<link rel="stylesheet" href="/catalogo.css">' + (o.head || "") }) });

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
// Página sin conexión (la muestra la app instalada cuando no hay internet)
write("offline/index.html", layout({
  title: "Sin conexión", urlPath: "/offline/",
  description: "No hay conexión a internet.",
  head: '<meta name="robots" content="noindex">',
  body: `<section class="offline"><p class="kicker">Sin conexión</p><h1>Parece que no hay internet</h1><p class="dek">Revisa tu conexión y vuelve a intentarlo. Las páginas que ya visitaste se pueden abrir sin internet.</p><p><button class="button" type="button" onclick="location.reload()">Reintentar</button></p></section>`,
}));

write("404.html", layout({
  title: "Página no encontrada", urlPath: "/404.html",
  body: `${pageHead("Error 404", "Esta página se perdió en el multiverso.", "Puede que la dirección esté mal escrita o que el artículo se haya movido.")}<p><a class="button" href="/">Volver al inicio</a></p>`,
}));

// Índice de búsqueda
write("search.json", JSON.stringify(posts.map((p) => ({ t: p.title, d: p.description, g: p.tags, h: postRow(p) }))));

// Índice del buscador global (lupa del encabezado): artículos, descargas, tienda y próximos estrenos.
{
  const readJson = (f) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content", f), "utf8")); } catch { return {}; } };
  const TI = readJson("tienda.json"), PX = readJson("proximamente.json");
  const items = [
    ...posts.map((p) => ({ k: "Artículo", t: p.title, s: p.description, u: p.url, i: p.cover || "", x: p.tags.join(" "), d: fmtDate(p.date) })),
    ...SERIES.map((s) => ({ k: "Descarga", t: s.title, s: [s.tipo, s.anioTexto || s.anio, s.estudio].filter(Boolean).join(" · "), u: `/descargas/${s.slug}/`, i: s.thumb || "", x: [s.original, ...s.generos, s.descripcion].join(" "), p: 1 })),
    ...(TI.productos || []).filter((x) => x && x.titulo && x.slug).map((x) => ({ k: "Tienda", t: x.titulo, s: [x.subtitulo, x.vendido ? "Vendido" : x.estado].filter(Boolean).join(" · "), u: `/tienda/${x.slug}/`, i: x.imagenes?.[0] || "", x: [x.descripcion, x.marca, x.categoria].filter(Boolean).join(" ") })),
    ...(PX.caricaturas || []).filter((x) => x && x.titulo).map((x) => ({ k: "Caricatura", t: x.titulo, s: [x.plataforma, x.fecha && fechaCorta(x.fecha)].filter(Boolean).join(" · "), u: "/proximamente/#caricaturas", i: x.poster || "", x: x.descripcion || "", p: 1 })),
    ...(PX.series || []).filter((x) => x && x.titulo).map((x) => ({ k: "Serie", t: x.titulo, s: [x.plataforma, x.fecha && fechaCorta(x.fecha)].filter(Boolean).join(" · "), u: "/proximamente/#series", i: x.poster || "", x: x.descripcion || "", p: 1 })),
    ...(PX.peliculas || []).filter((x) => x && x.titulo).map((x) => ({ k: "Estreno", t: x.titulo, s: [x.plataforma, x.fecha && fechaCorta(x.fecha)].filter(Boolean).join(" · "), u: "/proximamente/#peliculas", i: x.poster || "", x: x.descripcion || "", p: 1 })),
  ];
  const temas = [...new Set(posts.flatMap((p) => p.tags))].slice(0, 10).map((t) => ({ t, u: `/tags/${slugify(t)}/` }));
  write("buscar.json", JSON.stringify({ items, temas }));
}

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

// Sobre mí / enlaces (content/enlaces.json)
{
  const E = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/enlaces.json"), "utf8")); } catch { return {}; } })();
  const TI = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/tienda.json"), "utf8")); } catch { return {}; } })();
  const enVenta = (TI.productos || []).filter((x) => x && x.titulo && !x.vendido).length;
  const nombre = E.nombre || site.author || site.title;
  const ini = nombre.replace(/[^A-Za-zÁÉÍÓÚÑ]/g, "").slice(0, 2).toUpperCase();
  const ext = (u) => /^https?:/.test(u || "");
  const isWa = (u) => /wa\.me\//.test(u || "");
  // Facebook e Instagram muestran su logo real en vez del emoji.
  const brand = (u) => /facebook\.com\//.test(u || "") ? "facebook" : /instagram\.com\//.test(u || "") ? "instagram" : "";
  const waIco = `<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2s.2-1.1.1-1.2-.2-.2-.5-.3Z"/></svg>`;
  const links = (E.enlaces || []).filter((l) => l && l.texto && l.enlace);
  const stats = [
    [posts.length, posts.length === 1 ? "artículo" : "artículos", "/articulos/"],
    [SERIES.filter((s) => !s.ocultar).length, "títulos en el catálogo", "/descargas/"],
    [enVenta, enVenta === 1 ? "artículo en venta" : "artículos en venta", "/tienda/"],
  ].filter(([n]) => n > 0 && E.estadisticas !== false);
  // Redes que ya tienen su propia tarjeta no se repiten como iconito abajo.
  const sameUrl = (a, b) => String(a || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "").toLowerCase() === String(b || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "").toLowerCase();
  const socials = Object.entries(site.social || {}).filter(([, h]) => h && !links.some((l) => sameUrl(l.enlace, h)));
  // Mi colección (content/coleccion.json): fotos originales en content/images/coleccion/, sin recomprimir.
  const C = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "content/coleccion.json"), "utf8")); } catch { return {}; } })();
  const piezas = (C.piezas || []).filter((x) => x && x.categoria && (x.fotos || []).some((f) => f && f.src));
  for (const x of piezas) for (const f of x.fotos) if (f.src && !String(f.alt || "").trim()) throw new Error(`coleccion.json: la foto ${f.src} de «${x.titulo || "sin título"}» no tiene descripción (alt)`);
  const cats = [...(C.categorias || []).map((c) => c.nombre), ...piezas.map((x) => x.categoria)].filter((c, i, a) => c && a.indexOf(c) === i && piezas.some((x) => x.categoria === c));
  const catInfo = Object.fromEntries((C.categorias || []).map((c) => [c.nombre, c]));
  const fotoDim = (src) => localImg(src);
  const coleccion = !piezas.length ? "" : `<section class="col" id="coleccion" aria-labelledby="col-t">
  <div class="col-head">
    <p class="kicker">Coleccionismo</p>
    <h2 id="col-t">${esc(C.titulo || "Mi colección")}</h2>
    ${C.intro ? `<div class="col-intro">${md(C.intro)}</div>` : ""}
  </div>
  <div class="col-filters" role="toolbar" aria-label="Filtrar colección por línea">
    <button type="button" class="chip" data-v="*" aria-pressed="true">Todas <small>${piezas.length}</small></button>
    ${cats.map((c) => `<button type="button" class="chip" data-v="${esc(c)}" aria-pressed="false">${catInfo[c]?.icono ? `${esc(catInfo[c].icono)} ` : ""}${esc(c)} <small>${piezas.filter((x) => x.categoria === c).length}</small></button>`).join("")}
  </div>
  ${cats.map((c) => `<div class="col-cat" data-cat="${esc(c)}">
    <h3>${catInfo[c]?.icono ? `<span aria-hidden="true">${esc(catInfo[c].icono)}</span> ` : ""}${esc(c)}</h3>
    ${catInfo[c]?.descripcion ? `<p class="col-desc">${esc(catInfo[c].descripcion)}</p>` : ""}
    <div class="col-grid">${piezas.filter((x) => x.categoria === c).map((x) => { const fs0 = x.fotos.filter((f) => f && f.src); const d = fotoDim(fs0[0].src); return `
      <figure class="col-item" data-fotos="${esc(JSON.stringify(fs0.map((f) => ({ s: f.src, a: f.alt }))))}" data-title="${esc(x.titulo || "")}"${x.instagram ? ` data-ig="${esc(x.instagram)}"` : ""}>
        <a href="${esc(fs0[0].src)}" target="_blank" rel="noopener"><img src="${esc(fs0[0].src)}" alt="${esc(fs0[0].alt)}" loading="lazy" decoding="async"${d ? ` width="${d.w}" height="${d.h}"` : ""}>${fs0.length > 1 ? `<span class="col-n" title="${fs0.length} fotos">⧉ ${fs0.length}</span>` : ""}</a>
        ${x.titulo ? `<figcaption>${esc(x.titulo)}</figcaption>` : ""}
      </figure>`; }).join("")}
    </div>
  </div>`).join("\n  ")}
  ${C.instagram ? `<p class="col-ig"><a class="button" href="${esc(C.instagram)}" target="_blank" rel="noopener">Ver más en Instagram ↗</a></p>` : ""}
</section>
<script src="/coleccion.js" defer></script>`;
  // (La colección ya no sale como botón en la lista de enlaces; sigue más abajo en la página)
  write("enlaces/index.html", layout({
    title: E.titulo || "Sobre mí", urlPath: "/enlaces/", image: E.foto || undefined,
    description: `${nombre}: ${String(E.bio || site.description).replace(/[*_#\[\]()]/g, "").split("\n")[0]}`,
    body: `<section class="me">
  <div class="me-card">
    <div class="me-avatar">${E.foto ? `<img src="${esc(E.foto)}" alt="${esc(E.fotoAlt || nombre)}" width="240" height="240">` : `<span aria-hidden="true">${esc(ini)}</span>`}</div>
    <p class="kicker">${esc(E.titulo || "Sobre mí")}</p>
    <h1>${esc(nombre)}</h1>
    ${E.lema || E.ubicacion ? `<p class="me-sub">${[E.lema, E.ubicacion ? `📍 ${E.ubicacion}` : ""].filter(Boolean).map(esc).join(" · ")}</p>` : ""}
    ${E.bio ? `<div class="me-bio prose">${md(E.bio)}</div>` : ""}
    ${(E.intereses || []).length ? `<ul class="me-tags">${E.intereses.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    ${stats.length ? `<div class="me-stats">${stats.map(([n, l, h]) => `<a href="${h}"><b>${n}</b><span>${esc(l)}</span></a>`).join("")}</div>` : ""}
  </div>
  <nav class="me-links" aria-label="Enlaces">
    ${links.map((l) => `<a class="me-link${l.destacado ? " hot" : ""}${isWa(l.enlace) ? " wa" : ""}" href="${esc(l.enlace)}"${ext(l.enlace) ? ' target="_blank" rel="noopener"' : ""}>
      <span class="me-ico${brand(l.enlace) ? ` ${brand(l.enlace)}` : ""}" aria-hidden="true">${isWa(l.enlace) ? waIco : brand(l.enlace) ? svg(brand(l.enlace)).replace(/width="18" height="18"/, 'width="22" height="22"') : esc(l.icono || "🔗")}</span>
      <span class="me-txt"><strong>${esc(l.texto)}</strong>${l.descripcion ? `<small>${esc(l.descripcion)}</small>` : ""}</span>
      <span class="me-go" aria-hidden="true">${ext(l.enlace) ? "↗" : "→"}</span>
    </a>`).join("\n    ")}
    ${socials.length ? `<div class="me-socials">${socials.map(([k, h]) => `<a href="${esc(h)}" aria-label="${k}" rel="me noopener" target="_blank">${svg(k)}</a>`).join("")}</div>` : ""}
  </nav>
</section>
${coleccion}`,
  }));
}

// Sitemap y robots
const day = (d) => d.toISOString().slice(0, 10);
const latest = posts[0] ? day(posts[0].date) : "";
const tiendaUrls = (() => { try { return (JSON.parse(fs.readFileSync(path.join(ROOT, "content/tienda.json"), "utf8")).productos || []).filter((x) => x && x.titulo && x.slug).map((x) => [`/tienda/${x.slug}/`, ""]); } catch { return []; } })();
const urls = [
  ["/", latest], ["/articulos/", latest], ["/wallpapers/", ""], ...PERSONAJES.map((p) => [`/wallpapers/${p.slug}/`, ""]), ["/descargas/", ""], ...seriesOut.urls.map((u) => [u, ""]),
  ...SECTIONS.map((s) => [`/${s.slug}/`, ""]),
  ["/proximamente/", ""],
  ["/videojuegos/", ""],
  ["/tienda/", ""], ...tiendaUrls,
  ["/enlaces/", ""],
  ...PAGINAS_EXTRA,
  ...posts.map((p) => [p.url, day(p.date)]),
  ...tagsSorted.map(([k, t]) => [`/tags/${k}/`, day(t.posts[0].date)]),
  ...serieUrls,
];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, m]) => `<url><loc>${baseUrl}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ""}</url>`).join("\n")}
</urlset>`);
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: ${baseUrl}/sitemap.xml\n`);

console.log(`✔ ${site.title}: ${posts.length} artículos, ${tagMap.size} temas, ${wallpapers.length} wallpapers, ${downloads.length} descargas → dist/`);
if (imgWarnings.length) console.warn(`⚠ Imágenes de baja calidad (se verán borrosas o estiradas):
${imgWarnings.map((w) => "  - " + w).join("\n")}`);

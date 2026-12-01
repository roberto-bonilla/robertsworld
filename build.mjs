// Robert's World — generador del blog.
// Uso: node build.mjs   →  crea la carpeta dist/ lista para publicar.
// No necesita instalar nada: solo Node.js 18 o superior.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { marked } from "./lib/marked.esm.js";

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

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dest, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

// Front matter sencillo:  clave: valor   /   tags: [uno, dos]
function parseFile(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: raw };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.startsWith("[") && v.endsWith("]")) {
      v = v.slice(1, -1).split(",").map((t) => t.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    } else {
      v = v.replace(/^["']|["']$/g, "");
      if (v === "true") v = true; else if (v === "false") v = false;
    }
    data[kv[1].toLowerCase()] = v;
  }
  return { data, body: m[2] };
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
<meta name="theme-color" content="#5b4cf0">
${head}
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="/rss.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/styles.css">
<script>try{const t=localStorage.getItem("theme");if(t)document.documentElement.dataset.theme=t}catch(e){}</script>
</head>
<body>
<a class="skip" href="#main">Saltar al contenido</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/"><span class="brand-mark">R</span><span>${esc(site.title)}</span></a>
    <nav class="nav">
      <a href="/">Inicio</a>
      <a href="/tags/">Temas</a>
      <a href="/about/">Sobre mí</a>
      <button class="theme-toggle" type="button" aria-label="Cambiar tema claro/oscuro">
        <svg class="i-sun" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <svg class="i-moon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>
      </button>
    </nav>
  </div>
</header>
<main id="main" class="wrap">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-inner">
    <p>© ${new Date().getFullYear()} ${esc(site.title)} · Hecho con café y curiosidad.</p>
    <div class="socials">${socials}<a href="/rss.xml" aria-label="RSS">${svg("rss")}</a></div>
  </div>
</footer>
<script src="/theme.js" defer></script>
</body>
</html>`;
}

const tagLinks = (tags) =>
  tags.map((t) => `<a class="tag" href="/tags/${slugify(t)}/">#${esc(t)}</a>`).join("");

// Degradado estable por artículo para las portadas sin imagen.
const gradients = [
  ["#6d5dfc", "#c86dd7"], ["#f2546d", "#ff9a6b"], ["#12b5a5", "#4f8cff"], ["#ff7eb3", "#7f6bff"],
  ["#3b82f6", "#22d3ee"], ["#f59e0b", "#ef4f6f"], ["#8b5cf6", "#3bb4f2"], ["#14b8a6", "#6d5dfc"],
];
const pick = (s) => gradients[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % gradients.length];
const coverHtml = (p) => {
  if (p.cover) return `<a class="card-cover" href="${p.url}" tabindex="-1" aria-hidden="true"><img src="${esc(p.cover)}" alt="" loading="lazy"></a>`;
  const [c1, c2] = pick(p.slug);
  return `<a class="card-cover placeholder" href="${p.url}" tabindex="-1" aria-hidden="true" style="--c1:${c1};--c2:${c2}"><span>#${esc(p.tags[0] || "blog")}</span></a>`;
};

const postCard = (p) => `
<article class="card">
  ${coverHtml(p)}
  <div class="card-body">
    <div class="meta"><time datetime="${p.date.toISOString().slice(0, 10)}">${fmtDate(p.date)}</time><span>·</span><span>${p.minutes} min de lectura</span></div>
    <h2><a href="${p.url}">${esc(p.title)}</a></h2>
    <p>${esc(p.description)}</p>
    <div class="tags">${tagLinks(p.tags)}</div>
  </div>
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
    const text = body.replace(/```[\s\S]*?```/g, "").replace(/[#>*_`\[\]()!-]/g, " ");
    const words = text.split(/\s+/).filter(Boolean).length;
    const plain = text.replace(/\s+/g, " ").trim();
    return {
      file: f,
      slug: slugify(slug),
      title: data.title || slug,
      description: data.description || plain.slice(0, 160) + (plain.length > 160 ? "…" : ""),
      date, tags,
      cover: data.cover || "",
      html: md(body),
      minutes: Math.max(1, Math.round(words / 220)),
      url: `/posts/${slugify(slug)}/`,
    };
  })
  .filter(Boolean)
  .sort((a, b) => b.date - a.date);

// ---------- generar ----------
fs.rmSync(OUT, { recursive: true, force: true });
copyDir(path.join(ROOT, "public"), OUT);
copyDir(path.join(ROOT, "content", "images"), path.join(OUT, "images"));

// Inicio con paginación
const per = site.postsPerPage || 10;
const pages = Math.max(1, Math.ceil(posts.length / per));
for (let i = 0; i < pages; i++) {
  const slice = posts.slice(i * per, (i + 1) * per);
  const urlPath = i === 0 ? "/" : `/page/${i + 1}/`;
  const prev = i === 0 ? "" : i === 1 ? "/" : `/page/${i}/`;
  const next = i + 1 < pages ? `/page/${i + 2}/` : "";
  const hero = i === 0 ? `
<section class="hero">
  <p class="eyebrow">Blog de tecnología y cultura geek</p>
  <h1>${esc(site.title)}</h1>
  <p class="lead">${esc(site.description)}</p>
  <label class="search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="search" type="search" placeholder="Buscar artículos…  (tecla /)" aria-label="Buscar artículos" autocomplete="off"></label>
</section>` : `<h1 class="page-title">Artículos · página ${i + 1}</h1>`;
  const body = `${hero}
<section class="list" id="post-list">${slice.map(postCard).join("") || `<p class="empty">Aún no hay artículos. ¡Pronto!</p>`}</section>
<p class="empty" id="no-results" hidden>No encontré artículos con esa búsqueda.</p>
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
    <div class="meta"><time datetime="${p.date.toISOString().slice(0, 10)}">${fmtDate(p.date)}</time><span>·</span><span>${p.minutes} min de lectura</span></div>
    <h1>${esc(p.title)}</h1>
    <p class="lead">${esc(p.description)}</p>
    <div class="tags">${tagLinks(p.tags)}</div>
  </header>
  ${p.cover ? `<img class="post-cover" src="${esc(p.cover)}" alt="">` : ""}
  <div class="prose">${p.html}</div>
  <footer class="post-footer">
    <p>¿Te gustó? Compártelo: <a href="https://x.com/intent/post?url=${encodeURIComponent(baseUrl + p.url)}&text=${encodeURIComponent(p.title)}" target="_blank" rel="noopener">X</a> · <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(baseUrl + p.url)}" target="_blank" rel="noopener">Facebook</a> · <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(p.title + " " + baseUrl + p.url)}" target="_blank" rel="noopener">WhatsApp</a></p>
    <nav class="post-nav">
      ${older ? `<a href="${older.url}"><small>← Anterior</small><span>${esc(older.title)}</span></a>` : "<span></span>"}
      ${newer ? `<a class="right" href="${newer.url}"><small>Siguiente →</small><span>${esc(newer.title)}</span></a>` : "<span></span>"}
    </nav>
  </footer>
</article>
${rel.length ? `<section class="related"><h2>También te puede interesar</h2><div class="related-list">${rel.map((r) => `<a href="${r.url}"><small>${fmtDate(r.date)}</small><span>${esc(r.title)}</span></a>`).join("")}</div></section>` : ""}`;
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
  body: `<h1 class="page-title">Temas</h1>
<div class="tag-cloud">${tagsSorted.map(([k, t]) => `<a class="tag big" href="/tags/${k}/">#${esc(t.name)} <span>${t.posts.length}</span></a>`).join("") || "<p class='empty'>Aún no hay temas.</p>"}</div>`,
}));
for (const [k, t] of tagsSorted) {
  write(`tags/${k}/index.html`, layout({
    title: `#${t.name}`, urlPath: `/tags/${k}/`,
    body: `<p class="eyebrow"><a href="/tags/">Temas</a></p><h1 class="page-title">#${esc(t.name)}</h1>
<section class="list">${t.posts.map(postCard).join("")}</section>`,
  }));
}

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
  body: `<section class="hero"><p class="eyebrow">Error 404</p><h1>Esta página se perdió en el multiverso.</h1><p class="lead">Puede que la dirección esté mal escrita o que el artículo se haya movido.</p><p><a class="button" href="/">Volver al inicio</a></p></section>`,
}));

// Índice de búsqueda
write("search.json", JSON.stringify(posts.map((p) => ({ t: p.title, d: p.description, g: p.tags, h: postCard(p) }))));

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
  ["/", latest], ["/about/", ""], ["/tags/", latest],
  ...posts.map((p) => [p.url, day(p.date)]),
  ...tagsSorted.map(([k, t]) => [`/tags/${k}/`, day(t.posts[0].date)]),
];
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([u, m]) => `<url><loc>${baseUrl}${u}</loc>${m ? `<lastmod>${m}</lastmod>` : ""}</url>`).join("\n")}
</urlset>`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);

console.log(`✔ ${site.title}: ${posts.length} artículos, ${tagMap.size} temas → dist/`);

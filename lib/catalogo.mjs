// Catálogo de series en /descargas/: cuadrícula de pósters con buscador, letras A–Z, filtros y orden,
// y una página por serie con su ficha, tráiler, navegación por la saga y tus descargas propias.
// Cada serie es content/series/<serie>.json (panel → «Catálogo de series»).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

// Fecha en que se agregó la serie: el campo «agregado» o, si no existe, el primer commit del archivo.
function addedDate(file, d) {
  if (d.agregado && !isNaN(new Date(d.agregado))) return new Date(d.agregado);
  try {
    const out = execFileSync("git", ["log", "--diff-filter=A", "--follow", "--format=%aI", "--", file], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n").pop();
    if (out) return new Date(out);
  } catch {}
  return fs.statSync(file).mtime;
}

export function loadSeries({ ROOT, slugify }) {
  const dir = path.join(ROOT, "content", "series");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const file = path.join(dir, f);
    let d;
    try { d = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")); }
    catch (e) { console.warn(`  ⚠ content/series/${f}: no se pudo leer (${e.message})`); continue; }
    if (d.ocultar === true || !d.title) continue;
    const poster = d.poster || "";
    // Miniatura liviana para las cuadrículas (content/images/series/mini/<póster>.webp), si existe.
    const mini = poster ? `/images/series/mini/${path.basename(poster).replace(/\.[^.]+$/, "")}.webp` : "";
    out.push({
      slug: slugify(d.slug || f.replace(/\.json$/, "")),
      title: d.title, original: d.original || "", tipo: d.tipo || "TV Anime",
      categoria: String(d.categoria || "").toLowerCase() === "caricaturas" ? "caricaturas" : "anime",
      anio: Number(d.anio) || null, anioTexto: String(d.anioTexto || "").trim(), orden: Number(d.orden) || null, episodios: Number(d.episodios) || null, estado: d.estado || "",
      generos: Array.isArray(d.generos) ? d.generos.filter(Boolean) : [], estudio: d.estudio || "",
      poster, thumb: mini && fs.existsSync(path.join(ROOT, "content", mini)) ? mini : poster,
      banner: d.banner || "", descripcion: d.descripcion || "", trailer: d.trailer || "",
      wallpapers: String(d.wallpapers || "").toLowerCase().trim(), destacado: d.destacado === true,
      added: addedDate(file, d),
    });
  }
  // «Nuevo»: las 6 más recientes agregadas en los últimos 21 días.
  const cutoff = Date.now() - 21 * 864e5;
  [...out].sort((a, b) => b.added - a.added).slice(0, 6).forEach((s) => { s.nuevo = s.added.getTime() > cutoff; });
  return out.sort((a, b) => (b.destacado - a.destacado) || a.title.localeCompare(b.title, "es"));
}

const letterOf = (t) => { const c = t.normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Tarjeta de póster (se usa en el catálogo, la portada y «De la misma saga»).
const MESES_C = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// «Subido el 4 dic»: texto de respaldo; el script de la franja lo cambia a «hace 2 días» en el navegador.
const subidoTag = (s) => `<span class="ct-up" data-up="${s.added.getTime()}">Subido el ${s.added.getDate()} ${MESES_C[s.added.getMonth()]}</span>`;
const UP_SCRIPT = `<script>(function(){var n=Date.now();document.querySelectorAll(".ct-up[data-up]").forEach(function(e){var d=Math.floor((n-+e.dataset.up)/864e5);if(d<0||d>60)return;e.textContent=d<1?"Subido hoy":d<2?"Subido ayer":d<7?"Subido hace "+d+" días":d<14?"Subido hace 1 semana":"Subido hace "+Math.floor(d/7)+" semanas";e.removeAttribute("data-up");});})();</script>`;

export function posterCard(s, esc, extra = "", { subido = false } = {}) {
  return `<a class="ct-card" href="/descargas/${s.slug}/"${extra}>
  <span class="ct-poster">${s.thumb ? `<img src="${esc(s.thumb)}" alt="${esc(s.title)}" loading="lazy" decoding="async" width="360" height="540">` : ""}<span class="ct-badge">${esc(s.tipo)}</span>${s.nuevo ? `<span class="ct-new">Nuevo</span>` : ""}</span>
  <strong>${esc(s.title)}</strong>${s.anio ? `<span class="ct-year">${esc(s.anioTexto || String(s.anio))}</span>` : ""}${subido ? subidoTag(s) : ""}
</a>`;
}

// Los títulos subidos más recientemente (sin `excepto`).
export const recientes = (S, cantidad = 8, excepto = null) => [...S].filter((s) => s !== excepto).sort((a, b) => b.added - a.added).slice(0, cantidad);

// Fila «Recién subidos» (página de Descargas).
export function recentRow(S, { esc, titulo = "Recién subidos", cantidad = 8, id = "ct" }) {
  if (!S.length) return "";
  return `<section class="ct ct-strip ct-recent" aria-labelledby="${id}r-title">
  <div class="ct-top"><h2 id="${id}r-title" class="ct-title">${esc(titulo)}</h2><a class="ct-all" href="#${id}-title" data-sort-new>Ver por fecha en el catálogo ↓</a></div>
  <div class="ct-row">${recientes(S, cantidad).map((s) => posterCard(s, esc, "", { subido: true })).join("")}</div>
</section>${UP_SCRIPT}`;
}

export function catalogSection(S, { esc, id = "ct", titulo = "Catálogo de descargas" }) {
  if (!S.length) return "";
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const tipos = uniq(S.map((s) => s.tipo)).sort();
  const generos = uniq(S.flatMap((s) => s.generos)).sort((a, b) => a.localeCompare(b, "es"));
  const anios = uniq(S.map((s) => s.anio)).sort((a, b) => b - a);
  const estados = uniq(S.map((s) => s.estado)).sort();
  const have = new Set(S.map((s) => letterOf(s.title)));
  const letters = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const sel = (name, label, opts) => `<label class="ct-sel"><span>${label}:</span><select data-f="${name}"><option value="">Todos</option>${opts.map((o) => `<option value="${esc(String(o))}">${esc(String(o))}</option>`).join("")}</select></label>`;
  const card = (s, i) => posterCard(s, esc, ` data-i="${i}" data-l="${letterOf(s.title)}" data-t="${esc(norm(`${s.title} ${s.original}`))}" data-tipo="${esc(s.tipo)}" data-gen="${esc(s.generos.join("|"))}" data-anio="${s.anio || ""}" data-estado="${esc(s.estado)}" data-add="${s.added.getTime()}"`);
  return `<section class="ct" aria-labelledby="${id}-title">
  <div class="ct-top">
    <h2 id="${id}-title" class="ct-title">${esc(titulo)} <span class="ct-count">${S.length} títulos</span></h2>
    <label class="ct-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Buscar por nombre…" aria-label="Buscar en el catálogo" autocomplete="off"></label>
  </div>
  <div class="ct-letters" role="group" aria-label="Filtrar por letra">${letters.map((l) => `<button type="button" data-letter="${l}"${have.has(l) ? "" : " disabled"}>${l}</button>`).join("")}</div>
  <div class="ct-filters">
    ${sel("tipo", "Tipo", tipos)}${sel("gen", "Género", generos)}${sel("anio", "Año", anios)}${sel("estado", "Estado", estados)}
    <label class="ct-sel"><span>Orden:</span><select data-sort><option value="az">A–Z</option><option value="new">Recién agregadas</option><option value="year-asc">Año (más antiguas)</option><option value="year-desc">Año (más nuevas)</option></select></label>
  </div>
  <p class="ct-status" aria-live="polite" hidden><span></span> <button type="button" class="ct-clear">Quitar filtros</button></p>
  <div class="ct-grid">${S.map(card).join("")}</div>
  <p class="ct-empty" hidden>No hay series con esos filtros.</p>
</section>
<script src="/catalogo.js" defer></script>`;
}

// Franja de pósters para la portada (bloque «catalogo»).
export function catalogStrip(S, { esc, titulo, cantidad = 12, orden = "recientes" }) {
  if (!S.length) return "";
  const porFecha = orden !== "destacados";
  const list = [...S].sort(porFecha ? (a, b) => b.added - a.added : (a, b) => (b.destacado - a.destacado) || (b.added - a.added)).slice(0, cantidad);
  return `<section class="ct ct-strip" aria-labelledby="cts-title">
  <div class="ct-top"><h2 id="cts-title" class="ct-title">${esc(titulo || (porFecha ? "Recién subidos" : "Catálogo de descargas"))} <span class="ct-count">${S.length} títulos</span></h2><a class="ct-all" href="/descargas/">Ver todo el catálogo →</a></div>
  <div class="ct-row">${list.map((s) => posterCard(s, esc, "", { subido: porFecha })).join("")}</div>
</section>${porFecha ? UP_SCRIPT : ""}`;
}

// Convierte un enlace de YouTube en el código del video.
const ytId = (u) => (String(u).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/) || [])[1] || "";

export function renderSeries(S, ctx) {
  const { esc, write, layout, md, downloads, wallpapers, dlItem, baseUrl = "" } = ctx;
  const urls = [];
  for (const s of S) {
    const files = downloads.filter((d) => d.serie && ctx.slugify(d.serie) === s.slug);
    const walls = s.wallpapers ? wallpapers.filter((w) => `${w.title} ${w.cat}`.toLowerCase().includes(s.wallpapers)) : [];
    const saga = s.wallpapers ? S.filter((o) => o.wallpapers === s.wallpapers).sort((x, y) => ((x.orden || x.anio || 9999) - (y.orden || y.anio || 9999)) || x.title.localeCompare(y.title, "es")) : [s];
    const related = saga.filter((o) => o !== s);
    const pos = saga.indexOf(s);
    const prev = saga[pos - 1], next = saga[pos + 1];
    const facts = [["Tipo", s.tipo], ["Año", s.anioTexto || s.anio], ["Episodios", s.episodios && s.tipo !== "Película" ? s.episodios : null], ["Estado", s.estado], ["Estudio", s.estudio]].filter(([, v]) => v);
    const bg = s.banner || s.poster;
    const url = `${baseUrl}/descargas/${s.slug}/`;
    const yt = ytId(s.trailer);
    const share = `<div class="sr-share"><span>Compartir:</span>
      <a href="https://api.whatsapp.com/send?text=${encodeURIComponent(s.title + " " + url)}" target="_blank" rel="noopener">WhatsApp</a>
      <a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}" target="_blank" rel="noopener">Facebook</a>
      <a href="https://x.com/intent/post?url=${encodeURIComponent(url)}&text=${encodeURIComponent(s.title)}" target="_blank" rel="noopener">X</a>
      <button type="button" class="sr-copy" data-url="${esc(url)}">Copiar enlace</button></div>`;
    const sagaNav = prev || next ? `<nav class="sr-saga-nav" aria-label="Orden de la saga">
  ${prev ? `<a class="prev" href="/descargas/${prev.slug}/"><small>← Anterior en la saga</small><strong>${esc(prev.title)}</strong>${prev.anio ? `<span>${esc(prev.anioTexto || String(prev.anio))}</span>` : ""}</a>` : "<span></span>"}
  ${next ? `<a class="next" href="/descargas/${next.slug}/"><small>Siguiente en la saga →</small><strong>${esc(next.title)}</strong>${next.anio ? `<span>${esc(next.anioTexto || String(next.anio))}</span>` : ""}</a>` : "<span></span>"}
</nav>` : "";
    const body = `
<header class="sr-hero"${bg ? ` style="--bg:url('${esc(bg)}')"` : ""}>
  <div class="sr-hero-in">
    ${s.poster ? `<img class="sr-poster" src="${esc(s.poster)}" alt="Póster de ${esc(s.title)}">` : ""}
    <div class="sr-head">
      <p class="kicker"><a href="/descargas/">Descargas</a> · <a href="/descargas/#${s.categoria}">${s.categoria === "caricaturas" ? "Caricaturas" : "Anime"}</a></p>
      <h1>${esc(s.title)}</h1>
      ${s.original ? `<p class="sr-orig">${esc(s.original)}</p>` : ""}
      <p class="sr-tags">${[s.tipo, s.anioTexto || s.anio, ...s.generos].filter(Boolean).map((x) => `<span>${esc(String(x))}</span>`).join("")}</p>
    </div>
  </div>
</header>
<div class="sr-grid">
  <div class="sr-main">
    <section><h2 class="rule-title">Sinopsis</h2><div class="prose sr-desc">${md(s.descripcion || "Pronto.").replace(/<a href="(https?:\/\/[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener"')}</div></section>
    ${yt ? `<section><h2 class="rule-title">Tráiler</h2><figure class="rw-video"><div class="rw-video-frame"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="Tráiler de ${esc(s.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div></figure></section>` : ""}
    ${files.length || walls.length ? `<section><h2 class="rule-title">Descargas</h2>
      ${files.length ? `<div class="dl-list">${files.map(dlItem).join("")}</div>` : ""}
      ${walls.length ? `<h3 class="sr-sub">Wallpapers</h3><div class="sr-walls">${walls.map((w) => `<a href="/wallpapers/" title="${esc(w.title)}"><img src="${w.url}" alt="${esc(w.title)}" loading="lazy"><span>${esc(w.title)}${w.dim ? ` · ${w.dim.w}×${w.dim.h}` : ""}</span></a>`).join("")}</div>` : ""}
    </section>` : ""}
    ${share}
  </div>
  <aside class="sr-side">
    <h2 class="rule-title">Ficha</h2>
    <dl class="sr-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(String(v))}</dd></div>`).join("")}</dl>
  </aside>
</div>
${sagaNav}
${related.length ? `<section class="sr-rel"><h2 class="rule-title">De la misma saga</h2><div class="ct-grid">${related.map((o) => posterCard(o, esc)).join("")}</div></section>` : `<section class="sr-rel"><h2 class="rule-title">También recién subido</h2><div class="ct-grid">${recientes(S, 6, s).map((o) => posterCard(o, esc, "", { subido: true })).join("")}</div></section>${UP_SCRIPT}`}
<script src="/catalogo.js" defer></script>`;
    write(`descargas/${s.slug}/index.html`, layout({
      title: s.title, urlPath: `/descargas/${s.slug}/`,
      description: (s.descripcion || "").replace(/[*_#>`]/g, "").split("\n")[0].slice(0, 155),
      image: s.banner || s.poster, body,
    }));
    urls.push(`/descargas/${s.slug}/`);
  }
  return { urls };
}

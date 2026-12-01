// Catálogo de series en /descargas/: cuadrícula de pósters con letras A–Z y filtros,
// y una página por serie con su ficha, dónde conseguirla legalmente y tus descargas propias.
// Cada serie es content/series/<serie>.json (panel → «Catálogo de series»).
import fs from "node:fs";
import path from "node:path";

export function loadSeries({ ROOT, slugify }) {
  const dir = path.join(ROOT, "content", "series");
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8").replace(/^﻿/, "")); }
    catch (e) { console.warn(`  ⚠ content/series/${f}: no se pudo leer (${e.message})`); continue; }
    if (d.ocultar === true || !d.title) continue;
    out.push({
      slug: slugify(d.slug || f.replace(/\.json$/, "")),
      title: d.title, original: d.original || "", tipo: d.tipo || "TV Anime",
      anio: Number(d.anio) || null, episodios: Number(d.episodios) || null, estado: d.estado || "",
      generos: Array.isArray(d.generos) ? d.generos.filter(Boolean) : [], estudio: d.estudio || "",
      poster: d.poster || "", banner: d.banner || "", descripcion: d.descripcion || "",
      wallpapers: String(d.wallpapers || "").toLowerCase().trim(), destacado: d.destacado === true,
      donde: (Array.isArray(d.donde) ? d.donde : []).filter((x) => x && x.enlace),
    });
  }
  return out.sort((a, b) => (b.destacado - a.destacado) || a.title.localeCompare(b.title, "es"));
}

const letterOf = (t) => { const c = t.normalize("NFD").replace(/[̀-ͯ]/g, "").charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : "#"; };

export function catalogSection(S, { esc }) {
  if (!S.length) return "";
  const uniq = (arr) => [...new Set(arr.filter(Boolean))];
  const tipos = uniq(S.map((s) => s.tipo)).sort();
  const generos = uniq(S.flatMap((s) => s.generos)).sort((a, b) => a.localeCompare(b, "es"));
  const anios = uniq(S.map((s) => s.anio)).sort((a, b) => b - a);
  const estados = uniq(S.map((s) => s.estado)).sort();
  const have = new Set(S.map((s) => letterOf(s.title)));
  const letters = ["#", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  const sel = (name, label, opts) => `<label class="ct-sel"><span>${label}:</span><select data-f="${name}"><option value="">Seleccionar</option>${opts.map((o) => `<option value="${esc(String(o))}">${esc(String(o))}</option>`).join("")}</select></label>`;
  const card = (s) => `<a class="ct-card" href="/descargas/${s.slug}/" data-l="${letterOf(s.title)}" data-tipo="${esc(s.tipo)}" data-gen="${esc(s.generos.join("|"))}" data-anio="${s.anio || ""}" data-estado="${esc(s.estado)}">
  <span class="ct-poster">${s.poster ? `<img src="${esc(s.poster)}" alt="" loading="lazy">` : ""}<span class="ct-badge">${esc(s.tipo)}</span></span>
  <strong>${esc(s.title)}</strong>
</a>`;
  return `<section class="ct" aria-labelledby="ct-title">
  <h2 id="ct-title" class="ct-title">Catálogo de anime</h2>
  <div class="ct-letters" role="group" aria-label="Filtrar por letra">${letters.map((l) => `<button type="button" data-letter="${l}"${have.has(l) ? "" : " disabled"}>${l}</button>`).join("")}</div>
  <div class="ct-filters">
    ${sel("tipo", "Tipo", tipos)}${sel("gen", "Género", generos)}${sel("anio", "Año", anios)}${sel("estado", "Estado", estados)}
    <button type="button" class="ct-go">Filtrar</button>
  </div>
  <p class="ct-status" aria-live="polite" hidden><span></span> <button type="button" class="ct-clear">Quitar filtros</button></p>
  <div class="ct-grid">${S.map(card).join("")}</div>
  <p class="ct-empty" hidden>No hay series con esos filtros.</p>
</section>
<script src="/catalogo.js" defer></script>`;
}

export function renderSeries(S, ctx) {
  const { esc, write, layout, md, downloads, wallpapers, dlItem } = ctx;
  const urls = [];
  for (const s of S) {
    const files = downloads.filter((d) => d.serie && ctx.slugify(d.serie) === s.slug);
    const walls = s.wallpapers ? wallpapers.filter((w) => `${w.title} ${w.cat}`.toLowerCase().includes(s.wallpapers)) : [];
    const related = s.wallpapers ? S.filter((o) => o !== s && o.wallpapers === s.wallpapers) : [];
    const facts = [["Tipo", s.tipo], ["Año", s.anio], ["Episodios", s.episodios && s.tipo !== "Película" ? s.episodios : null], ["Estado", s.estado], ["Estudio", s.estudio]].filter(([, v]) => v);
    const bg = s.banner || s.poster;
    const body = `
<header class="sr-hero"${bg ? ` style="--bg:url('${esc(bg)}')"` : ""}>
  <div class="sr-hero-in">
    ${s.poster ? `<img class="sr-poster" src="${esc(s.poster)}" alt="Póster de ${esc(s.title)}">` : ""}
    <div class="sr-head">
      <p class="kicker"><a href="/descargas/">Descargas</a> · Catálogo de anime</p>
      <h1>${esc(s.title)}</h1>
      ${s.original ? `<p class="sr-orig">${esc(s.original)}</p>` : ""}
      <p class="sr-tags">${[s.tipo, s.anio, ...s.generos].filter(Boolean).map((x) => `<span>${esc(String(x))}</span>`).join("")}</p>
    </div>
  </div>
</header>
<div class="sr-grid">
  <div class="sr-main">
    <section><h2 class="rule-title">Sinopsis</h2><div class="prose sr-desc">${md(s.descripcion || "Pronto.")}</div></section>
    <section><h2 class="rule-title">Dónde conseguirla legalmente</h2>
      ${s.donde.length ? `<div class="sr-where">${s.donde.map((d) => `<a href="${esc(d.enlace)}" target="_blank" rel="noopener">${esc(d.tienda || "Ver opciones")} <span aria-hidden="true">↗</span></a>`).join("")}</div>` : `<p class="empty">Aún no hay enlaces.</p>`}
      <p class="sr-note">Aquí no se ofrecen episodios para descargar: apoya a sus creadores con las ediciones oficiales.</p>
    </section>
    <section><h2 class="rule-title">Descargas</h2>
      ${files.length || walls.length ? `${files.length ? `<div class="dl-list">${files.map(dlItem).join("")}</div>` : ""}
      ${walls.length ? `<h3 class="sr-sub">Wallpapers</h3><div class="sr-walls">${walls.map((w) => `<a href="/wallpapers/" title="${esc(w.title)}"><img src="${w.url}" alt="${esc(w.title)}" loading="lazy"><span>${esc(w.title)}${w.dim ? ` · ${w.dim.w}×${w.dim.h}` : ""}</span></a>`).join("")}</div>` : ""}`
      : `<div class="empty-box"><strong>¡Muy pronto!</strong><p>Wallpapers, guías y material propio de esta serie.</p></div>`}
    </section>
  </div>
  <aside class="sr-side">
    <h2 class="rule-title">Ficha</h2>
    <dl class="sr-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(String(v))}</dd></div>`).join("")}</dl>
  </aside>
</div>
${related.length ? `<section class="sr-rel"><h2 class="rule-title">De la misma saga</h2><div class="ct-grid">${related.map((o) => `<a class="ct-card" href="/descargas/${o.slug}/"><span class="ct-poster">${o.poster ? `<img src="${esc(o.poster)}" alt="" loading="lazy">` : ""}<span class="ct-badge">${esc(o.tipo)}</span></span><strong>${esc(o.title)}</strong></a>`).join("")}</div></section>` : ""}`;
    write(`descargas/${s.slug}/index.html`, layout({
      title: s.title, urlPath: `/descargas/${s.slug}/`,
      description: (s.descripcion || "").replace(/[*_#>`]/g, "").split("\n")[0].slice(0, 155),
      image: s.banner || s.poster, body,
    }));
    urls.push(`/descargas/${s.slug}/`);
  }
  return { urls };
}

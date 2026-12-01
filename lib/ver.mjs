// «Ver gratis»: series con episodios completos subidos por sus dueños a YouTube
// (canales oficiales). Solo se pueden VER dentro del sitio; no hay descarga.
// Cada serie es un archivo content/ver/<serie>.json (se edita en el panel → «Ver gratis»).
import fs from "node:fs";
import path from "node:path";

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
// Acepta el id del video o cualquier enlace de YouTube.
export const ytId = (v) => {
  const s = String(v || "").trim();
  if (YT_ID.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
};

export function loadVer({ ROOT, slugify }) {
  const dir = path.join(ROOT, "content", "ver");
  if (!fs.existsSync(dir)) return [];
  const list = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    let d;
    try { d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8").replace(/^\uFEFF/, "")); }
    catch (e) { console.warn(`  ⚠ content/ver/${f}: no se pudo leer (${e.message})`); continue; }
    if (d.ocultar === true) continue;
    const eps = (d.episodios || [])
      .map((e, i) => ({ numero: String(e.numero || i + 1), titulo: e.titulo || `Capítulo ${e.numero || i + 1}`, video: ytId(e.video) }))
      .filter((e) => e.video);
    if (!eps.length) { console.warn(`  ⚠ content/ver/${f}: no tiene episodios con video válido.`); continue; }
    list.push({
      slug: slugify(d.slug || f.replace(/\.json$/, "")),
      title: d.title || f, anilist: Number(String(d.anilist || "").match(/\d+/)?.[0]) || null,
      idioma: d.idioma || "", canal: d.canal || "", canalUrl: d.canalUrl || "",
      descripcion: d.descripcion || "", destacado: d.destacado === true, orden: Number(d.orden) || 0,
      eps,
    });
  }
  return list.sort((a, b) => (b.destacado - a.destacado) || (a.orden - b.orden) || a.title.localeCompare(b.title, "es"));
}

export function renderVer(V, ctx) {
  const { esc, write, layout, pageHead, anime, md } = ctx;
  const urls = [];
  if (!V.length) return { urls };
  const info = (s) => anime.byId.get(s.anilist) || null;
  const poster = (s) => info(s)?.coverXL || info(s)?.cover || `https://i.ytimg.com/vi/${s.eps[0].video}/hqdefault.jpg`;
  const meta = (s) => { const m = info(s); return [m?.year, `${s.eps.length} ${s.eps.length === 1 ? "video" : "videos"}`].filter(Boolean).join(" · "); };
  const card = (s) => `<a class="v-card" href="/ver/${s.slug}/">
  <span class="v-poster"><img src="${esc(poster(s))}" alt="" loading="lazy"><span class="v-play" aria-hidden="true">▶</span>${s.idioma ? `<span class="v-lang">${esc(s.idioma)}</span>` : ""}</span>
  <strong>${esc(s.title)}</strong><small>${esc(meta(s))}</small>
</a>`;

  // Índice /ver/
  write("ver/index.html", layout({
    title: "Ver anime gratis", urlPath: "/ver/",
    description: "Series de anime completas para ver gratis y legal, desde los canales oficiales de sus estudios.",
    head: `<link rel="stylesheet" href="/ver.css">`,
    body: `${pageHead("Anime", "Ver gratis", "Series completas que sus propios estudios publican gratis en YouTube. Se ven aquí mismo, sin cuentas y de forma legal.")}
<div class="v-grid">${V.map(card).join("")}</div>
<p class="v-legal">Todos los videos vienen de canales oficiales (como TMS Anime Latino) y se reproducen con el reproductor de YouTube. Robert's World no aloja ni ofrece descargas. Algunos videos pueden no estar disponibles en todos los países.</p>`,
  }));
  urls.push("/ver/");

  // Una página por serie
  for (const s of V) {
    const m = info(s);
    const first = s.eps[0];
    const eps = s.eps.map((e, i) => `<button type="button" class="v-ep" data-i="${i}" data-v="${esc(e.video)}" title="${esc(`${e.numero}. ${e.titulo}`)}"${i === 0 ? ' aria-current="true"' : ""}>${esc(e.numero)}</button>`).join("");
    const desc = s.descripcion ? md(s.descripcion) : "";
    const genres = m?.genres?.slice(0, 4) || [];
    const body = `
<div class="v-wrap" data-serie="${esc(s.slug)}">
  <div class="v-main">
    <div class="v-player">
      <iframe id="v-frame" src="https://www.youtube-nocookie.com/embed/${esc(first.video)}?rel=0&modestbranding=1&playsinline=1" title="${esc(s.title)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" loading="lazy"></iframe>
    </div>
    <div class="v-bar">
      <button type="button" class="v-nav" data-go="-1" disabled>‹ Anterior</button>
      <button type="button" class="v-nav" data-go="1"${s.eps.length > 1 ? "" : " disabled"}>Siguiente ›</button>
      <span class="v-spacer"></span>
      <button type="button" class="v-seen" aria-pressed="false" title="Marcar como visto"><span aria-hidden="true">◉</span> Visto</button>
    </div>
    <div class="v-info">
      <p class="kicker"><a href="/ver/">Ver gratis</a>${m ? ` · <a href="${m.url}">Ficha del anime</a>` : ""}</p>
      <h1>${esc(s.title)}</h1>
      <h2 class="v-now"><span id="v-num">Capítulo ${esc(first.numero)}</span> <span id="v-title">${esc(first.titulo)}</span></h2>
      <p class="v-tags">${s.idioma ? `<span class="v-badge">${esc(s.idioma)}</span>` : ""}${[m?.year, ...genres.map((g) => ctx.GENRES?.[g] || g)].filter(Boolean).map((x) => `<span>${esc(String(x))}</span>`).join("")}</p>
      ${desc ? `<div class="prose v-desc">${desc}</div>` : ""}
      <p class="v-source">Fuente: ${s.canalUrl ? `<a href="${esc(s.canalUrl)}" target="_blank" rel="noopener">${esc(s.canal || "canal oficial en YouTube")}</a>` : esc(s.canal || "canal oficial en YouTube")}. Se reproduce con YouTube; no hay descarga.</p>
    </div>
  </div>
  <aside class="v-side">
    <p class="v-side-head"><small>Estás viendo</small><strong id="v-side-num">Capítulo ${esc(first.numero)}</strong></p>
    <div class="v-eps">${eps}</div>
  </aside>
</div>
<script type="application/json" id="v-data">${JSON.stringify(s.eps.map((e) => ({ n: e.numero, t: e.titulo, v: e.video }))).replace(/</g, "\\u003c")}</script>
<script src="/ver.js" defer></script>`;
    write(`ver/${s.slug}/index.html`, layout({
      title: `Ver ${s.title} gratis`, urlPath: `/ver/${s.slug}/`,
      description: `${s.title}: ${s.eps.length} ${s.eps.length === 1 ? "capítulo" : "capítulos"} para ver gratis y legal${s.idioma ? ` (${s.idioma.toLowerCase()})` : ""}, desde el canal oficial.`,
      image: m?.banner || poster(s), head: `<link rel="stylesheet" href="/ver.css">`, body,
    }));
    urls.push(`/ver/${s.slug}/`);
  }
  return { urls };
}

// Botón y recuadro para la ficha del anime (lib/anime.mjs los llama).
export function verHooks(V, esc) {
  const byId = new Map(V.filter((s) => s.anilist).map((s) => [s.anilist, s]));
  return (m, kind) => {
    const s = byId.get(m.id);
    if (!s) return "";
    if (kind === "btn") return `<a class="button v-cta" href="/ver/${s.slug}/">▶ Ver gratis aquí</a>`;
    return `<link rel="stylesheet" href="/ver.css"><section class="a-block v-box"><h2 class="rule-title">Ver gratis</h2>
  <a class="v-box-in" href="/ver/${s.slug}/"><span class="v-box-play" aria-hidden="true">▶</span><span><strong>${s.eps.length} ${s.eps.length === 1 ? "capítulo" : "capítulos"} gratis${s.idioma ? ` · ${esc(s.idioma)}` : ""}</strong><small>Desde el canal oficial en YouTube, sin cuentas.</small></span></a>
</section>`;
  };
}

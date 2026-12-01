// Sección Anime: catálogo, fichas, horario, géneros y listas personales.
// Los datos vienen de AniList (lib/anilist.mjs). Aquí solo se arman las páginas.
// No se aloja ni se inserta video: cada ficha enlaza a los servicios oficiales donde verlo.

import fs from "node:fs";
import path from "node:path";
import { loadAnime } from "./anilist.mjs";

// ---------- traducciones ----------
export const GENRES = {
  Action: "Acción", Adventure: "Aventura", Comedy: "Comedia", Drama: "Drama", Ecchi: "Ecchi",
  Fantasy: "Fantasía", Horror: "Terror", "Mahou Shoujo": "Mahou shoujo", Mecha: "Mecha", Music: "Música",
  Mystery: "Misterio", Psychological: "Psicológico", Romance: "Romance", "Sci-Fi": "Ciencia ficción",
  "Slice of Life": "Recuentos de la vida", Sports: "Deportes", Supernatural: "Sobrenatural", Thriller: "Suspenso",
};
export const FORMATS = { TV: "Serie", TV_SHORT: "Serie corta", MOVIE: "Película", SPECIAL: "Especial", OVA: "OVA", ONA: "ONA", MUSIC: "Video musical" };
export const STATUS = { FINISHED: "Finalizado", RELEASING: "En emisión", NOT_YET_RELEASED: "Próximamente", CANCELLED: "Cancelado", HIATUS: "En pausa" };
export const SEASONS = { WINTER: "Invierno", SPRING: "Primavera", SUMMER: "Verano", FALL: "Otoño" };
const SOURCES = {
  ORIGINAL: "Original", MANGA: "Manga", LIGHT_NOVEL: "Novela ligera", VISUAL_NOVEL: "Novela visual",
  VIDEO_GAME: "Videojuego", NOVEL: "Novela", WEB_NOVEL: "Novela web", DOUJINSHI: "Doujinshi", ANIME: "Anime",
  LIVE_ACTION: "Live action", MULTIMEDIA_PROJECT: "Proyecto multimedia", PICTURE_BOOK: "Libro ilustrado",
  COMIC: "Cómic", GAME: "Juego", OTHER: "Otra",
};
const RELATIONS = {
  PREQUEL: "Precuela", SEQUEL: "Secuela", PARENT: "Historia principal", SIDE_STORY: "Historia paralela",
  SPIN_OFF: "Spin-off", ALTERNATIVE: "Versión alternativa", SUMMARY: "Resumen", ADAPTATION: "Adaptación",
  SOURCE: "Obra original", CHARACTER: "Mismos personajes", OTHER: "Relacionado", COMPILATION: "Compilación", CONTAINS: "Contiene",
};
const REL_ORDER = ["PREQUEL", "SEQUEL", "PARENT", "SIDE_STORY", "SPIN_OFF", "ALTERNATIVE", "SOURCE", "ADAPTATION", "SUMMARY", "COMPILATION", "CONTAINS", "CHARACTER", "OTHER"];
const LISTS = [["viendo", "Viendo"], ["pendiente", "Pendiente"], ["visto", "Visto"], ["abandonado", "Abandonado"]];
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// "154587", 154587 o "https://anilist.co/anime/154587/Sousou-no-Frieren/" → 154587
export const anilistId = (v) => {
  const m = String(v ?? "").match(/anilist\.co\/anime\/(\d+)/i) || String(v ?? "").trim().match(/^(\d+)$/);
  return m ? Number(m[1]) : null;
};
const idsOf = (v) => (Array.isArray(v) ? v : v ? [v] : []).map(anilistId).filter(Boolean);

const cleanDesc = (s = "") => s
  .replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&mdash;/g, "—")
  .replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

const fmtFuzzy = (d) => !d?.year ? "" : [d.day, d.month ? MONTHS[d.month - 1] : "", d.year].filter(Boolean).join(" ");
const epNum = (t = "") => Number((t.match(/(?:Episode|Ep\.?|Episodio)\s*(\d+(?:\.\d+)?)/i) || [])[1] ?? NaN);

export async function prepareAnime({ ROOT, site, slugify, parseFile, posts, extraIds = [] }) {
  const cfg = site.anime || {};
  const dir = path.join(ROOT, "content", "anime");
  // Fichas propias: content/anime/*.md
  const own = new Map();
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md"))) {
    const { data, body } = parseFile(fs.readFileSync(path.join(dir, f), "utf8"));
    const id = anilistId(data.anilist);
    if (!id) { console.warn(`  ⚠ ${f}: falta el número o enlace de AniList en «anilist:».`); continue; }
    own.set(id, {
      file: f, slug: data.slug ? slugify(data.slug) : "", title: data.title || "",
      destacado: data.destacado === true, semana: data.semana === true, ocultar: data.ocultar === true,
      nota: Number(data.nota) || null, sinopsis: body.trim(), date: data.date ? new Date(data.date) : null,
    });
  }
  // Artículos que hablan de un anime: «anime: 154587» (o varios).
  const postIds = new Map();
  for (const p of posts) for (const id of idsOf(p.anime)) {
    if (!postIds.has(id)) postIds.set(id, []);
    postIds.get(id).push(p);
  }

  const raw = await loadAnime({
    ids: [...new Set([...own.keys(), ...postIds.keys(), ...extraIds])],
    cacheFile: path.join(ROOT, ".cache", "anilist.json"),
    limits: cfg.limites || {},
  });
  const tz = site.timezone || "America/Costa_Rica";
  if (!raw) return { ok: false, media: [], byId: new Map(), own, postIds, tz };

  const hidden = new Set([...own].filter(([, o]) => o.ocultar).map(([id]) => id));
  const list = raw.media.filter((m) => !hidden.has(m.id) && !m.genres?.includes("Hentai"))
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  const byId = new Map();
  const used = new Set(["catalogo", "horario", "generos", "genero", "mis-listas"]);
  for (const m of list) {
    const o = own.get(m.id) || {};
    let slug = o.slug || slugify(m.title.romaji || m.title.english || String(m.id)) || String(m.id);
    if (used.has(slug)) slug = `${slug}-${m.id}`;
    used.add(slug);
    const desc = cleanDesc(m.description || "");
    const src = (desc.match(/\(\s*(?:Source|Fuente)\s*:\s*([^)]+)\)\s*$/i) || [])[1] || "";
    const yt = m.trailer?.site === "youtube" ? String(m.trailer.id || "").trim() : "";
    byId.set(m.id, {
      id: m.id, idMal: m.idMal, slug, url: `/anime/${slug}/`,
      title: o.title || m.title.romaji || m.title.english,
      english: m.title.english && m.title.english !== m.title.romaji ? m.title.english : "",
      native: m.title.native || "",
      synonyms: (m.synonyms || []).filter((s) => !/[^\x00-\u024f\s]/.test(s)).slice(0, 6),
      format: m.format, status: m.status, season: m.season, year: m.seasonYear || m.startDate?.year || null,
      episodes: m.episodes, duration: m.duration, source: m.source,
      genres: (m.genres || []).filter((g) => GENRES[g]),
      score: m.averageScore || m.meanScore || null, popularity: m.popularity || 0, favourites: m.favourites || 0,
      cover: m.coverImage?.large || "", coverXL: m.coverImage?.extraLarge || m.coverImage?.large || "", color: m.coverImage?.color || "",
      banner: m.bannerImage || "",
      start: m.startDate, end: m.endDate, next: m.nextAiringEpisode,
      trailer: /^[\w-]{6,20}$/.test(yt) ? yt : "",
      studios: (m.studios?.nodes || []).map((s) => s.name),
      watch: (m.externalLinks || []).filter((l) => l.type === "STREAMING"),
      links: (m.externalLinks || []).filter((l) => l.type === "INFO" || l.type === "SOCIAL").slice(0, 6),
      episodesOfficial: (m.streamingEpisodes || [])
        .map((e) => ({ ...e, n: epNum(e.title) }))
        .sort((a, b) => (isNaN(a.n) ? 1e9 : a.n) - (isNaN(b.n) ? 1e9 : b.n)),
      relationsRaw: m.relations?.edges || [],
      recsRaw: (m.recommendations?.nodes || []).map((n) => n.mediaRecommendation).filter((r) => r && !r.isAdult && r.type === "ANIME"),
      desc: desc.replace(/\s*\(\s*(?:Source|Fuente)\s*:[^)]*\)\s*$/i, "").trim(), descSource: src.trim(),
      mine: o, posts: (postIds.get(m.id) || []).slice().sort((a, b) => b.date - a.date),
    });
  }
  const pick = (ids) => ids.map((id) => byId.get(id)).filter(Boolean);
  const media = [...byId.values()];
  const minYear = Math.min(...media.map((m) => m.year || 9999));
  return {
    ok: true, tz, own, postIds, byId, media, minYear,
    fetchedAt: new Date(raw.fetchedAt), source: raw.source,
    season: raw.season, nextSeason: raw.next,
    temporada: pick(raw.lists.temporada), proxima: pick(raw.lists.proxima),
    populares: pick(raw.lists.populares), mejores: pick(raw.lists.mejores),
    schedule: raw.schedule.filter((s) => byId.has(s.id)),
  };
}

// ---------- piezas HTML ----------
export function makeAnimeHtml({ esc }) {
  const meta = (m) => [m.year, m.episodes ? `${m.episodes} ep.` : m.format === "MOVIE" && m.duration ? `${m.duration} min` : ""].filter(Boolean).join(" · ");
  const card = (m) => `
<article class="a-card">
  <a class="a-poster" href="${m.url}" tabindex="-1" aria-hidden="true"${m.color ? ` style="--cc:${esc(m.color)}"` : ""}>${m.cover ? `<img src="${esc(m.cover)}" alt="" loading="lazy" decoding="async">` : ""}<span class="a-badge">${esc(FORMATS[m.format] || m.format || "Anime")}</span>${m.score ? `<span class="a-score" title="Nota en AniList">${(m.score / 10).toFixed(1)}</span>` : ""}</a>
  <h3><a href="${m.url}">${esc(m.title)}</a></h3>
  <p class="a-sub">${esc(meta(m))}</p>
</article>`;
  const grid = (list) => `<div class="a-grid">${list.map(card).join("")}</div>`;
  const weekBox = (m, label) => `<a class="a-week" href="${m.url}"><span class="a-week-img">${m.cover ? `<img src="${esc(m.cover)}" alt="" loading="lazy">` : ""}</span><span><small>${esc(label)}</small><strong>${esc(m.title)}</strong><em>${esc([FORMATS[m.format], m.year, m.genres.slice(0, 2).map((g) => GENRES[g]).join(", ")].filter(Boolean).join(" · "))}</em></span></a>`;
  const postBox = (list) => list.length ? `<link rel="stylesheet" href="/anime.css"><aside class="a-postbox"><p class="kicker">${list.length > 1 ? "Los animes de este artículo" : "El anime de este artículo"}</p>${list.map((m) => weekBox(m, STATUS[m.status] || "Ver ficha")).join("")}</aside>` : "";
  return { card, grid, weekBox, postBox };
}

export function renderAnime(A, ctx) {
  const { site, esc, slugify, write, layout, pageHead, postCard, md, section, sectionPosts, baseUrl } = ctx;
  const verFor = ctx.verFor || (() => "");
  const H = makeAnimeHtml({ esc });
  const urls = [];
  const base = `/${section.slug}/`;
  const sub = (cur) => `<nav class="a-subnav" aria-label="Sección Anime">${[
    ["", "Inicio"], ["catalogo/", "Catálogo"], ["horario/", "Horario"], ["generos/", "Géneros"], ["mis-listas/", "Mis listas"],
  ].map(([p, l]) => `<a href="${base}${p}"${cur === p ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>`;
  const script = `<script src="/anime.js" defer></script>`;
  const credit = A.ok ? `<p class="a-credit">Datos de <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a> · actualizados el ${esc(new Intl.DateTimeFormat("es", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: A.tz }).format(A.fetchedAt))}. Aquí no se aloja video: te llevamos a los servicios oficiales.</p>` : "";
  const css = `<link rel="stylesheet" href="/anime.css">`;
  const page = (rel, opts) => { write(`${section.slug}/${rel}index.html`, layout({ ...opts, head: css + (opts.head || "") })); urls.push(`${base}${rel}`); };
  const reviews = sectionPosts.length
    ? `<section class="a-block"><h2 class="rule-title">Reseñas y artículos</h2><div class="cards">${sectionPosts.slice(0, 6).map(postCard).join("")}</div>${sectionPosts.length > 6 ? `<p><a class="a-more" href="/tags/${slugify(section.tag)}/">Ver los ${sectionPosts.length} artículos →</a></p>` : ""}</section>`
    : `<section class="a-block"><h2 class="rule-title">Reseñas y artículos</h2><div class="empty-box"><strong>¡Muy pronto!</strong><p>Para que un artículo aparezca aquí, ponle la etiqueta <code>${esc(section.tag)}</code>.</p></div></section>`;

  // Sin datos de AniList: solo los artículos (como antes).
  if (!A.ok) {
    page("", {
      title: section.title, description: section.description, urlPath: base,
      body: `${pageHead("Sección", section.title, section.description || "")}${reviews}`,
    });
    return { urls, count: 0 };
  }

  // ---- horario (datos compartidos por la portada de Anime y /horario/) ----
  const tz = A.tz;
  const now = Math.floor(A.fetchedAt.getTime() / 1000);
  const sched = A.schedule.map((s) => { const m = A.byId.get(s.id); return { i: s.id, e: s.episode, a: s.at, t: m.title, c: m.cover, b: m.banner, s: m.slug }; });
  const schedJson = (extra = {}) => `<script type="application/json" id="a-sched">${JSON.stringify({ tz, now, base, items: sched, ...extra }).replace(/</g, "\\u003c")}</script>`;
  const fmtTZ = (opts) => new Intl.DateTimeFormat("es", { timeZone: tz, ...opts });
  const hour = fmtTZ({ hour: "2-digit", minute: "2-digit", hour12: false });
  const dayLong = fmtTZ({ weekday: "long", day: "numeric", month: "long" });
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });   // AAAA-MM-DD
  const epCard = (x, mode) => `
<article class="a-ep">
  <a href="${base}${x.s}/">
    <span class="a-ep-img">${x.b || x.c ? `<img src="${esc(x.b || x.c)}" alt="" loading="lazy" decoding="async">` : ""}<b>Ep. ${x.e}</b></span>
    <span class="a-ep-body"><strong>${esc(x.t)}</strong><time datetime="${new Date(x.a * 1000).toISOString()}" data-at="${x.a}" data-mode="${mode}">${esc(dayLong.format(x.a * 1000))}, ${hour.format(x.a * 1000)}</time></span>
  </a>
</article>`;
  const latestPerShow = (arr) => { const seen = new Set(); return arr.filter((x) => !seen.has(x.i) && seen.add(x.i)); };
  const recent = latestPerShow(sched.filter((x) => x.a <= now).sort((a, b) => b.a - a.a)).slice(0, 8);
  const upcoming = latestPerShow(sched.filter((x) => x.a > now).sort((a, b) => a.a - b.a)).slice(0, 8);

  // ---- portada de la sección ----
  const featured = (() => {
    const mine = A.media.filter((m) => m.mine.destacado);
    const auto = A.temporada.filter((m) => m.banner && !mine.includes(m));
    return [...mine, ...auto].slice(0, Math.max(5, mine.length));
  })();
  const slide = (m, i) => {
    const syn = m.mine.sinopsis ? m.mine.sinopsis.replace(/[#*_>`\[\]]/g, "").split(/\n\s*\n/)[0].slice(0, 260) : "";
    return `
<article class="a-slide" id="a-slide-${i + 1}" aria-roledescription="diapositiva" aria-label="${i + 1} de ${featured.length}"${m.banner ? ` style="--bg:url('${esc(m.banner)}')"` : ""}>
  <div class="a-slide-inner">
    ${m.cover ? `<a class="a-slide-cover" href="${m.url}" tabindex="-1" aria-hidden="true"><img src="${esc(m.coverXL)}" alt=""${i ? ' loading="lazy"' : ""}></a>` : ""}
    <div class="a-slide-text">
      <p class="kicker">${esc([FORMATS[m.format], m.season ? `${SEASONS[m.season]} ${m.year}` : m.year, STATUS[m.status]].filter(Boolean).join(" · "))}</p>
      <h2><a href="${m.url}">${esc(m.title)}</a></h2>
      <p class="a-genres">${m.genres.slice(0, 4).map((g) => `<span>${esc(GENRES[g])}</span>`).join("")}</p>
      ${syn ? `<p class="a-slide-syn">${esc(syn)}${syn.length >= 260 ? "…" : ""}</p>` : `<p class="a-slide-syn">${esc([m.studios[0], m.episodes ? `${m.episodes} episodios` : "", m.score ? `Nota ${(m.score / 10).toFixed(1)}` : ""].filter(Boolean).join(" · "))}</p>`}
      <a class="button" href="${m.url}">Ver ficha</a>
    </div>
  </div>
</article>`;
  };
  const hero = featured.length ? `
<section class="a-hero" aria-roledescription="carrusel" aria-label="Destacados">
  <div class="a-slides" tabindex="0">${featured.map(slide).join("")}</div>
  <div class="a-hero-ctrl">
    <button type="button" class="a-hero-pause" aria-label="Pausar el carrusel" hidden><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path class="i-pause" d="M7 5h4v14H7zM13 5h4v14h-4z"/><path class="i-play" d="M8 5v14l11-7z"/></svg></button>
    ${featured.map((m, i) => `<a class="a-dot" href="#a-slide-${i + 1}" aria-label="Ir a ${esc(m.title)}"${i ? "" : ' aria-current="true"'}></a>`).join("")}
  </div>
</section>` : "";
  const seasonName = (s) => `${SEASONS[s.season]} ${s.year}`;
  const blockGrid = (title, list, more) => list.length ? `<section class="a-block"><div class="a-block-head"><h2 class="rule-title">${title}</h2>${more ? `<a class="a-more" href="${more}">Ver todo →</a>` : ""}</div>${H.grid(list)}</section>` : "";
  const weekPick = A.media.find((m) => m.mine.semana);
  page("", {
    title: section.title, description: section.description, urlPath: base,
    image: featured[0]?.banner || "",
    body: `<header class="page-head a-head"><p class="kicker">Sección</p><h1>${esc(section.title)}</h1><p class="dek">${esc(section.description || "")}</p></header>
${sub("")}
${hero}
${upcoming.length ? `<section class="a-block"><div class="a-block-head"><h2 class="rule-title">Próximos episodios</h2><a class="a-more" href="${base}horario/">Horario completo →</a></div><div class="a-eps" id="a-upcoming">${upcoming.map((x) => epCard(x, "count")).join("")}</div></section>` : ""}
${recent.length ? `<section class="a-block"><div class="a-block-head"><h2 class="rule-title">Episodios recientes</h2></div><div class="a-eps" id="a-recent">${recent.map((x) => epCard(x, "rel")).join("")}</div><p class="a-note">Cada ficha te dice en qué servicios oficiales puedes verlo.</p></section>` : ""}
${weekPick ? `<section class="a-block a-weekblock"><h2 class="rule-title">Anime de la semana</h2>${H.weekBox(weekPick, "Mi recomendación")}${weekPick.mine.sinopsis ? `<div class="prose a-week-text">${md(weekPick.mine.sinopsis.split(/\n\s*\n/).slice(0, 2).join("\n\n"))}</div>` : ""}</section>` : ""}
${reviews}
${blockGrid(`Temporada ${seasonName(A.season)}`, A.temporada.slice(0, 18), `${base}catalogo/?temporada=${A.season.season}-${A.season.year}`)}
${blockGrid(`Próxima temporada · ${seasonName(A.nextSeason)}`, A.proxima.slice(0, 12), `${base}catalogo/?temporada=${A.nextSeason.season}-${A.nextSeason.year}`)}
${blockGrid("Lo más popular", A.populares.slice(0, 12), `${base}catalogo/?orden=popularidad`)}
${blockGrid("Mejor valorados", A.mejores.slice(0, 12), `${base}catalogo/?orden=nota`)}
${credit}
${schedJson()}
${script}`,
  });

  // ---- catálogo ----
  const genreList = Object.keys(GENRES).filter((g) => A.media.some((m) => m.genres.includes(g)));
  const years = [...new Set(A.media.map((m) => m.year).filter(Boolean))].sort((a, b) => b - a);
  const seasonsAvail = [...new Set(A.media.filter((m) => m.season && m.year).map((m) => `${m.season}-${m.year}`))]
    .sort((a, b) => { const [sa, ya] = a.split("-"), [sb, yb] = b.split("-"); return yb - ya || Object.keys(SEASONS).indexOf(sb) - Object.keys(SEASONS).indexOf(sa); }).slice(0, 12);
  const catalog = {
    genres: genreList.map((g) => [slugify(GENRES[g]), GENRES[g]]),
    formats: FORMATS, status: STATUS, seasons: SEASONS,
    items: A.media.map((m) => ({
      i: m.id, s: m.slug, t: m.title, e: m.english, n: m.synonyms.slice(0, 3).join(" | "),
      y: m.year, se: m.season, f: m.format, st: m.status, g: m.genres.map((g) => genreList.indexOf(g)),
      sc: m.score, p: m.popularity, c: m.cover, cc: m.color, ep: m.episodes, d: m.format === "MOVIE" ? m.duration : null,
    })),
  };
  write(`${section.slug}/catalogo.json`, JSON.stringify(catalog));
  const sel = (id, label, opts) => `<label class="a-sel"><span>${label}</span><select id="${id}" data-param="${id.slice(2)}"><option value="">Todos</option>${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select></label>`;
  page("catalogo/", {
    title: `Catálogo de anime`, urlPath: `${base}catalogo/`,
    description: `Explora ${A.media.length} series y películas de anime por género, año, temporada y estado.`,
    body: `${pageHead(`<a href="${base}">${esc(section.title)}</a>`, "Catálogo", `${A.media.length} series y películas. Filtra, busca y guarda las que quieras ver.`)}
${sub("catalogo/")}
<form class="a-filters" id="a-filters" role="search" onsubmit="return false">
  <label class="search a-q"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="a-q" data-param="q" type="search" placeholder="Buscar por título" aria-label="Buscar anime por título" autocomplete="off"></label>
  ${sel("a-tipo", "Tipo", Object.entries(FORMATS))}
  ${sel("a-genero", "Género", catalog.genres)}
  ${sel("a-anio", "Año", years.map((y) => [String(y), String(y)]))}
  ${sel("a-temporada", "Temporada", seasonsAvail.map((v) => { const [s, y] = v.split("-"); return [v, `${SEASONS[s]} ${y}`]; }))}
  ${sel("a-estado", "Estado", Object.entries(STATUS))}
  <label class="a-sel"><span>Ordenar</span><select id="a-orden" data-param="orden"><option value="popularidad">Popularidad</option><option value="nota">Mejor nota</option><option value="recientes">Más recientes</option><option value="titulo">Título (A-Z)</option></select></label>
  <button type="button" class="chip" id="a-reset">Limpiar</button>
</form>
<div class="a-letters" role="toolbar" aria-label="Filtrar por letra inicial"><button type="button" class="chip" data-letra="" aria-pressed="true">Todas</button><button type="button" class="chip" data-letra="#" aria-pressed="false">#</button>${"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((l) => `<button type="button" class="chip" data-letra="${l}" aria-pressed="false">${l}</button>`).join("")}</div>
<p class="a-count" id="a-count" aria-live="polite">${A.media.length} resultados</p>
<section id="a-results">${H.grid(A.media.slice(0, 24))}</section>
<nav class="a-pages" id="a-pages" aria-label="Páginas de resultados"></nav>
<noscript><p class="a-note">Activa JavaScript para usar los filtros. Mientras tanto, prueba los <a href="${base}generos/">géneros</a>.</p></noscript>
${credit}
${script}`,
  });

  // ---- horario ----
  const startKey = dayKey.format(A.fetchedAt);
  const days = [];
  for (const x of sched.slice().sort((a, b) => a.a - b.a)) {
    const k = dayKey.format(x.a * 1000);
    if (k < startKey) continue;
    let d = days.find((d) => d.k === k);
    if (!d) { if (days.length >= 7) break; d = { k, label: dayLong.format(x.a * 1000), items: [] }; days.push(d); }
    d.items.push(x);
  }
  const schedItem = (x) => `<li><time datetime="${new Date(x.a * 1000).toISOString()}">${hour.format(x.a * 1000)}</time><a href="${base}${x.s}/">${x.c ? `<img src="${esc(x.c)}" alt="" loading="lazy" decoding="async">` : "<span></span>"}<span><strong>${esc(x.t)}</strong><small>Episodio ${x.e}</small></span></a></li>`;
  page("horario/", {
    title: "Horario de anime", urlPath: `${base}horario/`,
    description: "Qué episodios de anime salen cada día de esta semana, en tu hora local.",
    body: `${pageHead(`<a href="${base}">${esc(section.title)}</a>`, "Horario", "Los estrenos de episodios de los próximos 7 días. Las horas son las de Japón convertidas a tu hora local.")}
${sub("horario/")}
<p class="a-note" id="a-tznote">Horas de ${esc(tz.replace(/^.*\//, "").replace(/_/g, " "))}.</p>
<div class="a-days" id="a-days">${days.map((d, i) => `<section class="a-day"><h2>${esc(d.label)}${i === 0 ? " <small>Hoy</small>" : ""}</h2><ol>${d.items.map(schedItem).join("")}</ol></section>`).join("") || `<div class="empty-box"><strong>Sin estrenos</strong><p>No hay episodios programados esta semana.</p></div>`}</div>
${credit}
${schedJson({ slugs: Object.fromEntries(A.media.map((m) => [m.id, m.slug])) })}
${script}`,
  });

  // ---- géneros ----
  page("generos/", {
    title: "Géneros de anime", urlPath: `${base}generos/`,
    body: `${pageHead(`<a href="${base}">${esc(section.title)}</a>`, "Géneros")}
${sub("generos/")}
<div class="a-genre-grid">${genreList.map((g) => {
      const list = A.media.filter((m) => m.genres.includes(g));
      const top = list.slice(0, 3);
      return `<a class="a-genre" href="${base}genero/${slugify(GENRES[g])}/"><span class="a-genre-imgs">${top.map((m) => m.cover ? `<img src="${esc(m.cover)}" alt="" loading="lazy">` : "").join("")}</span><strong>${esc(GENRES[g])}</strong><small>${list.length} títulos</small></a>`;
    }).join("")}</div>
${credit}`,
  });
  for (const g of genreList) {
    const list = A.media.filter((m) => m.genres.includes(g));
    page(`genero/${slugify(GENRES[g])}/`, {
      title: `Anime de ${GENRES[g].toLowerCase()}`, urlPath: `${base}genero/${slugify(GENRES[g])}/`,
      description: `Los ${list.length} animes de ${GENRES[g].toLowerCase()} más populares, con sinopsis y dónde verlos legalmente.`,
      body: `${pageHead(`<a href="${base}generos/">Géneros</a>`, GENRES[g], `${list.length} títulos, de más a menos popular.`)}
${sub("generos/")}
${H.grid(list)}
<p><a class="a-more" href="${base}catalogo/?genero=${slugify(GENRES[g])}">Filtrar más en el catálogo →</a></p>
${credit}`,
    });
  }

  // ---- mis listas ----
  page("mis-listas/", {
    title: "Mis listas de anime", urlPath: `${base}mis-listas/`,
    body: `${pageHead(`<a href="${base}">${esc(section.title)}</a>`, "Mis listas", "Lo que estás viendo, lo que tienes pendiente y lo que ya terminaste. Se guarda solo en este navegador.")}
${sub("mis-listas/")}
<div class="filters a-tabs" role="toolbar" aria-label="Elegir lista">${[...LISTS, ["fav", "Favoritos"]].map(([k, l], i) => `<button type="button" class="chip" data-tab="${k}" aria-pressed="${i === 0}">${l} <span class="a-n">0</span></button>`).join("")}</div>
<p class="a-count" id="a-count" aria-live="polite"></p>
<section id="a-mylist"><div class="empty-box"><strong>Tu lista está vacía</strong><p>Abre la ficha de cualquier anime y usa los botones <b>Viendo</b>, <b>Pendiente</b> o <b>Visto</b>.</p></div></section>
<div class="a-tools">
  <button type="button" class="chip" id="a-export">Descargar copia</button>
  <label class="chip a-import">Cargar copia<input type="file" id="a-import" accept="application/json,.json" hidden></label>
</div>
<p class="a-note">Tus listas no salen de tu dispositivo. Descarga una copia para pasarlas a otro navegador.</p>
<noscript><p class="a-note">Necesitas JavaScript para usar tus listas.</p></noscript>
${script}`,
  });

  // ---- fichas ----
  const giscus = site.giscus && ["repo", "repoId", "category", "categoryId"].every((k) => site.giscus[k]) ? site.giscus : null;
  const relCard = (r, label) => {
    const local = A.byId.get(r.id);
    const href = local ? local.url : `https://anilist.co/${(r.type || "anime").toLowerCase()}/${r.id}`;
    const ext = local ? "" : ' target="_blank" rel="noopener"';
    return `<a class="a-rel" href="${href}"${ext}><span class="a-rel-img">${r.coverImage?.large ? `<img src="${esc(r.coverImage.large)}" alt="" loading="lazy">` : ""}</span><span><small>${esc(label)}</small><strong>${esc(local?.title || r.title?.romaji || "")}</strong><em>${esc([r.type === "MANGA" ? (r.format === "NOVEL" ? "Novela" : "Manga") : FORMATS[r.format], r.seasonYear].filter(Boolean).join(" · "))}${local ? "" : " ↗"}</em></span></a>`;
  };
  for (const m of A.media) {
    const desc = m.mine.sinopsis
      ? md(m.mine.sinopsis)
      : m.desc ? m.desc.split(/\n+/).filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("") : "";
    const rels = m.relationsRaw
      .filter((e) => e.node && RELATIONS[e.relationType])
      .sort((a, b) => REL_ORDER.indexOf(a.relationType) - REL_ORDER.indexOf(b.relationType))
      .slice(0, 16);
    const recs = m.recsRaw.slice(0, 8);
    const airing = m.status === "RELEASING" && m.next;
    const facts = [
      ["Formato", FORMATS[m.format]],
      ["Episodios", m.episodes ? String(m.episodes) : airing ? `${m.next.episode - 1} hasta ahora` : ""],
      ["Duración", m.duration ? `${m.duration} min${m.format !== "MOVIE" ? " por episodio" : ""}` : ""],
      ["Estado", STATUS[m.status]],
      ["Emisión", [fmtFuzzy(m.start), fmtFuzzy(m.end)].filter(Boolean).join(" – ")],
      ["Temporada", m.season ? `${SEASONS[m.season]} ${m.year}` : ""],
      [m.studios.length > 1 ? "Estudios" : "Estudio", m.studios.join(", ")],
      ["Basado en", SOURCES[m.source]],
      ["Título en inglés", m.english],
      ["Título original", m.native],
      ["También conocido como", m.synonyms.slice(0, 3).join(" · ")],
    ].filter(([, v]) => v);
    const snap = JSON.stringify({ i: m.id, s: m.slug, t: m.title, c: m.cover, f: m.format, y: m.year, ep: m.episodes, sc: m.score });
    const jsonLd = {
      "@context": "https://schema.org", "@type": m.format === "MOVIE" ? "Movie" : "TVSeries",
      name: m.title, alternateName: [m.english, m.native].filter(Boolean), url: baseUrl + m.url,
      image: m.coverXL, genre: m.genres.map((g) => GENRES[g]),
      ...(m.start?.year ? { startDate: [m.start.year, m.start.month, m.start.day].filter(Boolean).map((n) => String(n).padStart(2, "0")).join("-") } : {}),
      ...(m.episodes && m.format !== "MOVIE" ? { numberOfEpisodes: m.episodes } : {}),
      ...(m.studios[0] ? { productionCompany: { "@type": "Organization", name: m.studios[0] } } : {}),
      sameAs: [`https://anilist.co/anime/${m.id}`, ...(m.idMal ? [`https://myanimelist.net/anime/${m.idMal}`] : [])],
    };
    const descriptionMeta = (m.mine.sinopsis || "").replace(/[#*_>`\[\]]/g, "").replace(/\s+/g, " ").slice(0, 155)
      || `${m.title}: ${[FORMATS[m.format], m.year, m.genres.map((g) => GENRES[g]).join(", ")].filter(Boolean).join(" · ")}. Sinopsis, nota y dónde verlo legalmente.`;
    const eps = m.episodesOfficial;
    const epItem = (e) => `<a class="a-oep" href="${esc(e.url)}" target="_blank" rel="noopener"><span class="a-oep-img">${e.thumbnail ? `<img src="${esc(e.thumbnail)}" alt="" loading="lazy" decoding="async">` : ""}</span><span>${esc(e.title)}<small>${esc(e.site)} ↗</small></span></a>`;
    const body = `
<article class="a-detail"${m.color ? ` style="--cc:${esc(m.color)}"` : ""}>
  <header class="a-dhead${m.banner ? " has-banner" : ""}"${m.banner ? ` style="--bg:url('${esc(m.banner)}')"` : ""}>
    <div class="a-dhead-inner">
      <div class="a-dposter">${m.coverXL ? `<img src="${esc(m.coverXL)}" alt="Póster de ${esc(m.title)}">` : ""}</div>
      <div class="a-dtitle">
        <p class="kicker"><a href="${base}">${esc(section.title)}</a> · ${esc([FORMATS[m.format], m.season ? `${SEASONS[m.season]} ${m.year}` : m.year, STATUS[m.status]].filter(Boolean).join(" · "))}</p>
        <h1>${esc(m.title)}</h1>
        ${m.english || m.native ? `<p class="a-alt">${esc([m.english, m.native].filter(Boolean).join(" · "))}</p>` : ""}
        <p class="a-genres">${m.genres.map((g) => `<a href="${base}genero/${slugify(GENRES[g])}/">${esc(GENRES[g])}</a>`).join("")}</p>
        <div class="a-stats">
          ${m.score ? `<span><b>${(m.score / 10).toFixed(1)}</b><small>Nota AniList</small></span>` : ""}
          ${m.mine.nota ? `<span class="mine"><b>${m.mine.nota}</b><small>Mi nota</small></span>` : ""}
          <span><b>${m.popularity.toLocaleString("es")}</b><small>La siguen</small></span>
          ${m.episodes ? `<span><b>${m.episodes}</b><small>Episodios</small></span>` : ""}
        </div>
        ${airing ? `<p class="a-next">Episodio ${m.next.episode}: <time datetime="${new Date(m.next.airingAt * 1000).toISOString()}" data-at="${m.next.airingAt}" data-mode="count">${esc(dayLong.format(m.next.airingAt * 1000))}, ${hour.format(m.next.airingAt * 1000)}</time></p>` : ""}
        ${verFor(m, "btn")}
        <div class="a-listbtns" data-anime="${esc(snap)}" role="group" aria-label="Agregar a mis listas" hidden>
          ${LISTS.map(([k, l]) => `<button type="button" class="chip" data-list="${k}" aria-pressed="false">${l}</button>`).join("")}
          <button type="button" class="chip a-fav" data-fav aria-pressed="false"><span aria-hidden="true">♥</span> Favorito</button>
        </div>
      </div>
    </div>
  </header>
  <div class="a-dgrid">
    <div class="a-dmain">
      <section class="a-block"><h2 class="rule-title">Sinopsis</h2>
        ${desc ? `<div class="prose a-syn">${desc}</div>${m.mine.sinopsis ? "" : `<p class="a-note">Sinopsis en inglés tomada de AniList${m.descSource ? ` (fuente original: ${esc(m.descSource)})` : ""}.</p>`}` : `<p class="a-note">Todavía no hay sinopsis.</p>`}
      </section>
      ${verFor(m, "box")}
      <section class="a-block" id="donde-verlo"><h2 class="rule-title">Dónde verlo</h2>
        ${m.watch.length ? `<div class="a-watch">${m.watch.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener"${l.color ? ` style="--wc:${esc(l.color)}"` : ""}>${l.icon ? `<img src="${esc(l.icon)}" alt="" width="20" height="20">` : ""}<span>${esc(l.site)}${l.language ? ` <small>${esc(l.language)}</small>` : ""}</span><span aria-hidden="true">↗</span></a>`).join("")}</div>
        <p class="a-note">Servicios oficiales. Lo que hay en cada uno cambia según tu país.</p>`
        : `<p class="a-note">No conocemos un servicio oficial que lo tenga en línea ahora mismo. Busca en <a href="https://www.justwatch.com/search?q=${encodeURIComponent(m.english || m.title)}" target="_blank" rel="noopener">JustWatch</a> cuál lo tiene en tu país.</p>`}
      </section>
      ${m.trailer ? `<section class="a-block"><h2 class="rule-title">Tráiler</h2>
        <div class="a-trailer"><button type="button" data-yt="${esc(m.trailer)}" aria-label="Reproducir el tráiler de ${esc(m.title)}"><img src="https://i.ytimg.com/vi/${esc(m.trailer)}/hqdefault.jpg" alt="" loading="lazy"><span class="a-play" aria-hidden="true"></span></button></div>
        <noscript><p><a href="https://www.youtube.com/watch?v=${esc(m.trailer)}">Ver el tráiler en YouTube</a></p></noscript></section>` : ""}
      ${eps.length ? `<section class="a-block"><h2 class="rule-title">Episodios oficiales</h2>
        <div class="a-oeps">${eps.slice(0, 12).map(epItem).join("")}</div>
        ${eps.length > 12 ? `<details class="a-moreeps"><summary>Ver los ${eps.length} episodios</summary><div class="a-oeps">${eps.slice(12).map(epItem).join("")}</div></details>` : ""}
        <p class="a-note">Cada episodio se abre en el servicio oficial (${esc([...new Set(eps.map((e) => e.site))].join(", "))}).</p></section>` : ""}
      ${m.posts.length ? `<section class="a-block"><h2 class="rule-title">Lo que escribí sobre este anime</h2><div class="cards">${m.posts.map(postCard).join("")}</div></section>` : ""}
      ${rels.length ? `<section class="a-block"><h2 class="rule-title">Relacionados</h2><div class="a-rels">${rels.map((e) => relCard(e.node, RELATIONS[e.relationType])).join("")}</div></section>` : ""}
      ${recs.length ? `<section class="a-block"><h2 class="rule-title">Si te gustó, prueba</h2><div class="a-rels">${recs.map((r) => relCard({ ...r, type: "ANIME" }, "Recomendado")).join("")}</div></section>` : ""}
      ${giscus ? `<section class="a-block"><h2 class="rule-title">Comentarios</h2><div id="a-giscus" data-repo="${esc(giscus.repo)}" data-repo-id="${esc(giscus.repoId)}" data-category="${esc(giscus.category)}" data-category-id="${esc(giscus.categoryId)}"><p class="a-note">Cargando comentarios…</p></div></section>` : ""}
    </div>
    <aside class="a-dside">
      <h2 class="rule-title">Ficha</h2>
      <dl class="a-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <p class="a-ext"><a href="https://anilist.co/anime/${m.id}" target="_blank" rel="noopener">AniList ↗</a>${m.idMal ? `<a href="https://myanimelist.net/anime/${m.idMal}" target="_blank" rel="noopener">MyAnimeList ↗</a>` : ""}${m.links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.site === "Official Site" ? "Sitio oficial" : l.site)} ↗</a>`).join("")}</p>
    </aside>
  </div>
</article>
${credit}
${script}`;
    write(`${section.slug}/${m.slug}/index.html`, layout({
      title: m.title, description: descriptionMeta, urlPath: m.url, type: "video.tv_show",
      image: m.banner || m.coverXL, body,
      head: css + `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`,
    }));
    urls.push(m.url);
  }
  return { urls, count: A.media.length };
}

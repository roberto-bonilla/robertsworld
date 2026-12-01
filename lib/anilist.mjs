// Datos de anime desde AniList (https://anilist.co), API pública y gratuita.
// Se consulta al compilar el sitio. Si AniList no responde, se usa la última copia guardada
// en .cache/anilist.json; si tampoco hay copia, la sección Anime se publica solo con tus artículos.

import fs from "node:fs";
import path from "node:path";

const API = "https://graphql.anilist.co";
const CACHE_HOURS = 6;          // en tu compu: reutiliza la copia si tiene menos de 6 horas
const GAP_MS = 2100;            // AniList permite ~30 consultas por minuto

const MEDIA_FIELDS = `
  id idMal title { romaji english native } synonyms description(asHtml: false)
  format status season seasonYear episodes duration source genres countryOfOrigin
  averageScore meanScore popularity favourites
  coverImage { extraLarge large color } bannerImage
  startDate { year month day } endDate { year month day }
  nextAiringEpisode { airingAt episode }
  trailer { id site }
  studios(isMain: true) { nodes { name } }
  externalLinks { site url type language color icon }
  streamingEpisodes { title thumbnail url site }
  relations { edges { relationType node { id type format title { romaji } seasonYear coverImage { large } } } }
  recommendations(perPage: 8, sort: RATING_DESC) { nodes { mediaRecommendation { id type isAdult title { romaji } coverImage { large } format seasonYear } } }
`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastCall = 0;

async function gql(query, variables, tries = 4) {
  const wait = lastCall + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
  let res;
  try {
    res = await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (e) {
    if (tries > 1) { await sleep(3000); return gql(query, variables, tries - 1); }
    throw e;
  }
  if (res.status === 429 && tries > 1) {
    const s = Number(res.headers.get("retry-after")) || 60;
    console.log(`  AniList pide esperar ${s} s…`);
    await sleep(s * 1000 + 500);
    return gql(query, variables, tries - 1);
  }
  if (res.status >= 500 && tries > 1) { await sleep(4000); return gql(query, variables, tries - 1); }
  const json = await res.json();
  if (json.errors?.length) throw new Error("AniList: " + json.errors.map((e) => e.message).join("; "));
  return json.data;
}

// Lista paginada de series (50 por página).
async function mediaPages(filter, args, pages) {
  const out = [];
  for (let page = 1; page <= pages; page++) {
    const data = await gql(
      `query($page:Int ${args.decl}) { Page(page:$page, perPage:50) { pageInfo { hasNextPage }
        media(type: ANIME, isAdult: false ${filter}) { ${MEDIA_FIELDS} } } }`,
      { page, ...args.vars },
    );
    out.push(...data.Page.media);
    if (!data.Page.pageInfo.hasNextPage) break;
  }
  return out;
}

async function byIds(ids) {
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    out.push(...await mediaPages(`, id_in: $ids`, { decl: ", $ids:[Int]", vars: { ids: ids.slice(i, i + 50) } }, 1));
  }
  return out;
}

async function schedule(from, to) {
  const out = [];
  for (let page = 1; page <= 8; page++) {
    const data = await gql(
      `query($page:Int,$from:Int,$to:Int) { Page(page:$page, perPage:50) { pageInfo { hasNextPage }
        airingSchedules(airingAt_greater:$from, airingAt_lesser:$to, sort: TIME) { episode airingAt media { id isAdult countryOfOrigin } } } }`,
      { page, from, to },
    );
    out.push(...data.Page.airingSchedules);
    if (!data.Page.pageInfo.hasNextPage) break;
  }
  return out
    .filter((s) => s.media && !s.media.isAdult && s.media.countryOfOrigin === "JP")
    .map((s) => ({ id: s.media.id, episode: s.episode, at: s.airingAt }));
}

export const currentSeason = (d = new Date()) => {
  const m = d.getUTCMonth();
  const season = ["WINTER", "WINTER", "WINTER", "SPRING", "SPRING", "SPRING", "SUMMER", "SUMMER", "SUMMER", "FALL", "FALL", "FALL"][m];
  return { season, year: d.getUTCFullYear() };
};
const nextSeason = ({ season, year }) => {
  const order = ["WINTER", "SPRING", "SUMMER", "FALL"];
  const i = order.indexOf(season);
  return i === 3 ? { season: "WINTER", year: year + 1 } : { season: order[i + 1], year };
};

/**
 * Descarga todo lo necesario para la sección Anime.
 * @param {object} o
 * @param {number[]} o.ids       series que tú elegiste (fichas y artículos)
 * @param {string}  o.cacheFile ruta de la copia local
 * @param {object}  o.limits    { populares, mejorValoradas, temporada } (número de series)
 */
export async function loadAnime({ ids = [], cacheFile, limits = {} }) {
  const lim = { populares: 300, mejorValoradas: 100, temporada: 100, proxima: 50, ...limits };
  const key = JSON.stringify({ ids: [...ids].sort((a, b) => a - b), lim });
  let cached = null;
  try { cached = JSON.parse(fs.readFileSync(cacheFile, "utf8")); } catch {}
  const fresh = cached && cached.key === key && Date.now() - cached.fetchedAt < CACHE_HOURS * 3600e3;
  if (fresh && !process.env.ANIME_REFRESH) return { ...cached, source: "copia local" };
  if (process.env.ANIME_OFFLINE) {
    if (cached) return { ...cached, source: "copia local (sin conexión)" };
    return null;
  }

  try {
    const t0 = Date.now();
    const now = Math.floor(Date.now() / 1000);
    const cur = currentSeason(), nxt = nextSeason(cur);
    const pages = (n) => Math.max(0, Math.ceil(n / 50));
    const season = (s) => ({ decl: ", $season:MediaSeason, $year:Int", vars: { season: s.season, year: s.year } });
    process.stdout.write("  Anime: consultando AniList");
    const tick = (x) => { process.stdout.write("."); return x; };

    const seasonal = tick(await mediaPages(`, season:$season, seasonYear:$year, sort:POPULARITY_DESC`, season(cur), pages(lim.temporada)));
    const upcoming = tick(await mediaPages(`, season:$season, seasonYear:$year, sort:POPULARITY_DESC`, season(nxt), pages(lim.proxima)));
    const popular = tick(await mediaPages(`, sort:POPULARITY_DESC`, { decl: "", vars: {} }, pages(lim.populares)));
    const top = tick(await mediaPages(`, sort:SCORE_DESC, popularity_greater: 20000`, { decl: "", vars: {} }, pages(lim.mejorValoradas)));
    // Horario: de hace 3 días a dentro de 8 (para "episodios recientes" y la semana que viene).
    const sched = tick(await schedule(now - 3 * 86400, now + 8 * 86400));

    const media = new Map();
    for (const m of [...seasonal, ...upcoming, ...popular, ...top]) media.set(m.id, m);
    const missing = [...new Set([...ids, ...sched.map((s) => s.id)])].filter((id) => !media.has(id));
    if (missing.length) for (const m of tick(await byIds(missing))) media.set(m.id, m);
    process.stdout.write(` ${media.size} series en ${Math.round((Date.now() - t0) / 1000)} s\n`);

    const data = {
      key, fetchedAt: Date.now(),
      season: cur, next: nxt,
      media: [...media.values()],
      lists: {
        temporada: seasonal.map((m) => m.id),
        proxima: upcoming.map((m) => m.id),
        populares: popular.map((m) => m.id),
        mejores: top.map((m) => m.id),
      },
      schedule: sched.filter((s) => media.has(s.id)),
    };
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    fs.writeFileSync(cacheFile, JSON.stringify(data));
    return { ...data, source: "AniList" };
  } catch (e) {
    process.stdout.write("\n");
    console.warn(`  ⚠ No pude consultar AniList (${e.message}).`);
    if (cached) { console.warn("    Uso la última copia guardada."); return { ...cached, source: "copia local (AniList no respondió)" }; }
    console.warn("    La sección Anime se publicará solo con tus artículos.");
    return null;
  }
}

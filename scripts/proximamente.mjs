// Actualiza las películas de «Próximamente» (content/proximamente.json).
// - Quita las que ya se estrenaron (y sus pósters).
// - Agrega los próximos estrenos geek en imagen real (ciencia ficción, superhéroes, fantasía,
//   videojuegos, terror, monstruos…) de los próximos MESES meses, según las listas de estrenos de Wikipedia.
// - Busca el póster oficial en IMDb.
// - Series y caricaturas de televisión: calendario público de TVmaze (https://www.tvmaze.com/api, CC BY-SA).
// Todo es automático. Lo que agregues o corrijas a mano en el panel se respeta; solo la fecha se mantiene al día
// cuando el título aparece en esas listas.
// Uso: node scripts/proximamente.mjs   (se ejecuta solo cada 4 horas con GitHub Actions)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const MESES = 8;      // ventana hacia adelante
const MAX_AUTO = 16;  // máximo de películas agregadas automáticamente (sin contar las de terror)
const MAX_TERROR = 20; // máximo de películas de terror y monstruos agregadas automáticamente
const FILE = "content/proximamente.json";
const DIR = "content/images/proximamente";
const UA = { "User-Agent": "RobertsWorldBlog/1.0 (blog personal; actualización de estrenos)" };

const hoy = new Date();
const iso = (d) => d.toISOString().slice(0, 10);
const hasta = new Date(hoy); hasta.setMonth(hasta.getMonth() + MESES);
const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => norm(s).replace(/ /g, "-").slice(0, 60);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/<[^>]+>/g, "").trim();

async function wiki(params, lang = "en") {
  const u = `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params });
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u, { headers: UA });
    if (r.ok) return r.json();
    await sleep(1500 * (i + 1));
  }
  throw new Error("Wikipedia no respondió: " + u);
}

// 1) Estrenos de la lista «List of American films of AÑO»
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
async function estrenos(year) {
  let html;
  try { html = (await wiki({ action: "parse", page: `List_of_American_films_of_${year}`, prop: "text" })).parse.text; }
  catch { return []; }
  const out = [];
  let month = 0, day = 0;
  for (const row of html.split("<tr")) {
    const m = row.match(/aria-label="(January|February|March|April|May|June|July|August|September|October|November|December)"/);
    if (m) month = MONTHS.indexOf(m[1]) + 1;
    const d = row.match(/<td[^>]*>\s*<b>(\d{1,2})<\/b>/);
    if (d) day = Number(d[1]);
    const t = row.match(/<td><i><a href="\/wiki\/([^"#]+)(?:#[^"]*)?"[^>]*>(.*?)<\/a><\/i>/);
    if (!t || !month || !day) continue;
    const cells = row.split("<td");
    const studio = decode(cells[cells.findIndex((c) => c.includes("<i><a")) + 1] || "");
    out.push({ titulo: decode(t[2]), page: decodeURIComponent(t[1]).replace(/_/g, " "), sectionLink: t[0].includes("#"), studio,
      fecha: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` });
  }
  return out;
}

// 2) ¿Es geek y en imagen real? (categorías de Wikipedia + estudio)
const GEEK = /science fiction|superhero|fantasy|based on video games|based on marvel|based on dc comics|based on comics|kaiju|godzilla|star wars|transformers|space adventure|cyberpunk|dystopian|alien invasion|based on hasbro|based on anime|based on manga/i;
// Terror y monstruos: cupo aparte (MAX_TERROR) y solo de estudios con estreno amplio en cines,
// para que las decenas de películas de terror pequeñas no saquen a las demás de la lista.
const TERROR = /horror|monster|werewol|vampire|zombie|slasher|supernatural|ghost films/i;
const TERROR_STUDIO = /Universal|Blumhouse|Focus Features|Warner|New Line|Paramount|Columbia|Sony|Screen Gems|TriStar|20th Century|Searchlight|Disney|Lionsgate|A24|Neon|Amazon|Metro-Goldwyn|Black Bear|Cineverse|Netflix/i;
const GEEK_STUDIO = /Marvel Studios|DC Studios|Lucasfilm|Legendary|Nintendo|Sega|Toho|Hasbro|Skydance Animation/i;
const ANIMADO = /animated|animation|pixar|illumination|dreamworks animation|sony pictures animation|walt disney animation/i;
async function categorias(pages) {
  const res = {};
  for (let i = 0; i < pages.length; i += 40) {
    const chunk = pages.slice(i, i + 40);
    // Wikipedia entrega como máximo 500 categorías por consulta: se piden las siguientes con «clcontinue»
    let cont = {};
    do {
      const d = await wiki({ action: "query", prop: "categories", cllimit: "max", titles: chunk.join("|"), redirects: "1", ...cont });
      const back = {}; for (const r of d.query.redirects || []) back[r.to] = r.from;
      for (const n of d.query.normalized || []) back[n.to] = back[n.to] || n.from;
      for (const p of d.query.pages || []) {
        const k = back[p.title] || p.title;
        const cs = (p.categories || []).map((c) => c.title).join(" | ");
        if (cs) res[k] = res[k] ? `${res[k]} | ${cs}` : cs; else res[k] ||= "";
      }
      cont = d.continue?.clcontinue ? { clcontinue: d.continue.clcontinue, continue: d.continue.continue } : null;
      await sleep(400);
    } while (cont);
  }
  return res;
}

// Título casi igual: uno empieza con las palabras completas del otro («Crawl 2» no es «Crawlers»)
const parecido = (a, b) => { const x = norm(a) + " ", y = norm(b) + " "; return x.startsWith(y) || y.startsWith(x); };

// Géneros para los filtros de la página, según las categorías de Wikipedia (se pueden corregir en el panel)
const GENEROS = [["Terror", /horror|slasher|monster movies|zombie|vampire|werewol/i], ["Superhéroes", /superhero/i], ["Ciencia ficción", /science fiction|space adventure|cyberpunk|dystopian|alien invasion|kaiju/i],
  ["Fantasía", /fantasy|supernatural|fairies|dragons/i], ["Acción y aventura", /action|adventure/i], ["Comedia", /comedy/i], ["Romance", /romance|romantic/i], ["Musical", /musical/i], ["Drama y suspenso", /drama films|thriller|mystery/i]];
const generosDe = (k) => GENEROS.filter(([, re]) => re.test(String(k || "").replace(/science fiction action/gi, "science fiction | action"))).map(([g]) => g).slice(0, 3);

// 3) Póster oficial (IMDb) — se guarda en 460×690
// qids: tipos de IMDb aceptados (películas por defecto; para series: tvSeries / tvMiniSeries).
// Para series no se exige el año, porque una temporada nueva conserva el año de la serie original.
async function guardarPoster(url, file) {
    const tmp = path.join(DIR, "_tmp.jpg");
    fs.writeFileSync(tmp, Buffer.from(await (await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } })).arrayBuffer()));
    // Nunca se recorta: si no es 2:3, la imagen completa va centrada sobre una versión difuminada de sí misma
    execFileSync("python", ["-c", `from PIL import Image, ImageFilter, ImageEnhance
im=Image.open(r"${tmp}").convert("RGB"); w,h=im.size
if abs(w/h-2/3)>0.04:
    bg=ImageEnhance.Brightness(im.resize((920,1380)).filter(ImageFilter.GaussianBlur(40))).enhance(0.55)
    t=im.copy(); t.thumbnail((920,1380),Image.LANCZOS)
    if t.width<920 and t.height<1380: t=im.resize((920,round(h*920/w)),Image.LANCZOS) if w/h>2/3 else im.resize((round(w*1380/h),1380),Image.LANCZOS)
    bg.paste(t,((920-t.width)//2,(1380-t.height)//2)); im=bg
im.resize((460,690),Image.LANCZOS).save(r"${file}",quality=86)`]);
    fs.rmSync(tmp);
    return "/" + file.replace(/^content\//, "");
}
async function poster(titulo, year, file, qids = ["movie", "tvMovie"]) {
  try {
    const r = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(titulo.toLowerCase())}.json`, { headers: { "User-Agent": "Mozilla/5.0" } });
    const list = (await r.json()).d || [];
    const esSerie = qids.some((q) => q.startsWith("tv") && q !== "tvMovie");
    const okAnio = (x) => esSerie || Math.abs((x.y || 0) - year) <= 1;
    const hit = list.find((x) => qids.includes(x.qid) && x.i?.imageUrl && okAnio(x) && norm(x.l) === norm(titulo))
      || (esSerie ? null : list.find((x) => qids.includes(x.qid) && x.i?.imageUrl && okAnio(x) && parecido(x.l, titulo)));
    if (!hit) return "";
    // Sin póster oficial todavía, IMDb devuelve fotos sueltas (actores, rodaje): mejor la tarjeta con el título
    if (!esSerie && hit.i.width / hit.i.height > 0.78) return "";
    return await guardarPoster(hit.i.imageUrl, file);
  } catch { return ""; }
}

// 4) Descripción corta en español (primera oración del artículo en Wikipedia en español, si existe).
//    Con «frases» mayor se usa como reseña inicial de las películas nuevas, hasta que alguien escriba una mejor.
async function descripcion(page, frases = 1) {
  try {
    const ll = await wiki({ action: "query", prop: "langlinks", lllang: "es", titles: page, redirects: "1" });
    const es = ll.query.pages?.[0]?.langlinks?.[0]?.title;
    if (!es) return "";
    const ex = await wiki({ action: "query", prop: "extracts", exintro: "1", explaintext: "1", exsentences: String(frases), titles: es }, "es");
    const t = (ex.query.pages?.[0]?.extract || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+([.,;:])/g, "$1").trim();
    if (frases > 1) return t;
    return t.length > 220 ? t.slice(0, 217).replace(/\s+\S*$/, "") + "…" : t;
  } catch { return ""; }
}

// Ficha corta en español para lo que todavía no tiene descripción (así ninguna tarjeta sale vacía)
const ficha = (que, generos, donde) => `${que}${donde && donde !== "Cines" ? `, en ${donde}` : ""}.${generos.length ? ` ${generos.slice(0, 2).join(" · ")}.` : ""}`;

// 5) Series y caricaturas de televisión (TVmaze): primer capítulo de cada serie o temporada nueva
const MAX_SERIES = 30, MAX_CARIC_TV = 14;
const CANALES = /^(Netflix|Prime Video|Disney\+|HBO Max|HBO|Apple TV\+?|Paramount\+|Hulu|AMC\+?|MGM\+|Peacock|FX|FOX|Syfy|Adult Swim|Cartoon Network|Disney Channel|Nickelodeon|Starz)$/;
const TV_GEEK = /Science-Fiction|Fantasy|Supernatural|Horror/;
const TV_ACCION = /Action|Adventure|Thriller|Crime|Mystery/;
const TV_GENEROS = { "Science-Fiction": "Ciencia ficción", Fantasy: "Fantasía", Supernatural: "Fantasía", Horror: "Terror", Action: "Acción y aventura", Adventure: "Acción y aventura", Comedy: "Comedia", Romance: "Romance", Music: "Musical", Drama: "Drama y suspenso", Thriller: "Drama y suspenso", Crime: "Drama y suspenso", Mystery: "Drama y suspenso" };
async function calendarioTV() {
  const r = await fetch("https://api.tvmaze.com/schedule/full", { headers: UA });
  if (!r.ok) throw new Error("TVmaze respondió " + r.status);
  const m = {};
  for (const e of await r.json()) {
    const s = e._embedded?.show;
    if (!s || e.number !== 1 || !e.airdate || e.airdate < iso(hoy) || e.airdate > iso(hasta)) continue;
    // Las temporadas numeradas por año son telenovelas y programas diarios; solo cuentan si la serie es nueva
    const anual = e.season > 1900;
    if (anual && s.premiered !== e.airdate) continue;
    if (s.language === "Japanese" || (s.genres || []).includes("Anime")) { if (s.type === "Animation") continue; } // el anime tiene su propia lista
    const k = s.id + "-" + e.season;
    if (m[k] && m[k].fecha <= e.airdate) continue;
    const canal = (s.webChannel || s.network)?.name || "";
    m[k] = { id: s.id, nombre: s.name, temporada: anual ? 1 : e.season, fecha: e.airdate, tipo: s.type, canal, peso: s.weight || 0, g: s.genres || [], imagen: s.image?.original || "",
      plataforma: canal === "HBO" ? "HBO Max" : canal, generos: [...new Set(Object.keys(TV_GENEROS).filter((g) => (s.genres || []).includes(g)).map((g) => TV_GENEROS[g]))].slice(0, 3) };
  }
  return Object.values(m).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
const quiereSerie = (x) => { const g = x.g.join("|"); return x.tipo === "Scripted" && CANALES.test(x.canal) && x.canal !== "FOX" && ((TV_GEEK.test(g) && x.peso >= 85) || (TV_ACCION.test(g) && x.peso >= 99) || x.peso >= 100); };
const quiereCaric = (x) => x.tipo === "Animation" && CANALES.test(x.canal) && x.peso >= 88 && !x.g.includes("Children");
const tempDe = (t) => Number(String(t).match(/(?:temporada|season)\s*(\d+)/i)?.[1] || 1);
const baseDe = (t) => norm(String(t).replace(/,?\s*(temporada|season)\s*\d+.*$/i, ""));

// Mezcla el calendario con lo publicado: conserva título, póster y reseña de lo que ya estaba y le pone la fecha al día
async function mezclarTV(actuales, tv, quiere, max, dir, que) {
  const out = [...actuales];
  const libres = new Set(out);
  let nuevas = 0;
  // Primero lo geek (ciencia ficción, fantasía, terror) y luego lo más popular, por si se llega al máximo
  const nota = (x) => (TV_GEEK.test(x.g.join("|")) ? 1000 : 0) + x.peso;
  for (const x of [...tv].sort((a, b) => nota(b) - nota(a))) {
    const y = [...libres].find((o) => o.tvmaze ? o.tvmaze === x.id && tempDe(o.titulo) === x.temporada
      : tempDe(o.titulo) === x.temporada && (baseDe(o.titulo) === norm(x.nombre) || baseDe(o.titulo).startsWith(norm(x.nombre) + " ") && o.fecha === x.fecha));
    if (y) {
      libres.delete(y);
      if (y.fecha !== x.fecha) console.log("↻ fecha", y.titulo, y.fecha, "→", x.fecha);
      Object.assign(y, { fecha: x.fecha, tvmaze: x.id, auto: true });
      y.generos = y.generos?.length ? y.generos : x.generos;
      if (!y.poster && x.imagen) y.poster = await guardarPoster(x.imagen, `${dir}/${slug(y.titulo)}.webp`).catch(() => "");
      continue;
    }
    if (!quiere(x) || out.length >= max) continue;
    const titulo = x.nombre + (x.temporada > 1 ? `, temporada ${x.temporada}` : "");
    out.push({ titulo, fecha: x.fecha, plataforma: x.plataforma, ...(que === "Caricatura" ? { tipo: "Serie" } : {}),
      poster: x.imagen ? await guardarPoster(x.imagen, `${dir}/${slug(titulo)}.webp`).catch(() => "") : "",
      generos: x.generos, descripcion: ficha(x.temporada > 1 ? `Vuelve con su temporada ${x.temporada}` : que === "Caricatura" ? "Serie animada nueva" : "Serie nueva", x.generos, x.plataforma),
      resena: "", enlace: "", tvmaze: x.id, auto: true });
    nuevas++;
    console.log("✔", que.toLowerCase(), x.fecha, titulo);
    await sleep(300);
  }
  console.log(`${que}s: ${out.length} (${nuevas} nuevas)`);
  return out;
}

// ---- Proceso ----
const P = JSON.parse(fs.readFileSync(FILE, "utf8"));
fs.mkdirSync(DIR, { recursive: true });
const vigentes = (P.peliculas || []).filter((x) => x && x.titulo && (!x.fecha || x.fecha >= iso(hoy)));
const manuales = vigentes.filter((x) => !x.auto);

const años = [...new Set([hoy.getFullYear(), hasta.getFullYear()])];
let cand = [];
for (const y of años) cand.push(...await estrenos(y));
cand = cand.filter((c) => c.fecha >= iso(hoy) && c.fecha <= iso(hasta));
if (!cand.length) { console.error("No pude leer las listas de estrenos; no cambio nada."); process.exit(1); }

const cats = await categorias([...new Set(cand.filter((c) => !c.sectionLink).map((c) => c.page))]);
const geek = cand.filter((c) => {
  const k = cats[c.page] || "";
  // Las animadas van a «Caricaturas»; las de actores reales hechas por estudios de animación sí se quedan aquí
  if (/animated films/i.test(k) && !/live action and animation|live-action/i.test(k)) return false;
  if (!k && ANIMADO.test(c.studio)) return false;
  if (GEEK.test(k) || GEEK_STUDIO.test(c.studio)) return true;
  c.terror = TERROR.test(k) && TERROR_STUDIO.test(c.studio);
  return c.terror;
});

// Las que se pusieron a mano también mantienen la fecha al día
for (const x of manuales) {
  const c = cand.find((c) => [x.titulo, x.original].filter(Boolean).some((n) => norm(n) === norm(c.titulo)));
  if (c && x.fecha !== c.fecha) { console.log("↻ fecha", x.titulo, x.fecha, "→", c.fecha); x.fecha = c.fecha; }
}

const ya = new Set(manuales.flatMap((x) => [norm(x.titulo), x.original && norm(x.original)]).filter(Boolean));
const previosAuto = Object.fromEntries(vigentes.filter((x) => x.auto).map((x) => [norm(x.titulo), x]));
const auto = [], cupo = { geek: MAX_AUTO, terror: MAX_TERROR };
for (const c of geek) {
  const tipo = c.terror ? "terror" : "geek";
  if (ya.has(norm(c.titulo)) || cupo[tipo] <= 0) continue;
  cupo[tipo]--;
  ya.add(norm(c.titulo));
  const prev = previosAuto[norm(c.titulo)];
  const file = `${DIR}/${slug(c.titulo)}.webp`;
  const item = {
    titulo: c.titulo, fecha: c.fecha, plataforma: prev?.plataforma || "Cines",
    poster: prev?.poster && fs.existsSync("content" + prev.poster) ? prev.poster : await poster(c.titulo, Number(c.fecha.slice(0, 4)), file),
    descripcion: prev?.descripcion || await descripcion(c.page) || ficha("Película nueva", generosDe(cats[c.page]), ""),
    ...(prev?.resena ? { resena: prev.resena, resenaFecha: prev.resenaFecha, resenaOrigen: prev.resenaOrigen, fija: prev.fija } : { resena: await descripcion(c.page, 5), resenaOrigen: "wikipedia" }),
    enlace: prev?.enlace || "", generos: prev?.generos?.length ? prev.generos : generosDe(cats[c.page]), auto: true,
  };
  auto.push(item);
  console.log("✔", c.fecha, c.titulo, item.poster ? "" : "(sin póster)");
  await sleep(300);
}

P.peliculas = [...manuales, ...auto].sort((a, b) => String(a.fecha || "9999").localeCompare(String(b.fecha || "9999")));

// Borra pósters que ya nadie usa
const usados = new Set(P.peliculas.map((x) => x.poster && path.basename(x.poster)).filter(Boolean));
for (const f of fs.readdirSync(DIR)) if (!usados.has(f)) fs.rmSync(path.join(DIR, f));

// ---- Caricaturas: películas animadas (Wikipedia) + series animadas (TVmaze) ----
// ---- Series de televisión y caricaturas de TV: calendario de TVmaze ----
const vigente = (x) => x && x.titulo && (!x.fecha || (String(x.fecha).length === 7 ? x.fecha >= iso(hoy).slice(0, 7) : x.fecha >= iso(hoy)));
const porFecha = (a, b) => String(a.fecha || "9999").localeCompare(String(b.fecha || "9999"));
const MAX_CARIC = 12;
const DIR_C = "content/images/proximamente-caricaturas", DIR_S = "content/images/proximamente-series";
fs.mkdirSync(DIR_C, { recursive: true }); fs.mkdirSync(DIR_S, { recursive: true });

const caricVig = (P.caricaturas || []).filter(vigente);
let tv = [];
try { tv = await calendarioTV(); } catch (e) { console.log("Sin calendario de TV en esta corrida (se deja lo publicado):", e.message); }
// Las que no son películas automáticas de Wikipedia: series animadas y lo puesto a mano
const caricMan = await mezclarTV(caricVig.filter((x) => !x.auto || x.tvmaze), tv.filter((x) => x.tipo === "Animation"), quiereCaric, MAX_CARIC_TV, DIR_C, "Caricatura");
// Lo que ya está en «Películas» (por su página de Wikipedia o por título) no se repite en «Caricaturas»
const enPeliculas = new Set([...geek.map((c) => c.page), ...P.peliculas.map((x) => x.titulo)].map(norm));
const yaC = new Set([...caricMan.map((x) => norm(x.titulo)), ...P.peliculas.map((x) => norm(x.titulo))]);
const prevC = Object.fromEntries(caricVig.filter((x) => x.auto && !x.tvmaze).map((x) => [norm(x.titulo), x]));
// Solo animación de verdad: Wikipedia la clasifica como «animated films» y no como mezcla con actores reales
// (así no entran remakes live action de estudios de animación, como Cómo entrenar a tu dragón, ni Sonic).
const animadas = cand.filter((c) => { const k = cats[c.page] || ""; return /animated films/i.test(k) && !/live action and animation|live-action/i.test(k); });
const caricAuto = [];
for (const c of animadas) {
  if (yaC.has(norm(c.titulo)) || enPeliculas.has(norm(c.page)) || caricAuto.length >= MAX_CARIC) continue;
  yaC.add(norm(c.titulo));
  const prev = prevC[norm(c.titulo)];
  caricAuto.push({
    titulo: c.titulo, fecha: c.fecha, plataforma: prev?.plataforma || "Cines", tipo: "Película",
    poster: prev?.poster && fs.existsSync("content" + prev.poster) ? prev.poster : await poster(c.titulo, Number(c.fecha.slice(0, 4)), `${DIR_C}/${slug(c.titulo)}.webp`),
    descripcion: prev?.descripcion || await descripcion(c.page) || ficha("Película nueva", generosDe(cats[c.page]), ""),
    ...(prev?.resena ? { resena: prev.resena, resenaFecha: prev.resenaFecha, resenaOrigen: prev.resenaOrigen, fija: prev.fija } : { resena: await descripcion(c.page, 5), resenaOrigen: "wikipedia" }),
    enlace: prev?.enlace || "", generos: prev?.generos?.length ? prev.generos : generosDe(cats[c.page]), auto: true,
  });
  console.log("✔ caricatura", c.fecha, c.titulo);
  await sleep(300);
}
P.caricaturas = [...caricMan, ...caricAuto].sort(porFecha);

P.series = (await mezclarTV((P.series || []).filter(vigente), tv.filter((x) => x.tipo === "Scripted"), quiereSerie, MAX_SERIES, DIR_S, "Serie")).sort(porFecha);
// Series (y caricaturas a mano) sin póster: se busca en IMDb por el nombre de la serie, sin «, temporada N»
for (const [lista, dir] of [[P.series, DIR_S], [caricMan, DIR_C]]) {
  for (const x of lista) {
    if (x.tvmaze || (x.poster && fs.existsSync("content" + x.poster))) continue;
    const base = x.titulo.replace(/,?\s*(temporada|season|parte|part)\s*\d+.*$/i, "").trim();
    const p = await poster(base, Number(String(x.fecha || "").slice(0, 4)) || hoy.getFullYear(), `${dir}/${slug(x.titulo)}.webp`, x.tipo === "Película" ? ["movie", "tvMovie"] : ["tvSeries", "tvMiniSeries"]);
    if (p) { x.poster = p; console.log("✔ póster", x.titulo); }
    await sleep(300);
  }
}
for (const [lista, dir] of [[P.series, DIR_S], [P.caricaturas, DIR_C]]) {
  const usa = new Set(lista.map((x) => x.poster && path.basename(x.poster)).filter(Boolean));
  for (const f of fs.readdirSync(dir)) if (!usa.has(f)) fs.rmSync(path.join(dir, f));
}

fs.writeFileSync(FILE, JSON.stringify(P, null, 2) + "\n");
console.log(`Listo: películas ${P.peliculas.length} · caricaturas ${P.caricaturas.length} · series ${P.series.length}.`);

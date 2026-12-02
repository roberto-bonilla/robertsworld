// Actualiza las películas de «Próximamente» (content/proximamente.json).
// - Quita las que ya se estrenaron (y sus pósters).
// - Agrega los próximos estrenos geek en imagen real (ciencia ficción, superhéroes, fantasía,
//   videojuegos, monstruos…) de los próximos MESES meses, según las listas de estrenos de Wikipedia.
// - Busca el póster oficial en IMDb.
// Las películas que agregues a mano desde el panel se respetan siempre.
// Uso: node scripts/proximamente.mjs   (se ejecuta solo cada día con GitHub Actions)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const MESES = 8;      // ventana hacia adelante
const MAX_AUTO = 16;  // máximo de películas agregadas automáticamente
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
const GEEK_STUDIO = /Marvel Studios|DC Studios|Lucasfilm|Legendary|Nintendo|Sega|Toho|Hasbro|Skydance Animation/i;
const ANIMADO = /animated|animation|pixar|illumination|dreamworks animation|sony pictures animation|walt disney animation/i;
async function categorias(pages) {
  const res = {};
  for (let i = 0; i < pages.length; i += 40) {
    const chunk = pages.slice(i, i + 40);
    const d = await wiki({ action: "query", prop: "categories", cllimit: "max", titles: chunk.join("|"), redirects: "1" });
    const back = {}; for (const r of d.query.redirects || []) back[r.to] = r.from;
    for (const n of d.query.normalized || []) back[n.to] = back[n.to] || n.from;
    for (const p of d.query.pages || []) res[back[p.title] || p.title] = (p.categories || []).map((c) => c.title).join(" | ");
    await sleep(400);
  }
  return res;
}

// 3) Póster oficial (IMDb) — se guarda en 460×690
async function poster(titulo, year, file) {
  try {
    const r = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(titulo.toLowerCase())}.json`, { headers: { "User-Agent": "Mozilla/5.0" } });
    const list = (await r.json()).d || [];
    const hit = list.find((x) => ["movie", "tvMovie"].includes(x.qid) && x.i?.imageUrl && Math.abs((x.y || 0) - year) <= 1 && norm(x.l) === norm(titulo))
      || list.find((x) => ["movie", "tvMovie"].includes(x.qid) && x.i?.imageUrl && Math.abs((x.y || 0) - year) <= 1);
    if (!hit) return "";
    const tmp = path.join(DIR, "_tmp.jpg");
    fs.writeFileSync(tmp, Buffer.from(await (await fetch(hit.i.imageUrl, { headers: { "User-Agent": "Mozilla/5.0" } })).arrayBuffer()));
    execFileSync("python", ["-c", `from PIL import Image
im=Image.open(r"${tmp}").convert("RGB"); w,h=im.size
if w/h>0.72:
    bg=Image.new("RGB",(920,1380),im.getpixel((2,2))); im.thumbnail((900,900),Image.LANCZOS); bg.paste(im,((920-im.width)//2,(1380-im.height)//2)); im=bg
elif w/h<0.62:
    nh=int(w*1.5); y=(h-nh)//2; im=im.crop((0,y,w,y+nh))
im.resize((460,690),Image.LANCZOS).save(r"${file}",quality=86)`]);
    fs.rmSync(tmp);
    return "/" + file.replace(/^content\//, "");
  } catch { return ""; }
}

// 4) Descripción corta en español (primera oración del artículo en Wikipedia en español, si existe)
async function descripcion(page) {
  try {
    const ll = await wiki({ action: "query", prop: "langlinks", lllang: "es", titles: page, redirects: "1" });
    const es = ll.query.pages?.[0]?.langlinks?.[0]?.title;
    if (!es) return "";
    const ex = await wiki({ action: "query", prop: "extracts", exintro: "1", explaintext: "1", exsentences: "1", titles: es }, "es");
    const t = (ex.query.pages?.[0]?.extract || "").replace(/\s*\([^)]*\)/g, "").replace(/\s+([.,;:])/g, "$1").trim();
    return t.length > 220 ? t.slice(0, 217).replace(/\s+\S*$/, "") + "…" : t;
  } catch { return ""; }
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
  if (ANIMADO.test(c.studio) || /animated films/i.test(k)) return false;
  return GEEK.test(k) || GEEK_STUDIO.test(c.studio);
});

const ya = new Set(manuales.flatMap((x) => [norm(x.titulo), x.original && norm(x.original)]).filter(Boolean));
const previosAuto = Object.fromEntries(vigentes.filter((x) => x.auto).map((x) => [norm(x.titulo), x]));
const auto = [];
for (const c of geek) {
  if (ya.has(norm(c.titulo)) || auto.length >= MAX_AUTO) continue;
  ya.add(norm(c.titulo));
  const prev = previosAuto[norm(c.titulo)];
  const file = `${DIR}/${slug(c.titulo)}.webp`;
  const item = {
    titulo: c.titulo, fecha: c.fecha, plataforma: prev?.plataforma || "Cines",
    poster: prev?.poster && fs.existsSync("content" + prev.poster) ? prev.poster : await poster(c.titulo, Number(c.fecha.slice(0, 4)), file),
    descripcion: prev?.descripcion ?? await descripcion(c.page),
    enlace: prev?.enlace || "", auto: true,
  };
  auto.push(item);
  console.log("✔", c.fecha, c.titulo, item.poster ? "" : "(sin póster)");
  await sleep(300);
}

P.peliculas = [...manuales, ...auto].sort((a, b) => String(a.fecha || "9999").localeCompare(String(b.fecha || "9999")));

// Borra pósters que ya nadie usa
const usados = new Set(P.peliculas.map((x) => x.poster && path.basename(x.poster)).filter(Boolean));
for (const f of fs.readdirSync(DIR)) if (!usados.has(f)) fs.rmSync(path.join(DIR, f));

fs.writeFileSync(FILE, JSON.stringify(P, null, 2) + "\n");
console.log(`Listo: ${manuales.length} a mano + ${auto.length} automáticas.`);

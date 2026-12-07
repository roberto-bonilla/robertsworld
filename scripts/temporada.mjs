// Actualiza «Lo que viene»: los animes más esperados de la próxima temporada, según AniList.
// Uso: node scripts/temporada.mjs [cantidad]   (por defecto 12)
// Se ejecuta solo cada 4 horas con GitHub Actions (.github/workflows/temporada.yml).
// Las reseñas en español están en content/resenas-anime.json (por número de AniList) y no las toca este script.
// Escribe content/temporada.json y guarda los pósters en content/images/temporada/.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const N = Number(process.argv[2]) || 12;
const SEASONS = ["WINTER", "SPRING", "SUMMER", "FALL"];
const NOMBRES = { WINTER: "Invierno", SPRING: "Primavera", SUMMER: "Verano", FALL: "Otoño" };
const now = new Date();
const cur = Math.floor(now.getMonth() / 3); // 0 = invierno (ene–mar)
const nextIdx = (cur + 1) % 4;
const season = SEASONS[nextIdx];
const year = now.getFullYear() + (nextIdx === 0 ? 1 : 0);

const query = `{Page(perPage:${N + 8}){media(season:${season},seasonYear:${year},type:ANIME,isAdult:false,sort:POPULARITY_DESC,format_in:[TV,ONA,MOVIE]){
  id title{romaji english} format startDate{year month day} studios(isMain:true){nodes{name}} genres
  relations{edges{relationType}} coverImage{extraLarge} trailer{id site} siteUrl
  source episodes tags{name rank isMediaSpoiler} staff(perPage:12,sort:RELEVANCE){edges{role node{name{full}}}}}}}`;
const res = await fetch("https://graphql.anilist.co", {
  method: "POST",
  headers: { "Content-Type": "application/json", "User-Agent": "Mozilla/5.0 RobertsWorld" },
  body: JSON.stringify({ query }),
});
const list = (await res.json()).data.Page.media.filter((m) => m.coverImage?.extraLarge).slice(0, N);
if (list.length < 4) { console.error("AniList devolvió muy pocos títulos; no cambio nada."); process.exit(1); }

const dir = "content/images/temporada";
fs.mkdirSync(dir, { recursive: true });
const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

const items = [];
const keep = new Set();
for (const m of list) {
  const title = m.title.english || m.title.romaji;
  const file = `${dir}/${slug(title)}.webp`;
  keep.add(path.basename(file));
  const tmp = path.join(dir, "tmp.jpg");
  fs.writeFileSync(tmp, Buffer.from(await (await fetch(m.coverImage.extraLarge, { headers: { "User-Agent": "Mozilla/5.0" } })).arrayBuffer()));
  execFileSync("python", ["-c", `from PIL import Image
im=Image.open(r"${tmp}").convert("RGB")
w=min(460,im.width); im=im.resize((w,round(w*im.height/im.width)),Image.LANCZOS); im.save(r"${file}",quality=86)`]);
  fs.rmSync(tmp);
  const d = m.startDate;
  items.push({
    titulo: title,
    estreno: d.year && d.month ? `${d.year}-${String(d.month).padStart(2, "0")}${d.day ? "-" + String(d.day).padStart(2, "0") : ""}` : "",
    estudio: m.studios.nodes[0]?.name || "",
    id: m.id,
    generos: m.genres.slice(0, 4),
    temas: (m.tags || []).filter((t) => !t.isMediaSpoiler && t.rank >= 60).slice(0, 5).map((t) => t.name),
    fuente: m.source || "",
    episodios: m.episodes || null,
    director: (m.staff?.edges || []).find((e) => /^(Chief )?Director\s*$/i.test(e.role.trim()))?.node.name.full.replace(/\s+/g, " ") || "",
    autor: (m.staff?.edges || []).find((e) => /^Original (Creator|Story)/i.test(e.role))?.node.name.full.replace(/\s+/g, " ") || "",
    secuela: m.relations.edges.some((e) => e.relationType === "PREQUEL"),
    formato: m.format === "MOVIE" ? "Película" : m.format === "ONA" ? "ONA" : "Serie",
    poster: "/" + file.replace(/^content\//, ""),
    trailer: m.trailer?.site === "youtube" ? `https://www.youtube.com/watch?v=${m.trailer.id}` : "",
    enlace: m.siteUrl,
  });
  console.log("✔", title);
}

// Borra los pósters de títulos que ya no están en la lista
for (const f of fs.readdirSync(dir)) if (!keep.has(f)) fs.rmSync(path.join(dir, f));

fs.writeFileSync("content/temporada.json", JSON.stringify({
  titulo: `Lo que se viene nuevo en anime para ${NOMBRES[season].toLowerCase()} ${year}`,
  subtitulo: "Los estrenos más esperados de la próxima temporada",
  items,
}, null, 2) + "\n");
console.log(`Listo: ${items.length} títulos de ${NOMBRES[season]} ${year}.`);

// Actualiza la sección Videojuegos (content/juegos.json):
// - Top 5 de Steam: los más vendidos de la tienda, automático.
// - Top 5 de Nintendo y PlayStation: se editan desde el panel; si un juego no tiene imagen, la busca sola.
// - Recomps: últimos avances (versiones nuevas o actividad) de los proyectos de recompilación más conocidos.
// Uso: node scripts/juegos.mjs   (se ejecuta solo cada día con GitHub Actions)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const FILE = "content/juegos.json";
const DIR = "content/images/juegos";
fs.mkdirSync(DIR, { recursive: true });
const J = JSON.parse(fs.readFileSync(FILE, "utf8"));
const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => norm(s).replace(/ /g, "-").slice(0, 60);
const UA = { "User-Agent": "Mozilla/5.0" };

// Guarda una imagen como portada vertical 2:3 (460×690); si es horizontal o cuadrada, la centra sobre fondo difuminado.
async function guardar(url, file) {
  const tmp = path.join(DIR, "_tmp.img");
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error("imagen " + r.status);
  fs.writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
  execFileSync("python", ["-c", `from PIL import Image, ImageFilter
im=Image.open(r"${tmp}").convert("RGB"); w,h=im.size
if abs(w/h-2/3)>0.04:
    if w/h<2/3:
        nh=int(w*1.5); y=(h-nh)//2; im=im.crop((0,y,w,y+nh))
    else:
        bg=im.resize((920,1380)).filter(ImageFilter.GaussianBlur(40)); bg=Image.blend(bg,Image.new("RGB",bg.size,(10,14,24)),0.45)
        t=im.copy(); t.thumbnail((920,1380),Image.LANCZOS); bg.paste(t,(0,(1380-t.height)//2)); im=bg
im.resize((460,690),Image.LANCZOS).save(r"${file}",quality=86)`]);
  fs.rmSync(tmp);
  return "/" + file.replace(/^content\//, "");
}

// Portada desde IMDb (sirve para juegos de cualquier consola)
async function portadaImdb(titulo) {
  const r = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(titulo.toLowerCase())}.json`, { headers: UA });
  const list = ((await r.json()).d || []).filter((x) => x.qid === "videoGame" && x.i?.imageUrl);
  const hit = list.find((x) => norm(x.l) === norm(titulo)) || list.sort((a, b) => (b.y || 0) - (a.y || 0))[0];
  return hit ? hit.i.imageUrl : "";
}

async function portadaClasica(titulo) {
  const r = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(titulo.toLowerCase())}.json`, { headers: UA });
  const list = ((await r.json()).d || []).filter((x) => x.qid === "videoGame" && x.i?.imageUrl);
  const exact = list.filter((x) => norm(x.l) === norm(titulo)).sort((a, b) => (a.y || 9999) - (b.y || 9999));
  return (exact[0] || list[0])?.i.imageUrl || "";
}

// 1) Steam: más vendidos (solo juegos)
try {
  const r = await fetch("https://store.steampowered.com/search/results/?filter=topsellers&category1=998&cc=us&l=spanish&json=1&count=15", { headers: UA });
  const items = (await r.json()).items || [];
  const top = [];
  for (const x of items) {
    const id = (x.logo.match(/apps\/(\d+)\//) || [])[1];
    if (!id || top.length >= 5) continue;
    const file = `${DIR}/steam-${id}.webp`;
    let imagen = fs.existsSync(file) ? "/" + file.replace(/^content\//, "") : "";
    if (!imagen) {
      for (const u of [`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900_2x.jpg`,
                       `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/library_600x900.jpg`,
                       `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`]) {
        try { imagen = await guardar(u, file); break; } catch {}
      }
    }
    // Juegos nuevos: Steam guarda sus portadas con otro nombre; probamos IMDb y luego la cabecera oficial
    if (!imagen) { try { const u = await portadaImdb(x.name); if (u) imagen = await guardar(u, file); } catch {} }
    if (!imagen) {
      try {
        const d = await (await fetch(`https://store.steampowered.com/api/appdetails?appids=${id}&filters=basic`, { headers: UA })).json();
        const u = d[id]?.data?.header_image; if (u) imagen = await guardar(u, file);
      } catch {}
    }
    top.push({ titulo: x.name, imagen, enlace: `https://store.steampowered.com/app/${id}/` });
    console.log("Steam ✔", x.name);
  }
  if (top.length >= 3) J.steam = { ...(J.steam || {}), titulo: "Top 5 de Steam", fuente: "Más vendidos de Steam, se actualiza cada día", items: top };
} catch (e) { console.error("Steam falló:", e.message); }

// 2) Nintendo y PlayStation: completar imágenes que falten
for (const k of ["nintendo", "playstation"]) {
  for (const x of J[k]?.items || []) {
    if (!x.titulo || (x.imagen && fs.existsSync("content" + x.imagen))) continue;
    try {
      const u = await portadaImdb(x.titulo);
      if (u) { x.imagen = await guardar(u, `${DIR}/${k}-${slug(x.titulo)}.webp`); console.log(k, "✔", x.titulo); }
    } catch (e) { console.error(k, x.titulo, e.message); }
  }
}

// 3) Recomps: últimos avances en GitHub
const GH = { "User-Agent": "RobertsWorldBlog", Accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
const avances = [];
for (const p of J.recomps?.proyectos || []) {
  if (p.consola !== "Herramienta" && !(p.imagen && fs.existsSync("content" + p.imagen))) {
    try { const u = await portadaClasica(p.buscar || p.juego.replace(/\s*\(.*\)$/, "")); if (u) p.imagen = await guardar(u, `${DIR}/recomp-${slug(p.juego)}.webp`); } catch (e) { console.error("Portada recomp", p.juego, e.message); }
  }
  try {
    const rel = await (await fetch(`https://api.github.com/repos/${p.repo}/releases?per_page=1`, { headers: GH })).json();
    const repo = await (await fetch(`https://api.github.com/repos/${p.repo}`, { headers: GH })).json();
    const last = Array.isArray(rel) && rel[0];
    // Si GitHub no respondió bien (límite de consultas, caído…), se conservan los datos anteriores
    if (!repo.id || !(Array.isArray(rel) || rel.message === "Not Found")) {
      const prev = (J.recomps.avances || []).find((a) => a.repo === p.repo && (a.actividad || a.version));
      if (prev) avances.push({ ...prev, juego: p.juego, consola: p.consola, imagen: p.imagen || prev.imagen || "" });
      console.error("Recomp (sin respuesta de GitHub, se mantienen los datos)", p.repo, repo.message || rel.message || "");
      continue;
    }
    avances.push({
      juego: p.juego, consola: p.consola, repo: p.repo, imagen: p.imagen || "",
      version: last && /\d/.test(last.tag_name) ? last.tag_name : "", fechaVersion: last && /\d/.test(last.tag_name) ? last.published_at.slice(0, 10) : "",
      actividad: (repo.pushed_at || "").slice(0, 10), estrellas: repo.stargazers_count || 0,
      enlace: last ? last.html_url : `https://github.com/${p.repo}`,
    });
    console.log("Recomp ✔", p.juego, last ? last.tag_name : "(sin versión)");
  } catch (e) { console.error("Recomp", p.repo, e.message); }
}
if (avances.length) J.recomps.avances = avances.sort((a, b) => (b.fechaVersion || b.actividad).localeCompare(a.fechaVersion || a.actividad));

// Borra imágenes que ya nadie usa
const usadas = new Set([...["steam", "nintendo", "playstation"].flatMap((k) => (J[k]?.items || []).map((x) => x.imagen)), ...(J.recomps?.proyectos || []).map((p) => p.imagen)].filter(Boolean).map((f) => path.basename(f)));
for (const f of fs.readdirSync(DIR)) if (!usadas.has(f)) fs.rmSync(path.join(DIR, f));

fs.writeFileSync(FILE, JSON.stringify(J, null, 2) + "\n");
console.log("Listo.");

// Actualiza la sección Videojuegos (content/juegos.json):
// - Top 5 de Steam: los más vendidos de la tienda, automático.
// - Top 5 de Nintendo Switch 2 (semanal, Nintendo Everything) y PlayStation (mensual, PlayStation Blog): automático;
//   si una fuente falla se conserva el anterior. Si un juego no tiene imagen, la busca sola.
// - Recomps: últimos avances (versiones nuevas o actividad) de los proyectos de recompilación más conocidos.
// Uso: node scripts/juegos.mjs   (se ejecuta solo cada 4 horas con GitHub Actions: .github/workflows/videojuegos.yml)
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
    # Nunca se recorta: la imagen completa va centrada sobre una versión difuminada de sí misma
    bg=im.resize((920,1380)).filter(ImageFilter.GaussianBlur(40)); bg=Image.blend(bg,Image.new("RGB",bg.size,(10,14,24)),0.45)
    t=im.copy(); t.thumbnail((920,1380),Image.LANCZOS)
    if t.width<920 and t.height<1380: t=im.resize((920,round(h*920/w))) if w/h>2/3 else im.resize((round(w*1380/h),1380))
    bg.paste(t,((920-t.width)//2,(1380-t.height)//2)); im=bg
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

// 1b) Top 5 de Nintendo (semanal, Nintendo Everything) y PlayStation (mensual, PlayStation Blog).
//     Si una fuente falla o cambia de formato, se conserva el top 5 que ya está publicado.
const MESES_ES = { january: "enero", february: "febrero", march: "marzo", april: "abril", may: "mayo", june: "junio", july: "julio", august: "agosto", september: "septiembre", october: "octubre", november: "noviembre", december: "diciembre" };
const ent = (s) => String(s).replace(/&#8211;|&#8212;/g, "–").replace(/&#8217;|&#8216;/g, "’").replace(/&#038;|&amp;/g, "&").replace(/&#8220;|&#8221;|&quot;/g, '"').replace(/&#\d+;/g, "").trim();
// Junta la lista nueva con la publicada: si el juego ya estaba, conserva su nombre bonito y su portada
function fusionar(k, titulos) {
  const prev = J[k]?.items || [];
  return titulos.map((t) => {
    const p = prev.find((x) => norm(x.titulo).replace(/^the /, "") === norm(t).replace(/^the /, "") || norm(x.titulo).startsWith(norm(t)) || norm(t).startsWith(norm(x.titulo)));
    return p ? { ...p } : { titulo: t, imagen: "", enlace: "" };
  });
}
try {
  const posts = await (await fetch("https://nintendoeverything.com/wp-json/wp/v2/posts?search=Switch%202%20eShop%20charts&per_page=10&_fields=slug,content", { headers: UA })).json();
  const post = posts.find((p) => /^nintendo-switch-2-eshop-charts-/.test(p.slug));
  const [, mes, dia, anio] = (post?.slug.match(/charts-([a-z]+)-(\d+)-(\d{4})$/) || []);
  const texto = ent((post?.content?.rendered || "").replace(/<br\s*\/?>/g, "\n").replace(/<\/(p|li)>/g, "\n").replace(/<[^>]+>/g, ""));
  const lista = [];
  for (const m of texto.split(/All Games/i)[1]?.matchAll(/^\s*\d+\.\s+(.+?)\s*$/gm) || []) {
    let t = m[1].replace(/^Zelda:/, "The Legend of Zelda:")
      .replace(/\s+(Upgrade Pack|Deluxe Edition|Digital Deluxe Edition|Digital Edition|Digital|Nintendo Switch 2 Edition|–.*)$/i, "").replace(/\s+(Upgrade Pack|Deluxe Edition)$/i, "").trim();
    if (t && !lista.some((x) => norm(x) === norm(t))) lista.push(t);
    if (lista.length === 5) break;
  }
  if (lista.length === 5 && MESES_ES[mes]) {
    J.nintendo = { ...J.nintendo, titulo: "Top 5 de Nintendo Switch 2", fuente: `eShop de Switch 2, semana del ${dia} de ${MESES_ES[mes]} de ${anio}`, items: fusionar("nintendo", lista) };
    console.log("Nintendo ✔", J.nintendo.fuente, lista.join(" · "));
  } else console.error("Nintendo: no se pudo leer el ranking, se conserva el anterior");
} catch (e) { console.error("Nintendo falló (se conserva el anterior):", e.message); }
try {
  const tag = await (await fetch("https://blog.playstation.com/tag/top-downloads/", { headers: UA })).text();
  const url = [...new Set(tag.match(/https:\/\/blog\.playstation\.com\/20\d\d\/\d\d\/\d\d\/playstation-store-[a-z]+-20\d\ds?-top-downloads\//g) || [])].sort().pop();
  const [, mes, anio] = (url?.match(/playstation-store-([a-z]+)-(20\d\d)s?-top-downloads/) || []);
  const html = url ? await (await fetch(url, { headers: UA })).text() : "";
  const celdas = ent(html).replace(/<[^>]+>/g, "|").split("|").map((s) => ent(s)).filter(Boolean);
  const i = celdas.findIndex((c, j) => c === "PS5 Games" && celdas[j + 1] === "US/Canada");
  const lista = [];
  if (i >= 0) for (let j = i + 3; j < celdas.length && lista.length < 5 && !/^\*|^PS4 Games$/.test(celdas[j]); j += 2) lista.push(celdas[j]);
  if (lista.length === 5 && MESES_ES[mes]) {
    J.playstation = { ...J.playstation, titulo: "Top 5 de PlayStation 5", fuente: `Más descargados de PlayStation Store en EE. UU. y Canadá, ${MESES_ES[mes]} de ${anio}`, items: fusionar("playstation", lista) };
    console.log("PlayStation ✔", J.playstation.fuente, lista.join(" · "));
  } else console.error("PlayStation: no se pudo leer el ranking, se conserva el anterior");
} catch (e) { console.error("PlayStation falló (se conserva el anterior):", e.message); }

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
const HOY = new Date().toISOString().slice(0, 10);
const haceDias = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
J.recomps ||= {}; J.recomps.proyectos ||= [];

// 3a) Descubrimiento: busca proyectos nuevos de recomps y ports en GitHub y los agrega solos
//     (con versión publicada, un mínimo de estrellas, actividad reciente y portada encontrada)
const CONSOLAS = [
  [/\bn64\b|nintendo 64|64recomp/i, "N64"], [/xbox 360|xenon/i, "Xbox 360"], [/gamecube|\bgcn?\b|dolphin/i, "GameCube"],
  [/\bps3\b|playstation ?3/i, "PS3"], [/\bps2\b|playstation ?2/i, "PS2"], [/\bps1\b|\bpsx\b|playstation(?! ?[2-5])/i, "PS1"], [/\bsnes\b|super nintendo|super famicom/i, "SNES"],
  [/genesis|mega drive/i, "Genesis"], [/dreamcast/i, "Dreamcast"], [/\bwii\b/i, "Wii"], [/\bgba\b|game boy advance/i, "GBA"],
  [/\bnes\b|famicom/i, "NES"], [/\bpsp\b/i, "PSP"], [/\bds\b|nintendo ds/i, "DS"], [/\bxbox\b/i, "Xbox"], [/saturn/i, "Saturn"],
];
const ignorar = new Set((J.recomps.ignorar || []).map((r) => String(r).toLowerCase()));
const esHerramienta = (r) => /\b(awesome|list|tool|tools|recompiler|library|framework|template|sdk|runtime|toolchain|emulator|mod ?loader|modding|launcher|installer|patcher)\b/i.test(`${r.name} ${r.description || ""}`) || /^(n64recomp|xenonrecomp|xenosrecomp|ps2recomp|rexglue)$/i.test(r.name);
// Posibles nombres del juego, sacados de la descripción y del nombre del repositorio
function candidatos(r) {
  const out = [];
  const d = (r.description || "").replace(/\s+/g, " ").trim();
  const m = d.match(/(?:port|recompilation|recomp|re-?implementation|decompilation|remake|version)\s+of\s+(?:the\s+)?(.{3,90})/i);
  if (m) {
    let t = m[1]
      .replace(/\s+(?:(?:for|to|on)\s+(?:the\s+)?(?:pc|windows|linux|mac|macos|modern|native|desktop|x86|x64|arm)\b|from|with|that|using|in|into|via|achieved|built|created|running|which|by)\b.*$/i, "")
      .replace(/,.*$/, "")
      .replace(/\s*[(\[].*$/, "").replace(/[.!;,]\s*$/, "")
      .replace(/^(?:an?\s+|the\s+)?(?:\d{4}\s+)?(?:xbox 360|xbox|n64|nintendo 64|gamecube|wii|ps[1-5]|playstation(?: [2-5])?|snes|psp|sega \w+)\s+(?:version\s+of\s+|game\s+)?/i, "")
      .replace(/^(?:the\s+)?(?:\d{4}\s+)?\w+\s+game\s+/i, "").trim();
    // "Bros." o "Mr." no cortan el nombre; un punto seguido de otra frase sí
    t = t.replace(/\.\s+(?=[A-Z][a-z]+\s+[a-z])/, "|").split("|")[0].trim();
    if (t) out.push(t);
  }
  const n = r.name.replace(/[-_]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2")
    .replace(/(recomp(iled|ilation)?|pc ?port|decomp(ilation)?|native|\bxbe\b|\bhd\b)/gi, " ").replace(/\b(port)\b/gi, " ").replace(/\s+/g, " ").trim();
  if (n) out.push(n);
  return [...new Set(out)].filter((x) => x.length >= 3);
}
// Confirma el juego en IMDb: solo se acepta si el título coincide de verdad (así el nombre y la portada son los correctos)
async function identificar(r) {
  const pal = (s) => norm(s.replace(/'s\b/g, "")).split(" ").filter((w) => (w.length > 1 || /\d/.test(w)) && !["the", "of", "and"].includes(w));
  const nums = (ws) => ws.filter((w) => /^\d+$|^(ii|iii|iv|v|vi|vii|viii|ix|x)$/.test(w)).sort().join(",");
  for (const c of candidatos(r)) {
    try {
      const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(c.toLowerCase().slice(0, 60))}.json`, { headers: UA });
      const list = ((await res.json()).d || []).filter((x) => x.qid === "videoGame" && x.i?.imageUrl);
      const cw = pal(c);
      const hit = list.map((x) => {
        const tw = pal(x.l.split(":")[0].length >= 4 && cw.length <= pal(x.l.split(":")[0]).length ? x.l.split(":")[0] : x.l);
        const comun = cw.filter((w) => tw.includes(w)).length;
        return { x, s: nums(cw) === nums(tw) ? comun / Math.max(cw.length, tw.length) : 0, dif: Math.abs(tw.length - cw.length) };
      }).filter((o) => o.s >= 0.75).sort((a, b) => b.s - a.s || a.dif - b.dif || (a.x.y || 9999) - (b.x.y || 9999))[0];
      if (hit) return { juego: hit.x.l, img: hit.x.i.imageUrl, anio: hit.x.y || 0 };
    } catch {}
  }
  return null;
}
async function ghJson(url) { const r = await fetch(url, { headers: GH }); return r.json(); }
try {
  const desde = haceDias(180);
  const consultas = [
    `recomp in:name stars:>=40 pushed:>${desde} fork:false archived:false`,
    `recompiled in:name stars:>=40 pushed:>${desde} fork:false archived:false`,
    `topic:recompilation stars:>=40 pushed:>${desde} fork:false archived:false`,
    `"pc port" in:description stars:>=150 pushed:>${desde} fork:false archived:false`,
  ];
  const conocidos = new Set(J.recomps.proyectos.map((p) => p.repo.toLowerCase()));
  let agregados = 0;
  for (const q of consultas) {
    const res = await ghJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`);
    for (const r of res.items || []) {
      const full = r.full_name.toLowerCase();
      if (agregados >= 5 || conocidos.has(full) || ignorar.has(full) || esHerramienta(r)) continue;
      conocidos.add(full);
      const texto = `${r.name} ${r.description || ""} ${(r.topics || []).join(" ")}`;
      const consola = (CONSOLAS.find(([re]) => re.test(texto)) || [])[1];
      if (!consola) continue; // sin consola clara, mejor no adivinar
      if (process.env.PRUEBA) { const id = await identificar(r); console.log("PRUEBA", r.full_name, r.stargazers_count, consola, "→", id ? id.juego : "(no identificado: " + candidatos(r).join(" / ") + ")"); continue; }
      const id = await identificar(r);
      if (!id) { console.log("Descubierto pero no se pudo identificar el juego (no se agrega):", r.full_name, "→", candidatos(r).join(" / ")); continue; }
      // Solo clásicos: juegos con 10 años o más (los recientes y las consolas actuales no entran)
      if (!id.anio || id.anio > new Date().getFullYear() - 10 || /\b(switch|3ds|wii u|ps4|ps5|xbox one|series x)\b/i.test(`${r.name} ${r.description || ""}`)) { console.log("Descubierto pero no es un clásico (no se agrega):", r.full_name, "→", id.juego, id.anio); continue; }
      const juego = id.juego;
      const rel = await ghJson(`https://api.github.com/repos/${r.full_name}/releases?per_page=1`);
      if (!Array.isArray(rel) || !rel[0]) continue; // solo proyectos que ya se pueden jugar
      if (J.recomps.proyectos.some((p) => norm(p.juego) === norm(juego) && p.consola === consola)) continue; // ya hay uno de ese juego
      let imagen = "";
      try { imagen = await guardar(id.img, `${DIR}/recomp-${slug(juego)}.webp`); } catch {}
      if (!imagen) continue;
      J.recomps.proyectos.splice(J.recomps.proyectos.findIndex((p) => p.consola === "Herramienta") >>> 0, 0,
        { juego, consola, repo: r.full_name, imagen, auto: true, agregado: HOY });
      agregados++;
      console.log("Recomp nuevo descubierto ✔", juego, `(${consola})`, r.full_name);
    }
  }
} catch (e) { console.error("Descubrimiento de recomps falló:", e.message); }

// Historial de estrellas (para saber qué está en tendencia)
const HIST = (J.recomps.historial ||= {});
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
// Puntuación = novedades (qué tan reciente es la última versión) + demanda (popularidad y estrellas ganadas en la semana)
for (const a of avances) {
  const h = (HIST[a.repo] ||= {});
  if (a.estrellas) h[HOY] = a.estrellas;
  for (const d of Object.keys(h)) if (d < haceDias(35)) delete h[d];
  const ref = Object.keys(h).filter((d) => d <= haceDias(7)).sort().pop() || Object.keys(h).sort()[0];
  a.ganadas7 = ref && ref !== HOY ? Math.max(0, a.estrellas - h[ref]) : 0;
  const f = a.fechaVersion || a.actividad || "2000-01-01";
  const dias = (Date.now() - new Date(f + "T12:00:00Z")) / 864e5;
  const novedad = Math.exp(-dias / 45);
  const popularidad = Math.min(1, Math.log10((a.estrellas || 0) + 1) / 4);
  const tendencia = Math.min(1, a.ganadas7 / 100);
  a.puntos = Math.round((0.5 * novedad + 0.25 * popularidad + 0.25 * tendencia) * 1000) / 10;
  // Limpieza: sin ninguna actividad en más de un año → se oculta (sigue en la lista por si revive)
  a.inactivo = a.consola !== "Herramienta" && (a.actividad || "2000-01-01") < haceDias(365);
}
for (const k of Object.keys(HIST)) if (!avances.some((a) => a.repo === k)) delete HIST[k];
if (avances.length) J.recomps.avances = avances.sort((a, b) => b.puntos - a.puntos);

// Borra imágenes que ya nadie usa
const usadas = new Set([...["steam", "nintendo", "playstation"].flatMap((k) => (J[k]?.items || []).map((x) => x.imagen)), ...(J.recomps?.proyectos || []).map((p) => p.imagen)].filter(Boolean).map((f) => path.basename(f)));
for (const f of fs.readdirSync(DIR)) if (!usadas.has(f)) fs.rmSync(path.join(DIR, f));

fs.writeFileSync(FILE, JSON.stringify(J, null, 2) + "\n");
console.log("Listo.");

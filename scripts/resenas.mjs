// Escribe y actualiza solas las reseñas de Próximamente (anime, películas, series y caricaturas) con Claude.
// Uso: node scripts/resenas.mjs            (necesita la variable ANTHROPIC_API_KEY; sin ella no hace nada)
//      node scripts/resenas.mjs --prueba   (solo muestra qué reseñas escribiría, sin llamar a la API)
// Se ejecuta cada 4 horas con GitHub Actions (.github/workflows/temporada.yml), después de actualizar las listas.
//
// Cada corrida:
//   1) Escribe la reseña de los títulos nuevos que todavía no tienen (hasta RESENAS_NUEVAS, por defecto 6).
//   2) Refresca las reseñas más viejas con lo último que se sepa (hasta RESENAS_REFRESCAR, por defecto 1),
//      solo si tienen más de RESENAS_DIAS días (por defecto 14).
//   Las reseñas marcadas con "fija": true no se tocan nunca.
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

const PRUEBA = process.argv.includes("--prueba");
const NUEVAS = Number(process.env.RESENAS_NUEVAS ?? 6);
const REFRESCAR = Number(process.env.RESENAS_REFRESCAR ?? 1);
const DIAS = Number(process.env.RESENAS_DIAS ?? 14);
const MODELO = "claude-opus-5-5";

if (!PRUEBA && !process.env.ANTHROPIC_API_KEY) {
  console.log("Sin ANTHROPIC_API_KEY: no escribo reseñas (las tarjetas muestran la ficha automática).");
  process.exit(0);
}

const leer = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const T = leer("content/temporada.json", { items: [] });
const RA = leer("content/resenas-anime.json", {});
const P = leer("content/proximamente.json", {});
const hoy = new Date().toISOString().slice(0, 10);
const diasDesde = (f) => f ? (Date.parse(hoy) - Date.parse(f)) / 864e5 : Infinity;
const anilistId = (x) => String(x.id || String(x.enlace || "").match(/anime\/(\d+)/)?.[1] || "");

// ---- Qué hay que escribir ----
const tareas = [];
for (const x of T.items || []) {
  const id = anilistId(x); if (!id) continue;
  const r = RA[id];
  if (!r) tareas.push({ tipo: "anime", nueva: true, x, id });
  else if (!r.fija && diasDesde(r.actualizada) >= DIAS) tareas.push({ tipo: "anime", nueva: false, x, id, previa: r });
}
const SECCION = { peliculas: "película", series: "serie de televisión", caricaturas: "caricatura (animación que no es anime)" };
for (const k of Object.keys(SECCION)) for (const x of P[k] || []) {
  const sinResena = !x.resena || x.resenaOrigen === "wikipedia";
  if (sinResena) tareas.push({ tipo: k, nueva: true, x });
  else if (!x.fija && diasDesde(x.resenaFecha) >= DIAS) tareas.push({ tipo: k, nueva: false, x });
}
// Primero las nuevas (el anime antes que lo demás); después, las más viejas
const nuevas = tareas.filter((t) => t.nueva).sort((a, b) => (a.tipo === "anime" ? 0 : 1) - (b.tipo === "anime" ? 0 : 1)).slice(0, NUEVAS);
const viejas = tareas.filter((t) => !t.nueva)
  .sort((a, b) => String((a.previa?.actualizada ?? a.x.resenaFecha) || "").localeCompare(String((b.previa?.actualizada ?? b.x.resenaFecha) || "")))
  .slice(0, REFRESCAR);
const cola = [...nuevas, ...viejas];
console.log(`Reseñas: ${tareas.filter((t) => t.nueva).length} sin escribir, ${tareas.filter((t) => !t.nueva).length} para refrescar. En esta corrida: ${cola.length}.`);
for (const t of cola) console.log(` ${t.nueva ? "nueva   " : "refresca"} [${t.tipo}] ${t.x.titulo}`);
if (PRUEBA || !cola.length) process.exit(0);

// ---- Instrucciones para Claude (fijas, para que se guarden en caché) ----
const ejemplo = Object.values(RA).find((r) => r.resena && r.claves);
const SISTEMA = `Escribes las reseñas de la sección «Próximamente» de Robert's World (robertsworldcr.com), un sitio geek y otaku de Costa Rica.

Quién lee: fans de anime, videojuegos, cine y series de Latinoamérica. Escribe en español latinoamericano neutro, cálido y con entusiasmo de fan, pero honesto. Nada de voseo ni de modismos de España.

Son reseñas de estrenos que todavía no salen (o que salen muy pronto): explican qué es, quién lo hace, por qué vale la pena esperarlo y para quién es. No finjas haberlo visto.

Reglas:
- Antes de escribir, busca en la web para confirmar los datos (fecha, plataforma, estudio, director, elenco, de qué trata, tráileres, primeras reacciones). Usa solo datos que confirmes. Si algo no está confirmado, dilo («todavía no hay tráiler», «se rumorea…») o no lo menciones.
- Sin spoilers de la obra nueva. De temporadas anteriores, solo lo justo para dar contexto.
- Si hay una razón honesta para dudar (cambio de estudio, críticas a la temporada anterior, producción con problemas), menciónala con respeto.
- Nombres propios y títulos tal como se conocen en Latinoamérica cuando exista un nombre común (por ejemplo, «La era de hielo»); si no, el título original.
- Párrafos separados por una línea en blanco. Sin markdown, sin viñetas dentro de la reseña, sin emojis.
- Cuando termines, llama a la herramienta guardar_resena una sola vez con el resultado final.

Ejemplo del tono y del nivel de detalle esperado (reseña de anime):
${ejemplo ? JSON.stringify(ejemplo, null, 1) : ""}`;

const esquemaAnime = {
  type: "object", additionalProperties: false,
  required: ["gancho", "resena", "claves", "ideal", "hype"],
  properties: {
    gancho: { type: "string", description: "Una o dos frases (máx. 140 caracteres) que enganchen. Se muestra en la tarjeta." },
    resena: { type: "string", description: "Tres párrafos separados por una línea en blanco: qué es; quién lo hace y qué lo distingue; por qué esperarlo (y dudas honestas, si las hay)." },
    claves: { type: "array", items: { type: "string" }, description: "Exactamente 3 razones cortas para esperarlo." },
    ideal: { type: "string", description: "«Para quienes disfrutaron…»: a quién le va a gustar, con 2 o 3 series parecidas." },
    hype: { type: "integer", enum: [1, 2, 3, 4, 5], description: "Expectativa de la comunidad: 5 imperdible, 4 muy esperado, 3 muy prometedor, 2 interesante, 1 curiosidad." },
  },
};
const esquemaOtro = {
  type: "object", additionalProperties: false,
  required: ["descripcion", "resena"],
  properties: {
    descripcion: { type: "string", description: "Una frase (máx. 160 caracteres) para la tarjeta." },
    resena: { type: "string", description: "Dos o tres párrafos separados por una línea en blanco." },
  },
};

const client = new Anthropic();

async function escribir(t) {
  const x = t.x;
  const datos = t.tipo === "anime"
    ? { titulo: x.titulo, estreno: x.estreno, formato: x.formato, secuela: x.secuela, estudio: x.estudio, director: x.director, obra_original: x.fuente, autor: x.autor, generos: x.generos, temas: x.temas, episodios: x.episodios, anilist: x.enlace, trailer: x.trailer }
    : { titulo: x.titulo, tipo: x.tipo || SECCION[t.tipo], fecha: x.fecha, plataforma: x.plataforma, descripcion_actual: x.descripcion };
  const previa = t.tipo === "anime" ? t.previa : (t.nueva ? null : { descripcion: x.descripcion, resena: x.resena });
  const pedido = `Sección: ${t.tipo === "anime" ? "anime de la próxima temporada" : SECCION[t.tipo]}.
Datos que ya tenemos (revísalos; pueden estar desactualizados):
${JSON.stringify(datos, null, 1)}
${previa ? `\nEsta es la reseña publicada hoy. Actualízala con lo nuevo que encuentres (fechas, tráileres, elenco, primeras reacciones) y conserva lo que siga siendo cierto. Si no hay nada nuevo, mejora la redacción sin cambiar los datos.\n${JSON.stringify(previa, null, 1)}` : "\nEscribe la reseña desde cero."}
Fecha de hoy: ${hoy}.`;
  const tools = [
    { type: "web_search_20260209", name: "web_search", max_uses: 6 },
    { name: "guardar_resena", description: "Guarda la reseña terminada. Llamar una sola vez, al final.", strict: true, input_schema: t.tipo === "anime" ? esquemaAnime : esquemaOtro },
  ];
  const messages = [{ role: "user", content: pedido }];
  for (let vuelta = 0; vuelta < 6; vuelta++) {
    const res = await client.beta.messages.create({
      model: MODELO, max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "high" },
      system: [{ type: "text", text: SISTEMA, cache_control: { type: "ephemeral" } }],
      tools, messages,
    });
    if (res.stop_reason === "refusal") throw new Error("el modelo no quiso escribirla");
    const uso = res.content.find((b) => b.type === "tool_use" && b.name === "guardar_resena");
    if (uso) return uso.input;
    if (res.stop_reason === "pause_turn") { messages.push({ role: "assistant", content: res.content }); continue; }
    // Terminó sin guardar: se le recuerda una vez
    messages.push({ role: "assistant", content: res.content }, { role: "user", content: "Llama ahora a guardar_resena con la reseña final." });
  }
  throw new Error("no terminó la reseña");
}

const parrafosOk = (s) => typeof s === "string" && s.trim().length > 300 && !/[#*_`]/.test(s);
let hechas = 0;
for (const t of cola) {
  try {
    const r = await escribir(t);
    if (!parrafosOk(r.resena)) throw new Error("reseña demasiado corta o con formato raro");
    const limpia = (s) => String(s).replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
    if (t.tipo === "anime") {
      if (!Array.isArray(r.claves) || r.claves.length < 2) throw new Error("faltan las claves");
      RA[t.id] = { ...(RA[t.id] || {}), titulo: t.x.titulo, gancho: limpia(r.gancho), resena: limpia(r.resena), claves: r.claves.slice(0, 3).map(limpia), ideal: limpia(r.ideal), hype: Math.min(5, Math.max(1, Math.round(r.hype))), actualizada: hoy };
    } else {
      t.x.descripcion = limpia(r.descripcion).slice(0, 200);
      t.x.resena = limpia(r.resena);
      t.x.resenaFecha = hoy;
      delete t.x.resenaOrigen;
    }
    hechas++;
    console.log(`✔ ${t.nueva ? "escrita" : "actualizada"}: ${t.x.titulo}`);
  } catch (e) {
    console.log(`✘ ${t.x.titulo}: ${e.message}`);
  }
}
if (hechas) {
  fs.writeFileSync("content/resenas-anime.json", JSON.stringify(RA, null, 2) + "\n");
  fs.writeFileSync("content/proximamente.json", JSON.stringify(P, null, 2) + "\n");
}
console.log(`Listo: ${hechas} de ${cola.length} reseñas.`);

// Comentarios de los artículos.
//   GET  /api/comentarios?post=<slug>  → los aprobados
//   POST /api/comentarios              → guarda uno nuevo (queda pendiente) y avisa por correo
// Configuración en Cloudflare Pages (ver README, «Comentarios»): base D1 «DB» y variables RESEND_API_KEY y AVISO_CORREO.
// Mientras falte algo, responde activo:false y la sección no aparece en el sitio.
import { listo, preparar, esc, recortar } from "../../lib/comentarios.js";

const json = (datos, status = 200) => Response.json(datos, { status, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
const MIN = 60e3, HORA = 60 * MIN, DIA = 24 * HORA;

export async function onRequestGet({ request, env }) {
  if (!listo(env)) return json({ activo: false, comentarios: [] });
  const post = new URL(request.url).searchParams.get("post") || "";
  await preparar(env.DB);
  const { results } = await env.DB.prepare("SELECT id, nombre, texto, fecha FROM comentarios WHERE post = ? AND estado = 'aprobado' ORDER BY fecha LIMIT 500").bind(post).all();
  return json({ activo: true, comentarios: results });
}

export async function onRequestPost({ request, env, waitUntil }) {
  if (!listo(env)) return json({ error: "Los comentarios no están disponibles por ahora." }, 503);
  const origen = new URL(request.url).origin;
  if (request.headers.get("Origin") !== origen) return json({ error: "Solicitud no válida." }, 403);
  const crudo = await request.text();
  if (crudo.length > 20000) return json({ error: "El comentario es demasiado largo." }, 413);
  let d;
  try { d = JSON.parse(crudo); } catch { d = null; }
  if (!d || typeof d !== "object") return json({ error: "Solicitud no válida." }, 400);

  // Campo trampa: las personas no lo ven; los robots lo llenan. Se les responde como si hubiera funcionado.
  if (d.sitio) return json({ ok: true });

  const nombre = String(d.nombre || "").replace(/\s+/g, " ").trim();
  const texto = String(d.texto || "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const post = String(d.post || "");
  if (nombre.length < 2 || nombre.length > 40) return json({ error: "Escribe tu nombre (de 2 a 40 letras)." }, 400);
  if (texto.length < 2 || texto.length > 2000) return json({ error: "Escribe un comentario de hasta 2000 letras." }, 400);

  const r = await env.ASSETS.fetch(new URL("/comentarios.json", origen));
  const titulos = r.ok ? await r.json() : {};
  if (!Object.hasOwn(titulos, post)) return json({ error: "Ese artículo no existe." }, 404);

  await preparar(env.DB);
  const ahora = Date.now(), ip = await huella(request, env);
  // La huella de la conexión solo sirve para frenar abusos: se borra al día siguiente
  await env.DB.prepare("UPDATE comentarios SET ip = NULL WHERE ip IS NOT NULL AND fecha < ?").bind(ahora - DIA).run();
  const n = await env.DB.prepare("SELECT COALESCE(SUM(ip = ?1 AND fecha > ?2), 0) AS cerca, COALESCE(SUM(ip = ?1), 0) AS hoy, COUNT(*) AS todos FROM comentarios WHERE fecha > ?3").bind(ip, ahora - 10 * MIN, ahora - DIA).first();
  // 80 al día en total: el plan gratis de Resend envía hasta 100 correos diarios
  if (n.cerca >= 3 || n.hoy >= 10 || n.todos >= 80) return json({ error: "Hay muchos comentarios seguidos. Intenta de nuevo más tarde." }, 429);

  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const c = await env.DB.prepare("INSERT INTO comentarios (post, titulo, nombre, texto, fecha, estado, token, ip) VALUES (?, ?, ?, ?, ?, 'pendiente', ?, ?) RETURNING id").bind(post, titulos[post], nombre, texto, ahora, token, ip).first();
  waitUntil(avisar(env, { titulo: titulos[post], nombre, texto, enlace: `${origen}/api/moderar?id=${c.id}&t=${token}` }));
  return json({ ok: true });
}

// Identifica la conexión sin guardar la dirección IP
async function huella(request, env) {
  let ip = request.headers.get("CF-Connecting-IP") || "";
  if (ip.includes(":")) ip = ip.split(":").slice(0, 4).join(":"); // IPv6: la red, no el equipo
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(env.RESEND_API_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(ip)))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Si el correo falla, el comentario no se pierde: sale como pendiente en la página de revisión de cualquier otro aviso
async function avisar(env, { titulo, nombre, texto, enlace }) {
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Robert's World <onboarding@resend.dev>",
        to: [env.AVISO_CORREO],
        subject: `Nuevo comentario de ${nombre} en «${recortar(titulo, 70)}»`,
        text: `${nombre} comentó en «${titulo}»:\n\n${texto}\n\nAprobar o borrar: ${enlace}`,
        html: `<div style="font:16px/1.6 Arial,sans-serif;color:#1d2127;max-width:560px"><p><strong>${esc(nombre)}</strong> comentó en «${esc(titulo)}»:</p><p style="white-space:pre-wrap;border-left:4px solid #f5b83d;padding:4px 0 4px 14px">${esc(texto)}</p><p><a href="${esc(enlace)}" style="display:inline-block;background:#1d2127;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Aprobar o borrar</a></p><p style="color:#646b75;font-size:14px">Nadie lo ve en el sitio hasta que lo apruebes.</p></div>`,
      }),
    });
    if (!r.ok) console.error("Aviso de comentario: Resend respondió", r.status, await r.text());
  } catch (e) { console.error("Aviso de comentario:", e); }
}

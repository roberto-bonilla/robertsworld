// Página para aprobar o borrar un comentario. Se llega desde el correo de aviso; cada enlace lleva su propia clave.
// Abrir el enlace no cambia nada (los correos a veces «visitan» los enlaces solos): hay que tocar el botón.
import { listo, preparar, esc, recortar } from "../../lib/comentarios.js";

const pagina = (cuerpo, status = 200) => new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Revisar comentario · Robert's World</title><style>
:root{color-scheme:dark}body{margin:0;background:#0d1222;color:#e9ebee;font:17px/1.6 Inter,system-ui,sans-serif}main{max-width:560px;margin:auto;padding:2rem 1.25rem}h1{font-size:1.35rem}h2{font-size:1rem;margin-top:2.5rem}a{color:#2dd4bf}
blockquote{margin:1rem 0;padding:1rem;border-left:4px solid #f5b83d;background:#171d30;border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere}.m{color:#a2a8b1;font-size:.9rem}
form{display:flex;gap:.75rem;flex-wrap:wrap}button{font:inherit;font-weight:600;padding:.75rem 1.4rem;border-radius:10px;border:1px solid #3a425c;background:none;color:#e9ebee;cursor:pointer}button.si{background:#2dd4bf;border-color:#2dd4bf;color:#06231f}li{margin:.5rem 0}
</style></head><body><main>${cuerpo}</main></body></html>`, {
  status,
  headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex", "X-Frame-Options": "DENY", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" },
});

const buscar = async (env, id, t) => {
  await preparar(env.DB);
  return env.DB.prepare("SELECT * FROM comentarios WHERE id = ? AND token = ?").bind(Number(id) || 0, String(t || "")).first();
};
const NO_ESTA = `<h1>Este comentario ya no existe</h1><p>Puede que ya lo hayas borrado o que el enlace esté incompleto.</p><p><a href="/">Ir al sitio</a></p>`;

async function pendientes(env, id) {
  const { results } = await env.DB.prepare("SELECT id, token, nombre, texto FROM comentarios WHERE estado = 'pendiente' AND id <> ? ORDER BY fecha LIMIT 50").bind(id).all();
  return results.length ? `<h2>Otros pendientes (${results.length})</h2><ul>${results.map((c) => `<li><a href="/api/moderar?id=${c.id}&amp;t=${c.token}">${esc(c.nombre)}</a>: ${esc(recortar(c.texto, 80))}</li>`).join("")}</ul>` : "";
}

export async function onRequestGet({ request, env }) {
  if (!listo(env)) return pagina("<h1>Los comentarios no están configurados</h1>", 503);
  const q = new URL(request.url).searchParams, c = await buscar(env, q.get("id"), q.get("t"));
  if (!c) return pagina(NO_ESTA, 404);
  const ok = c.estado === "aprobado";
  return pagina(`<h1>${ok ? "Comentario publicado" : "Comentario pendiente"}</h1>
<p class="m"><strong>${esc(c.nombre)}</strong> en <a href="/posts/${esc(c.post)}/">${esc(c.titulo)}</a></p><blockquote>${esc(c.texto)}</blockquote>
<form method="post" action="/api/moderar"><input type="hidden" name="id" value="${c.id}"><input type="hidden" name="t" value="${esc(c.token)}">${ok ? "" : `<button class="si" name="accion" value="aprobar">Aprobar</button>`}<button name="accion" value="borrar">Borrar</button></form>${await pendientes(env, c.id)}`);
}

export async function onRequestPost({ request, env }) {
  if (!listo(env)) return pagina("<h1>Los comentarios no están configurados</h1>", 503);
  const f = await request.formData(), c = await buscar(env, f.get("id"), f.get("t"));
  if (!c) return pagina(NO_ESTA, 404);
  const accion = f.get("accion");
  if (accion === "aprobar") await env.DB.prepare("UPDATE comentarios SET estado = 'aprobado' WHERE id = ?").bind(c.id).run();
  else if (accion === "borrar") await env.DB.prepare("DELETE FROM comentarios WHERE id = ?").bind(c.id).run();
  else return pagina("<h1>Acción no válida</h1>", 400);
  return pagina(`<h1>${accion === "aprobar" ? "Listo, ya está publicado" : "Comentario borrado"}</h1><p><a href="/posts/${esc(c.post)}/#comentarios">Ver el artículo</a></p>${accion === "aprobar" ? `<p class="m">Si cambias de idea, abre otra vez el enlace del correo y podrás borrarlo.</p>` : ""}${await pendientes(env, c.id)}`);
}

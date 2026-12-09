// Piezas compartidas por las funciones de comentarios (functions/api/comentarios.js y moderar.js)
export const listo = (env) => Boolean(env.DB && env.RESEND_API_KEY && env.AVISO_CORREO);

// Crea la tabla la primera vez (una sola vez por instancia)
let hecha = null;
export const preparar = (db) => (hecha ||= db.batch([
  db.prepare("CREATE TABLE IF NOT EXISTS comentarios (id INTEGER PRIMARY KEY AUTOINCREMENT, post TEXT NOT NULL, titulo TEXT NOT NULL, nombre TEXT NOT NULL, texto TEXT NOT NULL, fecha INTEGER NOT NULL, estado TEXT NOT NULL, token TEXT NOT NULL, ip TEXT)"),
  db.prepare("CREATE INDEX IF NOT EXISTS comentarios_post ON comentarios (post, estado, fecha)"),
  db.prepare("CREATE INDEX IF NOT EXISTS comentarios_fecha ON comentarios (fecha)"),
]).catch((e) => { hecha = null; throw e; }));

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const recortar = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

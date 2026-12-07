// Redirige robertsworld.pages.dev (y las versiones de prueba *.robertsworld.pages.dev)
// al dominio oficial, para que el sitio exista en una sola dirección.
const OFICIAL = "https://robertsworldcr.com";

export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname.endsWith(".pages.dev")) {
    return new Response(null, {
      status: 301,
      headers: { Location: OFICIAL + url.pathname + url.search, "X-Robots-Tag": "noindex" },
    });
  }
  return next();
}

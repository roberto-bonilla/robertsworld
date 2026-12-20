// Robert's World como app instalable.
// - Páginas: siempre se piden a internet primero (así nunca se ve contenido viejo);
//   sin conexión se muestra la copia guardada o la página «Sin conexión».
// - Estilos y scripts con versión (?v=...): se guardan, porque cada cambio trae versión nueva.
// - El panel /admin, las funciones /api y las imágenes grandes nunca pasan por aquí.
var VERSION = "rw-1";
var PAGINAS = VERSION + "-paginas", ESTATICOS = VERSION + "-estaticos";
var MAX_PAGINAS = 40;

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(PAGINAS).then(function (c) { return c.add("/offline/"); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf(VERSION) !== 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function recortar(nombre, max) {
  caches.open(nombre).then(function (c) {
    c.keys().then(function (ks) { if (ks.length > max) c.delete(ks[0]).then(function () { recortar(nombre, max); }); });
  });
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (/^\/(admin|api)\//.test(url.pathname) || url.pathname === "/sw.js") return;

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).then(function (res) {
      if (res.ok && res.type === "basic") {
        var copia = res.clone();
        caches.open(PAGINAS).then(function (c) { c.put(url.pathname, copia).then(function () { recortar(PAGINAS, MAX_PAGINAS); }); });
      }
      return res;
    }).catch(function () {
      return caches.match(url.pathname).then(function (r) { return r || caches.match("/offline/"); });
    }));
    return;
  }

  if (/\.(css|js)$/.test(url.pathname) && url.searchParams.has("v")) {
    e.respondWith(caches.match(req).then(function (r) {
      return r || fetch(req).then(function (res) {
        if (res.ok) { var copia = res.clone(); caches.open(ESTATICOS).then(function (c) { c.put(req, copia).then(function () { recortar(ESTATICOS, 30); }); }); }
        return res;
      });
    }));
  }
});

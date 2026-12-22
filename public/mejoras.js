// Mejoras de experiencia: transiciones entre páginas, apariciones al bajar, imágenes que cargan con suavidad,
// índice flotante en artículos, botones de compartir, barra inferior del celular y app instalable.
(function () {
  var root = document.documentElement;
  var quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- 1. Transición entre páginas: la portada de la tarjeta «viaja» a la del artículo ----------
  var ultimoEnlace = null;
  document.addEventListener("click", function (e) { ultimoEnlace = e.target.closest && e.target.closest("a[href]"); }, true);
  window.addEventListener("pageswap", function (e) {
    if (!e.viewTransition || !ultimoEnlace) return;
    var a = ultimoEnlace; ultimoEnlace = null;
    if (a.origin !== location.origin || !/^\/posts\/[^/]+\/$/.test(a.pathname)) return;
    var caja = a.closest("article, .mini, .row-item, li") || a;
    var img = a.querySelector("img.cv") || caja.querySelector("img.cv");
    if (img) img.style.viewTransitionName = "portada";
  });

  // ---------- 3. Imágenes: brillo mientras cargan y aparición suave ----------
  var SEL_IMG = ".card-cover img, .fb-cover img, .lead-cover img, .mini-thumb img, .wall-img img, .tp-mini-img img, .prose img, .row-item img";
  function vigilarImg(img) {
    if (img.complete && img.naturalWidth) return;
    img.classList.add("cargando");
    function listo() { img.classList.remove("cargando"); if (!quieto) img.classList.add("cargada"); }
    img.addEventListener("load", listo, { once: true });
    img.addEventListener("error", function () { img.classList.remove("cargando"); }, { once: true });
  }
  document.querySelectorAll(SEL_IMG).forEach(vigilarImg);

  // ---------- 2. Apariciones suaves al bajar ----------
  if (!quieto && "IntersectionObserver" in window) {
    var SEL_REV = ".card, .fb-card, .wall, .row-item, .related, .ct-card, .prose figure, .post-footer, .comentarios";
    var io = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target; io.unobserve(el);
        el.classList.add("aparece-ya");
        setTimeout(function () { el.classList.remove("aparece", "aparece-ya"); el.style.removeProperty("--retraso"); }, 900);
      });
    }, { rootMargin: "0px 0px -6% 0px" });
    var alto = window.innerHeight, n = 0;
    document.querySelectorAll(SEL_REV).forEach(function (el) {
      if (el.hidden || el.getBoundingClientRect().top < alto) return; // lo que ya se ve, se queda quieto
      el.classList.add("aparece");
      el.style.setProperty("--retraso", (n++ % 3) * 70 + "ms");
      io.observe(el);
    });
  }

  // ---------- 6. Índice flotante en artículos ----------
  var toc = document.querySelector(".post .toc");
  if (toc) {
    var enlaces = Array.prototype.slice.call(toc.querySelectorAll("a"));
    var titulos = enlaces.map(function (a) { return document.getElementById(decodeURIComponent(a.hash.slice(1))); }).filter(Boolean);
    var lista = toc.querySelector("ol").cloneNode(true);
    var flota = document.createElement("nav");
    flota.className = "toc-flota"; flota.setAttribute("aria-label", "Índice del artículo");
    flota.innerHTML = '<strong>En este artículo</strong>';
    flota.appendChild(lista);
    document.body.appendChild(flota);
    var pild = document.createElement("button");
    pild.type = "button"; pild.className = "toc-pildora"; pild.setAttribute("aria-expanded", "false");
    pild.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg><span>Índice</span>';
    document.body.appendChild(pild);
    var post = document.querySelector(".post");
    function colocar() {
      var r = post.getBoundingClientRect();
      var ancho = Math.min(240, r.left - 48);
      root.classList.toggle("toc-lado", ancho >= 190);
      flota.style.left = Math.max(16, r.left - ancho - 36) + "px";
      flota.style.width = ancho + "px";
    }
    function alBajar() {
      var pasado = toc.getBoundingClientRect().bottom < 0;
      var fin = document.querySelector(".post-footer");
      var antesDelFinal = !fin || fin.getBoundingClientRect().top > window.innerHeight * 0.5;
      root.classList.toggle("toc-visible", pasado && antesDelFinal);
      if (!pasado || !antesDelFinal) cerrarPild();
      // sección actual
      var actual = 0;
      titulos.forEach(function (h, i) { if (h.getBoundingClientRect().top < window.innerHeight * 0.3) actual = i; });
      flota.querySelectorAll("a").forEach(function (a, i) { a.classList.toggle("actual", i === actual); if (i === actual) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    }
    function cerrarPild() { root.classList.remove("toc-abierto"); pild.setAttribute("aria-expanded", "false"); }
    pild.addEventListener("click", function () {
      var abierto = root.classList.toggle("toc-abierto");
      pild.setAttribute("aria-expanded", String(abierto));
    });
    flota.addEventListener("click", function (e) { if (e.target.closest("a")) cerrarPild(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") cerrarPild(); });
    var pend = false;
    window.addEventListener("scroll", function () { if (!pend) { pend = true; requestAnimationFrame(function () { pend = false; alBajar(); }); } }, { passive: true });
    window.addEventListener("resize", function () { colocar(); alBajar(); });
    colocar(); alBajar();
  }

  // ---------- 8. Compartir: copiar enlace y menú nativo del celular ----------
  document.querySelectorAll(".sh-native").forEach(function (b) {
    if (!navigator.share) return;
    b.hidden = false;
    b.addEventListener("click", function () { navigator.share({ title: b.dataset.title, url: b.dataset.url }).catch(function () {}); });
  });
  document.querySelectorAll(".sh-copy").forEach(function (b) {
    b.addEventListener("click", function () {
      var span = b.querySelector("span"), antes = span.textContent;
      function hecho(ok) { span.textContent = ok ? "¡Copiado!" : "No se pudo copiar"; b.classList.toggle("ok", ok); setTimeout(function () { span.textContent = antes; b.classList.remove("ok"); }, 2000); }
      if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.url).then(function () { hecho(true); }, function () { hecho(false); });
      else hecho(false);
    });
  });

  // ---------- 10. Barra inferior del celular: botón Buscar abre el buscador ----------
  var bnBuscar = document.querySelector(".bn-buscar");
  if (bnBuscar) bnBuscar.addEventListener("click", function () { var b = document.querySelector(".search-btn"); if (b) b.click(); });

  // ---------- Tienda: Disponibles / Vendidos ----------
  var shF = document.querySelector(".sh-filtros");
  if (shF) {
    var shAplicar = function (v) {
      shF.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", c.dataset.sh === v); });
      document.querySelectorAll(".sh-grid .sh-card").forEach(function (c) { var sold = c.classList.contains("sold"); c.hidden = v === "disp" ? sold : v === "sold" ? !sold : false; });
    };
    shF.addEventListener("click", function (e) { var c = e.target.closest(".chip"); if (c) shAplicar(c.dataset.sh); });
    shAplicar("disp");
  }

  // ---------- 11. App instalable: funciona sin conexión con lo ya visitado ----------
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }
})();

// Botones «Copiar número» (por ejemplo el SINPE Móvil de la Tienda)
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copiar]");
  if (!b) return;
  const txt = b.textContent;
  navigator.clipboard?.writeText(b.dataset.copiar).then(() => { b.textContent = "¡Copiado!"; setTimeout(() => { b.textContent = txt; }, 1800); }, () => {});
});

// Próximamente: abre la reseña completa de cada estreno en una ventana.
// También arma «Esta semana y la próxima», los filtros y el «Ver más» de cada mes.
// El texto de cada reseña ya está en la página (oculto dentro de la tarjeta); aquí solo se copia a la ventana.
(function () {
  var $ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ---- Esta semana y la próxima: días que faltan, según la fecha de quien visita ----
  var ahora = new Date(), hoy = Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  var visibles = 0, pronto = document.getElementById("pronto");
  $(".px-soon-c").forEach(function (c) {
    var f = c.dataset.fecha.split("-"), n = Math.round((Date.UTC(+f[0], f[1] - 1, +f[2]) - hoy) / 864e5);
    c.hidden = n < 0 || n > 14;
    if (c.hidden) return;
    visibles++;
    var b = c.querySelector(".px-left");
    b.textContent = n === 0 ? "¡Hoy!" : n === 1 ? "Mañana" : "Faltan " + n + " días";
    if (n < 2) b.classList.add("ya");
  });
  if (pronto && !visibles) pronto.hidden = true;

  // ---- Filtros y meses ----
  var POR_MES = 12;
  var tabs = $(".px-tabs a[data-t]"), gen = document.getElementById("px-gen"), plat = document.getElementById("px-plat");
  var estado = document.getElementById("px-status"), vacio = document.getElementById("px-vacio");
  var meses = $(".px-mes").map(function (d) { return { d: d, cards: $(".rv-card", d), n: d.querySelector(".px-n"), mas: d.querySelector(".px-mas"), todo: false, abierto: d.open }; });
  var tipo = "", filtrando = false;
  function tiene(lista, v) { return !v || ("|" + lista + "|").indexOf("|" + v + "|") > -1; }
  function pintar() {
    var g = gen.value, p = plat.value, activo = !!(tipo || g || p), total = 0;
    meses.forEach(function (m) {
      if (activo && !filtrando) m.abierto = m.d.open; // recuerda qué meses estaban abiertos antes de filtrar
      var ok = m.cards.filter(function (c) { return (!tipo || c.dataset.tipo === tipo) && tiene(c.dataset.gen, g) && tiene(c.dataset.plat, p); });
      var tope = m.todo || ok.length <= POR_MES + 2 ? ok.length : POR_MES;
      m.cards.forEach(function (c) { var i = ok.indexOf(c); c.hidden = i < 0 || i >= tope; });
      m.d.hidden = !ok.length;
      if (activo) { if (!filtrando) m.d.open = true; } else if (filtrando) m.d.open = m.abierto;
      m.n.textContent = ok.length + (ok.length === 1 ? " estreno" : " estrenos");
      m.mas.hidden = tope >= ok.length;
      m.mas.textContent = "Ver " + (ok.length - tope) + " más";
      total += ok.length;
    });
    filtrando = activo;
    tabs.forEach(function (a) { if (a.dataset.t === tipo) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    gen.parentNode.classList.toggle("on", !!g); plat.parentNode.classList.toggle("on", !!p);
    if (pronto) pronto.hidden = activo || !visibles;
    vacio.hidden = total > 0;
    estado.hidden = !activo;
    estado.innerHTML = "";
    if (activo) {
      estado.appendChild(document.createTextNode(total + (total === 1 ? " estreno" : " estrenos") + " "));
      var x = document.createElement("button"); x.type = "button"; x.textContent = "Quitar filtros";
      x.addEventListener("click", function () { gen.value = plat.value = ""; poner(""); });
      estado.appendChild(x);
    }
  }
  function poner(t) {
    tipo = t;
    if (history.replaceState) history.replaceState(null, "", t ? "#" + t : location.pathname);
    pintar();
  }
  tabs.forEach(function (a) { a.addEventListener("click", function (e) { e.preventDefault(); poner(a.dataset.t); }); });
  gen.addEventListener("change", pintar); plat.addEventListener("change", pintar);
  meses.forEach(function (m) { m.mas.addEventListener("click", function () {
    var primera = m.cards.filter(function (c) { return !c.hidden; }).length;
    m.todo = true; pintar();
    var c = m.cards.filter(function (c) { return !c.hidden; })[primera];
    if (c) c.querySelector(".px-hit").focus({ preventScroll: true });
  }); });
  // Enlaces de otras páginas: /proximamente/#series abre la lista ya filtrada
  function tipoDeHash() {
    var h = location.hash.slice(1);
    if (h && tabs.some(function (a) { return a.dataset.t === h; })) { tipo = h; return true; }
    return false;
  }
  tipoDeHash(); pintar();

  var dlg = document.getElementById("rv");
  if (!dlg || typeof dlg.showModal !== "function") {
    // Navegadores muy viejos: la reseña se muestra debajo de la tarjeta
    document.querySelectorAll(".px-hit").forEach(function (b) {
      b.addEventListener("click", function () { var f = b.nextElementSibling; f.hidden = !f.hidden; });
    });
    return;
  }
  var cont = dlg.querySelector(".rv-c");
  var abierta = null, desde = null;

  function abrir(card, conHash) {
    var full = card.querySelector(".px-full");
    if (!full) return;
    cont.innerHTML = full.innerHTML;
    cont.querySelectorAll("img").forEach(function (i) { i.loading = "eager"; });
    cont.scrollTop = 0;
    abierta = card;
    if (!dlg.open) dlg.showModal();
    dlg.querySelector(".rv-x").focus();
    if (conHash && history.replaceState) history.replaceState(null, "", "#" + card.id);
  }
  function cerrar() { if (dlg.open) dlg.close(); }

  document.addEventListener("click", function (e) {
    var b = e.target.closest(".px-hit, .px-soon-c");
    if (!b) return;
    desde = b;
    abrir(b.dataset.open ? document.getElementById(b.dataset.open) : b.closest(".rv-card"), true);
  });
  dlg.querySelector(".rv-x").addEventListener("click", cerrar);
  // Clic fuera de la ventana la cierra
  dlg.addEventListener("click", function (e) { if (e.target === dlg) cerrar(); });
  dlg.addEventListener("close", function () {
    if (abierta) {
      if (history.replaceState) history.replaceState(null, "", tipo ? "#" + tipo : location.pathname);
      var b = desde || abierta.querySelector(".px-hit");
      if (b) b.focus({ preventScroll: true });
    }
    abierta = desde = null;
  });

  // Enlace directo a una reseña: /proximamente/#rv-titulo
  function desdeHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!/^rv-/.test(id)) { if (tipoDeHash()) pintar(); return; }
    var card = document.getElementById(id);
    if (card) {
      // Si el mes está cerrado o la tarjeta quedó detrás de «Ver más», se muestra
      meses.forEach(function (m) { if (m.cards.indexOf(card) > -1) { m.d.open = true; if (card.hidden) { m.todo = true; pintar(); } } });
      card.scrollIntoView({ block: "center" }); abrir(card, false); }
  }
  desdeHash();
  window.addEventListener("hashchange", desdeHash);
})();

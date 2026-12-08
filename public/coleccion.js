// Mi colección (/enlaces/#coleccion): filtros por línea de figuras y visor de fotos originales.
(function () {
  var sec = document.getElementById("coleccion"); if (!sec) return;

  // ---------- Filtros ----------
  var bar = sec.querySelector(".col-filters");
  bar.addEventListener("click", function (e) {
    var c = e.target.closest(".chip"); if (!c) return;
    bar.querySelectorAll(".chip").forEach(function (x) { x.setAttribute("aria-pressed", x === c); });
    sec.querySelectorAll(".col-cat").forEach(function (g) { g.hidden = c.dataset.v !== "*" && g.dataset.cat !== c.dataset.v; });
  });

  // ---------- Visor ----------
  var lb = document.createElement("div");
  lb.className = "lb col-lb"; lb.hidden = true;
  lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Visor de la colección");
  lb.innerHTML = '<button type="button" class="lb-x" aria-label="Cerrar (Esc)">✕</button>' +
    '<button type="button" class="lb-nav lb-prev" aria-label="Foto anterior">‹</button>' +
    '<figure class="lb-fig"><img alt=""><figcaption><div><strong class="lb-t"></strong><small class="lb-m"></small></div>' +
    '<span class="lb-acts"><span class="lb-n"></span><a class="button lb-ig" target="_blank" rel="noopener">Ver en Instagram ↗</a></span></figcaption></figure>' +
    '<button type="button" class="lb-nav lb-next" aria-label="Foto siguiente">›</button>';
  document.body.appendChild(lb);
  var img = lb.querySelector("img"), lista = [], i = 0, item = null, antes = null;

  function todas() { return Array.prototype.filter.call(sec.querySelectorAll(".col-item"), function (f) { return !f.closest(".col-cat").hidden; }); }
  function pintar() {
    var f = lista[i];
    img.src = f.s; img.alt = f.a;
    lb.querySelector(".lb-t").textContent = item.dataset.title || f.a;
    lb.querySelector(".lb-m").textContent = f.a;
    lb.querySelector(".lb-n").textContent = lista.length > 1 ? (i + 1) + " / " + lista.length : "";
    var ig = lb.querySelector(".lb-ig"); ig.hidden = !item.dataset.ig; if (item.dataset.ig) ig.href = item.dataset.ig;
  }
  function abrir(fig, k) {
    item = fig; lista = JSON.parse(fig.dataset.fotos); i = k || 0;
    antes = document.activeElement; lb.hidden = false; document.body.style.overflow = "hidden"; pintar();
    lb.querySelector(".lb-x").focus();
  }
  function cerrar() { lb.hidden = true; img.removeAttribute("src"); document.body.style.overflow = ""; if (antes) antes.focus(); }
  // Avanza dentro de las fotos de la pieza y, al terminar, pasa a la siguiente pieza visible
  function mover(d) {
    if (i + d >= 0 && i + d < lista.length) { i += d; return pintar(); }
    var vis = todas(), p = vis.indexOf(item) + d; if (p < 0) p = vis.length - 1; if (p >= vis.length) p = 0;
    item = vis[p]; lista = JSON.parse(item.dataset.fotos); i = d > 0 ? 0 : lista.length - 1; pintar();
  }
  sec.addEventListener("click", function (e) {
    var a = e.target.closest(".col-item a"); if (!a || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); abrir(a.closest(".col-item"));
  });
  lb.addEventListener("click", function (e) {
    if (e.target.closest(".lb-x") || e.target === lb) cerrar();
    else if (e.target.closest(".lb-prev")) mover(-1);
    else if (e.target.closest(".lb-next")) mover(1);
  });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") cerrar(); else if (e.key === "ArrowLeft") mover(-1); else if (e.key === "ArrowRight") mover(1);
  });
  var x0 = null;
  lb.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) mover(dx < 0 ? 1 : -1); x0 = null; });
})();

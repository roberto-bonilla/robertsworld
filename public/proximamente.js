// Próximamente: abre la reseña completa de cada estreno en una ventana.
// El texto de cada reseña ya está en la página (oculto dentro de la tarjeta); aquí solo se copia a la ventana.
(function () {
  var dlg = document.getElementById("rv");
  if (!dlg || typeof dlg.showModal !== "function") {
    // Navegadores muy viejos: la reseña se muestra debajo de la tarjeta
    document.querySelectorAll(".px-hit").forEach(function (b) {
      b.addEventListener("click", function () { var f = b.nextElementSibling; f.hidden = !f.hidden; });
    });
    return;
  }
  var cont = dlg.querySelector(".rv-c");
  var abierta = null;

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
    var b = e.target.closest(".px-hit");
    if (b) abrir(b.closest(".rv-card"), true);
  });
  dlg.querySelector(".rv-x").addEventListener("click", cerrar);
  // Clic fuera de la ventana la cierra
  dlg.addEventListener("click", function (e) { if (e.target === dlg) cerrar(); });
  dlg.addEventListener("close", function () {
    if (abierta) {
      var sec = abierta.closest(".px-sec");
      if (history.replaceState) history.replaceState(null, "", sec ? "#" + sec.id : location.pathname);
      var b = abierta.querySelector(".px-hit");
      if (b) b.focus({ preventScroll: true });
    }
    abierta = null;
  });

  // Enlace directo a una reseña: /proximamente/#rv-titulo
  function desdeHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!/^rv-/.test(id)) return;
    var card = document.getElementById(id);
    if (card) { card.scrollIntoView({ block: "center" }); abrir(card, false); }
  }
  desdeHash();
  window.addEventListener("hashchange", desdeHash);
})();

// Galerías de Wallpapers: visor a pantalla completa, filtros (estilo / ambiente / formato) y favoritos.
(function () {
  var FAV_KEY = "rw-favoritos";
  function favs() { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } }
  function setFavs(a) { try { localStorage.setItem(FAV_KEY, JSON.stringify(a)); } catch (e) {} }

  // ---------- Favoritos ----------
  function pintarFavs() {
    var f = favs();
    document.querySelectorAll(".wall").forEach(function (fig) {
      var b = fig.querySelector(".fav-btn"); if (!b) return;
      var on = f.indexOf(fig.dataset.full) > -1;
      b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Quitar de favoritos" : "Agregar a favoritos");
    });
    var sec = document.getElementById("favoritos"), data = document.getElementById("wall-data");
    if (sec && data) {
      var todos = JSON.parse(data.textContent), grid = sec.querySelector(".fav-grid");
      var lista = todos.filter(function (w) { return f.indexOf(w.u) > -1; });
      sec.hidden = !lista.length;
      grid.innerHTML = lista.map(function (w) {
        return '<figure class="wall fav-mini" data-full="' + w.u + '" data-title="' + w.n.replace(/"/g, "&quot;") + '" data-meta="' + w.c + '"><a class="wall-img" href="' + w.u + '" style="--bg:url(\'' + w.t + '\')"><img src="' + w.t + '" alt="' + w.n.replace(/"/g, "&quot;") + '" loading="lazy"></a><figcaption><div><strong>' + w.n + '</strong><small>' + w.c + '</small></div><span class="wall-acts"><button type="button" class="fav-btn" aria-pressed="true" aria-label="Quitar de favoritos">♥</button></span></figcaption></figure>';
      }).join("");
    }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".fav-btn"); if (!b) return;
    e.preventDefault();
    var u = b.closest(".wall").dataset.full, f = favs(), i = f.indexOf(u);
    if (i > -1) f.splice(i, 1); else f.unshift(u);
    setFavs(f); pintarFavs();
  });

  // ---------- Filtros ----------
  document.querySelectorAll(".wall-filters").forEach(function (bar) {
    var grid = bar.nextElementSibling, sel = { estilo: "*", ambiente: "*", formato: "*" }, count = bar.querySelector(".wf-count");
    bar.querySelectorAll('.chip[aria-pressed="true"]').forEach(function (c) { sel[c.dataset.f] = c.dataset.v; });
    function aplicar() {
      var n = 0;
      grid.querySelectorAll(".wall").forEach(function (fig) {
        var ok = (sel.estilo === "*" || fig.dataset.estilo === sel.estilo) && (sel.ambiente === "*" || fig.dataset.ambiente === sel.ambiente) && (sel.formato === "*" || fig.dataset.formato === sel.formato);
        fig.hidden = !ok; if (ok) n++;
      });
      // Ambientes sin imágenes en el estilo/formato elegido: se ocultan (y si estaba elegido, vuelve a «Todos»)
      var amb = bar.querySelectorAll('.chip[data-f="ambiente"]'), vacio = false;
      amb.forEach(function (c) {
        if (c.dataset.v === "*") return;
        var hay = Array.prototype.some.call(grid.querySelectorAll(".wall"), function (fig) {
          return fig.dataset.ambiente === c.dataset.v && (sel.estilo === "*" || fig.dataset.estilo === sel.estilo) && (sel.formato === "*" || fig.dataset.formato === sel.formato);
        });
        c.hidden = !hay; if (!hay && sel.ambiente === c.dataset.v) vacio = true;
      });
      if (vacio) { var t = bar.querySelector('.chip[data-f="ambiente"][data-v="*"]'); if (t) return t.click(); }
      count.textContent = n + (n === 1 ? " wallpaper" : " wallpapers");
    }
    bar.addEventListener("click", function (e) {
      var c = e.target.closest(".chip"); if (!c) return;
      sel[c.dataset.f] = c.dataset.v;
      // Al cambiar de estilo, las subcategorías (ambientes) vuelven a «Todos»
      if (c.dataset.f === "estilo") { sel.ambiente = "*"; bar.querySelectorAll('.chip[data-f="ambiente"]').forEach(function (x) { x.setAttribute("aria-pressed", x.dataset.v === "*"); }); }
      bar.querySelectorAll('.chip[data-f="' + c.dataset.f + '"]').forEach(function (x) { x.setAttribute("aria-pressed", x === c); });
      aplicar();
    });
    aplicar();
  });

  // ---------- Visor ----------
  var lb = document.createElement("div");
  lb.className = "lb"; lb.hidden = true; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Visor de wallpapers");
  lb.innerHTML = '<button type="button" class="lb-x" aria-label="Cerrar (Esc)">✕</button>' +
    '<button type="button" class="lb-nav lb-prev" aria-label="Anterior">‹</button>' +
    '<figure class="lb-fig"><img alt=""><figcaption><div><strong class="lb-t"></strong><small class="lb-m"></small><small class="lb-c"></small></div>' +
    '<span class="lb-acts"><span class="lb-n"></span><button type="button" class="lb-fav" aria-pressed="false">♥ Favorito</button><a class="button lb-dl" download>Descargar</a></span></figcaption></figure>' +
    '<button type="button" class="lb-nav lb-next" aria-label="Siguiente">›</button>';
  document.body.appendChild(lb);
  var img = lb.querySelector("img"), lista = [], idx = 0, prevFocus = null;

  function visibles(grid) { return Array.prototype.filter.call(grid.querySelectorAll(".wall"), function (f) { return !f.hidden; }); }
  function mostrar(i) {
    idx = (i + lista.length) % lista.length;
    var f = lista[idx], d = f.dataset;
    img.src = f.querySelector("img").src; // miniatura primero, luego la completa
    var full = new Image(); full.onload = function () { if (lista[idx] === f) img.src = d.full; }; full.src = d.full;
    img.alt = d.title || "";
    lb.querySelector(".lb-t").textContent = f.closest(".sin-titulos") ? "" : (d.title || ""); // el alt se mantiene
    lb.querySelector(".lb-m").textContent = d.meta || "";
    var c = lb.querySelector(".lb-c");
    c.innerHTML = d.cred ? "Arte: " + (d.credurl ? '<a href="' + d.credurl + '" target="_blank" rel="noopener"></a>' : "<span></span>") : "";
    if (d.cred) c.firstElementChild.textContent = d.cred;
    lb.querySelector(".lb-n").textContent = (idx + 1) + " / " + lista.length;
    lb.querySelector(".lb-dl").href = d.full;
    var on = favs().indexOf(d.full) > -1;
    lb.querySelector(".lb-fav").setAttribute("aria-pressed", on);
    lb.querySelectorAll(".lb-nav").forEach(function (b) { b.hidden = lista.length < 2; });
  }
  function abrir(fig) {
    lista = visibles(fig.closest(".wall-grid")); prevFocus = document.activeElement;
    mostrar(lista.indexOf(fig)); lb.hidden = false; document.documentElement.classList.add("lb-open");
    lb.querySelector(".lb-x").focus();
  }
  function cerrar() { lb.hidden = true; img.removeAttribute("src"); document.documentElement.classList.remove("lb-open"); if (prevFocus) prevFocus.focus(); }

  document.addEventListener("click", function (e) {
    var a = e.target.closest(".wall-grid .wall-img"); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); abrir(a.closest(".wall"));
  });
  lb.querySelector(".lb-x").onclick = cerrar;
  lb.querySelector(".lb-prev").onclick = function () { mostrar(idx - 1); };
  lb.querySelector(".lb-next").onclick = function () { mostrar(idx + 1); };
  lb.querySelector(".lb-fav").onclick = function () {
    var u = lista[idx].dataset.full, f = favs(), i = f.indexOf(u);
    if (i > -1) f.splice(i, 1); else f.unshift(u);
    setFavs(f); pintarFavs(); this.setAttribute("aria-pressed", i < 0);
  };
  lb.addEventListener("click", function (e) { if (e.target === lb) cerrar(); });
  document.addEventListener("keydown", function (e) {
    if (lb.hidden) return;
    if (e.key === "Escape") cerrar();
    else if (e.key === "ArrowLeft") mostrar(idx - 1);
    else if (e.key === "ArrowRight") mostrar(idx + 1);
  });
  // Deslizar en el celular
  var x0 = null;
  lb.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) mostrar(idx + (dx < 0 ? 1 : -1));
  });

  pintarFavs();
})();

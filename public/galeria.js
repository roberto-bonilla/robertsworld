// Galerías de Wallpapers: visor a pantalla completa, filtros (estilo / ambiente / formato), favoritos y compartir.
(function () {
  var FAV_KEY = "rw-favoritos";
  var ICONO_COMPARTIR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';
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
        return '<figure class="wall fav-mini" data-id="' + w.i + '" data-full="' + w.u + '" data-title="' + w.n.replace(/"/g, "&quot;") + '" data-meta="' + w.c + '"><a class="wall-img" href="' + w.u + '" style="--bg:url(\'' + w.t + '\')"><img src="' + w.t + '" alt="' + w.n.replace(/"/g, "&quot;") + '" loading="lazy"></a><figcaption><div><strong>' + w.n + '</strong><small>' + w.c + '</small></div><span class="wall-acts"><button type="button" class="fav-btn" aria-pressed="true" aria-label="Quitar de favoritos">♥</button><button type="button" class="share-btn" aria-label="Compartir" title="Compartir">' + ICONO_COMPARTIR + '</button></span></figcaption></figure>';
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

  // ---------- Compartir ----------
  // En el celular abre el menú del teléfono; en la computadora, un menú con WhatsApp, Facebook, X y copiar enlace.
  var menu = document.createElement("div"), menuBtn = null;
  menu.className = "share-menu"; menu.hidden = true; menu.setAttribute("role", "group"); menu.setAttribute("aria-label", "Compartir wallpaper");
  menu.innerHTML = '<a data-r="wa" target="_blank" rel="noopener">WhatsApp</a><a data-r="fb" target="_blank" rel="noopener">Facebook</a><a data-r="x" target="_blank" rel="noopener">X</a><button type="button">Copiar enlace</button>';
  document.body.appendChild(menu);
  var copiar = menu.querySelector("button");
  function cerrarMenu(foco) { if (menu.hidden) return; menu.hidden = true; if (menuBtn) { menuBtn.setAttribute("aria-expanded", "false"); if (foco) menuBtn.focus(); } }
  function abrirMenu(btn, url, titulo) {
    if (!menu.hidden && menuBtn === btn) return cerrarMenu();
    cerrarMenu(); menuBtn = btn; btn.setAttribute("aria-expanded", "true");
    var u = encodeURIComponent(url), t = encodeURIComponent(titulo);
    menu.querySelector('[data-r="wa"]').href = "https://wa.me/?text=" + t + "%20" + u;
    menu.querySelector('[data-r="fb"]').href = "https://www.facebook.com/sharer/sharer.php?u=" + u;
    menu.querySelector('[data-r="x"]').href = "https://x.com/intent/post?url=" + u + "&text=" + t;
    copiar.textContent = "Copiar enlace"; copiar.dataset.url = url;
    menu.hidden = false;
    var r = btn.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8)) + "px";
    menu.style.top = (r.top - h - 8 > 8 ? r.top - h - 8 : r.bottom + 8) + "px";
    menu.querySelector("a").focus({ preventScroll: true });
  }
  function compartir(fig, btn) {
    var url = location.origin + "/w/" + fig.dataset.id + "/", titulo = fig.dataset.title || "Wallpaper";
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      navigator.share({ title: titulo, text: titulo, url: url }).catch(function (e) { if (e.name !== "AbortError") abrirMenu(btn, url, titulo); });
    } else abrirMenu(btn, url, titulo);
  }
  copiar.onclick = function () {
    var url = copiar.dataset.url;
    function listo() { copiar.textContent = "¡Enlace copiado!"; setTimeout(function () { if (copiar.dataset.url === url) cerrarMenu(true); }, 1200); }
    function manual() { window.prompt("Copia el enlace:", url); }
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(listo, manual); else manual();
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest(".share-btn");
    if (b) { e.preventDefault(); compartir(b.closest(".wall"), b); }
    else if (e.target.closest(".share-menu a")) cerrarMenu();
    else if (!e.target.closest(".share-menu, .lb-share")) cerrarMenu();
  });
  window.addEventListener("scroll", function () { cerrarMenu(); }, { passive: true });
  // En captura: con el menú abierto, Esc cierra solo el menú y no el visor
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) { e.stopPropagation(); cerrarMenu(true); } }, true);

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
    '<span class="lb-acts"><span class="lb-n"></span><button type="button" class="lb-fav" aria-pressed="false">♥ Favorito</button><button type="button" class="lb-share" aria-label="Compartir">' + ICONO_COMPARTIR + '<span>Compartir</span></button><a class="button lb-dl" download>Descargar</a></span></figcaption></figure>' +
    '<button type="button" class="lb-nav lb-next" aria-label="Siguiente">›</button>';
  document.body.appendChild(lb);
  var img = lb.querySelector("img"), lista = [], idx = 0, prevFocus = null;

  function visibles(grid) { return Array.prototype.filter.call(grid.querySelectorAll(".wall"), function (f) { return !f.hidden; }); }
  function mostrar(i) {
    cerrarMenu();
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
  function cerrar() { cerrarMenu(); lb.hidden = true; img.removeAttribute("src"); document.documentElement.classList.remove("lb-open"); if (prevFocus) prevFocus.focus(); }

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
  lb.querySelector(".lb-share").onclick = function () { compartir(lista[idx], this); };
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

  // ---------- Enlace compartido (#w=id): abre ese wallpaper ----------
  function abrirCompartido() {
    var m = /^#w=([a-z0-9-]+)$/.exec(location.hash); if (!m) return;
    var fig = document.querySelector('.wall-grid .wall[data-id="' + m[1] + '"]');
    history.replaceState(null, "", location.pathname + location.search);
    if (!fig) return;
    if (fig.hidden) { var c = document.querySelector('.wall-filters .chip[data-f="estilo"][data-v="' + fig.dataset.estilo + '"]'); if (c) c.click(); }
    if (fig.hidden) return;
    fig.scrollIntoView({ block: "center" }); abrir(fig);
  }
  // Nunca antes de aceptar el aviso de edad
  var raiz = document.documentElement;
  if (!raiz.classList.contains("gate")) abrirCompartido();
  else new MutationObserver(function (_, o) { if (!raiz.classList.contains("gate")) { o.disconnect(); abrirCompartido(); } }).observe(raiz, { attributes: true, attributeFilter: ["class"] });
})();

// Galerías de Wallpapers: visor a pantalla completa, filtros (estilo / ambiente / formato), favoritos y compartir.
(function () {
  var FAV_KEY = "rw-favoritos";
  var ICONO_COMPARTIR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg>';
  function favs() { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } }
  function setFavs(a) { try { localStorage.setItem(FAV_KEY, JSON.stringify(a)); } catch (e) {} }

  // ---------- Fondo difuminado ----------
  // Se pone cuando la miniatura ya cargó: si va en el HTML, el navegador descarga todas las miniaturas de golpe.
  function fondo(im) { var a = im.closest && im.closest(".wall-img"); if (a && im.naturalWidth) a.style.setProperty("--bg", 'url("' + im.src + '")'); }
  document.addEventListener("load", function (e) { if (e.target.tagName === "IMG") fondo(e.target); }, true);
  document.querySelectorAll(".wall-img img").forEach(function (im) { if (im.complete) fondo(im); });

  // ---------- Favoritos ----------
  function pintarFavs() {
    var f = favs();
    document.querySelectorAll(".wall").forEach(function (fig) {
      var b = fig.querySelector(".fav-btn"); if (!b) return;
      var on = f.indexOf(fig.dataset.full) > -1;
      b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Quitar de favoritos" : "Agregar a favoritos");
    });
    // En las galerías: acceso rápido a «Mis favoritos» (están en la página de Wallpapers)
    if (!document.getElementById("favoritos")) {
      var grid0 = document.querySelector(".pj-walls"), pill = document.querySelector(".fav-pill");
      if (grid0 && f.length) {
        if (!pill) { pill = document.createElement("a"); pill.className = "fav-pill"; pill.href = "/wallpapers/#favoritos"; var ant = grid0.previousElementSibling; (ant && ant.classList.contains("wall-filters") ? ant : grid0).insertAdjacentElement("beforebegin", pill); }
        pill.textContent = "♥ Mis favoritos (" + f.length + ")";
      } else if (pill) pill.remove();
    }
    var sec = document.getElementById("favoritos"), data = document.getElementById("wall-data");
    if (sec && data) {
      var todos = JSON.parse(data.textContent), grid = sec.querySelector(".fav-grid");
      var lista = todos.filter(function (w) { return f.indexOf(w.u) > -1; });
      sec.hidden = !lista.length;
      grid.innerHTML = lista.map(function (w) {
        return '<figure class="wall fav-mini" data-id="' + w.i + '" data-full="' + w.u + '" data-title="' + w.n.replace(/"/g, "&quot;") + '" data-meta="' + w.c + '"><a class="wall-img" href="' + w.u + '"><img src="' + w.t + '" alt="' + w.n.replace(/"/g, "&quot;") + '" loading="lazy"></a><figcaption><div><strong>' + w.n + '</strong><small>' + w.c + '</small></div><span class="wall-acts"><button type="button" class="fav-btn" aria-pressed="true" aria-label="Quitar de favoritos">♥</button><button type="button" class="share-btn" aria-label="Compartir" title="Compartir">' + ICONO_COMPARTIR + '</button></span></figcaption></figure>';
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
  // La selección queda en la dirección (para compartirla) y guardada en el navegador (para la próxima visita).
  var FILTROS = ["estilo", "ambiente", "formato"], FIL_KEY = "rw-filtros:" + location.pathname;
  function filtrosIniciales() {
    var q = new URLSearchParams(location.search), o = {}, hay = false;
    FILTROS.forEach(function (k) { if (q.get(k)) { o[k] = q.get(k); hay = true; } });
    if (!hay) { try { o = JSON.parse(localStorage.getItem(FIL_KEY)) || {}; } catch (e) { o = {}; } }
    if (o.ambiente === "7t") o.ambiente = "7f"; // 7T pasó a llamarse 7F
    return o;
  }
  document.querySelectorAll(".wall-filters").forEach(function (bar) {
    var grid = bar.nextElementSibling, sel = { estilo: "*", ambiente: "*", formato: "*" }, count = bar.querySelector(".wf-count");
    bar.querySelectorAll('.chip[aria-pressed="true"]').forEach(function (c) { sel[c.dataset.f] = c.dataset.v; });
    function pintar() { bar.querySelectorAll(".chip").forEach(function (c) { c.setAttribute("aria-pressed", sel[c.dataset.f] === c.dataset.v); }); }
    function enDireccion() {
      var q = new URLSearchParams(location.search);
      FILTROS.forEach(function (k) { if (sel[k] === "*") q.delete(k); else q.set(k, sel[k]); });
      q = q.toString();
      history.replaceState(history.state, "", location.pathname + (q ? "?" + q : "") + location.hash);
    }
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
      if (c.dataset.f === "estilo") sel.ambiente = "*";
      pintar(); aplicar(); enDireccion();
      try { localStorage.setItem(FIL_KEY, JSON.stringify(sel)); } catch (err) {}
    });
    // Enlace compartido: ajusta los filtros para que se vea esa imagen, sin cambiar los guardados
    bar.addEventListener("rw-ver", function (e) {
      if (sel.estilo !== "*") sel.estilo = e.detail.dataset.estilo;
      sel.ambiente = sel.formato = "*";
      pintar(); aplicar(); enDireccion();
    });
    var ini = filtrosIniciales(), cambio = false;
    bar.querySelectorAll(".chip").forEach(function (c) { if (ini[c.dataset.f] === c.dataset.v && sel[c.dataset.f] !== c.dataset.v) { sel[c.dataset.f] = c.dataset.v; cambio = true; } });
    pintar(); aplicar(); if (cambio) enDireccion();
  });

  // ---------- Visor ----------
  var lb = document.createElement("div");
  lb.className = "lb"; lb.hidden = true; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Visor de wallpapers");
  lb.innerHTML = '<button type="button" class="lb-x" aria-label="Cerrar (Esc)">✕</button>' +
    '<button type="button" class="lb-nav lb-prev" aria-label="Anterior">‹</button>' +
    '<figure class="lb-fig"><img alt=""><figcaption><div><strong class="lb-t"></strong><small class="lb-m"></small><small class="lb-c"></small><a class="lb-kofi" target="_blank" rel="noopener" hidden>☕ ¿Te gustó este diseño? Invítame un café en Ko-fi</a></div>' +
    '<span class="lb-acts"><span class="lb-n"></span><button type="button" class="lb-play" aria-pressed="false" aria-label="Presentación automática (barra espaciadora)" title="Presentación (espacio)"><span class="lb-play-i" aria-hidden="true">▶</span><span>Presentación</span></button><button type="button" class="lb-fav" aria-pressed="false">♥ Favorito</button><button type="button" class="lb-share" aria-label="Compartir">' + ICONO_COMPARTIR + '<span>Compartir</span></button><a class="button lb-dl" download>Descargar</a></span></figcaption></figure>' +
    '<button type="button" class="lb-nav lb-next" aria-label="Siguiente">›</button><span class="lb-prog" aria-hidden="true"></span>';
  document.body.appendChild(lb);
  var img = lb.querySelector("img"), lista = [], idx = 0, prevFocus = null;

  function visibles(grid) { return Array.prototype.filter.call(grid.querySelectorAll(".wall"), function (f) { return !f.hidden; }); }
  // Deja lista la imagen que sigue (según hacia dónde se va), salvo con el ahorro de datos activado
  function precargar(paso) {
    if (lista.length < 2 || (navigator.connection && navigator.connection.saveData)) return;
    new Image().src = lista[(idx + paso + lista.length) % lista.length].dataset.full;
  }
  function mostrar(i) {
    cerrarMenu();
    var paso = i < idx && !lb.hidden ? -1 : 1;
    idx = (i + lista.length) % lista.length;
    var f = lista[idx], d = f.dataset;
    img.src = f.querySelector("img").src; // miniatura primero, luego la completa
    var full = new Image(); full.onload = function () { if (lista[idx] === f && !lb.hidden) { img.src = d.full; precargar(paso); } }; full.src = d.full;
    img.alt = d.title || "";
    lb.querySelector(".lb-t").textContent = f.closest(".sin-titulos") ? "" : (d.title || ""); // el alt se mantiene
    lb.querySelector(".lb-m").textContent = d.meta || "";
    var c = lb.querySelector(".lb-c");
    c.innerHTML = d.cred ? "Arte: " + (d.credurl ? '<a href="' + d.credurl + '" target="_blank" rel="noopener"></a>' : "<span></span>") : "";
    if (d.cred) c.firstElementChild.textContent = d.cred;
    // Ko-fi solo en «Hechas por mí» (arte propio); nunca junto al arte de otros artistas
    var kofi = lb.querySelector(".lb-kofi");
    kofi.hidden = !(window.RW_KOFI && d.cat === "Hechas por mí");
    if (!kofi.hidden) kofi.href = window.RW_KOFI;
    lb.querySelector(".lb-n").textContent = (idx + 1) + " / " + lista.length;
    lb.querySelector(".lb-dl").href = d.full;
    var on = favs().indexOf(d.full) > -1;
    lb.querySelector(".lb-fav").setAttribute("aria-pressed", on);
    lb.querySelectorAll(".lb-nav").forEach(function (b) { b.hidden = lista.length < 2; });
    if (history.state && history.state.rwVisor) history.replaceState({ rwVisor: d.id }, "");
  }
  // El visor ocupa un paso del historial: el botón Atrás del celular lo cierra en vez de salir de la galería
  function abrir(fig) {
    if (!(history.state && history.state.rwVisor)) history.pushState({ rwVisor: fig.dataset.id }, "");
    lista = visibles(fig.closest(".wall-grid")); prevFocus = document.activeElement;
    lb.hidden = false; idx = 0; mostrar(lista.indexOf(fig)); document.documentElement.classList.add("lb-open");
    lb.querySelector(".lb-x").focus();
  }
  function cerrar() { if (history.state && history.state.rwVisor) history.back(); else ocultar(); }
  function ocultar() { if (lb.hidden) return; cerrarMenu(); lb.hidden = true; img.removeAttribute("src"); document.documentElement.classList.remove("lb-open"); if (prevFocus) prevFocus.focus({ preventScroll: true }); }
  // Al recargar o ir Adelante con el visor en el historial, se vuelve a abrir esa imagen
  function segunHistorial() {
    var id = history.state && history.state.rwVisor;
    if (!id) return ocultar();
    var fig = Array.prototype.find.call(document.querySelectorAll(".wall-grid .wall"), function (f) { return f.dataset.id === id && !f.hidden; });
    if (fig) abrir(fig); else { history.replaceState(null, ""); ocultar(); }
  }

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
  // ---------- Zoom: doble toque / doble clic, pellizcar, rueda del mouse y arrastrar ----------
  var zs = 1, zx = 0, zy = 0, MAXZ = 4;
  function zAplicar(anim) {
    img.style.transition = anim ? "transform .25s ease" : "none";
    img.style.transform = zs > 1 ? "translate(" + zx + "px," + zy + "px) scale(" + zs + ")" : "";
    lb.classList.toggle("lb-zoom", zs > 1);
  }
  function zLimitar() {
    var w = img.offsetWidth, h = img.offsetHeight, mx = w * (zs - 1) / 2, my = h * (zs - 1) / 2;
    zx = Math.max(-mx, Math.min(mx, zx)); zy = Math.max(-my, Math.min(my, zy));
  }
  // Escala hacia un punto de la pantalla (cx, cy), manteniéndolo bajo el dedo o el mouse
  function zA(nueva, cx, cy, anim) {
    nueva = Math.max(1, Math.min(MAXZ, nueva));
    var r = img.getBoundingClientRect(), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    var k = nueva / zs;
    zx = zx + (cx - ox) * (1 - k); zy = zy + (cy - oy) * (1 - k);
    zs = nueva; if (zs === 1) { zx = 0; zy = 0; }
    zLimitar(); zAplicar(anim);
  }
  function zReset() { zs = 1; zx = 0; zy = 0; zAplicar(false); }
  var mostrarOrig = mostrar; mostrar = function (i) { zReset(); mostrarOrig(i); };
  var ocultarOrig = ocultar; ocultar = function () { zReset(); ocultarOrig(); };
  var tocadoEn = 0; lb.addEventListener("touchstart", function () { tocadoEn = Date.now(); }, { passive: true, capture: true });
  img.addEventListener("dblclick", function (e) { e.preventDefault(); if (Date.now() - tocadoEn < 800) return; zA(zs > 1 ? 1 : 2.5, e.clientX, e.clientY, true); });
  img.addEventListener("wheel", function (e) { e.preventDefault(); zA(zs * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY, false); }, { passive: false });
  // Arrastrar con el mouse cuando hay zoom
  var arrastre = null;
  img.addEventListener("mousedown", function (e) { if (zs > 1) { e.preventDefault(); arrastre = { x: e.clientX - zx, y: e.clientY - zy }; } });
  window.addEventListener("mousemove", function (e) { if (!arrastre) return; zx = e.clientX - arrastre.x; zy = e.clientY - arrastre.y; zLimitar(); zAplicar(false); });
  window.addEventListener("mouseup", function () { arrastre = null; });

  // Celular: deslizar para cambiar de imagen, pellizcar para zoom, doble toque, arrastrar con zoom
  var x0 = null, y0 = null, pinza = null, mover = null, ultimoToque = 0, mov = false;
  function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  lb.addEventListener("touchstart", function (e) {
    mov = false;
    if (e.touches.length === 2) { pinza = { d: dist(e.touches), s: zs }; x0 = null; mover = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    if (zs > 1) mover = { x: x0 - zx, y: y0 - zy };
  }, { passive: true });
  lb.addEventListener("touchmove", function (e) {
    if (pinza && e.touches.length === 2) {
      e.preventDefault();
      var cx = (e.touches[0].clientX + e.touches[1].clientX) / 2, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      zA(pinza.s * dist(e.touches) / pinza.d, cx, cy, false); mov = true; return;
    }
    if (mover && e.touches.length === 1) {
      e.preventDefault();
      zx = e.touches[0].clientX - mover.x; zy = e.touches[0].clientY - mover.y; zLimitar(); zAplicar(false); mov = true;
    }
  }, { passive: false });
  lb.addEventListener("touchend", function (e) {
    if (pinza) { if (e.touches.length < 2) { pinza = null; if (zs < 1.05) zReset(); } return; }
    var t = e.changedTouches[0];
    // doble toque sobre la imagen
    if (e.target === img && !mov) {
      var ahora = Date.now();
      if (ahora - ultimoToque < 300) { ultimoToque = 0; x0 = null; mover = null; zA(zs > 1 ? 1 : 2.5, t.clientX, t.clientY, true); return; }
      ultimoToque = ahora;
    }
    if (zs > 1) { mover = null; x0 = null; return; } // con zoom no se cambia de imagen
    if (x0 === null) return; var dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mostrar(idx + (dx < 0 ? 1 : -1));
  });

  // ---------- Presentación: pasa sola cada 5 s, a pantalla completa; se pausa con zoom y se detiene al cerrar ----------
  var PRES_MS = 5000, pres = null, presOn = false, wake = null, playBtn = lb.querySelector(".lb-play"), prog = lb.querySelector(".lb-prog");
  function presTick() {
    clearTimeout(pres); if (!presOn) return;
    prog.classList.remove("corre"); void prog.offsetWidth; prog.classList.add("corre");
    pres = setTimeout(function () { if (zs > 1) return presTick(); mostrar(idx + 1); }, PRES_MS);
  }
  function presIniciar() {
    if (presOn || lista.length < 2) return;
    presOn = true; playBtn.setAttribute("aria-pressed", "true"); playBtn.querySelector(".lb-play-i").textContent = "❚❚"; lb.classList.add("lb-pres");
    try { if (lb.requestFullscreen && !document.fullscreenElement) lb.requestFullscreen().catch(function () {}); } catch (e) {}
    try { if (navigator.wakeLock) navigator.wakeLock.request("screen").then(function (w) { wake = w; }, function () {}); } catch (e) {}
    presTick();
  }
  function presParar() {
    if (!presOn) return;
    presOn = false; clearTimeout(pres); prog.classList.remove("corre");
    playBtn.setAttribute("aria-pressed", "false"); playBtn.querySelector(".lb-play-i").textContent = "▶"; lb.classList.remove("lb-pres");
    if (wake) { try { wake.release(); } catch (e) {} wake = null; }
    try { if (document.fullscreenElement === lb) document.exitFullscreen(); } catch (e) {}
  }
  playBtn.onclick = function () { if (presOn) presParar(); else presIniciar(); };
  document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && presOn) presParar(); });
  document.addEventListener("keydown", function (e) { if (!lb.hidden && e.key === " " && !e.target.closest("a, button, input")) { e.preventDefault(); playBtn.click(); } });
  var mostrarZ = mostrar; mostrar = function (i) { mostrarZ(i); playBtn.hidden = lista.length < 2; if (presOn) presTick(); };
  var ocultarZ = ocultar; ocultar = function () { presParar(); ocultarZ(); };

  pintarFavs();
  // /wallpapers/#favoritos: la sección aparece después de leer los favoritos guardados
  if (location.hash === "#favoritos") { var fs0 = document.getElementById("favoritos"); if (fs0 && !fs0.hidden) setTimeout(function () { fs0.scrollIntoView(); }, 50); }

  // ---------- Enlace compartido (#w=id): abre ese wallpaper ----------
  function abrirCompartido() {
    var m = /^#w=([a-z0-9-]+)$/.exec(location.hash); if (!m) return;
    var fig = document.querySelector('.wall-grid .wall[data-id="' + m[1] + '"]');
    history.replaceState(null, "", location.pathname + location.search);
    if (!fig) return;
    if (fig.hidden) { var bar = document.querySelector(".wall-filters"); if (bar) bar.dispatchEvent(new CustomEvent("rw-ver", { detail: fig })); }
    if (fig.hidden) return;
    fig.scrollIntoView({ block: "center" }); abrir(fig);
  }
  // Nunca antes de aceptar el aviso de edad
  var raiz = document.documentElement;
  function iniciar() { if (history.state && history.state.rwVisor && !location.hash) segunHistorial(); else abrirCompartido(); window.addEventListener("popstate", segunHistorial); }
  if (!raiz.classList.contains("gate")) iniciar();
  else new MutationObserver(function (_, o) { if (!raiz.classList.contains("gate")) { o.disconnect(); iniciar(); } }).observe(raiz, { attributes: true, attributeFilter: ["class"] });
})();

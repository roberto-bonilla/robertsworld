// Buscador global: la lupa del encabezado abre una ventana que busca al instante
// en artículos, descargas, tienda y próximos estrenos. Atajos: Ctrl/Cmd + K, y «/» donde no hay otro buscador.
(function () {
  const btn = document.querySelector(".search-btn");
  if (!btn) return;
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const kbd = btn.querySelector(".sb-kbd");
  if (kbd && isMac) kbd.textContent = "⌘ K";

  const icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const kinds = { "Artículo": "a", "Descarga": "d", "Tienda": "t", "Estreno": "e" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  let dlg, input, list, status, data = null, loading = null, hits = [], active = 0, lastFocus = null;

  function build() {
    dlg = document.createElement("div");
    dlg.className = "sx";
    dlg.hidden = true;
    dlg.innerHTML = `<div class="sx-backdrop" data-close></div>
<div class="sx-panel" role="dialog" aria-modal="true" aria-label="Buscar en el sitio">
  <div class="sx-bar">${icon}
    <input class="sx-input" type="search" placeholder="Busca series, artículos, figuras…" aria-label="Buscar" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="sx-list" aria-autocomplete="list">
    <button class="sx-esc" type="button" data-close aria-label="Cerrar"><span class="sx-d">Esc</span><span class="sx-m">Cerrar</span></button>
  </div>
  <div class="sx-body"><p class="sx-status" aria-live="polite"></p><ul class="sx-list" id="sx-list" role="listbox"></ul></div>
  <div class="sx-foot"><span><kbd>↑</kbd><kbd>↓</kbd> moverse</span><span><kbd>Enter</kbd> abrir</span><span><kbd>Esc</kbd> cerrar</span></div>
</div>`;
    document.body.appendChild(dlg);
    input = dlg.querySelector(".sx-input");
    list = dlg.querySelector(".sx-list");
    status = dlg.querySelector(".sx-status");
    dlg.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) close(); });
    dlg.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-q]");
      if (chip) { e.preventDefault(); input.value = chip.dataset.q; render(); input.focus(); }
    });
    input.addEventListener("input", render);
    input.addEventListener("keydown", onKey);
    list.addEventListener("mousemove", (e) => {
      const li = e.target.closest(".sx-item");
      if (li && +li.dataset.i !== active) setActive(+li.dataset.i, false);
    });
  }

  function load() {
    if (!loading) loading = fetch("/buscar.json").then((r) => r.json()).then((d) => {
      d.items.forEach((it) => { it._t = norm(it.t); it._all = norm([it.t, it.s, it.k, it.x].join(" ")); });
      data = d;
    }).catch(() => { loading = null; });
    return loading;
  }

  function open(q) {
    if (!dlg) build();
    lastFocus = document.activeElement;
    dlg.hidden = false;
    document.documentElement.classList.add("sx-open");
    requestAnimationFrame(() => dlg.classList.add("on"));
    if (typeof q === "string") input.value = q;
    input.focus(); input.select();
    if (data) render(); else { status.textContent = "Cargando…"; load().then(render); }
  }

  function close() {
    if (!dlg || dlg.hidden) return;
    dlg.classList.remove("on");
    document.documentElement.classList.remove("sx-open");
    setTimeout(() => { dlg.hidden = true; }, 160);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function score(it, words) {
    let s = 0;
    for (const w of words) {
      if (!it._all.includes(w)) return -1;
      if (it._t.startsWith(w)) s += 6;
      else if (new RegExp("(^|[^a-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(it._t)) s += 4;
      else if (it._t.includes(w)) s += 2;
      else s += 0.5;
    }
    return s + (it.p ? 0 : 0.3);
  }

  // Resalta las palabras buscadas sin perder los acentos del texto original.
  function mark(text, words) {
    const src = String(text || ""), n = norm(src);
    const ranges = [];
    words.forEach((w) => { let i = n.indexOf(w); while (w && i > -1) { ranges.push([i, i + w.length]); i = n.indexOf(w, i + w.length); } });
    if (!ranges.length) return esc(src);
    ranges.sort((a, b) => a[0] - b[0]);
    let out = "", pos = 0;
    for (const [a, b] of ranges) { if (a < pos) continue; out += esc(src.slice(pos, a)) + "<mark>" + esc(src.slice(a, b)) + "</mark>"; pos = b; }
    return out + esc(src.slice(pos));
  }

  function itemHtml(it, i, words) {
    const k = kinds[it.k] || "a";
    const thumb = it.i
      ? `<img src="${esc(it.i)}" alt="${esc(it.t)}" loading="lazy" decoding="async">`
      : `<span class="sx-ph">${esc(it.t.charAt(0))}</span>`;
    return `<li class="sx-item" role="option" id="sx-o${i}" data-i="${i}" aria-selected="false"><a href="${esc(it.u)}">
  <span class="sx-thumb sx-${k}">${thumb}</span>
  <span class="sx-text"><em class="sx-kind-m sx-k-${k}">${esc(it.k)}</em><strong>${mark(it.t, words)}</strong>${it.s ? `<small>${mark(it.s, words)}</small>` : ""}</span>
  <span class="sx-kind sx-k-${k}">${esc(it.k)}</span>
</a></li>`;
  }

  function render() {
    if (!data) return;
    const raw = input.value.trim();
    const words = norm(raw).split(/\s+/).filter(Boolean);
    if (!words.length) {
      hits = data.items.filter((it) => it.k === "Artículo").slice(0, 5);
      status.innerHTML = data.temas.length
        ? `<span class="sx-label">Temas populares</span><span class="sx-chips">${data.temas.map((t) => `<a class="sx-chip" href="${esc(t.u)}" data-q="${esc(t.t)}">#${esc(t.t)}</a>`).join("")}</span><span class="sx-label">Lo más reciente</span>`
        : `<span class="sx-label">Lo más reciente</span>`;
    } else {
      hits = data.items.map((it) => [it, score(it, words)]).filter((x) => x[1] >= 0)
        .sort((a, b) => b[1] - a[1]).slice(0, 30).map((x) => x[0]);
      status.innerHTML = hits.length
        ? `<span class="sx-label">${hits.length === 30 ? "Más de 30" : hits.length} ${hits.length === 1 ? "resultado" : "resultados"}</span>`
        : `<span class="sx-empty"><b>Nada por aquí con «${esc(raw)}».</b> Prueba con otra palabra, como el nombre de la serie o la figura.</span>`;
    }
    list.innerHTML = hits.map((it, i) => itemHtml(it, i, words)).join("");
    setActive(0, false);
  }

  function setActive(i, scroll) {
    const items = list.querySelectorAll(".sx-item");
    if (!items.length) { input.removeAttribute("aria-activedescendant"); return; }
    active = (i + items.length) % items.length;
    items.forEach((el, j) => el.setAttribute("aria-selected", String(j === active)));
    input.setAttribute("aria-activedescendant", "sx-o" + active);
    if (scroll !== false) items[active].scrollIntoView({ block: "nearest" });
  }

  function onKey(e) {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Enter") {
      const a = list.querySelector(`#sx-o${active} a`);
      if (a) { e.preventDefault(); if (e.metaKey || e.ctrlKey) window.open(a.href, "_blank"); else location.href = a.href; }
    } else if (e.key === "Escape") { e.preventDefault(); close(); }
  }

  btn.addEventListener("click", () => open());
  btn.addEventListener("mouseenter", load, { once: true });
  btn.addEventListener("touchstart", load, { once: true, passive: true });
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); dlg && !dlg.hidden ? close() : open(); }
    else if (e.key === "/" && !typing && !document.getElementById("search") && !document.querySelector(".ct-search input")) { e.preventDefault(); open(); }
  });
  // Enlaces del tipo /?buscar=macross abren la búsqueda directamente.
  const q = new URLSearchParams(location.search).get("buscar");
  if (q) open(q);
})();

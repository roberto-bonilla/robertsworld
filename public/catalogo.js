// Catálogo de anime (/descargas/): buscador, letras, filtros y orden, todo al instante.
// En las fichas de serie: botón «Copiar enlace».
(function () {
  document.querySelectorAll(".sr-copy").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.url); b.textContent = "¡Enlace copiado!"; }
    catch (e) { b.textContent = b.dataset.url; }
    setTimeout(() => (b.textContent = "Copiar enlace"), 2500);
  }));

  // Puede haber varios catálogos en la página (Anime y Caricaturas): cada uno funciona por separado.
  document.querySelectorAll(".ct:not(.ct-strip)").forEach(iniciar);
  function iniciar(root) {
  if (!root.querySelector(".ct-filters")) return;
  const grid = root.querySelector(".ct-grid");
  const cards = [...grid.querySelectorAll(".ct-card")];
  const letters = [...root.querySelectorAll(".ct-letters button")];
  const sels = [...root.querySelectorAll(".ct-filters select[data-f]")];
  const sort = root.querySelector("select[data-sort]");
  const search = root.querySelector(".ct-search input");
  const status = root.querySelector(".ct-status");
  const empty = root.querySelector(".ct-empty");
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  let letter = "";

  function apply() {
    const f = Object.fromEntries(sels.map((s) => [s.dataset.f, s.value]));
    const q = norm(search.value);
    let n = 0;
    cards.forEach((c) => {
      const ok = (!letter || c.dataset.l === letter)
        && (!q || q.split(/\s+/).every((w) => c.dataset.t.includes(w)))
        && (!f.tipo || c.dataset.tipo === f.tipo)
        && (!f.gen || c.dataset.gen.split("|").includes(f.gen))
        && (!f.anio || c.dataset.anio === f.anio)
        && (!f.estado || c.dataset.estado === f.estado);
      c.hidden = !ok;
      if (ok) n++;
    });
    const active = [q && `«${search.value.trim()}»`, letter && "letra " + letter, f.tipo, f.gen, f.anio, f.estado].filter(Boolean);
    status.hidden = !active.length;
    status.querySelector("span").textContent = active.length ? `${n} ${n === 1 ? "título" : "títulos"} · ${active.join(", ")}` : "";
    empty.hidden = n > 0;
  }

  function order() {
    const v = sort.value;
    const yr = (c) => Number(c.dataset.anio) || 9999;
    const cmp = {
      az: (a, b) => a.dataset.i - b.dataset.i,
      new: (a, b) => b.dataset.add - a.dataset.add,
      "year-asc": (a, b) => yr(a) - yr(b) || a.dataset.i - b.dataset.i,
      "year-desc": (a, b) => (Number(b.dataset.anio) || 0) - (Number(a.dataset.anio) || 0) || a.dataset.i - b.dataset.i,
    }[v];
    cards.slice().sort(cmp).forEach((c) => grid.appendChild(c));
  }

  letters.forEach((b) => b.addEventListener("click", () => {
    letter = letter === b.dataset.letter ? "" : b.dataset.letter;
    letters.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.letter === letter)));
    apply();
  }));
  sels.forEach((s) => s.addEventListener("change", apply));
  sort.addEventListener("change", order);
  // «Ver por fecha en el catálogo»: ordena por recién agregadas y baja al catálogo.
  document.querySelectorAll("[data-sort-new]").forEach((a) => { if (root.querySelector(a.getAttribute("href"))) a.addEventListener("click", () => { sort.value = "new"; order(); }); });
  search.addEventListener("input", apply);
  search.addEventListener("keydown", (e) => { if (e.key === "Escape") { search.value = ""; apply(); } });
  root.querySelector(".ct-clear").addEventListener("click", () => {
    letter = ""; search.value = ""; sels.forEach((s) => (s.value = ""));
    letters.forEach((x) => x.setAttribute("aria-pressed", "false"));
    apply();
  });
  }
})();

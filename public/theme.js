// Cambiar tema claro/oscuro y búsqueda en la portada.
// El tema claro es el predeterminado; el oscuro solo se usa si el visitante lo elige.
(function () {
  const root = document.documentElement;
  const btn = document.querySelector(".theme-toggle");
  if (btn) {
    btn.addEventListener("click", function () {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  }

  // Filtros de la galería de wallpapers.
  const chips = document.querySelectorAll(".chip[data-filter]");
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      const f = chip.dataset.filter;
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c === chip)); });
      document.querySelectorAll(".wall").forEach(function (w) { w.hidden = f !== "*" && w.dataset.cat !== f; });
    });
  });

  const input = document.getElementById("search");
  const list = document.getElementById("post-list");
  if (!input || !list) return;
  const original = list.innerHTML;
  const noResults = document.getElementById("no-results");
  const pager = document.querySelector(".pager");
  let index = null;
  const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

  // Atajo: tecla "/" para ir al buscador.
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      e.preventDefault(); input.focus();
    }
  });

  input.addEventListener("input", async function () {
    const q = norm(input.value.trim());
    if (!q) { list.innerHTML = original; noResults.hidden = true; if (pager) pager.hidden = false; return; }
    if (!index) {
      try { index = await (await fetch("/search.json")).json(); } catch (e) { return; }
    }
    const words = q.split(/\s+/);
    const hits = index.filter((p) => {
      const hay = norm(p.t + " " + p.d + " " + p.g.join(" "));
      return words.every((w) => hay.includes(w));
    });
    if (pager) pager.hidden = true;
    noResults.hidden = hits.length > 0;
    list.innerHTML = hits.map((p) => p.h).join("");
  });
})();

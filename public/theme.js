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

  // Barra de progreso de lectura (artículos) y botón «volver arriba».
  const bar = document.querySelector(".read-progress span");
  const article = document.querySelector(".post .prose");
  const toTop = document.querySelector(".to-top");
  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = window.scrollY;
    if (bar && article) {
      const r = article.getBoundingClientRect();
      const total = r.height - window.innerHeight * 0.6;
      const done = Math.min(1, Math.max(0, (-r.top + window.innerHeight * 0.2) / (total || 1)));
      bar.style.transform = "scaleX(" + done + ")";
    }
    if (toTop) toTop.hidden = y < 900;
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  if (toTop) toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });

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

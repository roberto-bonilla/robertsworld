// Cambiar tema claro/oscuro y búsqueda en la portada.
(function () {
  const root = document.documentElement;
  const btn = document.querySelector(".theme-toggle");
  if (btn) {
    btn.addEventListener("click", function () {
      const current = root.dataset.theme ||
        (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const next = current === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
    });
  }

  const input = document.getElementById("search");
  const list = document.getElementById("post-list");
  if (!input || !list) return;
  const original = list.innerHTML;
  const noResults = document.getElementById("no-results");
  const pager = document.querySelector(".pager");
  let index = null;
  const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  input.addEventListener("input", async function () {
    const q = norm(input.value.trim());
    if (!q) { list.innerHTML = original; noResults.hidden = true; if (pager) pager.hidden = false; return; }
    if (!index) {
      try { index = await (await fetch("/search.json")).json(); } catch (e) { return; }
    }
    const hits = index.filter((p) => norm(p.t + " " + p.d + " " + p.g.join(" ")).includes(q));
    if (pager) pager.hidden = true;
    noResults.hidden = hits.length > 0;
    list.innerHTML = hits.map((p) => `
<article class="card">
  ${p.c ? `<a class="card-cover" href="${p.u}"><img src="${esc(p.c)}" alt="" loading="lazy"></a>` : ""}
  <div class="card-body">
    <div class="meta"><span>${esc(p.f)}</span><span>·</span><span>${p.m} min de lectura</span></div>
    <h2><a href="${p.u}">${esc(p.t)}</a></h2>
    <p>${esc(p.d)}</p>
    <div class="tags">${p.g.map((t) => `<a class="tag" href="/tags/${slug(t)}/">#${esc(t)}</a>`).join("")}</div>
  </div>
</article>`).join("");
  });
})();

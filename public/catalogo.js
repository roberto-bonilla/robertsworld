// Catálogo de anime (/descargas/): filtrar por letra, tipo, género, año y estado.
(function () {
  const root = document.querySelector(".ct");
  if (!root) return;
  const cards = [...root.querySelectorAll(".ct-grid .ct-card")];
  const letters = [...root.querySelectorAll(".ct-letters button")];
  const sels = [...root.querySelectorAll(".ct-filters select")];
  const status = root.querySelector(".ct-status");
  const empty = root.querySelector(".ct-empty");
  let letter = "";

  function apply() {
    const f = Object.fromEntries(sels.map((s) => [s.dataset.f, s.value]));
    let n = 0;
    cards.forEach((c) => {
      const ok = (!letter || c.dataset.l === letter)
        && (!f.tipo || c.dataset.tipo === f.tipo)
        && (!f.gen || c.dataset.gen.split("|").includes(f.gen))
        && (!f.anio || c.dataset.anio === f.anio)
        && (!f.estado || c.dataset.estado === f.estado);
      c.hidden = !ok;
      if (ok) n++;
    });
    const active = [letter && "letra " + letter, f.tipo, f.gen, f.anio, f.estado].filter(Boolean);
    status.hidden = !active.length;
    status.querySelector("span").textContent = active.length ? `${n} ${n === 1 ? "serie" : "series"} · ${active.join(", ")}` : "";
    empty.hidden = n > 0;
  }

  letters.forEach((b) => b.addEventListener("click", () => {
    letter = letter === b.dataset.letter ? "" : b.dataset.letter;
    letters.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.letter === letter)));
    apply();
  }));
  root.querySelector(".ct-go").addEventListener("click", apply);
  sels.forEach((s) => s.addEventListener("change", apply));
  root.querySelector(".ct-clear").addEventListener("click", () => {
    letter = ""; sels.forEach((s) => (s.value = ""));
    letters.forEach((x) => x.setAttribute("aria-pressed", "false"));
    apply();
  });
})();

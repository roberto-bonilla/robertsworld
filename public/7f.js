// /7f/: pantalla de arranque, expediente con puntos, galerías por variante y formato y animaciones al bajar.
(function () {
  var reducir = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Pantalla de arranque estilo YoRHa: una vez por sesión, después del aviso de edad. Se salta con un toque o una tecla.
  var boot = document.querySelector(".f7-boot");
  function cerrarBoot() { if (!boot || boot.hidden) return; boot.classList.add("out"); setTimeout(function () { boot.hidden = true; }, 450); }
  function abrirBoot() {
    if (!boot || reducir) return;
    try { if (sessionStorage.getItem("f7-boot")) return; sessionStorage.setItem("f7-boot", "1"); } catch (e) {}
    boot.hidden = false;
    setTimeout(cerrarBoot, 3200);
    boot.addEventListener("click", cerrarBoot);
    document.addEventListener("keydown", cerrarBoot, { once: true });
  }
  if (document.documentElement.classList.contains("gate")) {
    var mo = new MutationObserver(function () { if (!document.documentElement.classList.contains("gate")) { mo.disconnect(); abrirBoot(); } });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  } else abrirBoot();

  // Expediente: tocar un punto (o un título de la lista) lo marca y muestra su explicación
  var exp = document.querySelector(".f7-exp");
  if (exp) {
    var dots = exp.querySelectorAll(".f7-dot"), items = exp.querySelectorAll(".f7-exp-list li");
    function marcar(i, mover) {
      dots.forEach(function (d) { d.classList.toggle("on", d.dataset.i === String(i)); d.setAttribute("aria-pressed", d.dataset.i === String(i)); });
      items.forEach(function (li) { li.classList.toggle("on", li.dataset.i === String(i)); });
      var li = exp.querySelector('.f7-exp-list li[data-i="' + i + '"]');
      if (mover && li && window.innerWidth < 900) li.scrollIntoView({ behavior: reducir ? "auto" : "smooth", block: "nearest" });
    }
    exp.addEventListener("click", function (e) {
      var b = e.target.closest("[data-i]"); if (!b || !exp.contains(b)) return;
      marcar(b.dataset.i, b.classList.contains("f7-dot"));
    });
    marcar(0, false);
  }

  // Galerías: una por variante de 7F, cada una en PC o celular (en el celular abre directo en su formato)
  var tabs = document.querySelectorAll("[data-f7tab]"), vars = document.querySelectorAll("[data-f7var]");
  var sel = { v: vars.length ? vars[0].dataset.f7var : "", f: "pc" };
  function mostrar() {
    tabs.forEach(function (t) { t.setAttribute("aria-selected", t.dataset.f7tab === sel.f); });
    vars.forEach(function (t) { t.setAttribute("aria-selected", t.dataset.f7var === sel.v); });
    document.querySelectorAll(".f7-g").forEach(function (g) { g.hidden = g.id !== "f7-g-" + sel.v + "-" + sel.f; });
  }
  tabs.forEach(function (t) { t.addEventListener("click", function () { sel.f = t.dataset.f7tab; mostrar(); }); });
  function vacia(v, f) { var g = document.getElementById("f7-g-" + v + "-" + f); return !g || !g.querySelector("figure"); }
  vars.forEach(function (t) { t.addEventListener("click", function () {
    sel.v = t.dataset.f7var;
    var otro = sel.f === "pc" ? "movil" : "pc";
    if (vacia(sel.v, sel.f) && !vacia(sel.v, otro)) sel.f = otro; // si no hay de ese formato, muestra el que sí tiene
    mostrar();
  }); });
  if (tabs.length && window.matchMedia && matchMedia("(max-width: 700px)").matches) { sel.f = "movil"; mostrar(); }

  // Capítulos y bloques que aparecen al bajar
  var anim = document.querySelectorAll(".f7-cap, .f7-alma, .f7-mono, .f7-time li");
  if (reducir || !("IntersectionObserver" in window)) { anim.forEach(function (el) { el.classList.add("in"); }); return; }
  document.documentElement.classList.add("f7-anim");
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -12% 0px" });
  anim.forEach(function (el) { io.observe(el); });
})();

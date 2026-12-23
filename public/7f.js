// /7f/: pantalla de arranque, expediente con puntos, pestañas PC/celular y animaciones al bajar.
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

  // Pestañas Para PC / Para celular (en el celular abre directo en su formato)
  var tabs = document.querySelectorAll("[data-f7tab]");
  function pestaña(f) {
    tabs.forEach(function (t) { t.setAttribute("aria-selected", t.dataset.f7tab === f); t.setAttribute("aria-pressed", t.dataset.f7tab === f); });
    var pcG = document.getElementById("f7-g-pc"), mG = document.getElementById("f7-g-movil");
    if (pcG) pcG.hidden = f !== "pc"; if (mG) mG.hidden = f !== "movil";
  }
  tabs.forEach(function (t) { t.addEventListener("click", function () { pestaña(t.dataset.f7tab); }); });
  if (tabs.length && window.matchMedia && matchMedia("(max-width: 700px)").matches) pestaña("movil");

  // Capítulos y bloques que aparecen al bajar
  var anim = document.querySelectorAll(".f7-cap, .f7-alma, .f7-mono, .f7-time li");
  if (reducir || !("IntersectionObserver" in window)) { anim.forEach(function (el) { el.classList.add("in"); }); return; }
  document.documentElement.classList.add("f7-anim");
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { rootMargin: "0px 0px -12% 0px" });
  anim.forEach(function (el) { io.observe(el); });
})();

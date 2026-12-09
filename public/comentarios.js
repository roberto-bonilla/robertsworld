// Comentarios al final de cada artículo (los guarda /api/comentarios). Si el servicio no está activo, la sección no se muestra.
(function () {
  var sec = document.getElementById("comentarios"); if (!sec) return;
  var lista = sec.querySelector(".cm-lista"), form = sec.querySelector("form"), aviso = sec.querySelector(".cm-aviso"), boton = form.querySelector("button");
  var NOMBRE = "rw-nombre", fmt = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric" });
  function el(tag, clase, texto) { var e = document.createElement(tag); e.className = clase; e.textContent = texto; return e; }
  function decir(t, error) { aviso.textContent = t; aviso.classList.toggle("error", !!error); }

  fetch("/api/comentarios?post=" + encodeURIComponent(sec.dataset.post)).then(function (r) { return r.json(); }).then(function (d) {
    if (!d.activo) return;
    d.comentarios.forEach(function (c) {
      var li = document.createElement("li"), cab = el("p", "cm-cab", ""), f = new Date(c.fecha), t = el("time", "", fmt.format(f));
      t.dateTime = f.toISOString();
      cab.append(el("strong", "", c.nombre), t); li.append(cab, el("p", "cm-texto", c.texto)); lista.append(li);
    });
    if (d.comentarios.length) { sec.querySelector(".cm-n").textContent = " · " + d.comentarios.length; sec.querySelector(".cm-vacio").hidden = true; }
    sec.hidden = false;
    if (location.hash === "#comentarios") sec.scrollIntoView();
  }).catch(function () {});

  try { form.nombre.value = localStorage.getItem(NOMBRE) || ""; } catch (e) {}
  form.addEventListener("submit", function (e) {
    e.preventDefault(); boton.disabled = true; decir("Enviando…");
    var nombre = form.nombre.value.trim();
    fetch("/api/comentarios", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ post: sec.dataset.post, nombre: nombre, texto: form.texto.value, sitio: form.sitio.value }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok) return decir(d.error || "No se pudo enviar. Intenta de nuevo.", true);
        form.texto.value = ""; decir("¡Gracias! Tu comentario aparecerá cuando sea aprobado.");
        try { localStorage.setItem(NOMBRE, nombre); } catch (err) {}
      })
      .catch(function () { decir("No se pudo enviar. Revisa tu conexión e intenta de nuevo.", true); })
      .then(function () { boton.disabled = false; });
  });
})();

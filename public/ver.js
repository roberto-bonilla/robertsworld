// Reproductor de «Ver gratis»: cambia de capítulo sin recargar, recuerda dónde quedaste
// y qué capítulos ya viste (solo en este navegador). Los videos son de YouTube (canales oficiales).
(function () {
  const wrap = document.querySelector(".v-wrap");
  const dataEl = document.getElementById("v-data");
  if (!wrap || !dataEl) return;
  const eps = JSON.parse(dataEl.textContent);
  const serie = wrap.dataset.serie;
  const frame = document.getElementById("v-frame");
  const btns = [...document.querySelectorAll(".v-ep")];
  const prev = document.querySelector('.v-nav[data-go="-1"]');
  const next = document.querySelector('.v-nav[data-go="1"]');
  const seenBtn = document.querySelector(".v-seen");
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const seenKey = "ver-visto:" + serie, lastKey = "ver-ultimo:" + serie;
  let seen = new Set(store.get(seenKey, []));
  let cur = 0;

  const src = (v, auto) => `https://www.youtube-nocookie.com/embed/${v}?rel=0&modestbranding=1&playsinline=1${auto ? "&autoplay=1" : ""}`;
  function paintSeen() {
    btns.forEach((b, i) => b.classList.toggle("seen", seen.has(eps[i].v)));
    const on = seen.has(eps[cur].v);
    seenBtn.setAttribute("aria-pressed", String(on));
  }
  function show(i, auto) {
    if (i < 0 || i >= eps.length) return;
    cur = i;
    const e = eps[i];
    if (frame.dataset.v !== e.v) { frame.src = src(e.v, auto); frame.dataset.v = e.v; }
    btns.forEach((b, j) => b.toggleAttribute("aria-current", j === i));
    const label = /–/.test(e.n) ? "Capítulos " + e.n : "Capítulo " + e.n;
    $("v-num").textContent = label;
    $("v-title").textContent = /^Cap[ií]tulos? /.test(e.t) ? "" : e.t;
    $("v-side-num").textContent = label;
    prev.disabled = i === 0;
    next.disabled = i === eps.length - 1;
    store.set(lastKey, i);
    history.replaceState(null, "", "#cap-" + (i + 1));
    btns[i].scrollIntoView({ block: "nearest", inline: "nearest" });
    paintSeen();
  }

  btns.forEach((b, i) => b.addEventListener("click", () => show(i, true)));
  prev.addEventListener("click", () => show(cur - 1, true));
  next.addEventListener("click", () => { seen.add(eps[cur].v); store.set(seenKey, [...seen]); show(cur + 1, true); });
  seenBtn.addEventListener("click", () => {
    const v = eps[cur].v;
    seen.has(v) ? seen.delete(v) : seen.add(v);
    store.set(seenKey, [...seen]);
    paintSeen();
  });

  frame.dataset.v = eps[0].v;
  const fromHash = +(location.hash.match(/^#cap-(\d+)$/) || [])[1];
  const start = fromHash ? fromHash - 1 : store.get(lastKey, 0);
  show(Math.min(Math.max(0, start | 0), eps.length - 1), false);
})();

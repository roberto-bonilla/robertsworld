// Sección Anime: carrusel, cuentas regresivas, catálogo con filtros, horario en vivo,
// listas personales (guardadas en este navegador), tráiler y comentarios.
(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FORMATS = { TV: "Serie", TV_SHORT: "Serie corta", MOVIE: "Película", SPECIAL: "Especial", OVA: "OVA", ONA: "ONA", MUSIC: "Video musical" };

  // ---------- tiempos: "en 3 h 20 min" / "hace 2 días" ----------
  const dayFmt = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  function span(sec) {
    const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    if (d) return d + " d" + (h ? " " + h + " h" : "");
    if (h) return h + " h" + (m ? " " + m + " min" : "");
    return Math.max(1, m) + " min";
  }
  function tickTimes() {
    const now = Date.now() / 1000;
    $$("time[data-at]").forEach((t) => {
      const at = Number(t.dataset.at), diff = at - now;
      if (!t.title) t.title = dayFmt.format(at * 1000);
      if (t.dataset.mode === "count") t.textContent = diff > 0 ? "en " + span(diff) : "ya salió (hace " + span(-diff) + ")";
      else t.textContent = diff > 0 ? "en " + span(diff) : "hace " + span(-diff);
    });
  }
  tickTimes();
  setInterval(tickTimes, 30000);

  // ---------- carrusel de destacados ----------
  const hero = $(".a-hero");
  if (hero) {
    const track = $(".a-slides", hero), slides = $$(".a-slide", hero), dots = $$(".a-dot", hero), pause = $(".a-hero-pause", hero);
    let idx = 0, timer = null, paused = reduceMotion, hover = false;
    const go = (i) => { idx = (i + slides.length) % slides.length; track.scrollTo({ left: slides[idx].offsetLeft - track.offsetLeft, behavior: reduceMotion ? "auto" : "smooth" }); };
    const mark = () => dots.forEach((d, i) => d.setAttribute("aria-current", i === idx ? "true" : "false"));
    dots.forEach((d, i) => d.addEventListener("click", (e) => { e.preventDefault(); go(i); }));
    track.addEventListener("scroll", () => {
      const i = Math.round((track.scrollLeft) / track.clientWidth);
      if (i !== idx && slides[i]) { idx = i; mark(); }
    }, { passive: true });
    const schedule = () => { clearInterval(timer); if (!paused && slides.length > 1) timer = setInterval(() => { if (!hover) go(idx + 1); }, 7000); };
    if (pause && slides.length > 1) {
      pause.hidden = false;
      const sync = () => { pause.setAttribute("aria-label", paused ? "Reanudar el carrusel" : "Pausar el carrusel"); pause.classList.toggle("is-paused", paused); };
      pause.addEventListener("click", () => { paused = !paused; sync(); schedule(); });
      sync();
    }
    hero.addEventListener("mouseenter", () => (hover = true));
    hero.addEventListener("mouseleave", () => (hover = false));
    hero.addEventListener("focusin", () => (hover = true));
    hero.addEventListener("focusout", () => (hover = false));
    mark();
    schedule();
  }

  // ---------- listas personales ----------
  const KEY = "rw-anime-listas";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const save = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };

  const box = $(".a-listbtns");
  if (box) {
    const snap = JSON.parse(box.dataset.anime);
    const sync = () => {
      const e = load()[snap.i] || {};
      $$("[data-list]", box).forEach((b) => b.setAttribute("aria-pressed", String(e.l === b.dataset.list)));
      $("[data-fav]", box).setAttribute("aria-pressed", String(!!e.fav));
    };
    box.addEventListener("click", (ev) => {
      const b = ev.target.closest("button");
      if (!b) return;
      const d = load(), e = Object.assign({}, d[snap.i] || {}, snap);
      if (b.dataset.list) e.l = e.l === b.dataset.list ? "" : b.dataset.list;
      else e.fav = !e.fav;
      e.at = Date.now();
      if (!e.l && !e.fav) delete d[snap.i]; else d[snap.i] = e;
      save(d); sync();
    });
    box.hidden = false;
    sync();
  }

  // Tarjeta (igual a la que genera el servidor).
  function card(m, extra) {
    const url = "/anime/" + encodeURIComponent(m.s) + "/";
    const sub = [m.y, m.ep ? m.ep + " ep." : m.d ? m.d + " min" : ""].filter(Boolean).join(" · ");
    return '<article class="a-card"><a class="a-poster" href="' + url + '" tabindex="-1" aria-hidden="true"' + (m.cc ? ' style="--cc:' + esc(m.cc) + '"' : "") + ">" +
      (m.c ? '<img src="' + esc(m.c) + '" alt="" loading="lazy" decoding="async">' : "") +
      '<span class="a-badge">' + esc(FORMATS[m.f] || m.f || "Anime") + "</span>" +
      (m.sc ? '<span class="a-score" title="Nota en AniList">' + (m.sc / 10).toFixed(1) + "</span>" : "") +
      '</a><h3><a href="' + url + '">' + esc(m.t) + '</a></h3><p class="a-sub">' + esc(sub) + "</p>" + (extra || "") + "</article>";
  }

  // ---------- Mis listas ----------
  const myList = $("#a-mylist");
  if (myList) {
    const tabs = $$("[data-tab]");
    let tab = (location.hash || "").slice(1) || "viendo";
    if (!tabs.some((t) => t.dataset.tab === tab)) tab = "viendo";
    const LABEL = { viendo: "Viendo", pendiente: "Pendiente", visto: "Visto", abandonado: "Abandonado" };
    const render = () => {
      const d = load(), all = Object.values(d);
      tabs.forEach((t) => {
        const k = t.dataset.tab;
        $(".a-n", t).textContent = all.filter((e) => (k === "fav" ? e.fav : e.l === k)).length;
        t.setAttribute("aria-pressed", String(k === tab));
      });
      const list = all.filter((e) => (tab === "fav" ? e.fav : e.l === tab)).sort((a, b) => (b.at || 0) - (a.at || 0));
      $("#a-count").textContent = list.length ? list.length + (list.length === 1 ? " título" : " títulos") : "";
      myList.innerHTML = list.length
        ? '<div class="a-grid">' + list.map((e) => card(e,
          '<div class="a-cardtools"><label class="a-sel"><span class="sr-only">Mover ' + esc(e.t) + " a</span><select data-move=\"" + e.i + '">' +
          '<option value="">Sin lista</option>' + Object.keys(LABEL).map((k) => '<option value="' + k + '"' + (e.l === k ? " selected" : "") + ">" + LABEL[k] + "</option>").join("") +
          '</select></label><button type="button" class="a-x" data-remove="' + e.i + '" aria-label="Quitar ' + esc(e.t) + ' de mis listas">✕</button></div>')).join("") + "</div>"
        : '<div class="empty-box"><strong>Nada por aquí</strong><p>Abre la ficha de un anime y toca <b>' + (tab === "fav" ? "Favorito" : LABEL[tab]) + '</b>. <a href="/anime/catalogo/">Ir al catálogo</a></p></div>';
    };
    tabs.forEach((t) => t.addEventListener("click", () => { tab = t.dataset.tab; history.replaceState(null, "", "#" + tab); render(); }));
    myList.addEventListener("change", (ev) => {
      const s = ev.target.closest("[data-move]"); if (!s) return;
      const d = load(), e = d[s.dataset.move]; if (!e) return;
      e.l = s.value; e.at = Date.now();
      if (!e.l && !e.fav) delete d[s.dataset.move];
      save(d); render();
    });
    myList.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-remove]"); if (!b) return;
      const d = load(); delete d[b.dataset.remove]; save(d); render();
    });
    $("#a-export").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({ app: "robertsworld-anime", v: 1, listas: load() }, null, 1)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "mis-listas-anime.json"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $("#a-import").addEventListener("change", async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      try {
        const j = JSON.parse(await f.text()), inc = j.listas || j, d = load();
        let n = 0;
        for (const k in inc) { const e = inc[k]; if (e && e.i && e.s && e.t) { d[k] = Object.assign({}, d[k], e); n++; } }
        save(d); render();
        $("#a-count").textContent = "Se cargaron " + n + " títulos.";
      } catch (e) { $("#a-count").textContent = "Ese archivo no es una copia válida de tus listas."; }
      ev.target.value = "";
    });
    render();
  }

  // ---------- catálogo ----------
  const results = $("#a-results");
  if (results && $("#a-filters")) {
    const PER = 24;
    const fields = $$("#a-filters [data-param]");
    const letters = $$("[data-letra]");
    const count = $("#a-count"), pagesNav = $("#a-pages");
    let data = null, letra = "", pagina = 1;
    const SEASON_ORDER = { WINTER: 0, SPRING: 1, SUMMER: 2, FALL: 3 };

    const readUrl = () => {
      const p = new URLSearchParams(location.search);
      fields.forEach((f) => { const v = p.get(f.dataset.param); if (v != null && (f.tagName !== "SELECT" || $$("option", f).some((o) => o.value === v))) f.value = v; });
      letra = p.get("letra") || ""; pagina = Math.max(1, Number(p.get("pagina")) || 1);
    };
    const writeUrl = () => {
      const p = new URLSearchParams();
      fields.forEach((f) => { if (f.value && !(f.dataset.param === "orden" && f.value === "popularidad")) p.set(f.dataset.param, f.value); });
      if (letra) p.set("letra", letra);
      if (pagina > 1) p.set("pagina", pagina);
      const qs = p.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : ""));
    };
    const val = (k) => (fields.find((f) => f.dataset.param === k) || {}).value || "";

    function apply(scroll) {
      if (!data) return;
      const q = norm(val("q").trim()), words = q ? q.split(/\s+/) : [];
      const tipo = val("tipo"), estado = val("estado"), anio = Number(val("anio")) || 0, temporada = val("temporada");
      const gi = val("genero") ? data.genres.findIndex((g) => g[0] === val("genero")) : -1;
      let list = data.items.filter((m) => {
        if (tipo && m.f !== tipo) return false;
        if (estado && m.st !== estado) return false;
        if (anio && m.y !== anio) return false;
        if (temporada && (m.se + "-" + m.y) !== temporada) return false;
        if (gi >= 0 && m.g.indexOf(gi) < 0) return false;
        if (letra) {
          const c = norm(m.t).charAt(0).toUpperCase();
          if (letra === "#" ? /[A-Z]/.test(c) : c !== letra) return false;
        }
        if (words.length) { const hay = m._h || (m._h = norm(m.t + " " + (m.e || "") + " " + (m.n || ""))); if (!words.every((w) => hay.includes(w))) return false; }
        return true;
      });
      const orden = val("orden") || "popularidad";
      const by = {
        popularidad: (a, b) => b.p - a.p,
        nota: (a, b) => (b.sc || 0) - (a.sc || 0) || b.p - a.p,
        recientes: (a, b) => (b.y || 0) - (a.y || 0) || (SEASON_ORDER[b.se] ?? -1) - (SEASON_ORDER[a.se] ?? -1) || b.p - a.p,
        titulo: (a, b) => a.t.localeCompare(b.t, "es"),
      }[orden];
      list = list.slice().sort(by);
      const pages = Math.max(1, Math.ceil(list.length / PER));
      if (pagina > pages) pagina = pages;
      const slice = list.slice((pagina - 1) * PER, pagina * PER);
      count.textContent = list.length === 1 ? "1 resultado" : list.length + " resultados" + (pages > 1 ? " · página " + pagina + " de " + pages : "");
      results.innerHTML = slice.length ? '<div class="a-grid">' + slice.map((m) => card(m)).join("") + "</div>"
        : '<div class="empty-box"><strong>Sin resultados</strong><p>Prueba quitando algún filtro.</p></div>';
      letters.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.letra === letra)));
      // Paginación compacta: 1 … 4 5 [6] 7 8 … 20
      const nums = [];
      for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - pagina) <= 2) nums.push(i); else if (nums[nums.length - 1] !== "…") nums.push("…");
      pagesNav.innerHTML = pages > 1 ? (pagina > 1 ? '<button type="button" data-p="' + (pagina - 1) + '" aria-label="Página anterior">←</button>' : "") +
        nums.map((n) => n === "…" ? "<span>…</span>" : '<button type="button" data-p="' + n + '"' + (n === pagina ? ' aria-current="page"' : "") + ">" + n + "</button>").join("") +
        (pagina < pages ? '<button type="button" data-p="' + (pagina + 1) + '" aria-label="Página siguiente">→</button>' : "") : "";
      writeUrl();
      if (scroll) count.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }

    readUrl();
    fields.forEach((f) => f.addEventListener(f.tagName === "SELECT" ? "change" : "input", () => { pagina = 1; apply(); }));
    letters.forEach((b) => b.addEventListener("click", () => { letra = b.dataset.letra; pagina = 1; apply(); }));
    pagesNav.addEventListener("click", (ev) => { const b = ev.target.closest("[data-p]"); if (b) { pagina = Number(b.dataset.p); apply(true); } });
    $("#a-reset").addEventListener("click", () => { fields.forEach((f) => (f.value = f.dataset.param === "orden" ? "popularidad" : "")); letra = ""; pagina = 1; apply(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); $("#a-q").focus(); }
    });
    fetch("/anime/catalogo.json").then((r) => r.json()).then((j) => { data = j; apply(); }).catch(() => { count.textContent = "No pude cargar el catálogo. Recarga la página."; });
  }

  // ---------- horario y episodios (en vivo desde AniList) ----------
  const schedEl = $("#a-sched");
  if (schedEl) {
    const S = JSON.parse(schedEl.textContent);
    const slugOf = {};
    S.items.forEach((x) => (slugOf[x.i] = x.s));
    if (S.slugs) Object.assign(slugOf, S.slugs);
    const known = {};
    S.items.forEach((x) => (known[x.i] = x));
    const days = $("#a-days"), up = $("#a-upcoming"), recent = $("#a-recent");
    const hm = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", hour12: false });
    const dayLabel = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long" });
    const keyOf = (ms) => { const d = new Date(ms); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
    const href = (x) => x.s ? S.base + encodeURIComponent(x.s) + "/" : "https://anilist.co/anime/" + x.i;
    const ext = (x) => x.s ? "" : ' target="_blank" rel="noopener"';

    function epCard(x, mode) {
      return '<article class="a-ep"><a href="' + href(x) + '"' + ext(x) + '><span class="a-ep-img">' + (x.b || x.c ? '<img src="' + esc(x.b || x.c) + '" alt="" loading="lazy" decoding="async">' : "") +
        "<b>Ep. " + x.e + '</b></span><span class="a-ep-body"><strong>' + esc(x.t) + '</strong><time datetime="' + new Date(x.a * 1000).toISOString() + '" data-at="' + x.a + '" data-mode="' + mode + '"></time></span></a></article>';
    }
    function render(items) {
      const now = Date.now() / 1000;
      const once = (arr) => { const seen = {}; return arr.filter((x) => !seen[x.i] && (seen[x.i] = 1)); };
      if (up) { const l = once(items.filter((x) => x.s && x.a > now).sort((a, b) => a.a - b.a)).slice(0, 8); if (l.length) up.innerHTML = l.map((x) => epCard(x, "count")).join(""); }
      if (recent) { const l = once(items.filter((x) => x.s && x.a <= now).sort((a, b) => b.a - a.a)).slice(0, 8); if (l.length) recent.innerHTML = l.map((x) => epCard(x, "rel")).join(""); }
      if (days) {
        const today = keyOf(Date.now()), groups = [];
        items.slice().sort((a, b) => a.a - b.a).forEach((x) => {
          const k = keyOf(x.a * 1000);
          if (k < today) return;
          let g = groups.find((g) => g.k === k);
          if (!g) { if (groups.length >= 7) return; g = { k: k, ms: x.a * 1000, items: [] }; groups.push(g); }
          g.items.push(x);
        });
        days.innerHTML = groups.map((g, i) => {
          const tag = g.k === today ? "Hoy" : g.k === keyOf(Date.now() + 86400000) ? "Mañana" : "";
          return '<section class="a-day' + (g.k === today ? " is-today" : "") + '"><h2>' + esc(dayLabel.format(g.ms)) + (tag ? " <small>" + tag + "</small>" : "") + "</h2><ol>" +
            g.items.map((x) => '<li class="' + (x.a <= now ? "aired" : "") + '"><time datetime="' + new Date(x.a * 1000).toISOString() + '">' + hm.format(x.a * 1000) + '</time><a href="' + href(x) + '"' + ext(x) + ">" +
              (x.c ? '<img src="' + esc(x.c) + '" alt="" loading="lazy" decoding="async">' : "<span></span>") +
              "<span><strong>" + esc(x.t) + "</strong><small>Episodio " + x.e + (x.a <= now ? " · ya salió" : "") + (x.s ? "" : " · AniList ↗") + "</small></span></a></li>").join("") + "</ol></section>";
        }).join("") || '<div class="empty-box"><strong>Sin estrenos</strong><p>No hay episodios programados esta semana.</p></div>';
        const note = $("#a-tznote");
        if (note) { try { note.textContent = "Horas en tu zona horaria (" + Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/^.*\//, "").replace(/_/g, " ") + ")."; } catch (e) { note.textContent = "Horas en tu zona horaria."; } }
      }
      tickTimes();
    }
    render(S.items);

    // Actualizar desde AniList (como mucho una vez cada 15 minutos por pestaña).
    const CK = "rw-anime-sched";
    const Q = "query($p:Int,$from:Int,$to:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage} airingSchedules(airingAt_greater:$from,airingAt_lesser:$to,sort:TIME){episode airingAt media{id isAdult countryOfOrigin genres title{romaji} coverImage{large} bannerImage}}}}";
    async function live() {
      try {
        const c = JSON.parse(sessionStorage.getItem(CK) || "null");
        if (c && Date.now() - c.t < 15 * 60000) return c.items;
      } catch (e) {}
      const now = Math.floor(Date.now() / 1000), out = [];
      for (let p = 1; p <= 6; p++) {
        const r = await fetch("https://graphql.anilist.co", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ query: Q, variables: { p: p, from: now - 3 * 86400, to: now + 8 * 86400 } }) });
        if (!r.ok) throw new Error(r.status);
        const j = await r.json(), pg = j.data.Page;
        pg.airingSchedules.forEach((s) => {
          const m = s.media;
          if (!m || m.isAdult || m.countryOfOrigin !== "JP" || (m.genres || []).indexOf("Hentai") >= 0) return;
          const k = known[m.id];
          out.push({ i: m.id, e: s.episode, a: s.airingAt, t: k ? k.t : m.title.romaji, c: k ? k.c : m.coverImage && m.coverImage.large, b: k ? k.b : m.bannerImage, s: slugOf[m.id] || "" });
        });
        if (!pg.pageInfo.hasNextPage) break;
      }
      try { sessionStorage.setItem(CK, JSON.stringify({ t: Date.now(), items: out })); } catch (e) {}
      return out;
    }
    live().then((items) => { if (items && items.length) render(items); }).catch(() => {});
  }

  // ---------- tráiler (YouTube se carga solo al tocar) ----------
  $$(".a-trailer [data-yt]").forEach((b) => b.addEventListener("click", () => {
    const f = document.createElement("iframe");
    f.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(b.dataset.yt) + "?autoplay=1&rel=0";
    f.title = b.getAttribute("aria-label").replace(/^Reproducir el /, "");
    f.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    b.replaceWith(f);
    f.focus();
  }));

  // ---------- comentarios (Giscus, con GitHub Discussions) ----------
  const gz = $("#a-giscus");
  if (gz) {
    const theme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    const s = document.createElement("script");
    s.src = "https://giscus.app/client.js";
    Object.entries({
      repo: gz.dataset.repo, "repo-id": gz.dataset.repoId, category: gz.dataset.category, "category-id": gz.dataset.categoryId,
      mapping: "pathname", strict: "1", "reactions-enabled": "1", "emit-metadata": "0", "input-position": "top",
      theme: theme(), lang: "es", loading: "lazy",
    }).forEach(([k, v]) => s.setAttribute("data-" + k, v));
    s.crossOrigin = "anonymous"; s.async = true;
    gz.innerHTML = ""; gz.appendChild(s);
    const btn = $(".theme-toggle");
    if (btn) btn.addEventListener("click", () => {
      const f = document.querySelector("iframe.giscus-frame");
      if (f) f.contentWindow.postMessage({ giscus: { setConfig: { theme: theme() } } }, "https://giscus.app");
    });
  }
})();

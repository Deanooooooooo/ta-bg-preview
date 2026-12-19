// Probe A: hero reel (crossfade + names), sticky destination frames, chapter strip, header, menu, form.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EN = document.documentElement.lang === "en";
  const T = EN ? { open: "Close", menu: "Menu", pause: "Pause the slideshow", play: "Play the slideshow" } : { open: "Затвори", menu: "Меню", pause: "Спрете смяната на кадрите", play: "Пуснете смяната на кадрите" };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // header solid after hero
  const top = $(".top"), hero = $(".hero");
  let inDest = false, lastY = scrollY;
  const onHead = () => {
    const y = scrollY, down = y > lastY + 2, up = y < lastY - 2;
    if (down && y > 120) top.classList.add("is-hidden");
    else if (up || y < 120) top.classList.remove("is-hidden");
    if (Math.abs(y - lastY) > 2) lastY = y;
    top.classList.toggle("is-solid", y > hero.offsetHeight - 90 && !inDest);
  };

  // menu
  const btn = $(".menu-btn"), menu = $("#menu");
  const setMenu = (open) => { menu.hidden = !open; btn.setAttribute("aria-expanded", open); btn.textContent = open ? T.open : T.menu; document.documentElement.classList.toggle("menu-open", open); document.body.style.overflow = open ? "hidden" : ""; };
  btn.addEventListener("click", () => setMenu(menu.hidden));
  $$("#menu a").forEach(a => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); btn.focus(); } });

  // hero reel: the new photograph dissolves in over the old one (old stays opaque underneath, so the light never dips)
  const slides = $$(".slide"), tabs = $$(".reel-names button"), reel = $(".reel"), pause = $(".reel-pause");
  const DUR = 7000, FADE = 2200;
  // glass that takes on the destination: curated tint per photograph, read by the hero card, nav capsule and reel capsule
  const TINT = { maldives: "8 54 60", borabora: "10 48 58", amalfi: "52 38 32", como: "20 40 40", kyoto: "56 26 20", alps: "26 36 52", dubai: "60 40 20", seychelles: "10 48 52" };
  const root = document.documentElement;
  let i = 0, timer = 0, paused = reduce, hold = false, left = DUR, started = 0, leaveT = 0;
  reel.style.setProperty("--dur", DUR + "ms");
  const tint = () => root.style.setProperty("--glass", TINT[slides[i].dataset.key] || "12 30 38");
  const show = (n, user) => {
    const prev = i;
    i = (n + slides.length) % slides.length;
    if (i !== prev) {
      slides.forEach((s, k) => { s.classList.toggle("is-on", k === i); s.classList.toggle("is-leaving", k === prev && !reduce); });
      slides[0].parentElement.classList.add("is-moved");
      clearTimeout(leaveT);
      leaveT = setTimeout(() => slides[prev].classList.remove("is-leaving"), FADE + 200);
    }
    tint();
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", k === i);
      t.tabIndex = k === i ? 0 : -1;
      const bar = t.querySelector("i"); bar.replaceWith(bar.cloneNode()); // restart fill
    });
    // keep the active name centred in its own row (never scrolls the page)
    const row = tabs[i].parentElement;
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: tabs[i].offsetLeft - row.offsetLeft - (row.clientWidth - tabs[i].offsetWidth) / 2, behavior: reduce || !user && document.hidden ? "auto" : "smooth" });
    left = DUR; started = 0; clearTimeout(timer); timer = 0;
    loop();
  };
  // one clock for the timer and the gold hairline: pausing keeps the time left, so the line and the change stay in step
  const loop = () => {
    const run = !paused && !hold;
    hero.classList.toggle("is-paused", !run);
    if (run && !timer) { started = performance.now(); timer = setTimeout(() => { timer = 0; show(i + 1); }, left); }
    else if (!run && timer) { clearTimeout(timer); timer = 0; left = Math.max(0, left - (performance.now() - started)); }
  };
  tabs.forEach((t, k) => {
    t.addEventListener("click", () => show(k, true));
    t.addEventListener("keydown", e => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { e.preventDefault(); show(i + d, true); tabs[i].focus(); }
    });
  });
  const setPaused = (p) => { paused = p; pause.setAttribute("aria-pressed", p); pause.querySelector(".sr").textContent = p ? T.play : T.pause; loop(); };
  pause.addEventListener("click", () => setPaused(!paused));
  // reasons to hold: keyboard focus in the reel, hidden tab, hero off screen
  const holds = { focus: false, tab: false, off: false };
  const setHold = (k, v) => { holds[k] = v; hold = holds.focus || holds.tab || holds.off; loop(); };
  reel.addEventListener("focusin", () => setHold("focus", true));
  reel.addEventListener("focusout", () => setHold("focus", false));
  document.addEventListener("visibilitychange", () => setHold("tab", document.hidden));
  tint();
  setPaused(reduce);
  new IntersectionObserver(([e]) => setHold("off", !e.isIntersecting)).observe(hero);

  // Destination frames crossfade over the preceding scene as they slide into view.
  const frames = $$(".frame"), strip = $(".strip"), stripLinks = $$(".strip a"), dest = $(".dest");
  let ticking = false;
  const measure = () => {
    ticking = false;
    const vh = innerHeight;
    // each frame (li) scrolls normally; its stage sticks inside it. p = how far the stage has slid in.
    const ps = frames.map(f => Math.min(1, Math.max(0, 1 - f.getBoundingClientRect().top / vh)));
    let active = 0, moving = false;
    frames.forEach((f, k) => {
      if (!reduce) {
        const reveal = Math.min(1, ps[k] / .32);
        f.style.setProperty("--reveal", k ? (reveal * reveal * (3 - 2 * reveal)).toFixed(3) : "1");
        f.style.setProperty("--zoom", (1.12 - .12 * ps[k]).toFixed(4));
        f.style.setProperty("--shift", (-6 * (ps[k + 1] || 0)).toFixed(3) + "%");
        f.style.setProperty("--cover", (ps[k + 1] || 0).toFixed(3));
        f.style.setProperty("--shade", ((ps[k + 1] || 0) * .35).toFixed(3));
        f.style.setProperty("--edge", Math.max(1, Math.round((1 - ps[k]) * Math.min(160, vh * .2))) + "px");
        f.classList.toggle("fx-ready", ps[k] >= .98);
      }
      if (ps[k] > .5) active = k;
      if (k > 0 && ps[k] > .02 && ps[k] < .98) moving = true;
    });
    stripLinks.forEach((a, k) => a.classList.toggle("is-on", k === active));
    const r = $(".frames").getBoundingClientRect();
    inDest = r.top < vh * .5 && r.bottom > vh * .5;
    // the rail sits in the caption band; hide it while the next frame slides over so it never overprints a caption
    strip.classList.toggle("is-on", inDest && !moving);
    onHead();
  };
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(measure); } };
  addEventListener("scroll", req, { passive: true });
  addEventListener("resize", req);
  measure();

  // the destination follows you: enquiry links prefill the destination and carry its photograph into the enquiry
  const sel = $("#f-dest"), ask = $(".ask"), askPic = $(".ask-pic");
  const photo = {};
  const srcOf = el => { const img = el && el.querySelector("img"); return img ? (img.currentSrc || img.src) : ""; };
  const placeOf = a => a.closest(".frame, .insp-tile");
  $$("[data-dest]").forEach(a => { if (!photo[a.dataset.dest]) photo[a.dataset.dest] = placeOf(a); });
  let from = null;
  let want = "", shown = "", askSeen = false;
  const swap = () => {
    if (want === shown) return;
    shown = want;
    const old = $$(".ask-dest", askPic);
    if (!want) { old.forEach(l => { l.classList.remove("is-on"); setTimeout(() => l.remove(), reduce ? 0 : 2000); }); return; }
    const layer = document.createElement("div");
    layer.className = "ask-dest"; layer.setAttribute("aria-hidden", "true");
    const img = new Image(); img.alt = ""; img.decoding = "async";
    const pos = getComputedStyle(from || document.body).getPropertyValue("--pos").trim();
    if (pos) img.style.objectPosition = pos;
    layer.append(img); askPic.append(layer);
    const go = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      layer.classList.add("is-on");
      setTimeout(() => old.forEach(l => l.remove()), reduce ? 0 : 2000);
    }));
    img.onload = go; img.onerror = () => layer.remove();
    img.src = want;
  };
  const pick = (place) => { from = place || null; want = srcOf(from); if (askSeen || reduce) swap(); };
  // start the dissolve only once the enquiry is on screen, so the visitor sees it arrive
  new IntersectionObserver(([e]) => { askSeen = e.isIntersecting; if (askSeen) swap(); }, { threshold: .25 }).observe(ask);
  $$("[data-dest]").forEach(a => a.addEventListener("click", () => { sel.value = a.dataset.dest; pick(placeOf(a)); }));
  sel.addEventListener("input", () => { if (photo[sel.value] || !sel.value) pick(photo[sel.value]); });

  // gold catching the light: one broad reflection crosses the hotel marks once, when the row comes into view
  const marks = $(".partners-list");
  if (marks && !reduce && "IntersectionObserver" in window && CSS.supports("(mask-image: url(x)) or (-webkit-mask-image: url(x))")) {
    const lis = $$("li", marks);
    const arm = () => {
      const r = marks.getBoundingClientRect();
      lis.forEach(li => {
        const img = li.querySelector("img"), b = li.getBoundingClientRect();
        const m = img.getBoundingClientRect();
        li.style.setProperty("--logo", `url("${img.currentSrc || img.src}")`);
        li.style.setProperty("--lw", m.width.toFixed(1) + "px"); li.style.setProperty("--lh", m.height.toFixed(1) + "px");
        li.style.setProperty("--d", (1.1 + (b.left - r.left) / Math.max(1, r.width) * 1.2).toFixed(2) + "s");
      });
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect(); arm();
      marks.classList.add("is-lit");
    }, { threshold: .9 });
    io.observe(marks);
  }
  // phones and tablets: the same marks in two slow rows drifting in opposite directions (the list stays for screen readers; reduced motion keeps the still grid)
  if (marks && !reduce) {
    const lis = $$("li", marks), half = Math.ceil(lis.length / 2);
    const drift = document.createElement("div");
    drift.className = "partners-drift"; drift.setAttribute("aria-hidden", "true");
    const tracks = [lis.slice(0, half), lis.slice(half)].map((row, k) => {
      const r = document.createElement("div"), track = document.createElement("div");
      r.className = "pd-row" + (k ? " pd-row--rev" : ""); track.className = "pd-track";
      for (let n = 0; n < 2; n++) row.forEach(li => { const c = li.cloneNode(true); const img = c.querySelector("img"); img.alt = ""; img.loading = "eager"; track.append(c); });
      r.append(track); drift.append(r); return track;
    });
    marks.after(drift);
    root.classList.add("has-drift");
    // about 18 px a second, whatever the row's length
    const pace = () => tracks.forEach(t => { const w = t.scrollWidth / 2; if (w) t.style.animationDuration = (w / 18).toFixed(1) + "s"; });
    addEventListener("load", pace); addEventListener("resize", pace); pace();
  }
  // preview form: nothing is sent and nothing goes into the URL
  const form = $("#form"), sendBtn = form.querySelector("button[type=submit]");
  sendBtn.disabled = false;
  form.addEventListener("submit", e => { e.preventDefault(); $(".form-msg").hidden = false; });

  // quiet reveals
  if (!reduce && "IntersectionObserver" in window) {
    const els = $$(".dest-head > *, .insp-head > *, .insp-tile, .how-copy > *, .services > li, .partners-head > *, .partners-list > li, .agency-head > *, .ledger > div, .person, .ask-panel > *");
    els.forEach(el => el.classList.add("rv"));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach(el => io.observe(el));
  }
})();

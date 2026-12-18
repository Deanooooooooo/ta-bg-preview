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

  // hero reel
  const slides = $$(".slide"), tabs = $$(".reel-names button"), reel = $(".reel"), pause = $(".reel-pause");
  const DUR = 7000;
  let i = 0, timer = 0, paused = reduce, hold = false;
  reel.style.setProperty("--dur", DUR + "ms");
  const show = (n, user) => {
    i = (n + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle("is-on", k === i));
    tabs.forEach((t, k) => {
      t.setAttribute("aria-selected", k === i);
      t.tabIndex = k === i ? 0 : -1;
      const bar = t.querySelector("i"); bar.replaceWith(bar.cloneNode()); // restart fill
    });
    // keep the active name centred in its own row (never scrolls the page)
    const row = tabs[i].parentElement;
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: tabs[i].offsetLeft - row.offsetLeft - (row.clientWidth - tabs[i].offsetWidth) / 2, behavior: reduce || !user && document.hidden ? "auto" : "smooth" });
    loop();
  };
  const loop = () => { clearTimeout(timer); if (!paused && !hold) timer = setTimeout(() => show(i + 1), DUR); };
  tabs.forEach((t, k) => {
    t.addEventListener("click", () => show(k, true));
    t.addEventListener("keydown", e => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { e.preventDefault(); show(i + d, true); tabs[i].focus(); }
    });
  });
  const setPaused = (p) => { paused = p; hero.classList.toggle("is-paused", p); pause.setAttribute("aria-pressed", p); pause.querySelector(".sr").textContent = p ? T.play : T.pause; loop(); };
  pause.addEventListener("click", () => setPaused(!paused));
  reel.addEventListener("focusin", () => { hold = true; hero.classList.add("is-paused"); loop(); });
  reel.addEventListener("focusout", () => { hold = false; hero.classList.toggle("is-paused", paused); loop(); });
  document.addEventListener("visibilitychange", () => { hold = document.hidden; loop(); });
  setPaused(reduce);
  // stop the reel when the hero is off screen
  new IntersectionObserver(([e]) => { hold = !e.isIntersecting; loop(); }).observe(hero);

  // destination frames: --p = how far the frame has slid in, --cover = how far the next one covers it
  const frames = $$(".frame"), strip = $(".strip"), stripLinks = $$(".strip a"), dest = $(".dest");
  let ticking = false;
  const measure = () => {
    ticking = false;
    const vh = innerHeight;
    // each frame (li) scrolls normally; its stage sticks inside it. p = how far the stage has slid in.
    const ps = frames.map(f => Math.min(1, Math.max(0, 1 - f.getBoundingClientRect().top / vh)));
    let active = 0, moving = false;
    frames.forEach((f, k) => {
      if (!reduce) { f.style.setProperty("--p", ps[k].toFixed(3)); f.style.setProperty("--cover", (ps[k + 1] || 0).toFixed(3)); }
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

  // enquiry links prefill the destination
  const sel = $("#f-dest");
  $$("[data-dest]").forEach(a => a.addEventListener("click", () => { sel.value = a.dataset.dest; }));
  // preview form: nothing is sent and nothing goes into the URL
  const form = $("#form"), sendBtn = form.querySelector("button[type=submit]");
  sendBtn.disabled = false;
  form.addEventListener("submit", e => { e.preventDefault(); $(".form-msg").hidden = false; });

  // quiet reveals
  if (!reduce && "IntersectionObserver" in window) {
    const els = $$(".dest-head > *, .insp-head > *, .insp-feat-card, .insp-tile, .how-copy > *, .services > li, .partners-head > *, .partners-list > li, .agency-head > *, .ledger > div, .person, .ask-panel > *");
    els.forEach(el => el.classList.add("rv"));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach(el => io.observe(el));
  }
})();

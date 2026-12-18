// Probe B: destination index with a photo that follows the pointer (desktop) or the row in the middle of the screen (touch).
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 901px)");
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // compact bar after the masthead
  const bar = $(".bar"), mast = $(".mast");
  const onScroll = () => bar.classList.toggle("is-on", scrollY > mast.offsetHeight);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // menu
  const btn = $(".menu-btn"), menu = $("#menu");
  const setMenu = (open) => { menu.hidden = !open; btn.setAttribute("aria-expanded", open); btn.textContent = open ? "Затвори" : "Меню"; document.documentElement.classList.toggle("menu-open", open); document.body.style.overflow = open ? "hidden" : ""; };
  btn.addEventListener("click", () => setMenu(menu.hidden));
  $$("#menu a").forEach(a => a.addEventListener("click", () => setMenu(false)));
  addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); btn.focus(); } });

  // index: hover, focus or scroll picks a destination; the sticky photo panel follows
  const rows = $$(".row"), frames = $$(".peek-f"), capN = $(".peek-n"), capW = $(".peek-w");
  let act = "", hovering = false;
  const activate = (k) => {
    if (k === act) return;
    act = k;
    rows.forEach(r => r.classList.toggle("is-act", r.dataset.k === k));
    frames.forEach(f => f.classList.toggle("is-on", f.dataset.k === k));
    const r = rows.find(x => x.dataset.k === k);
    capN.textContent = r.querySelector(".row-n").textContent;
    capW.textContent = r.querySelector(".row-w").textContent;
  };
  rows.forEach(r => {
    const b = r.querySelector(".row-b");
    r.addEventListener("pointerenter", e => { if (e.pointerType === "mouse" && fine.matches) { hovering = true; activate(r.dataset.k); } });
    r.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") hovering = false; });
    b.addEventListener("focus", () => activate(r.dataset.k));
    b.addEventListener("click", () => {
      const open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", open);
      $("#" + b.getAttribute("aria-controls")).hidden = !open;
      activate(r.dataset.k);
    });
  });
  // scroll: the row crossing the reading line drives the photo (on touch always, on desktop when not hovering)
  let tick = false;
  const nearest = () => {
    tick = false;
    if (hovering) return;
    const line = innerHeight * (fine.matches ? .5 : .66); let best = rows[0], bd = 1e9;
    rows.forEach(r => { const rc = r.getBoundingClientRect(); const d = Math.abs(rc.top + Math.min(rc.height, 90) / 2 - line); if (d < bd) { bd = d; best = r; } });
    activate(best.dataset.k);
  };
  addEventListener("scroll", () => { if (!tick) { tick = true; requestAnimationFrame(nearest); } }, { passive: true });
  activate("santorini"); nearest();

  // cover lines jump into the index and open the row
  $$("[data-go]").forEach(a => a.addEventListener("click", () => {
    const r = rows.find(x => x.dataset.k === a.dataset.go); const b = r.querySelector(".row-b");
    if (b.getAttribute("aria-expanded") !== "true") b.click();
    hovering = false; activate(r.dataset.k);
  }));

  // enquiry
  const sel = $("#f-dest");
  $$("[data-dest]").forEach(a => a.addEventListener("click", () => { sel.value = a.dataset.dest; }));
  $("#form").addEventListener("submit", e => { e.preventDefault(); $(".form-msg").hidden = false; });

  // reveals
  if (!reduce && "IntersectionObserver" in window) {
    const els = $$(".index-head > *, .essay-head > *, .g, .how-head > *, .how-cols, .co-head > *, .co > div, .mate, .ask-head > *");
    els.forEach(el => el.classList.add("rv"));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach(el => io.observe(el));
  }
})();

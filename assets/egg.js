(function () {
  const TAP_WINDOW_MS = 2000;
  const TAPS_NEEDED = 3;
  const HOME_DELAY_MS = 400;
  const arrivalUrl = new URL("arrival.html", document.baseURI).href;

  function alreadyOnArrival() {
    const path = (location.pathname || "").replace(/\/+$/, "") || "/";
    return /\/arrival\.html$/i.test(path);
  }

  function isHome() {
    const path = (location.pathname || "").replace(/\/+$/, "") || "/";
    return path === "/" || /\/index\.html$/i.test(path);
  }

  function toast(message, done) {
    const el = document.createElement("div");
    el.setAttribute("role", "status");
    el.textContent = message;
    Object.assign(el.style, {
      position: "fixed",
      left: "50%",
      bottom: "1.5rem",
      transform: "translateX(-50%)",
      zIndex: "9999",
      background: "#1E3A2F",
      color: "#F6F1E8",
      padding: "0.7rem 1.15rem",
      borderRadius: "999px",
      font: "600 0.95rem/1.3 Jost, system-ui, sans-serif",
      boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
      pointerEvents: "none",
      letterSpacing: "0.02em"
    });
    document.body.appendChild(el);
    setTimeout(function () {
      el.remove();
      if (done) done();
    }, 800);
  }

  function goArrival() {
    toast("You found it!", function () {
      if (!alreadyOnArrival()) location.assign(arrivalUrl);
    });
  }

  function goHome(el) {
    if (isHome()) {
      const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      return;
    }
    location.assign(el.href || new URL("index.html", document.baseURI).href);
  }

  function attachEgg(el, interceptNav) {
    if (!el) return;
    let taps = [];
    let navTimer = null;
    let eggFired = false;

    el.style.touchAction = "manipulation";
    if (!interceptNav) el.style.userSelect = "none";

    function scheduleHome() {
      if (!interceptNav || eggFired) return;
      if (navTimer) clearTimeout(navTimer);
      navTimer = setTimeout(function () {
        navTimer = null;
        taps = [];
        if (!eggFired) goHome(el);
      }, HOME_DELAY_MS);
    }

    el.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!interceptNav) e.preventDefault();
    });

    if (interceptNav) {
      el.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        // Previously every click was cancelled and only pointerup navigated home.
        // A click without pointerup (pointercancel, some in-app browsers) did nothing.
        e.preventDefault();
        if (eggFired) return;
        if (e.detail === 0) {
          if (navTimer) clearTimeout(navTimer);
          navTimer = null;
          taps = [];
          goHome(el);
          return;
        }
        if (!navTimer) scheduleHome();
      });
    }

    el.addEventListener("pointerup", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const now = performance.now();
      taps = taps.filter(function (t) { return now - t < TAP_WINDOW_MS; });
      taps.push(now);
      if (navTimer) {
        clearTimeout(navTimer);
        navTimer = null;
      }
      if (taps.length >= TAPS_NEEDED) {
        taps = [];
        eggFired = true;
        goArrival();
        return;
      }
      if (interceptNav) scheduleHome();
    });
  }

  function init() {
    const brand = document.querySelector("header a.brand");
    const footer = document.querySelector(".footer-brand");
    if (brand && !brand.getAttribute("aria-label")) brand.setAttribute("aria-label", "SFR Stays home");
    attachEgg(brand, true);
    attachEgg(footer, false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

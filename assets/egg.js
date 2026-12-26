(function () {
  const TAP_WINDOW_MS = 2000;
  const TAPS_NEEDED = 3;
  const HOME_DELAY_MS = 400;
  const arrivalUrl = new URL("arrival.html", document.baseURI).href;

  function alreadyOnArrival() {
    const path = (location.pathname || "").replace(/\/+$/, "") || "/";
    return /\/arrival\.html$/i.test(path);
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
    toast("🦌 You found it!", function () {
      if (!alreadyOnArrival()) location.assign(arrivalUrl);
    });
  }

  function attachEgg(el, interceptNav) {
    if (!el) return;
    let taps = [];
    let navTimer = null;

    el.style.touchAction = "manipulation";
    if (!interceptNav) el.style.userSelect = "none";

    el.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!interceptNav) e.preventDefault();
    });

    if (interceptNav) {
      el.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (e.detail === 0) {
          if (navTimer) clearTimeout(navTimer);
          taps = [];
          location.assign(el.href);
        }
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
        goArrival();
        return;
      }
      if (interceptNav) {
        navTimer = setTimeout(function () {
          taps = [];
          location.assign(el.href);
        }, HOME_DELAY_MS);
      }
    });
  }

  // The homepage press-and-hold doorway to the retired Junior CEO page has been removed.

  function init() {
    const brand = document.querySelector("header a.brand");
    const footer = document.querySelector(".footer-brand");
    const star = document.querySelector("[data-cabin-star]");
    // The Junior CEO page this hold used to open has been retired, so the homepage
    // now uses the same triple-tap arrival-page egg as the other pages.
    attachEgg(brand, true);
    attachEgg(footer, false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

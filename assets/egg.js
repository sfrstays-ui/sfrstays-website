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

  // Chief Cabin Boss doorway on the opening page (homepage only):
  // press and hold for 2 seconds on the subtle gold star in the bottom-right of the hero,
  // or on the top-left SFR Stays logo / the footer "SFR Stays" mark as a backup.
  // Letting go early, moving more than 10px, scrolling or a cancelled touch stops the hold.
  // A normal single tap on the logo still goes to the homepage as usual.
  // On other pages the logo and footer keep the existing arrival-page egg.
  const HOLD_MS = 2000;
  const MOVE_LIMIT_PX = 10;
  const juniorUrl = "junior-ceo.html";

  function onHomePage() {
    const path = (location.pathname || "").replace(/\/+$/, "") || "/";
    return path === "/" || /\/index\.html$/i.test(path);
  }

  function noSelect(el) {
    el.style.webkitUserSelect = "none";
    el.style.userSelect = "none";
    el.style.webkitTouchCallout = "none";
    el.style.webkitTapHighlightColor = "transparent";
  }

  function attachHold(el, isLink) {
    if (!el) return;
    let timer = null;
    let startX = 0;
    let startY = 0;
    let active = false;
    let fired = false;
    let heldClick = false;
    noSelect(el);

    function stop() {
      if (timer) { clearTimeout(timer); timer = null; }
      active = false;
      el.classList.remove("is-holding");
    }

    el.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      stop();
      fired = false;
      heldClick = false;
      active = true;
      startX = e.clientX;
      startY = e.clientY;
      el.classList.add("is-holding");
      timer = setTimeout(function () {
        timer = null;
        if (!active) return;
        active = false;
        fired = true;
        heldClick = true;
        el.classList.remove("is-holding");
        location.assign(new URL(juniorUrl, document.baseURI).href);
      }, HOLD_MS);
    });

    el.addEventListener("pointermove", function (e) {
      if (!active) return;
      if (Math.abs(e.clientX - startX) > MOVE_LIMIT_PX || Math.abs(e.clientY - startY) > MOVE_LIMIT_PX) stop();
    });
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
    el.addEventListener("pointerleave", function () { if (active) stop(); });
    window.addEventListener("scroll", function () { if (active) stop(); }, { passive: true });
    el.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    el.addEventListener("selectstart", function (e) { e.preventDefault(); });
    el.addEventListener("dragstart", function (e) { e.preventDefault(); });

    if (isLink) {
      // Swallow only the click that ends a completed hold, so it never follows the logo link.
      el.addEventListener("click", function (e) {
        if (heldClick || fired) {
          heldClick = false;
          fired = false;
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
    }
  }

  function init() {
    const brand = document.querySelector("header a.brand");
    const footer = document.querySelector(".footer-brand");
    const star = document.querySelector("[data-cabin-star]");
    if (onHomePage()) {
      attachHold(star, false);
      attachHold(brand, true);
      attachHold(footer, false);
    } else {
      attachEgg(brand, true);
      attachEgg(footer, false);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

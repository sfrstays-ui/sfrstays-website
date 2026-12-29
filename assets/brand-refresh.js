/* SFR Stays · booking upgrades preview (book.html & availability.html).
   Adds: live quote breakdown under the calendar, priced night by night at the 2027 seasonal direct rates, "Next available" jump,
   hides "Something else" details until ticked, moves rates below Send enquiry, and a branded
   confirmation screen with an optional WhatsApp button (no automatic WhatsApp redirect).
   Swipe left/right on the calendar grid changes month, same as the arrows. */
(function () {
  "use strict";
  var DEAL_NIGHTLY = 255, DOG_FEE = 25, BALANCE_DAYS = 42;

  function iso(d) { return d.toISOString().slice(0, 10); }
  function parse(s) { var p = s.split("-").map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function addDays(s, n) { var d = parse(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function nightsBetween(a, b) { var out = [], d = a; while (d < b && out.length < 400) { out.push(d); d = addDays(d, 1); } return out; }
  function dow(s) { return parse(s).getUTCDay(); } // 0 Sun .. 6 Sat
  function today() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  }
  function longDate(s) { return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(parse(s)); }
  function money(n) {
    var whole = Math.abs(n - Math.round(n)) < 0.005;
    return "£" + n.toLocaleString("en-GB", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  }

  /* Mirrors the site's nightly rates (main bundle). */
  var booked = null;
  function festive(s) { var t = s.slice(5); return t >= "12-24" || t <= "01-02"; }
  function braemar(s) {
    var y = Number(s.slice(0, 4)), first = new Date(Date.UTC(y, 8, 1)).getUTCDay(), sat = 1 + (6 - first + 7) % 7;
    var f = function (r) { return y + "-09-" + String(r).padStart(2, "0"); };
    return s === f(sat - 1) || s === f(sat);
  }
  function offshore(s) { return s.slice(0, 4) === "2027" && s >= "2027-09-06" && s <= "2027-09-08"; }
  function lastMinute(s) {
    if (!booked || booked.has(s)) return false;
    var t = today(); return s >= t && s <= addDays(t, 7);
  }
  /* 2027 seasonal direct rates (Steve, 27 Dec 2026). Each night is priced by its own calendar month and day of week:
     Jan-Mar (Winter Midweek) £255 Sun-Thu / £297 Fri-Sat; Apr-Jun £295 / £325; Jul-Aug £320 / £345; Sep-Dec £270 / £297.
     Stays that cross a month or season boundary are priced night by night. Minimum 2 nights, or 3 nights over Christmas & New Year. */
  /* Festive direct rate (Steve, 27 Dec 2026): £355 every night, Sunday to Saturday, for nights 23 Dec 2027 to 5 Jan 2028. */
  function isFestiveRate(s) { return s >= "2027-12-23" && s <= "2028-01-05"; }
  function seasonOf(s) {
    if (isFestiveRate(s)) return { key: "festive", label: "Christmas & New Year", winter: false };
    var m = Number(s.slice(5, 7));
    if (m >= 1 && m <= 3) return { key: "janmar", label: "Jan–Mar", winter: true };
    if (m >= 4 && m <= 6) return { key: "aprjun", label: "Apr–Jun", winter: false };
    if (m >= 7 && m <= 8) return { key: "julaug", label: "Jul–Aug", winter: false };
    return { key: "sepdec", label: "Sep–Dec", winter: false };
  }
  function isWeekend(s) { var d = dow(s); return d === 5 || d === 6; }
  function rate(s) {
    if (isFestiveRate(s)) return 355;
    var k = seasonOf(s).key, wk = isWeekend(s);
    if (k === "janmar") return wk ? 297 : 255;
    if (k === "aprjun") return wk ? 325 : 295;
    if (k === "julaug") return wk ? 345 : 320;
    return wk ? 297 : 270;
  }
  function isWinterMidweek(s) { return seasonOf(s).key === "janmar" && !isWeekend(s); }
  function winterNights(nights) { return nights.filter(isWinterMidweek).length; }
  function nightRate(s) { return rate(s); }
  function lodgingTotal(nights) { return nights.reduce(function (a, n) { return a + rate(n); }, 0); }
  /* Group nights by season and Sun-Thu / Fri-Sat so the quote shows each rate that applies. */
  function rateGroups(nights) {
    var groups = [], index = {};
    nights.forEach(function (n) {
      var se = seasonOf(n), wk = isWeekend(n), key = se.key === "festive" ? "festive" : se.key + (wk ? "w" : "m");
      if (!(key in index)) {
        index[key] = groups.length;
        groups.push({ season: se, weekend: wk, count: 0, rate: rate(n) });
      }
      groups[index[key]].count += 1;
    });
    return groups;
  }

  /* Minimum stay: 2 nights, except stays that include a night from 23 Dec 2027 to 5 Jan 2028,
     which need 3 nights (Steve, 27 Dec 2026, matching Booking.com). Mirrors the site (main bundle). */
  var FESTIVE_MIN_FROM = "2027-12-23", FESTIVE_MIN_TO = "2028-01-05";
  function minStay(nights) {
    if (nights && nights.some(function (n) { return n >= FESTIVE_MIN_FROM && n <= FESTIVE_MIN_TO; })) return 3;
    return 2;
  }
  function minStayMsg(m) { return m >= 3 ? "Christmas and New Year stays need at least 3 nights." : "Two nights is the minimum."; }

  /* Booked dates are the union of the Tigh na Beinn app live feeds (booked-dates.json and /api/public/availability, 5 second limit) and the saved availability.json,
     so a night blocked in either source is blocked here. If either source fails, the other still counts. */
  var LIVE_BOOKED_URL = "https://tigh-na-beinn.apps.grok.bot/api/public/booked-dates.json";
  // Live availability from the Tigh na Beinn app: booked ranges {start, end} where end is the departure day (not a booked night).
  var LIVE_AVAIL_URL = "https://tigh-na-beinn.apps.grok.bot/api/public/availability";
  function expandBooked(j) {
    var out = [];
    if (!j || !Array.isArray(j.booked)) return out;
    j.booked.forEach(function (d) {
      if (typeof d === "string") out.push(d);
      else if (d && typeof d.start === "string" && typeof d.end === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.start) && /^\d{4}-\d{2}-\d{2}$/.test(d.end)) {
        nightsBetween(d.start, d.end).forEach(function (n) { out.push(n); });
      }
    });
    return out;
  }
  function readBooked(url, timeoutMs) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl && timeoutMs ? setTimeout(function () { ctrl.abort(); }, timeoutMs) : null;
    var opts = { cache: "no-store" };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(url, opts)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return j && Array.isArray(j.booked) ? j : null; })
      .catch(function () { return null; })
      .then(function (j) { if (timer) clearTimeout(timer); return j; });
  }
  function loadBooked() {
    return Promise.all([
      readBooked(LIVE_BOOKED_URL + "?v=" + Date.now(), 5000),
      readBooked(LIVE_AVAIL_URL + "?v=" + Date.now(), 5000),
      readBooked(new URL("availability.json?v=" + Date.now(), document.baseURI).toString(), 0)
    ])
      .then(function (results) {
        var merged = new Set();
        results.forEach(function (j) { expandBooked(j).forEach(function (d) { merged.add(d); }); });
        booked = merged;
      })
      .catch(function () { booked = new Set(); });
  }

  /* ---------- Offer callout ---------- */
  function offerCallout() {
    var el = document.createElement("div");
    el.className = "offer-callout";
    el.setAttribute("aria-label", "Winter offer");
    el.innerHTML = '<p class="offer-kicker">Winter offer · book direct</p>' +
      '<p class="offer-title">Winter Midweek Escape: £255 a night, Sunday to Thursday, January to March, two nights or more</p>' +
      '<p class="offer-sub">Cleaning, linen and the private hot tub included · Book direct online or by bank transfer</p>';
    return el;
  }

  /* ---------- Promo codes (27 Dec 2026) ----------
     "Have a promo code?" inside the live quote on book.html and availability.html. Codes are checked live
     against the Tigh na Beinn app. An applied code is checked again whenever the dates or dog count change,
     and removed with the app's message if it no longer fits. On Send enquiry a 1-time code is redeemed;
     if the app says it can't be redeemed the enquiry is not sent, but if the app can't be reached the
     enquiry still goes through. */
  var PROMO_API = "https://tigh-na-beinn.apps.grok.bot/api/public/promo";
  var PROMO_STORE = "sfrPromoCode";
  var promo = { code: "", pending: "", applied: null, open: false, busy: false, message: "", draft: "", focus: false, seq: 0, timer: null, autoTried: "", fromLink: false };
  var quoteState = null;
  var quoteRefreshFn = null;
  var quoteIsBook = false;
  var promoBypass = false;
  var promoRedeemedFor = "";

  function promoPost(path, payload) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 9000) : null;
    var opts = { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" }, body: JSON.stringify(payload), cache: "no-store" };
    if (ctrl) opts.signal = ctrl.signal;
    return fetch(PROMO_API + path, opts).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        if (timer) clearTimeout(timer);
        if (!j || typeof j !== "object") throw new Error("bad response");
        return j;
      });
    }, function (e) { if (timer) clearTimeout(timer); throw e; });
  }
  function promoCleanCode(raw) {
    return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40);
  }
  function promoStore(code) { try { if (code) sessionStorage.setItem(PROMO_STORE, code); else sessionStorage.removeItem(PROMO_STORE); } catch (e) {} }
  function promoStored() { try { return sessionStorage.getItem(PROMO_STORE) || ""; } catch (e) { return ""; } }
  function promoSafeLabel(label) {
    var t = String(label || "").trim();
    if (!t || /%|\bsave\b|\bsaved\b|\bwas\b|discount/i.test(t)) return "Promo code applied";
    return t;
  }
  function promoKey(st) { return st ? [st.cin, st.cout, st.dogs, st.base].join("|") : ""; }
  function promoMatches(st) {
    var a = promo.applied;
    return !!(a && st && st.bookable && a.cin === st.cin && a.cout === st.cout && a.dogs === st.dogs && Math.abs(a.base - st.base) < 0.005);
  }
  function setOfferField(code) {
    var f = document.getElementById("offer_code");
    if (f) f.value = code || "";
  }
  function promoRefresh() { if (quoteRefreshFn) quoteRefreshFn(); }

  function promoValidate(code, st, opts) {
    opts = opts || {};
    code = String(code || "").trim();
    if (!code) { promo.message = "Please enter a promo code."; promo.open = true; promoRefresh(); return Promise.resolve(false); }
    if (!st || !st.bookable) { promo.message = "Please choose your dates first, then apply your promo code."; promo.open = true; promoRefresh(); return Promise.resolve(false); }
    var seq = ++promo.seq;
    promo.busy = true; promo.message = "";
    if (!opts.silent) promoRefresh();
    return promoPost("/validate", { code: code, checkIn: st.cin, checkOut: st.cout, nights: st.nights, dogs: st.dogs, baseAccommodationTotal: st.base })
      .then(function (j) {
        if (seq !== promo.seq) return false;
        promo.busy = false;
        if (j.valid === true && isFinite(Number(j.adjustedAccommodationTotal))) {
          var adj = Number(j.adjustedAccommodationTotal);
          var fin = isFinite(Number(j.finalTotal)) && j.finalTotal !== null ? Number(j.finalTotal) : adj + st.dogs * DOG_FEE;
          promo.applied = { code: code, label: promoSafeLabel(j.label), adjusted: adj, final: fin, cin: st.cin, cout: st.cout, dogs: st.dogs, base: st.base };
          promo.code = code; promo.pending = ""; promo.message = ""; promo.open = false; promo.draft = "";
          promoStore(code); setOfferField(code);
          promoRefresh();
          return true;
        }
        var err = String(j.error || "Sorry, that promo code can't be used for these dates.");
        if (opts.recheck) {
          promo.applied = null; promo.code = ""; promoStore(""); setOfferField("");
          promo.open = true; promo.draft = code;
          promo.message = "Promo code " + code + " was removed. " + err;
        } else {
          promo.applied = null; promo.open = true; promo.draft = code; promo.message = err;
        }
        promoRefresh();
        return false;
      })
      .catch(function () {
        if (seq !== promo.seq) return false;
        promo.busy = false;
        if (opts.recheck) {
          // Could not re-check after the dates changed: drop the code rather than keep a price that may not apply.
          promo.applied = null; promo.code = ""; promoStore(""); setOfferField("");
          promo.open = true; promo.draft = code;
          promo.message = "Promo code " + code + " was removed because we couldn't re-check it for your new dates. Please apply it again.";
        } else {
          promo.open = true; promo.draft = code;
          promo.message = "We couldn't check that promo code just now. Please try again in a moment.";
        }
        promoRefresh();
        return false;
      });
  }

  function promoAfterRender() {
    var st = quoteState;
    if (promo.applied && st && st.bookable && !promoMatches(st) && !promo.busy) {
      clearTimeout(promo.timer);
      var code = promo.applied.code;
      promo.timer = setTimeout(function () {
        if (promo.applied && quoteState && quoteState.bookable && !promoMatches(quoteState)) promoValidate(code, quoteState, { recheck: true });
      }, 350);
    }
    if (!promo.applied && promo.pending && st && st.bookable && !promo.busy && promo.autoTried !== promoKey(st) + "|" + promo.pending) {
      promo.autoTried = promoKey(st) + "|" + promo.pending;
      promoValidate(promo.pending, st, {});
    }
    promoCarry();
    promoReadyBanner();
  }

  function promoCarry() {
    if (quoteIsBook) return;
    var code = promo.applied ? promo.applied.code : (promo.fromLink ? promo.pending : "");
    var links = [].slice.call(document.querySelectorAll("a[href]")).filter(function (a) {
      return /^book\.html(?:[?#]|$)/.test(a.getAttribute("href") || "");
    });
    links.forEach(function (a) {
      try {
        var u = new URL(a.href);
        if (code) { u.searchParams.set("promo", code); u.searchParams.delete("code"); }
        else if (promo.fromLink) { u.searchParams.delete("promo"); u.searchParams.delete("code"); }
        else if (!promo.pending) u.searchParams.delete("promo");
        var rel = "book.html" + u.search + u.hash;
        if (rel !== a.getAttribute("href")) a.setAttribute("href", rel);
      } catch (e) {}
    });
  }

  /* Link promo (?promo=CODE or ?code=CODE): a compact pine-and-gold note above the calendar until
     dates are picked. The code is only ever written with textContent. */
  function promoReadyBanner() {
    var show = !!(promo.fromLink && promo.pending && !promo.applied && !(quoteState && quoteState.bookable));
    var el = document.getElementById("promo-ready");
    if (!show) { if (el && !el.hidden) el.hidden = true; return; }
    if (!el) {
      var anchor = document.querySelector(".cal-panel") || document.querySelector(".cal-card") || document.getElementById("calendar");
      if (!anchor || !anchor.parentElement) return;
      el = document.createElement("div");
      el.id = "promo-ready";
      el.className = "promo-ready";
      el.setAttribute("role", "status");
      var txt = document.createElement("p");
      txt.className = "promo-ready-text";
      var rm = document.createElement("button");
      rm.type = "button";
      rm.className = "promo-ready-remove";
      rm.setAttribute("data-promo-ready-remove", "");
      rm.textContent = "Remove";
      el.appendChild(txt);
      el.appendChild(rm);
      rm.addEventListener("click", function () { promoClearAll(); });
      anchor.parentElement.insertBefore(el, anchor);
    }
    var t = el.querySelector(".promo-ready-text");
    if (t.getAttribute("data-code") !== promo.pending) {
      t.setAttribute("data-code", promo.pending);
      t.textContent = "";
      t.appendChild(document.createTextNode("Promo code "));
      var b = document.createElement("strong");
      b.textContent = promo.pending;
      t.appendChild(b);
      t.appendChild(document.createTextNode(" ready \u2014 pick your dates to see your rate"));
    }
    if (el.hidden) el.hidden = false;
  }

  function promoClearAll() {
    promo.seq++; promo.applied = null; promo.code = ""; promo.pending = ""; promo.message = ""; promo.draft = ""; promo.open = false; promo.busy = false;
    promoStore(""); setOfferField("");
    promoRefresh();
    promoReadyBanner();
    promoCarry();
  }

  function promoHtml() {
    var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    var h = '<div class="promo" data-promo>';
    if (promo.applied && promoMatches(quoteState)) {
      h += '<p class="promo-pill"><span class="promo-pill-text">' + esc(promo.applied.label) + '</span><button type="button" class="promo-remove" data-promo-remove>Remove</button></p>';
    } else if (promo.applied) {
      h += '<p class="promo-checking" role="status">Checking your promo code for these dates…</p>';
    } else if (!promo.open) {
      h += '<button type="button" class="promo-toggle" data-promo-toggle aria-expanded="false">Have a promo code?</button>';
      if (promo.message) h += '<p class="promo-msg" role="status">' + esc(promo.message) + '</p>';
    } else {
      h += '<div class="promo-entry"><label class="promo-label" for="promo-code">Promo code</label>' +
        '<div class="promo-row"><input id="promo-code" class="promo-input" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done" value="' + esc(promo.draft) + '"' + (promo.busy ? ' readonly' : '') + '>' +
        '<button type="button" class="promo-apply" data-promo-apply' + (promo.busy ? ' disabled' : '') + '>' + (promo.busy ? 'Checking…' : 'Apply') + '</button></div></div>';
      if (promo.message) h += '<p class="promo-msg" role="status">' + esc(promo.message) + '</p>';
    }
    return h + '</div>';
  }

  function promoMount(box) {
    if (!box || box.hidden) return;
    var old = box.querySelector("[data-promo]");
    if (old) old.remove();
    box.insertAdjacentHTML("beforeend", promoHtml());
    if (promo.focus) {
      promo.focus = false;
      var inp = box.querySelector("#promo-code");
      if (inp) { try { inp.focus({ preventScroll: true }); inp.setSelectionRange(inp.value.length, inp.value.length); } catch (e) {} }
    }
  }

  function ensureCancelLink(box) {
    if (!box || !box.parentElement) return;
    var p = document.getElementById("quote-cancel-link");
    if (!p) {
      p = document.createElement("p");
      p.id = "quote-cancel-link";
      p.className = "quote-cancel";
      p.innerHTML = '<a href="terms.html#cancellation">Cancellation policy</a>';
    }
    if (box.nextElementSibling !== p) box.insertAdjacentElement("afterend", p);
  }

  function promoAdjustedTotal() {
    if (!promo.applied || !quoteState || !promoMatches(quoteState)) return null;
    return Math.round((promo.applied.final + (quoteState.extras || 0)) * 100) / 100;
  }

  function setupPromoUi() {
    var box = document.getElementById("live-quote");
    if (!box || box.getAttribute("data-promo-bound") === "1") return;
    box.setAttribute("data-promo-bound", "1");
    box.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("[data-promo-toggle],[data-promo-apply],[data-promo-remove]") : null;
      if (!t) return;
      e.preventDefault();
      if (t.hasAttribute("data-promo-toggle")) {
        promo.open = true; promo.focus = true; promoRefresh();
      } else if (t.hasAttribute("data-promo-apply")) {
        var inp = box.querySelector("#promo-code");
        promo.draft = inp ? inp.value : promo.draft;
        promoValidate(promo.draft, quoteState, {});
      } else if (t.hasAttribute("data-promo-remove")) {
        promoClearAll();
      }
    });
    box.addEventListener("input", function (e) {
      if (e.target && e.target.id === "promo-code") promo.draft = e.target.value;
    });
    box.addEventListener("keydown", function (e) {
      if (e.target && e.target.id === "promo-code" && e.key === "Enter") {
        e.preventDefault();
        promo.draft = e.target.value;
        promoValidate(promo.draft, quoteState, {});
      }
    });
    // Keep the cancellation link and the carried code in place if the quote is hidden or moved.
    new MutationObserver(function () { ensureCancelLink(box); promoCarry(); }).observe(box, { attributes: true, attributeFilter: ["hidden"] });
    var enq = document.getElementById("cal-enquire");
    if (enq && !quoteIsBook) new MutationObserver(function () { promoCarry(); }).observe(enq, { attributes: true, attributeFilter: ["href"] });
  }

  function promoLines(text) {
    if (!promo.applied || !text) return text;
    var total = promoAdjustedTotal();
    if (text.indexOf("Promo code: ") !== -1) return text;
    var lines = "Promo code: " + promo.applied.code + " (" + promo.applied.label + ")" +
      "\nAccommodation with promo code: " + money(promo.applied.adjusted) +
      (total !== null ? "\nTotal with promo code: " + money(total) : "");
    if (/\nOffer code: [^\n]*/.test(text)) return text.replace(/\nOffer code: [^\n]*/, "\n" + lines);
    if (/\nMessage: /.test(text)) return text.replace(/\nMessage: /, "\n" + lines + "\nMessage: ");
    return text + "\n" + lines;
  }
  function promoPatchLinks(root) {
    if (!promo.applied || !root || !root.querySelectorAll) return;
    var links = [].slice.call(root.querySelectorAll("a[href^='https://wa.me/'], a[href^='mailto:']"));
    links.forEach(function (a) {
      try {
        var u = new URL(a.href);
        var key = u.protocol === "mailto:" ? "body" : "text";
        var t = u.searchParams.get(key);
        if (!t || !/I'd like to book Tigh na Beinn|^Name: /.test(t)) return;
        var nt = promoLines(t);
        if (nt !== t) { u.searchParams.set(key, nt); a.href = u.toString(); }
      } catch (e) {}
    });
  }

  var promoStopMsg = "";
  function promoShowSendError(msg) {
    var y = document.getElementById("form-status");
    if (!y) return;
    promoStopMsg = msg;
    var paint = function () {
      if (!promoStopMsg) return;
      if (y.hidden) y.hidden = false;
      if (y.textContent !== promoStopMsg) y.textContent = promoStopMsg;
      // Drop the generic "email us instead" WhatsApp fallback the form adds after a failed send.
      var n = y.nextElementSibling;
      while (n && n.classList && n.classList.contains("wa-send")) { var nx = n.nextElementSibling; n.remove(); n = nx; }
    };
    paint();
    [0, 50, 250, 800].forEach(function (t) { setTimeout(paint, t); });
    y.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function setupPromoSubmit() {
    var form = document.getElementById("enquiry-form");
    if (!form || typeof window.fetch !== "function") return;
    var prevFetch = window.fetch;
    window.fetch = function (input, init) {
      var self = this;
      var url = typeof input === "string" ? input : (input && input.url) || "";
      if (url.indexOf("formsubmit.co") === -1 || !init || typeof init.body !== "string" || !promo.applied) {
        return prevFetch.call(self, input, init);
      }
      var applied = promo.applied;
      var st = quoteState;
      var nameEl = document.getElementById("name");
      var send = function () {
        var nextInit = init;
        try {
          var body = JSON.parse(init.body);
          if (body && typeof body === "object" && !Array.isArray(body)) {
            var total = promoAdjustedTotal();
            body.offer_code = applied.code;
            body["Promo code"] = applied.code;
            body["Promo"] = applied.label;
            body["Accommodation with promo code"] = money(applied.adjusted);
            if (total !== null) body["Total with promo code"] = money(total);
            nextInit = Object.assign({}, init, { body: JSON.stringify(body) });
          }
        } catch (e) {}
        return prevFetch.call(self, input, nextInit);
      };
      var stop = function (msg) {
        promo.applied = null; promo.code = ""; promoStore(""); setOfferField("");
        promo.open = true; promo.draft = applied.code; promo.message = msg;
        promoRefresh();
        setTimeout(function () { promoShowSendError(msg + " Your enquiry has not been sent. Please remove the promo code or check it, then send again."); }, 0);
        return new Response(JSON.stringify({ success: false, promo: true }), { status: 409, headers: { "Content-Type": "application/json" } });
      };
      var redeemKey = applied.code + "|" + (st ? st.cin + "|" + st.cout : "");
      var redeem = promoRedeemedFor === redeemKey ? Promise.resolve({ redeemed: true }) : promoPost("/redeem", {
        code: applied.code,
        checkIn: st ? st.cin : "",
        checkOut: st ? st.cout : "",
        guestName: nameEl ? String(nameEl.value || "").trim() : "",
        baseAccommodationTotal: st ? st.base : applied.base,
        dogs: st ? st.dogs : applied.dogs
      });
      return redeem.then(function (j) {
        if (j && j.redeemed === false) return stop(String(j.error || "This promo code can't be used."));
        if (j && j.redeemed === true) promoRedeemedFor = redeemKey;
        return send();
      }, function () {
        // App unreachable: never lose a genuine enquiry. The code is still shown in the enquiry email.
        return send();
      });
    };
    // If the dates changed and the code no longer fits, wait for the re-check before sending.
    form.addEventListener("submit", function (e) {
      promoStopMsg = "";
      if (promoBypass) { promoBypass = false; return; }
      if (!(promo.applied && quoteState && quoteState.bookable && (!promoMatches(quoteState) || promo.busy))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      clearTimeout(promo.timer);
      var code = promo.applied.code;
      promoValidate(code, quoteState, { recheck: true }).then(function () {
        if (promo.applied) {
          promoBypass = true;
          if (form.requestSubmit) form.requestSubmit(); else form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
        } else {
          var box = document.getElementById("live-quote");
          if (box) box.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      });
    }, true);
    var host = document.getElementById("enquiry") || document.body;
    new MutationObserver(function () { promoPatchLinks(document); }).observe(host.parentElement || host, { childList: true, subtree: true });
  }

  function setupPromo() {
    quoteIsBook = !!document.getElementById("enquiry-form");
    var fromUrl = "";
    try {
      var qs = new URLSearchParams(window.location.search);
      fromUrl = qs.get("promo") || qs.get("code") || "";
    } catch (e) {}
    fromUrl = promoCleanCode(fromUrl);
    promo.fromLink = !!fromUrl;
    promo.pending = fromUrl || promoCleanCode(promoStored());
    if (promo.fromLink && promo.pending) promo.draft = promo.pending;
    if (quoteIsBook) setupPromoSubmit();
  }

  /* ---------- Live quote ---------- */
  function quoteBox(id) {
    var el = document.createElement("div");
    el.className = "live-quote"; el.id = id; el.hidden = true; el.setAttribute("aria-live", "polite");
    return el;
  }
  function dogCount() {
    var form = document.getElementById("enquiry-form");
    if (!form) return 0;
    var pets = form.querySelector("[name='pets']:checked"), dogs = form.querySelector("[name='dogs']");
    if (!pets || pets.value !== "Yes" || !dogs || dogs.disabled) return 0;
    return Math.max(0, Math.min(2, Number(dogs.value) || 1));
  }
  function guests() {
    var g = document.getElementById("guests"); return Math.max(1, Number(g && g.value) || 2);
  }
  var BF_PRICES = { standard: [35, 45, 60, 75], luxury: [75, 85, 115, 130] };
  var BF_DESC = {
    standard: "A full Scottish breakfast waiting in the fridge when you arrive, with all the trimmings, toast and orange juice. Cook it whenever you're ready and enjoy a slow morning.",
    luxury: "A full Scottish breakfast with meat from H M Sheridan, our local Banchory butcher, plus fresh bread, free-range eggs, butter, jam and juice from Finzean Estate Farm Shop. A lovely local treat to start your day."
  };
  function bfDay(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(Date.parse(s + "T00:00:00Z")); }
  function bfLate() {
    var c = document.getElementById("check_in");
    return !!(c && bfDay(c.value) && c.value < addDays(today(), 3));
  }
  function bfTierValue() {
    var c = document.querySelector("[name='breakfast_tier']:checked");
    if (c) return c.disabled ? "none" : c.value;
    var sel = document.getElementById("breakfast_tier");
    return sel && !sel.disabled ? sel.value : "none";
  }
  function bfNights() {
    var a = document.getElementById("check_in"), b = document.getElementById("check_out");
    return a && b && bfDay(a.value) && bfDay(b.value) && b.value > a.value ? Math.round((parse(b.value) - parse(a.value)) / 864e5) : 0;
  }
  var bfMorningsTouched = false;
  function breakfastRequest() {
    var m = document.getElementById("breakfast_mornings");
    var gEl = document.getElementById("guests");
    var tier = bfTierValue();
    if (!m || bfLate() || !Object.prototype.hasOwnProperty.call(BF_PRICES, tier)) return null;
    var n = bfNights();
    var mornings = Math.max(1, Math.floor(Number(m.value) || 1));
    if (n) mornings = Math.min(mornings, n);
    var g = Number(gEl && gEl.value);
    var valid = Number.isInteger(g) && g >= 1 && g <= 8;
    var band = g <= 2 ? 0 : g <= 4 ? 1 : g <= 6 ? 2 : 3;
    var unit = valid ? BF_PRICES[tier][band] : 0;
    var name = tier === "luxury" ? "Luxury" : "Standard";
    return { tier: tier, name: name, mornings: mornings, guests: g, valid: valid, unitPrice: unit, total: unit * mornings,
      label: name + " Scottish breakfast, " + mornings + (mornings === 1 ? " morning" : " mornings") + (valid ? " for " + g + (g === 1 ? " guest" : " guests") + " (" + money(unit * mornings) + ")" : "") };
  }
  function syncBreakfast() {
    var radios = document.querySelectorAll("[name='breakfast_tier']");
    if (!radios.length) return;
    var m = document.getElementById("breakfast_mornings"), controls = document.getElementById("breakfast-controls");
    var details = document.getElementById("breakfast-details"), unavailable = document.getElementById("breakfast-unavailable");
    var late = bfLate();
    controls.hidden = late;
    unavailable.hidden = !late;
    radios.forEach(function (r) { r.disabled = late; });
    if (late) { var none = document.getElementById("breakfast-none"); if (none) none.checked = true; }
    var n = bfNights();
    var max = n || 30;
    m.max = String(max);
    if (n && !bfMorningsTouched) m.value = String(n);
    if (Number(m.value) > max) m.value = String(max);
    if (!(Number(m.value) >= 1)) m.value = "1";
    var r = breakfastRequest();
    details.hidden = !r;
    m.disabled = !r;
    var minus = document.querySelector("[data-bf-step='-1']"), plus = document.querySelector("[data-bf-step='1']");
    if (minus) minus.disabled = !r || Number(m.value) <= 1;
    if (plus) plus.disabled = !r || Number(m.value) >= max;
    if (r) {
      document.getElementById("breakfast-description").textContent = BF_DESC[r.tier];
      document.getElementById("breakfast-price").textContent = r.valid
        ? r.name + " breakfast: " + r.mornings + (r.mornings === 1 ? " morning" : " mornings") + " × " + money(r.unitPrice) + " = " + money(r.total) + (r.guests === 1 ? " (one guest is priced as 2 guests)" : "")
        : "Please enter the number of guests (1 to 8).";
    }
  }
  window.sfrBreakfastRequest = function () { syncBreakfast(); return breakfastRequest(); };
  function setupBreakfast() {
    var form = document.getElementById("enquiry-form");
    var radios = form ? form.querySelectorAll("[name='breakfast_tier']") : [];
    if (!form || !radios.length) return;
    var m = document.getElementById("breakfast_mornings");
    var ex = (new URLSearchParams(window.location.search).get("extras") || "").toLowerCase().split(",").map(function (s) { return s.trim(); });
    var want = ex.indexOf("breakfast-luxury") !== -1 ? "luxury" : ex.some(function (s) { return ["breakfast-standard","breakfast-hamper","welcome-hamper","breakfast-pack"].indexOf(s) !== -1; }) ? "standard" : "";
    if (want) radios.forEach(function (r) { r.checked = r.value === want; });
    function update() {
      syncBreakfast();
      if (quoteRefreshFn) quoteRefreshFn();
    }
    function setMornings(v) {
      var max = Number(m.max) || 1;
      v = Math.max(1, Math.min(max, Math.floor(Number(v) || 1)));
      m.value = String(v);
      bfMorningsTouched = !(bfNights() && v === bfNights());
    }
    m.addEventListener("change", function () { setMornings(m.value); update(); });
    form.querySelectorAll("[data-bf-step]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setMornings((Math.floor(Number(m.value) || 1)) + Number(btn.dataset.bfStep));
        update();
      });
    });
    form.addEventListener("change", function () { syncBreakfast(); setTimeout(syncBreakfast, 0); });
    radios.forEach(function (r) { r.addEventListener("change", update); });
    ["check_in","check_out","guests"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) ["input","change"].forEach(function (ev) { el.addEventListener(ev, function () { update(); setTimeout(syncBreakfast, 0); }); });
    });
    form.querySelectorAll("[data-step]").forEach(function (el) { el.addEventListener("click", function () { setTimeout(update, 0); }); });
    var grid = document.getElementById("cal-grid");
    if (grid) new MutationObserver(function () { syncBreakfast(); }).observe(grid, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    window.addEventListener("pageshow", function () { setTimeout(update, 0); });
    syncBreakfast();
    [300, 1000, 2000, 3500].forEach(function (ms) { setTimeout(update, ms); });
  }

  function extras() {
    var form = document.getElementById("enquiry-form"), out = { priced: [], por: [] };
    if (!form) return out;
    form.querySelectorAll("[name='extras']:checked").forEach(function (c) {
      if (c.id === "breakfast-request") return;
      var v = c.value;
      out.por.push(v.replace(/\s*\(price on request\)/, ""));
    });
    return out;
  }
  function promoCaptureDraft(box) {
    if (!box) return;
    var inp = box.querySelector("#promo-code");
    if (inp) {
      promo.draft = inp.value;
      if (document.activeElement === inp) promo.focus = true;
    }
  }

  function renderQuote(box, cin, cout, opts) {
    if (!box) return;
    promoCaptureDraft(box);
    if (!cin || !cout || cout <= cin) { box.hidden = true; box.innerHTML = ""; quoteState = null; promoReadyBanner(); promoCarry(); return; }
    var nights = nightsBetween(cin, cout);
    var need = minStay(nights);
    if (nights.length < need) {
      // Below the minimum stay: show the minimum-stay message only, never a bookable price.
      box.innerHTML = '<p class="lq-kicker">Your price</p><p class="lq-note lq-minstay">' + minStayMsg(need) + ' Please choose a later departure date.</p>';
      box.hidden = false;
      quoteState = { cin: cin, cout: cout, nights: nights.length, dogs: opts.form ? dogCount() : 0, base: lodgingTotal(nights), extras: 0, bookable: false };
      promoReadyBanner();
      return;
    }
    var lodging = lodgingTotal(nights);
    var groups = rateGroups(nights);
    var rows = [];
    if (groups.length === 1) {
      rows.push('<div class="lq-row' + (groups[0].season.winter && !groups[0].weekend ? ' lq-deal' : '') + '"><span>' + nights.length + (nights.length === 1 ? " night" : " nights") + ' <small>' + longDate(cin) + ' – ' + longDate(cout) + ' · ' + money(groups[0].rate) + ' a night' + (groups[0].season.winter && !groups[0].weekend ? ', Winter Midweek' : groups[0].season.key === 'festive' ? ', Christmas & New Year' : '') + '</small></span><strong>' + money(lodging) + '</strong></div>');
    } else {
      groups.forEach(function (g) {
        var days = g.season.key === 'festive' ? 'Christmas & New Year' : (g.weekend ? 'Friday–Saturday' : 'Sunday–Thursday');
        var winter = g.season.winter && !g.weekend;
        rows.push('<div class="lq-row' + (winter ? ' lq-deal' : '') + '"><span>' + (winter ? 'Winter Midweek <small>' : '') + g.count + ' ' + days + ' ' + (g.count === 1 ? 'night' : 'nights') + (winter ? ', ' : ' <small>') + (g.season.key === 'festive' ? '' : g.season.label + ' ') + 'at ' + money(g.rate) + '</small></span><strong>' + money(g.count * g.rate) + '</strong></div>');
      });
    }
    var dogsNow = opts.form ? dogCount() : 0;
    quoteState = { cin: cin, cout: cout, nights: nights.length, dogs: dogsNow, base: lodging, extras: 0, bookable: true };
    var promoOn = promoMatches(quoteState);
    if (promoOn) {
      // Promo applied: show one accommodation line at the promo price (no "was" price, no discount wording).
      rows = ['<div class="lq-row"><span>' + nights.length + (nights.length === 1 ? " night" : " nights") + ' <small>' + longDate(cin) + ' – ' + longDate(cout) + '</small></span><strong>' + money(promo.applied.adjusted) + '</strong></div>'];
    }
    var total = promoOn ? promo.applied.adjusted : lodging;
    if (opts.form) {
      var dogs = dogsNow;
      if (dogs) {
        var dc = dogs * DOG_FEE;
        if (promoOn) dc = Math.max(0, Math.round((promo.applied.final - promo.applied.adjusted) * 100) / 100);
        total += dc; rows.push('<div class="lq-row"><span>' + (dogs === 1 ? "1 dog" : dogs + " dogs") + '</span><strong>' + money(dc) + '</strong></div>');
      } else if (promoOn) {
        total = promo.applied.final;
      }
      var ex = extras();
      ex.priced.forEach(function (e) { total += e.amount; quoteState.extras += e.amount; rows.push('<div class="lq-row"><span>' + e.label + '</span><strong>' + money(e.amount) + '</strong></div>'); });
      if (ex.por.length) rows.push('<p class="lq-note">Price on request, confirmed by email: ' + ex.por.join(", ") + '.</p>');
      var bf = breakfastRequest();
      if (bf && bf.valid) {
        total += bf.total;
        rows.push('<div class="lq-row" data-breakfast-row><span>' + bf.name + ' Scottish breakfast <small>' + bf.mornings + (bf.mornings === 1 ? " morning" : " mornings") + ' × ' + money(bf.unitPrice) + ' for ' + bf.guests + (bf.guests === 1 ? " guest" : " guests") + '</small></span><strong>' + money(bf.total) + '</strong></div>');
      }
    } else if (promoOn) {
      total = promo.applied.final;
    }
    rows.push('<div class="lq-row lq-total"><span>Total <small>cleaning included</small></span><strong>' + money(total) + '</strong></div>');
    // Payment: 25% by bank transfer within 48 hours of our quote books the dates; balance due six weeks
    // (42 days) before arrival. Stays arriving within six weeks of today are paid in full to book.
    var balanceDue = addDays(cin, -BALANCE_DAYS);
    if (cin <= addDays(today(), BALANCE_DAYS)) {
      rows.push('<div class="lq-row lq-payfull"><span>Pay in full to book <small>online by card, Apple Pay or Google Pay</small></span><strong>' + money(total) + '</strong></div>');
      rows.push('<p class="lq-note">As your stay starts within six weeks, it is paid in full to book. Your dates are booked as soon as you pay.</p>');
    } else {
      var toBook = Math.round(total * 25) / 100;
      var balance = Math.round((total - toBook) * 100) / 100;
      rows.push('<div class="lq-row lq-payfull"><span>25% to book <small>online by card, Apple Pay or Google Pay</small></span><strong>' + money(toBook) + '</strong></div>');
      rows.push('<div class="lq-row lq-balance"><span>Balance <small>due by ' + longDate(balanceDue) + ', six weeks before arrival</small></span><strong>' + money(balance) + '</strong></div>');
      rows.push('<p class="lq-note">Your dates are booked as soon as you pay the 25% deposit.</p>');
    }
    box.innerHTML = '<p class="lq-kicker">Your price</p>' + rows.join("");
    box.hidden = false;
    promoMount(box);
    promoAfterRender();
  }

  /* Older estimate line (main bundle) under the form / calendar: the main bundle prices each night by season.
     - Below the minimum stay, show the minimum-stay message only, with no price. */
  function syncEstimate(est, cin, cout, dogs) {
    if (!est || est.hidden || !cin || !cout || cout <= cin) return;
    var nights = nightsBetween(cin, cout);
    if (!nights.length) return;
    var text = est.querySelector("[data-estimate-text]"), note = est.querySelector("[data-estimate-note]");
    if (!text) return;
    var need = minStay(nights), want = null, hideNote = false;
    if (nights.length < need) {
      want = minStayMsg(need); hideNote = true;
    }
    if (want !== null && text.textContent !== want) text.textContent = want;
    if (hideNote && note && !note.hidden) note.hidden = true;
  }
  function watchEstimate(est, getState) {
    if (!est) return;
    var run = function () { var st = getState(); syncEstimate(est, st[0], st[1], st[2]); };
    new MutationObserver(run).observe(est, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
    run();
  }

  /* ---------- Typed dates that include a booked night (23 Dec 2026) ----------
     Show the booked warning and no price straight away, not only when Send is pressed.
     Leaving on the morning another guest arrives is still fine: only the nights between
     arrival and departure are checked. */
  var MSG_ARR_BOOKED = "That arrival date is booked. Please choose another date.";
  var MSG_RANGE_BOOKED = "Those dates include a booked night. Please choose other dates.";
  function typedBookedState() {
    var d = formDates(), cin = d[0], cout = d[1];
    if (!booked || !cin) return { arr: false, range: false };
    if (booked.has(cin)) return { arr: true, range: false };
    if (cout && cout > cin && nightsBetween(cin, cout).some(function (n) { return booked.has(n); })) return { arr: false, range: true };
    return { arr: false, range: false };
  }
  function setBookedError(id, msg) {
    var el = document.getElementById(id);
    if (!el) return;
    if (msg) {
      if (el.textContent !== msg) el.textContent = msg;
      if (el.hidden) el.hidden = false;
      el.setAttribute("data-sfr-booked", "1");
    } else if (el.getAttribute("data-sfr-booked") === "1") {
      el.removeAttribute("data-sfr-booked");
      if (el.textContent === MSG_ARR_BOOKED || el.textContent === MSG_RANGE_BOOKED) { el.textContent = ""; el.hidden = true; }
    }
  }
  function applyTypedBooked() {
    var st = typedBookedState();
    setBookedError("check_in-error", st.arr ? MSG_ARR_BOOKED : "");
    setBookedError("check_out-error", st.range ? MSG_RANGE_BOOKED : "");
    if (!(st.arr || st.range)) return;
    var est = document.getElementById("price-estimate");
    if (est && !est.hidden) est.hidden = true;
    var lq = document.getElementById("live-quote");
    if (lq && !lq.hidden) lq.hidden = true;
  }
  function setupTypedBooked() {
    var a = document.getElementById("check_in"), b = document.getElementById("check_out");
    if (!a || !b) return;
    ["input", "change", "blur"].forEach(function (ev) {
      a.addEventListener(ev, function () { setTimeout(applyTypedBooked, 0); });
      b.addEventListener(ev, function () { setTimeout(applyTypedBooked, 0); });
    });
    document.querySelectorAll("[name='pets'], [name='dogs'], [name='extras'], [data-step], [data-dog]").forEach(function (el) {
      el.addEventListener("change", function () { setTimeout(applyTypedBooked, 0); });
      el.addEventListener("click", function () { setTimeout(applyTypedBooked, 0); });
    });
    // The site's own code rewrites the estimate and errors after calendar taps or validation; re-apply after it.
    var watch = function (el) {
      if (!el) return;
      new MutationObserver(function () { applyTypedBooked(); }).observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
    };
    watch(document.getElementById("price-estimate"));
    watch(document.getElementById("check_in-error"));
    watch(document.getElementById("check_out-error"));
    var grid = document.getElementById("cal-grid");
    if (grid) grid.addEventListener("click", function () { setTimeout(applyTypedBooked, 0); });
    var form = document.getElementById("enquiry-form");
    if (form) form.addEventListener("submit", function () { setTimeout(applyTypedBooked, 0); }, true);
    applyTypedBooked();
    setTimeout(applyTypedBooked, 500);
  }

  function formDates() {
    var a = document.getElementById("check_in"), b = document.getElementById("check_out");
    return [a ? a.value : "", b ? b.value : ""];
  }

  /* ---------- Next available month ---------- */
  var MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  function monthStats() {
    var days = [].slice.call(document.querySelectorAll("#cal-grid .day"));
    var future = days.filter(function (d) { return !d.classList.contains("is-past"); });
    var open = future.filter(function (d) { return !d.classList.contains("is-booked") && d.getAttribute("aria-disabled") !== "true"; });
    return { total: future.length, open: open.length };
  }
  function setupNextAvailable() {
    var grid = document.getElementById("cal-grid"), next = document.getElementById("cal-next"), title = document.getElementById("cal-title");
    if (!grid || !next || !title) return;
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "next-available"; btn.hidden = true;
    btn.textContent = "Next available month ›";
    var toolbar = document.querySelector("#calendar .cal-toolbar");
    toolbar.insertAdjacentElement("afterend", btn);
    var jumping = false;
    function update() {
      if (jumping) return;
      var s = monthStats();
      var mostlyFull = s.total > 0 && (s.open === 0 || s.open / s.total < 0.35);
      btn.hidden = !mostlyFull || next.disabled;
    }
    btn.addEventListener("click", function () {
      jumping = true;
      var startTitle = title.textContent, steps = 0;
      (function step() {
        if (steps >= 18 || next.disabled) return finish();
        next.click(); steps += 1;
        setTimeout(function () {
          var s = monthStats();
          if (s.open >= 3 && s.open / Math.max(1, s.total) >= 0.35) finish(); else step();
        }, 30);
      })();
      function finish() {
        jumping = false; update();
        btn.hidden = true;
        var live = document.getElementById("cal-status");
        if (live && title.textContent !== startTitle) btn.setAttribute("data-jumped", title.textContent);
      }
    });
    new MutationObserver(function () { setTimeout(update, 0); }).observe(grid, { childList: true });
    setTimeout(update, 300);
  }

  /* ---------- Pre-tick private chauffeur extra from URL ---------- */
  function setupChauffeurExtra() {
    try {
      var params = new URLSearchParams(window.location.search || "");
      var ex = (params.get("extras") || "").split(",").map(function (s) { return s.trim().toLowerCase(); });
      if (ex.indexOf("private-chauffeur") === -1) return;
      var box = [].slice.call(document.querySelectorAll("[name='extras']")).find(function (c) { return /chauffeur/i.test(c.value); });
      if (box && !box.checked) {
        box.checked = true;
        box.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } catch (e) {}
  }

  /* ---------- Something else details ---------- */
  function setupExtraNote() {
    var note = document.getElementById("extra_note");
    if (!note) return;
    var label = document.querySelector("label[for='extra_note']");
    var box = [...document.querySelectorAll("[name='extras']")].find(function (c) { return /^Something else/.test(c.value); });
    if (!box) return;
    function sync(focus) {
      var on = box.checked || !!note.value.trim();
      note.hidden = !on; if (label) label.hidden = !on;
      if (on && focus) note.focus({ preventScroll: true });
    }
    box.addEventListener("change", function () { sync(box.checked); });
    document.querySelectorAll("[data-extra-key='something-else'], [data-extra-key='birthday-cake']").forEach(function (b) {
      b.addEventListener("click", function () { box.checked = true; setTimeout(function () { sync(false); }, 0); });
    });
    sync(false);
    setTimeout(function () { sync(false); }, 0);
  }

  /* ---------- Move rates below Send enquiry ---------- */
  function moveRates() {
    var rates = document.getElementById("rates"), send = document.querySelector("#enquiry-form .btn-send");
    if (!rates || !send) return;
    var anchor = document.getElementById("form-status") || send;
    anchor.insertAdjacentElement("afterend", rates);
    rates.classList.add("rates-after-send");
  }

  /* ---------- How did you hear about us? ----------
     The enquiry email is sent as JSON built by the main bundle from a fixed list of fields, and the
     WhatsApp version is built the same way, so the answer is added here: to the FormSubmit request
     body, and to any WhatsApp or email link made from the form. */
  var heardAnswer = "";
  function readHeard() {
    var sel = document.getElementById("heard_about");
    return sel ? String(sel.value || "").trim() : "";
  }
  function withHeard(text) {
    if (!heardAnswer || !text || text.indexOf("How did you hear about us:") !== -1) return text;
    var line = "How did you hear about us: " + heardAnswer;
    if (/\nMessage: /.test(text)) return text.replace(/\nMessage: /, "\n" + line + "\nMessage: ");
    if (/\n\n/.test(text) && /^Name: /.test(text)) return text.replace(/\n\n/, "\n" + line + "\n\n");
    return text + "\n" + line;
  }
  function patchLinks(root) {
    if (!heardAnswer || !root || !root.querySelectorAll) return;
    var links = [].slice.call(root.querySelectorAll("a[href^='https://wa.me/'], a[href^='mailto:']"));
    if (root.matches && root.matches("a[href^='https://wa.me/'], a[href^='mailto:']")) links.push(root);
    links.forEach(function (a) {
      try {
        var u = new URL(a.href);
        var key = u.protocol === "mailto:" ? "body" : "text";
        var t = u.searchParams.get(key);
        if (!t || !/I'd like to book Tigh na Beinn|^Name: /.test(t)) return;
        var nt = withHeard(t);
        if (nt !== t) { u.searchParams.set(key, nt); a.href = u.toString(); }
      } catch (e) {}
    });
  }
  function setupHeardAbout() {
    var form = document.getElementById("enquiry-form");
    if (!form || typeof window.fetch !== "function") return;
    form.addEventListener("submit", function () { heardAnswer = readHeard(); }, true);
    var nativeFetch = window.fetch;
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.indexOf("formsubmit.co") !== -1 && init && typeof init.body === "string") {
          var answer = readHeard() || heardAnswer;
          var body = JSON.parse(init.body);
          if (body && typeof body === "object" && !Array.isArray(body)) {
            body["How did you hear about us"] = answer || "Not given";
            init = Object.assign({}, init, { body: JSON.stringify(body) });
          }
        }
      } catch (e) {}
      return nativeFetch.call(this, input, init);
    };
    var host = document.getElementById("enquiry") || document.body;
    new MutationObserver(function (muts) {
      muts.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) patchLinks(n); }); });
      patchLinks(document);
    }).observe(host.parentElement || host, { childList: true, subtree: true });
  }

  /* ---------- Confirmation screen ---------- */
  function setupConfirmation() {
    var host = document.getElementById("enquiry");
    if (!host) return;
    function dress(s) {
      if (s.dataset.branded === "1") return;
      s.dataset.branded = "1";
      var h2 = s.querySelector("h2"); if (h2) h2.textContent = "Thank you — we've got your enquiry!";
      var ps = s.querySelectorAll("p");
      if (ps[0]) ps[0].textContent = "We'll be right back to you with your confirmed quote and simple payment details.";
      if (ps[1]) ps[1].textContent = "To book straight away, choose your dates on the booking page and pay online by card, Apple Pay or Google Pay. If you send an enquiry instead, your dates are booked once we receive 25% (or the full amount if your stay starts within six weeks). If you'd like, you can also send the same enquiry on WhatsApp.";
      var wa = s.querySelector(".wa-send"); if (wa) { wa.textContent = "Also send on WhatsApp (optional)"; wa.target = "_blank"; }
      if (!s.querySelector(".success-social")) {
        var social = document.createElement("p");
        social.className = "success-social";
        social.append("Follow us ");
        function socialLink(href, label, path) {
          var a = document.createElement("a");
          a.href = href;
          a.target = "_blank";
          a.rel = "noopener";
          a.setAttribute("aria-label", label);
          if (label === "Instagram") {
            a.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none"/></svg><span>' + label + '</span>';
          } else {
            a.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="' + path + '"/></svg><span>' + label + '</span>';
          }
          return a;
        }
        social.append(
          socialLink("https://www.instagram.com/sfr_stays/", "Instagram", "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm5 5.2A3.8 3.8 0 1 0 15.8 12 3.8 3.8 0 0 0 12 8.2z"),
          socialLink("https://www.facebook.com/people/SFR-Stays/61594440633052/", "Facebook", "M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.91h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.1 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.78l-.44 2.91h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94z")
        );
        var links = s.querySelector(".success-links");
        if (links) links.insertAdjacentElement("beforebegin", social);
        else s.append(social);
      }
      s.classList.add("form-success-branded");
      s.scrollIntoView({behavior:"smooth", block:"center"});
    }
    new MutationObserver(function () {
      var s = host.querySelector(".form-success"); if (s) dress(s);
    }).observe(host, { childList: true, subtree: true });
  }

  function availDates() {
    var t = (document.getElementById("cal-summary") || {}).textContent || "";
    var m = t.match(/^(\d{1,2} \w+ \d{4}) to (\d{1,2} \w+ \d{4})/);
    if (!m) return ["", ""];
    var toIso = function (x) { var d = new Date(x + " 00:00:00 UTC"); return isNaN(d) ? "" : d.toISOString().slice(0, 10); };
    return [toIso(m[1]), toIso(m[2])];
  }

  /* ---------- Swipe the calendar between months (touch) ---------- */
  /* Swipe left = next month, swipe right = previous month, by pressing the same arrow buttons,
     so the month limits and everything else behave exactly as the arrows do. */
  function setupCalendarSwipe() {
    var cal = document.getElementById("calendar");
    var grid = document.getElementById("cal-grid");
    if (!cal || !grid || cal.getAttribute("data-swipe") === "on") return;
    cal.setAttribute("data-swipe", "on");
    var MIN_DX = 45, MAX_MS = 1500;
    var startX = 0, startY = 0, startT = 0, tracking = false, moved = false, suppressClick = false, suppressTimer = null;

    function armSuppress() {
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(function () { suppressClick = false; }, 500);
    }
    grid.addEventListener("touchstart", function (e) {
      suppressClick = false;
      clearTimeout(suppressTimer);
      if (!e.touches || e.touches.length !== 1) { tracking = false; return; }
      var t = e.touches[0];
      startX = t.clientX; startY = t.clientY; startT = Date.now();
      tracking = true; moved = false;
    }, { passive: true });
    grid.addEventListener("touchmove", function (e) {
      if (!tracking || !e.touches || !e.touches.length) return;
      var t = e.touches[0];
      if (Math.abs(t.clientX - startX) > 10 || Math.abs(t.clientY - startY) > 10) moved = true;
    }, { passive: true });
    grid.addEventListener("touchend", function (e) {
      if (!tracking) return;
      tracking = false;
      var t = e.changedTouches && e.changedTouches[0];
      if (!t) return;
      var dx = t.clientX - startX, dy = t.clientY - startY;
      if (!moved) return;                                   // a tap: leave it to the normal click
      if (Math.abs(dx) >= MIN_DX && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - startT <= MAX_MS) {
        armSuppress();
        var btn = document.getElementById(dx < 0 ? "cal-next" : "cal-prev");
        if (btn && !btn.disabled) btn.click();
      } else if (Math.abs(dx) > 10) {
        armSuppress();                                      // a drag that is not a clean swipe should not pick a date
      }
    }, { passive: true });
    grid.addEventListener("touchcancel", function () { tracking = false; }, { passive: true });
    cal.addEventListener("click", function (e) {
      if (!suppressClick) return;
      if (!e.target || !e.target.closest || !e.target.closest("#cal-grid")) return;
      suppressClick = false;
      clearTimeout(suppressTimer);
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }

  /* Used by the Stripe checkout buttons on book.html: the stay total (after any applied promo code, not counting
     extras, which we confirm by email) and the amount due today. */
  window.sfrCheckoutInfo = function () {
    var st = quoteState;
    if (!st || !st.bookable || !quoteIsBook) return null;
    var promoOn = promoMatches(st);
    var total = promoOn ? Number(promo.applied.final) : st.base + st.dogs * DOG_FEE;
    var bfInfo = breakfastRequest();
    var breakfastTotal = bfInfo && bfInfo.valid ? bfInfo.total : 0;
    total = Math.round((total + breakfastTotal) * 100) / 100;
    var full = st.cin <= addDays(today(), BALANCE_DAYS);
    var due = full ? total : Math.round(total * 25) / 100;
    return {
      cin: st.cin, cout: st.cout, nights: st.nights, dogs: st.dogs,
      total: total, due: due, full: full,
      promoCode: promoOn ? promo.applied.code : "",
      promoPending: !promoOn && !!(promo.busy || (promo.applied && !promoMatches(st)))
    };
  };
  /* Show the totals the checkout returned, just before sending the guest to Stripe. */
  window.sfrShowServerTotals = function (sv) {
    var box = document.getElementById("live-quote");
    if (!box || !sv || typeof sv.totalGbp !== "number") return;
    var rows = ['<p class="lq-kicker">Your price</p>'];
    if (typeof sv.stayTotalGbp === "number") rows.push('<div class="lq-row"><span>Stay</span><strong>' + money(sv.stayTotalGbp) + '</strong></div>');
    if (sv.breakfastGbp > 0) {
      var bm = Number(sv.breakfastMornings) || 0;
      rows.push('<div class="lq-row"><span>' + (sv.breakfastTier === "luxury" ? "Luxury" : "Standard") + ' Scottish breakfast <small>' + bm + (bm === 1 ? " morning" : " mornings") + '</small></span><strong>' + money(sv.breakfastGbp) + '</strong></div>');
    }
    rows.push('<div class="lq-row lq-total"><span>Total <small>cleaning included</small></span><strong>' + money(sv.totalGbp) + '</strong></div>');
    var bal = typeof sv.balanceDueGbp === "number" ? sv.balanceDueGbp : 0;
    if (bal > 0) {
      rows.push('<div class="lq-row lq-payfull"><span>25% to book <small>online by card, Apple Pay or Google Pay</small></span><strong>' + money(sv.amountDueTodayGbp) + '</strong></div>');
      var bd = bfDay(sv.balanceDueDate) ? 'due by ' + longDate(sv.balanceDueDate) + ', six weeks before arrival' : 'due six weeks before arrival';
      rows.push('<div class="lq-row lq-balance"><span>Balance <small>' + bd + '</small></span><strong>' + money(bal) + '</strong></div>');
    } else {
      rows.push('<div class="lq-row lq-payfull"><span>Pay in full to book <small>online by card, Apple Pay or Google Pay</small></span><strong>' + money(sv.amountDueTodayGbp) + '</strong></div>');
    }
    box.innerHTML = rows.join("");
    box.hidden = false;
  };
  window.sfrBookedNights = function () { return booked ? Array.from(booked) : null; };


  /* ---------- Open the calendar on the first month with available nights (or the month of dates in the link) ---------- */
  function setupInitialMonth() {
    var grid = document.getElementById("cal-grid");
    var title = document.getElementById("cal-title");
    var next = document.getElementById("cal-next");
    var prev = document.getElementById("cal-prev");
    if (!grid || !title || !next || !document.body.classList.contains("book-page")) return;
    var months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
    var target = null;
    try {
      var qs = new URLSearchParams(window.location.search);
      var cin = qs.get("check_in") || qs.get("arrival") || qs.get("arrive") || (qs.get("cancelled") === "1" ? qs.get("in") : "") || "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(cin)) target = months[Number(cin.slice(5, 7)) - 1] + " " + cin.slice(0, 4);
    } catch (e) {}
    var userTouched = false;
    ["pointerdown", "keydown", "touchstart"].forEach(function (ev) {
      grid.addEventListener(ev, function () { userTouched = true; }, { passive: true, capture: true });
      [next, prev].forEach(function (b) { if (b) b.addEventListener(ev, function () { userTouched = true; }, { passive: true, capture: true }); });
    });
    var steps = 0, finished = false;
    function monthIndex(t) {
      var m = String(t || "").trim().match(/^(\w+)\s+(\d{4})$/);
      if (!m) return -1;
      return Number(m[2]) * 12 + months.indexOf(m[1]);
    }
    function run() {
      if (finished || userTouched) return;
      if (!grid.querySelector(".day")) return;
      var status = document.getElementById("cal-status");
      if (status && /Checking the calendar/i.test(status.textContent || "")) return;
      if (target) {
        var cur = monthIndex(title.textContent), want = monthIndex(target);
        if (cur >= 0 && want > cur && !next.disabled && steps < 30) { steps++; next.click(); setTimeout(run, 20); return; }
        finished = true;
        return;
      }
      var st = monthStats();
      if (st.open === 0 && !next.disabled && steps < 30) { steps++; next.click(); setTimeout(run, 20); return; }
      finished = true;
    }
    new MutationObserver(function () { setTimeout(run, 0); }).observe(grid, { childList: true });
    [200, 800, 1800, 3500].forEach(function (t) { setTimeout(run, t); });
  }

  /* ---------- Changeover mornings: a booked arrival day can still be chosen as the morning you leave ---------- */
  function setupCheckoutMornings() {
    var grid = document.getElementById("cal-grid");
    if (!grid) return;
    function paint() {
      var days = [].slice.call(grid.querySelectorAll(".day"));
      var cinEl = document.getElementById("check_in"), coutEl = document.getElementById("check_out");
      var summaryText = (document.getElementById("cal-summary") || {}).textContent || "";
      var pickingDeparture = /selected\.\s*Now choose the morning/i.test(summaryText) ||
        (cinEl ? !!(cinEl.value && !(coutEl && coutEl.value)) : !!grid.querySelector(".day.is-arrival") && !grid.querySelector(".day.is-departure"));
      var arrivalIso = "";
      var sm = summaryText.match(/^(\d{1,2} \w+ \d{4}) selected/);
      if (sm) { var sd = new Date(sm[1] + " UTC"); if (!isNaN(sd)) arrivalIso = sd.toISOString().slice(0, 10); }
      if (!arrivalIso && cinEl && cinEl.value && !(coutEl && coutEl.value)) arrivalIso = cinEl.value;
      var arrivalIdx = -1;
      days.forEach(function (d, i) { if (d.classList.contains("is-arrival")) arrivalIdx = i; });
      // Days are not in one list across months, so compare by label dates instead.
      var arrivalLabel = arrivalIdx >= 0 ? (days[arrivalIdx].getAttribute("aria-label") || "").split(",")[0] : "";
      var arrivalTime = arrivalLabel ? Date.parse(arrivalLabel + " UTC") : NaN;
      days.forEach(function (d) {
        if (!d.classList.contains("is-checkout-am")) { d.classList.remove("is-checkout-option"); return; }
        var label = (d.getAttribute("aria-label") || "").split(",")[0];
        var t = Date.parse(label + " UTC");
        var dayIso = "";
        if (!isNaN(t)) { var dd = new Date(t); dayIso = dd.getUTCFullYear() + "-" + String(dd.getUTCMonth() + 1).padStart(2, "0") + "-" + String(dd.getUTCDate()).padStart(2, "0"); }
        var ok = pickingDeparture && (arrivalIso ? dayIso > arrivalIso : (!isNaN(arrivalTime) && !isNaN(t) && t > arrivalTime));
        d.classList.toggle("is-checkout-option", ok);
        if (ok) d.removeAttribute("aria-disabled");
      });
      grid.classList.toggle("is-picking-departure", pickingDeparture);
    }
    new MutationObserver(function () { setTimeout(paint, 0); }).observe(grid, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    paint();
  }

  function init() {
    setupPromo();
    var cal = document.getElementById("calendar");
    var isBook = !!document.getElementById("enquiry-form");
    loadBooked().then(function () {
      if (cal) {
        var anchor = document.querySelector(".cal-panel") || cal.closest(".cal-layout > div") || cal.parentElement;
        var host = anchor.parentElement;
        // The offer card is now in the page HTML (book.html, availability.html) so it paints straight away
        // and the layout does not jump. Only build it here if the page does not already have one.
        if (!document.querySelector(".offer-callout") && !document.body.classList.contains("book-page")) {
          var offer = offerCallout();
          if (anchor.parentElement && anchor.parentElement.classList.contains("cal-layout")) anchor.insertAdjacentElement("afterbegin", offer);
          else anchor.insertAdjacentElement("beforebegin", offer);
        }
        var box = quoteBox("live-quote");
        var enqP = document.getElementById("cal-enquire");
        if (enqP && enqP.parentElement) enqP.parentElement.insertAdjacentElement("afterend", box);
        else cal.append(box);
        var refresh = function () {
          var d = formDates();
          if (!isBook) {
            // availability page: read the chosen range from the summary text fallback via selected classes
            d = availDates();
          }
          renderQuote(box, d[0], d[1], { form: isBook });
          if (isBook) applyTypedBooked();
        };
        if (isBook) {
          ["check_in", "check_out", "guests", "dogs"].forEach(function (id) {
            var el = document.getElementById(id); if (el) { el.addEventListener("change", refresh); el.addEventListener("input", refresh); }
          });
          document.querySelectorAll("[name='pets'], [name='extras']").forEach(function (el) { el.addEventListener("change", refresh); });
          document.querySelectorAll("[data-step], [data-dog]").forEach(function (el) { el.addEventListener("click", function () { setTimeout(refresh, 0); }); });
        }
        if (isBook) {
          watchEstimate(document.getElementById("price-estimate"), function () { var d = formDates(); return [d[0], d[1], dogCount()]; });
        } else {
          watchEstimate(document.getElementById("stay-estimate"), function () { var d = availDates(); return [d[0], d[1], 0]; });
        }
        var grid = document.getElementById("cal-grid");
        if (grid) new MutationObserver(function () { setTimeout(refresh, 0); }).observe(grid, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
        quoteRefreshFn = refresh;
        refresh();
        promoReadyBanner();
        setupPromoUi();
        ensureCancelLink(box);
        setupNextAvailable();
        setupInitialMonth();
        setupCheckoutMornings();
      }
      if (isBook) { setupChauffeurExtra(); setupExtraNote(); moveRates(); setupHeardAbout(); setupConfirmation(); setupTypedBooked(); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupCalendarSwipe); else setupCalendarSwipe();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { setupBreakfast(); init(); }); else { setupBreakfast(); init(); }

  /* Keep the calendar card clear of the sticky header when the page opens on #calendar.
     The "Checking the calendar…" line above the calendar is removed once dates load, which
     pulls the calendar up under the header if the jump was measured before that. Align the
     card itself (its top does not move when that line goes) and re-align if layout shifts,
     unless the visitor has started scrolling themselves. */
  function setupCalendarAnchor() {
    var cal = document.getElementById("calendar");
    if (!cal) return;
    var params = new URLSearchParams(window.location.search);
    var wants = window.location.hash === "#calendar" || params.get("open") === "today";
    if (!wants) return;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    var userMoved = false;
    var mark = function () { userMoved = true; };
    ["wheel", "touchmove", "keydown"].forEach(function (ev) { window.addEventListener(ev, mark, { passive: true }); });
    function card() {
      return document.querySelector(".cal-panel") || cal.closest(".cal-card") || document.querySelector(".cal-card") || cal;
    }
    function align() {
      if (userMoved) return;
      var h = window.location.hash;
      if (h && h !== "#calendar") return;
      if (!h && new URLSearchParams(window.location.search).get("open") !== "today") return;
      var el = card();
      var header = document.querySelector(".site-header");
      var headerH = header ? header.getBoundingClientRect().height : 56;
      var gap = 16;
      var top = el.getBoundingClientRect().top + window.scrollY - headerH - gap;
      if (Math.abs(el.getBoundingClientRect().top - (headerH + gap)) < 2) return;
      window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: "auto" });
    }
    var status = document.getElementById("cal-status");
    if (status) new MutationObserver(function () { setTimeout(align, 30); }).observe(status, { childList: true, characterData: true, subtree: true, attributes: true });
    var grid = document.getElementById("cal-grid");
    if (grid) new MutationObserver(function () { setTimeout(align, 40); }).observe(grid, { childList: true });
    window.addEventListener("load", function () { setTimeout(align, 80); setTimeout(align, 600); setTimeout(align, 1600); setTimeout(align, 3200); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { setTimeout(align, 40); });
    setTimeout(align, 120);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupCalendarAnchor); else setupCalendarAnchor();
})();

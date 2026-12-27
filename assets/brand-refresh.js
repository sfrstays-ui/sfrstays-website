/* SFR Stays · booking upgrades preview (book.html & availability.html).
   Adds: live quote breakdown under the calendar, Winter Midweek Deal (£255 a night, 2 nights or more), "Next available" jump,
   hides "Something else" details until ticked, moves rates below Send enquiry, and a branded
   confirmation screen with an optional WhatsApp button (no automatic WhatsApp redirect).
   Swipe left/right on the calendar grid changes month, same as the arrows. */
(function () {
  "use strict";
  var DEAL_NIGHTLY = 255, DOG_FEE = 25, BREAKFAST_PP = 12, BALANCE_DAYS = 42;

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
  function rate(s) {
    /* Flat direct prices all year (23 Dec 2026): £270 Sunday to Thursday, £297 Friday and Saturday. */
    var d = dow(s);
    return d === 5 || d === 6 ? 297 : 270;
  }
  /* Winter Midweek (Steve, 27 Dec 2026): for stays of 2 or more nights, every Sunday to Thursday night in January to March
     is £255, even when the stay also includes Friday or Saturday nights (those stay £297 a night).
     Outside January to March, Sunday to Thursday is £270 and Friday and Saturday £297. Minimum 2 nights all year. */
  function isWinterMidweek(s) { var d = dow(s), m = Number(s.slice(5, 7)); return m >= 1 && m <= 3 && d !== 5 && d !== 6; }
  function winterNights(nights) { return nights.filter(isWinterMidweek).length; }
  function nightRate(s) { return isWinterMidweek(s) ? DEAL_NIGHTLY : rate(s); }
  /* Lodging total with Winter Midweek applied to each qualifying night; 0 when no Winter Midweek night is in the stay. */
  function dealPrice(nights) {
    return nights.length >= 2 && winterNights(nights) > 0 ? nights.reduce(function (a, n) { return a + nightRate(n); }, 0) : 0;
  }
  /* Minimum stay: 2 nights all year, with no exceptions (Steve, 24 Dec 2026), mirroring the site (main bundle). */
  function minStay(nights) { return 2; }
  function minStayMsg(m) { return "Two nights is the minimum."; }

  /* Booked dates are the union of the Tigh na Beinn app live feed (5 second limit) and the saved availability.json,
     so a night blocked in either source is blocked here. If either source fails, the other still counts. */
  var LIVE_BOOKED_URL = "https://tigh-na-beinn.apps.grok.bot/api/public/booked-dates.json";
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
      readBooked(new URL("availability.json?v=" + Date.now(), document.baseURI).toString(), 0)
    ])
      .then(function (results) {
        var merged = new Set();
        results.forEach(function (j) {
          if (j && Array.isArray(j.booked)) j.booked.forEach(function (d) { if (typeof d === "string") merged.add(d); });
        });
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
      '<p class="offer-sub">Cleaning, linen and the private hot tub included · Book direct by bank transfer</p>';
    return el;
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
  function extras() {
    var form = document.getElementById("enquiry-form"), out = { priced: [], por: [] };
    if (!form) return out;
    form.querySelectorAll("[name='extras']:checked").forEach(function (c) {
      var v = c.value;
      if (/Scottish breakfast/.test(v)) { var n = Math.max(2, guests()); out.priced.push({ label: "Full Scottish breakfast (" + n + " × £12)", amount: n * BREAKFAST_PP }); }
      else out.por.push(v.replace(/\s*\(price on request\)/, ""));
    });
    return out;
  }
  function renderQuote(box, cin, cout, opts) {
    if (!box) return;
    if (!cin || !cout || cout <= cin) { box.hidden = true; box.innerHTML = ""; return; }
    var nights = nightsBetween(cin, cout);
    var need = minStay(nights);
    if (nights.length < need) {
      // Below the minimum stay: show the minimum-stay message only, never a bookable price.
      box.innerHTML = '<p class="lq-kicker">Your quote</p><p class="lq-note lq-minstay">' + minStayMsg(need) + ' Please choose a later departure date.</p>';
      box.hidden = false;
      return;
    }
    var lodging = nights.reduce(function (a, n) { return a + rate(n); }, 0);
    var deal = dealPrice(nights);
    var rows = [];
    if (deal) {
      var wn = winterNights(nights), rest = nights.length - wn;
      if (!rest) {
        rows.push('<div class="lq-row lq-deal"><span>Winter Midweek <small>' + wn + (wn === 1 ? ' night' : ' nights') + ' at £255, Sun–Thu, January to March</small></span><strong>' + money(wn * DEAL_NIGHTLY) + '</strong></div>');
      } else {
        var wk = nights.filter(function (n) { var d = dow(n); return d === 5 || d === 6; }).length;
        var other = rest - wk;
        rows.push('<div class="lq-row lq-deal"><span>Winter Midweek <small>' + wn + ' Sunday–Thursday ' + (wn === 1 ? 'night' : 'nights') + ' at £255, January to March</small></span><strong>' + money(wn * DEAL_NIGHTLY) + '</strong></div>');
        if (wk) rows.push('<div class="lq-row"><span>' + wk + ' Friday–Saturday ' + (wk === 1 ? 'night' : 'nights') + ' <small>at £297</small></span><strong>' + money(wk * 297) + '</strong></div>');
        if (other) rows.push('<div class="lq-row"><span>' + other + ' Sunday–Thursday ' + (other === 1 ? 'night' : 'nights') + ' <small>at £270</small></span><strong>' + money(other * 270) + '</strong></div>');
      }
      lodging = deal;
    } else {
      rows.push('<div class="lq-row"><span>' + nights.length + (nights.length === 1 ? " night" : " nights") + ' <small>' + longDate(cin) + ' – ' + longDate(cout) + '</small></span><strong>' + money(lodging) + '</strong></div>');
    }
    var total = lodging;
    if (opts.form) {
      var dogs = dogCount();
      if (dogs) { var dc = dogs * DOG_FEE; total += dc; rows.push('<div class="lq-row"><span>' + (dogs === 1 ? "1 dog" : dogs + " dogs") + '</span><strong>' + money(dc) + '</strong></div>'); }
      var ex = extras();
      ex.priced.forEach(function (e) { total += e.amount; rows.push('<div class="lq-row"><span>' + e.label + '</span><strong>' + money(e.amount) + '</strong></div>'); });
      if (ex.por.length) rows.push('<p class="lq-note">Price on request, confirmed by email: ' + ex.por.join(", ") + '.</p>');
    }
    rows.push('<div class="lq-row lq-total"><span>Total <small>cleaning included</small></span><strong>' + money(total) + '</strong></div>');
    // Payment: 25% by bank transfer within 48 hours of our quote books the dates; balance due six weeks
    // (42 days) before arrival. Stays arriving within six weeks of today are paid in full to book.
    var balanceDue = addDays(cin, -BALANCE_DAYS);
    if (cin <= addDays(today(), BALANCE_DAYS)) {
      rows.push('<div class="lq-row lq-payfull"><span>Pay in full to book <small>by bank transfer (BACS) within 48 hours of our quote, and before arrival</small></span><strong>' + money(total) + '</strong></div>');
      rows.push('<p class="lq-note">As your stay starts within six weeks, it is paid in full to book. If it isn\'t paid within 48 hours of our quote, the dates are released.</p>');
    } else {
      var toBook = Math.round(total * 25) / 100;
      var balance = Math.round((total - toBook) * 100) / 100;
      rows.push('<div class="lq-row lq-payfull"><span>25% to book <small>by bank transfer (BACS) within 48 hours of our quote</small></span><strong>' + money(toBook) + '</strong></div>');
      rows.push('<div class="lq-row lq-balance"><span>Balance <small>due by ' + longDate(balanceDue) + ', six weeks before arrival</small></span><strong>' + money(balance) + '</strong></div>');
      rows.push('<p class="lq-note">If the 25% isn\'t paid within 48 hours of our quote, the dates are released.</p>');
    }
    rows.push('<p class="lq-note">Estimate. We confirm your exact price by email.</p>');
    box.innerHTML = '<p class="lq-kicker">Your quote</p>' + rows.join("");
    box.hidden = false;
  }

  /* Older estimate line (main bundle) under the form / calendar: keep it to one price with the quote.
     - When a Winter Midweek Deal applies, show the deal price (£255 a night, plus any dog fee) instead of the normal price.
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
    } else if (dealPrice(nights)) {
      var d = Math.max(0, Math.min(2, dogs || 0));
      var dealTag = " · Winter Midweek";
      var base = text.textContent.replace(/ · Winter Midweek$/, "");
      var m = base.match(/^(.*?, .*?): £[\d,.]+(.*)$/);
      if (m) want = m[1] + ": " + money(dealPrice(nights) + d * DOG_FEE) + m[2] + dealTag;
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
      if (ps[0]) ps[0].textContent = "We'll be right back to you with your confirmed quote and simple bank-transfer payment details.";
      if (ps[1]) ps[1].textContent = "Your dates are booked once we receive 25% by bank transfer, or the full amount if your stay starts within six weeks. If you'd like, you can also send the same enquiry on WhatsApp.";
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

  function init() {
    var cal = document.getElementById("calendar");
    var isBook = !!document.getElementById("enquiry-form");
    loadBooked().then(function () {
      if (cal) {
        var anchor = document.querySelector(".cal-panel") || cal.closest(".cal-layout > div") || cal.parentElement;
        var host = anchor.parentElement;
        // The offer card is now in the page HTML (book.html, availability.html) so it paints straight away
        // and the layout does not jump. Only build it here if the page does not already have one.
        if (!document.querySelector(".offer-callout")) {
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
        refresh();
        setupNextAvailable();
      }
      if (isBook) { setupChauffeurExtra(); setupExtraNote(); moveRates(); setupHeardAbout(); setupConfirmation(); setupTypedBooked(); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupCalendarSwipe); else setupCalendarSwipe();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

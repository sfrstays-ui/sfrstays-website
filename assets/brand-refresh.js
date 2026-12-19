/* SFR Stays · booking upgrades preview (book.html & availability.html).
   Adds: live quote breakdown under the calendar, Winter Midweek 3-Night Deal, "Next available" jump,
   hides "Something else" details until ticked, moves rates below Send enquiry, and a branded
   confirmation screen with an optional WhatsApp button (no automatic WhatsApp redirect). */
(function () {
  "use strict";
  var DEAL_PRICE = 650, DEAL_NIGHTS = 3, DOG_FEE = 25, BREAKFAST_PP = 12;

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
    if (s.slice(5) === "12-31") return 405;
    if (braemar(s)) return 405;
    if (offshore(s)) return 378;
    var d = dow(s), wknd = d === 5 || d === 6;
    if (festive(s)) return wknd ? 342 : 315;
    var m = Number(s.slice(5, 7));
    if (m === 7 || m === 8) return wknd ? 355 : 325;
    if (m >= 4 && m <= 10) return wknd ? 324 : 297;
    return wknd ? 285 : lastMinute(s) ? 220 : 240;
  }
  /* Winter Midweek Deal: January to March only. Sunday to Thursday night charged at the £240 winter rate. */
  function isWinterMidweek(s) { var d = dow(s), m = Number(s.slice(5, 7)); return m >= 1 && m <= 3 && d !== 5 && d !== 6 && rate(s) === 240; }
  function dealApplies(nights) { return nights.length === DEAL_NIGHTS && nights.every(isWinterMidweek); }

  function loadBooked() {
    return fetch(new URL("availability.json?v=" + Date.now(), document.baseURI), { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { booked = new Set(j && Array.isArray(j.booked) ? j.booked : []); })
      .catch(function () { booked = new Set(); });
  }

  /* ---------- Offer callout ---------- */
  function offerCallout() {
    var el = document.createElement("div");
    el.className = "offer-callout";
    el.setAttribute("aria-label", "Winter offer");
    el.innerHTML = '<p class="offer-kicker">Winter offer · book direct</p>' +
      '<p class="offer-title">Winter Midweek Escape: 3 nights (Sun–Thu) for £650</p>' +
      '<p class="offer-sub">Save £70 on direct bookings. January to March, Sunday to Thursday nights.</p>';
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
    var lodging = nights.reduce(function (a, n) { return a + rate(n); }, 0);
    var deal = dealApplies(nights);
    var rows = [];
    if (deal) {
      rows.push('<div class="lq-row lq-deal"><span>Winter Midweek 3-Night Deal <small>3 nights, Sun–Thu · was ' + money(lodging) + '</small></span><strong>' + money(DEAL_PRICE) + '</strong></div>');
      rows.push('<p class="lq-saving">Saving £' + (lodging - DEAL_PRICE) + ' on direct bookings</p>');
      lodging = DEAL_PRICE;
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
    var deposit = Math.round(total * 25) / 100;
    var balance = Math.round((total - deposit) * 100) / 100;
    var due = addDays(cin, -42);
    rows.push('<div class="lq-row lq-total"><span>Total <small>cleaning included</small></span><strong>' + money(total) + '</strong></div>');
    if (due > today()) {
      rows.push('<div class="lq-row lq-deposit"><span>25% deposit now <small>by bank transfer, to secure your dates</small></span><strong>' + money(deposit) + '</strong></div>');
      rows.push('<div class="lq-row"><span>Balance <small>due by ' + longDate(due) + ' (6 weeks before arrival)</small></span><strong>' + money(balance) + '</strong></div>');
    } else {
      rows.push('<div class="lq-row lq-deposit"><span>Pay in full <small>booking within 6 weeks of arrival</small></span><strong>' + money(total) + '</strong></div>');
    }
    rows.push('<p class="lq-note">Estimate. We confirm your exact price by email.</p>');
    box.innerHTML = '<p class="lq-kicker">Your quote</p>' + rows.join("");
    box.hidden = false;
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
    document.querySelectorAll("[data-extra-key='something-else']").forEach(function (b) {
      b.addEventListener("click", function () { box.checked = true; setTimeout(function () { sync(false); }, 0); });
    });
    sync(false);
  }

  /* ---------- Move rates below Send enquiry ---------- */
  function moveRates() {
    var rates = document.getElementById("rates"), send = document.querySelector("#enquiry-form .btn-send");
    if (!rates || !send) return;
    var anchor = document.getElementById("form-status") || send;
    anchor.insertAdjacentElement("afterend", rates);
    rates.classList.add("rates-after-send");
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
      if (ps[0]) ps[0].textContent = "We'll be right back to you with your confirmed quote and simple bank-transfer deposit details.";
      if (ps[1]) ps[1].textContent = "Your dates are held only when our reply confirms them. If you'd like, you can also send the same enquiry on WhatsApp.";
      var wa = s.querySelector(".wa-send"); if (wa) { wa.textContent = "Also send on WhatsApp (optional)"; wa.target = "_blank"; }
      s.classList.add("form-success-branded");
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

  function init() {
    var cal = document.getElementById("calendar");
    var isBook = !!document.getElementById("enquiry-form");
    loadBooked().then(function () {
      if (cal) {
        var anchor = document.querySelector(".cal-panel") || cal.closest(".cal-layout > div") || cal.parentElement;
        var host = anchor.parentElement;
        var offer = offerCallout();
        anchor.insertAdjacentElement("beforebegin", offer);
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
        };
        if (isBook) {
          ["check_in", "check_out", "guests", "dogs"].forEach(function (id) {
            var el = document.getElementById(id); if (el) { el.addEventListener("change", refresh); el.addEventListener("input", refresh); }
          });
          document.querySelectorAll("[name='pets'], [name='extras']").forEach(function (el) { el.addEventListener("change", refresh); });
          document.querySelectorAll("[data-step], [data-dog]").forEach(function (el) { el.addEventListener("click", function () { setTimeout(refresh, 0); }); });
        }
        var grid = document.getElementById("cal-grid");
        if (grid) new MutationObserver(function () { setTimeout(refresh, 0); }).observe(grid, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
        refresh();
        setupNextAvailable();
      }
      if (isBook) { setupExtraNote(); moveRates(); setupConfirmation(); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();

/* RNR BIGBIKES — booked dates from the booking script (no customer details).
   Used by the booking form (grey dates in the calendar) and the calendar on each bike page. */
var RNR_AVAIL = (function () {
  var GAP_MIN = 60;   // minutes between one return and the next pick-up (the booking script sends its own setting)
  var items = null, waiting = [], loading = false;

  function load(cb) {
    if (items) { cb(items); return; }
    waiting.push(cb);
    if (loading) return;
    loading = true;
    var api = typeof RNR_BOOKING_API !== "undefined" ? RNR_BOOKING_API : "";
    function done(list) { items = list.concat(blocked()); loading = false; var w = waiting; waiting = []; w.forEach(function (f) { f(items); }); }
    if (!api || !window.fetch) { done([]); return; }
    fetch(api + "?a=availability")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        // Each booking also blocks the gap before pick-up and after return (cleaning, checking, delivery)
        if (j && typeof j.gap === "number") GAP_MIN = j.gap;
        var gap = GAP_MIN * 60000;
        done(((j && j.items) || []).map(function (x) {
          var f = new Date(x.from), t = new Date(x.to);
          return { bike: String(x.bike || ""), from: new Date(f.getTime() - gap), to: new Date(t.getTime() + gap), status: x.status };
        }).filter(function (x) { return !isNaN(x.from) && !isNaN(x.to); }));
      })
      .catch(function () { done([]); });
  }

  // Booked ranges for one bike. id = "z650", label = "Kawasaki Z650 (649cc)"
  // Bikes marked bookedUntil:"YYYY-MM-DD" in assets/bikes.js show as fully booked up to the end of that day (PH time)
  function blocked() {
    if (typeof BIKES === "undefined") return [];
    return BIKES.filter(function (b) { return b.bookedUntil; }).map(function (b) {
      return { bike: b.id, from: new Date(Date.now() - 86400000), to: new Date(b.bookedUntil + "T23:59:59+08:00"), status: "maintenance" };
    }).filter(function (x) { return !isNaN(x.to) && x.to > new Date(); });
  }
  function bookedUntil(b) {
    if (!b || !b.bookedUntil) return null;
    var t = new Date(b.bookedUntil + "T23:59:59+08:00");
    return isNaN(t) || t < new Date() ? null : t;
  }

  function forBike(list, id, label) {
    id = String(id || "").toLowerCase(); label = String(label || "").toLowerCase();
    return (list || []).filter(function (x) {
      var b = x.bike.toLowerCase();
      return (id && b === id) || (label && b && (b === label || label.indexOf(b) === 0 || b.indexOf(label) === 0));
    });
  }

  // Calendar dates/times are Philippine time (the booking script reads them that way), wherever the visitor is.
  function ph(d) { return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()) - 8 * 3600000); }

  // 'full' = the whole day is taken, 'part' = taken for part of the day, '' = free
  function dayState(date, ranges) {
    var s = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - 8 * 3600000), e = new Date(s.getTime() + 86400000), st = "";
    for (var i = 0; i < ranges.length; i++) {
      var r = ranges[i];
      if (r.from < e && s < r.to) {
        if (r.from <= s && r.to >= e) return "full";
        st = "part";
      }
    }
    return st;
  }

  function clashes(ranges, a, b) {   // a, b = picked wall-clock times (Philippine time); returns the bookings in the way
    a = ph(a); b = ph(b);
    return ranges.filter(function (r) { return r.from < b && a < r.to; });
  }
  function clash(ranges, a, b) { return clashes(ranges, a, b).length > 0; }

  /* ---------- wording (always Philippine time) ---------- */
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function php(d) { return new Date(d.getTime() + 8 * 3600000); }   // read with getUTC*
  function tm(d) { var x = php(d), h = x.getUTCHours(), m = x.getUTCMinutes(); return (h % 12 || 12) + (m ? ":" + (m < 10 ? "0" : "") + m : "") + " " + (h < 12 ? "AM" : "PM"); }
  function dt(d) { var x = php(d); return MON[x.getUTCMonth()] + " " + x.getUTCDate() + ", " + tm(d); }
  function dayName(date) { return MON[date.getMonth()] + " " + date.getDate(); }   // a calendar cell's date
  function gapNote() { return GAP_MIN ? " (times include " + (GAP_MIN % 60 ? GAP_MIN + " minutes" : (GAP_MIN === 60 ? "1 hour" : GAP_MIN / 60 + " hours")) + " to prepare the bike between rentals)" : ""; }
  function rangeText(r) { return dt(r.from) + " → " + dt(r.to); }

  // Booked hours on a part-booked day, e.g. "booked until 2 PM" / "booked from 10 AM" / "booked 10 AM – 2 PM"
  function dayHours(date, ranges) {
    var s = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - 8 * 3600000), e = new Date(s.getTime() + 86400000), out = [];
    ranges.forEach(function (r) {
      if (!(r.from < e && s < r.to)) return;
      var a = r.from > s, b = r.to < e;
      out.push(a && b ? "booked " + tm(r.from) + " – " + tm(r.to) : b ? "booked until " + tm(r.to) : "booked from " + tm(r.from));
    });
    return out.join(" and ");
  }
  // One-line message for a tapped day
  function dayMessage(date, ranges) {
    var st = dayState(date, ranges);
    if (st === "full") return { cls: "full", text: "🟥 " + dayName(date) + " is fully booked for this bike. Please pick another date or another bike." };
    if (st === "part") return { cls: "part", text: "🟧 " + dayName(date) + ": " + dayHours(date, ranges) + ". You can only book outside these hours" + gapNote() + " — if your time overlaps, the request won't go through." };
    return { cls: "free", text: "✅ " + dayName(date) + " is available." };
  }

  var today0 = new Date(); today0.setHours(0, 0, 0, 0);
  // Colour a calendar cell: bk-full (red), bk-part (orange), bk-free (green)
  function paintDay(day, ranges) {
    if (day.dateObj < today0) return;
    var st = dayState(day.dateObj, ranges) || "free";
    if (st !== "full" && day.classList.contains("flatpickr-disabled")) return;   // e.g. return days before the pick-up
    day.classList.add("bk-" + st);
  }
  function legend() {
    var d = document.createElement("div");
    d.className = "avail-legend";
    d.innerHTML = '<span><i class="lg-free"></i>Available</span><span><i class="lg-part"></i>Partly booked</span><span><i class="lg-full"></i>Booked</span>';
    return d;
  }

  // Inline calendar on bike pages: <div data-avail-cal="z650" data-label="Kawasaki Z650 (649cc)"></div>
  function renderCals() {
    var els = document.querySelectorAll("[data-avail-cal]");
    if (!els.length || typeof flatpickr === "undefined") return;
    load(function (list) {
      [].forEach.call(els, function (el) {
        var ranges = forBike(list, el.getAttribute("data-avail-cal"), el.getAttribute("data-label"));
        var note = el.parentNode.querySelector(".avail-status");
        var defText = ranges.length ? "Tap a date to check it. Orange days are booked for part of the day; red days are fully booked." : "No bookings yet in the coming weeks — book your dates now!";
        function say(m) { if (note) { note.textContent = m ? m.text : defText; note.className = "avail-status" + (m ? " is-" + m.cls : ""); } }
        flatpickr(el, {
          inline: true, minDate: "today", showMonths: 1, disableMobile: true, clickOpens: false,
          disable: [function (d) { return dayState(d, ranges) === "full"; }],
          onDayCreate: function (dObj, dStr, fp, day) { paintDay(day, ranges); },
          onChange: function (s) { say(s[0] ? dayMessage(s[0], ranges) : null); },
          onReady: function (s, str, fp) {
            fp.calendarContainer.appendChild(legend());
            fp.calendarContainer.addEventListener("click", function (e) {   // booked days can't be selected — still explain them
              var day = e.target.closest(".flatpickr-day.bk-full");
              if (day && day.dateObj) say(dayMessage(day.dateObj, ranges));
            }, true);
          }
        });
        say(null);
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderCals); else renderCals();

  return { load: load, forBike: forBike, dayState: dayState, clash: clash, clashes: clashes, ph: ph,
           dayMessage: dayMessage, gapNote: gapNote, paintDay: paintDay, legend: legend, rangeText: rangeText, bookedUntil: bookedUntil };
})();

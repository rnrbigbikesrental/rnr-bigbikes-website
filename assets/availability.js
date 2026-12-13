/* RNR BIGBIKES — booked dates from the booking script (no customer details).
   Used by the booking form (grey dates in the calendar) and the calendar on each bike page. */
var RNR_AVAIL = (function () {
  var items = null, waiting = [], loading = false;

  function load(cb) {
    if (items) { cb(items); return; }
    waiting.push(cb);
    if (loading) return;
    loading = true;
    var api = typeof RNR_BOOKING_API !== "undefined" ? RNR_BOOKING_API : "";
    function done(list) { items = list; loading = false; var w = waiting; waiting = []; w.forEach(function (f) { f(items); }); }
    if (!api || !window.fetch) { done([]); return; }
    fetch(api + "?a=availability")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        done(((j && j.items) || []).map(function (x) {
          return { bike: String(x.bike || ""), from: new Date(x.from), to: new Date(x.to), status: x.status };
        }).filter(function (x) { return !isNaN(x.from) && !isNaN(x.to); }));
      })
      .catch(function () { done([]); });
  }

  // Booked ranges for one bike. id = "z650", label = "Kawasaki Z650 (649cc)"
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

  function clash(ranges, a, b) {   // a, b = picked wall-clock times (Philippine time)
    a = ph(a); b = ph(b);
    for (var i = 0; i < ranges.length; i++) if (ranges[i].from < b && a < ranges[i].to) return true;
    return false;
  }

  // Inline calendar on bike pages: <div data-avail-cal="z650" data-label="Kawasaki Z650 (649cc)"></div>
  function renderCals() {
    var els = document.querySelectorAll("[data-avail-cal]");
    if (!els.length || typeof flatpickr === "undefined") return;
    load(function (list) {
      [].forEach.call(els, function (el) {
        var ranges = forBike(list, el.getAttribute("data-avail-cal"), el.getAttribute("data-label"));
        flatpickr(el, {
          inline: true, minDate: "today", showMonths: 1, disableMobile: true, clickOpens: false,
          disable: [function (d) { return dayState(d, ranges) === "full"; }],
          onDayCreate: function (dObj, dStr, fp, day) { if (dayState(day.dateObj, ranges) === "part") day.classList.add("bk-part"); }
        });
        var note = el.parentNode.querySelector(".avail-status");
        if (note) note.textContent = ranges.length ? "Grey dates are booked. A dot means booked for part of the day — the time may still work." : "No bookings yet in the coming weeks — book your dates now!";
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderCals); else renderCals();

  return { load: load, forBike: forBike, dayState: dayState, clash: clash, ph: ph };
})();

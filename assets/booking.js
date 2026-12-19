/* RNR BIGBIKES — booking form on rates.html#booking
   Needs: bikes.js, forms.js, destinations.js, availability.js, flatpickr (loaded before this file). */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  if (!$("bkName")) return;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function setErr(id, msg) {
    var el = $(id), f = el && el.closest(".field");
    if (!f) return;
    var e = f.querySelector(".fld-err");
    if (!e) { e = document.createElement("div"); e.className = "fld-err"; e.setAttribute("role", "alert"); f.appendChild(e); }
    e.textContent = msg || "";
    f.classList.toggle("has-err", !!msg);
  }

  /* ---------- type-to-search lists (long dropdowns are hard to scroll on phones) ---------- */
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9+]+/g, " ").trim(); }
  // inp + list: a text box with a list under it. find(text) → { rows:[{html}], active, msg }. onPick(row).
  function searchList(inp, list, find, onPick, onClose) {
    var rows = [], active = -1;
    function highlight() {
      var lis = list.querySelectorAll("li[data-k]");
      for (var k = 0; k < lis.length; k++) lis[k].classList.toggle("on", k === active);
      var li = lis[active];
      if (!li) { inp.removeAttribute("aria-activedescendant"); return; }
      inp.setAttribute("aria-activedescendant", li.id);
      if (li.offsetTop < list.scrollTop) list.scrollTop = li.offsetTop;
      else if (li.offsetTop + li.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = li.offsetTop + li.offsetHeight - list.clientHeight;
    }
    function render() {
      var r = find(inp.value);
      rows = r.rows || [];
      active = r.active != null ? r.active : (rows.length && inp.value.trim() ? 0 : -1);
      list.innerHTML = rows.map(function (x, k) {
        return '<li role="option" id="' + list.id + "-" + k + '" data-k="' + k + '"' + (x.sel ? ' aria-selected="true"' : "") + ">" + x.html + "</li>";
      }).join("") + (r.msg ? '<li class="combo-none">' + esc(r.msg) + "</li>" : "");
      list.scrollTop = 0;
      open();
      highlight();
    }
    function open() { if (!list.innerHTML) return close(); list.hidden = false; inp.setAttribute("aria-expanded", "true"); }
    function close() { list.hidden = true; inp.setAttribute("aria-expanded", "false"); }
    function pick(k) { var x = rows[k]; if (!x) return; close(); onPick(x); }
    inp.addEventListener("input", render);
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (list.hidden) return render();
        if (!rows.length) return;
        active = e.key === "ArrowDown" ? Math.min(rows.length - 1, active + 1) : Math.max(0, active - 1);
        highlight();
      } else if (e.key === "Enter") {
        if (!list.hidden && active >= 0) { e.preventDefault(); pick(active); }
      } else if (e.key === "Escape") {
        if (!list.hidden) { e.preventDefault(); close(); if (onClose) onClose(); }
      }
    });
    inp.addEventListener("blur", function () {
      setTimeout(function () { if (document.activeElement !== inp) { close(); if (onClose) onClose(); } }, 150);
    });
    list.addEventListener("mousedown", function (e) { e.preventDefault(); });   // keep the typing box focused
    list.addEventListener("click", function (e) { var li = e.target.closest("li[data-k]"); if (li) pick(Number(li.getAttribute("data-k"))); });
    return { render: render, close: close };
  }
  // Put a type-to-search box in front of a <select>. The select stays (hidden) and still holds the value.
  function comboSelect(sel, o) {
    o = o || {};
    var wrap = document.createElement("div"); wrap.className = "combo";
    var inp = document.createElement("input");
    inp.type = "text"; inp.className = "combo-in"; inp.id = sel.id + "Q"; inp.autocomplete = "off"; inp.spellcheck = false;
    inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list"); inp.setAttribute("aria-expanded", "false");
    var list = document.createElement("ul"); list.className = "combo-list"; list.id = sel.id + "List"; list.setAttribute("role", "listbox"); list.hidden = true;
    inp.setAttribute("aria-controls", list.id);
    var label = document.querySelector('label[for="' + sel.id + '"]');
    if (label) label.htmlFor = inp.id; else inp.setAttribute("aria-label", sel.getAttribute("aria-label") || "");
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(inp); wrap.appendChild(list); wrap.appendChild(sel);
    sel.classList.add("combo-src"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true");
    function shown(op) { return o.short ? o.short(op.text) : op.text; }
    function current() { var op = sel.options[sel.selectedIndex]; return op && op.value !== "" ? op : null; }
    function sync() {
      var op = current();
      inp.value = op ? shown(op) : "";
      inp.disabled = sel.disabled;
      inp.placeholder = sel.disabled ? (o.waiting || (sel.options[0] ? sel.options[0].text : "")) : (o.placeholder || "Tap, then type to search");
    }
    var box = searchList(inp, list, function (q) {
      var nq = norm(q), words = nq ? nq.split(" ") : [], out = [], cur = sel.selectedIndex;
      for (var i = 0; i < sel.options.length; i++) {
        var op = sel.options[i]; if (op.value === "") continue;
        var t = norm(op.text);
        if (words.every(function (w) { return t.indexOf(w) >= 0; })) out.push({ i: i, first: nq ? (t.indexOf(nq) === 0 ? 2 : (t.indexOf(" " + nq) >= 0 ? 1 : 0)) : 0 });
      }
      if (nq) out.sort(function (a, b) { return (b.first - a.first) || (a.i - b.i); });
      var MAX = 400, more = out.length > MAX;
      out = out.slice(0, MAX);
      var rows = out.map(function (x) { return { i: x.i, sel: x.i === cur, html: esc(sel.options[x.i].text) }; });
      var act = null;
      if (!nq) rows.forEach(function (r, k) { if (r.sel) act = k; });
      return { rows: rows, active: act, msg: !rows.length ? (o.none || "No match. Check the spelling.") : (more ? "Keep typing to narrow it down…" : "") };
    }, function (row) {
      sel.selectedIndex = row.i;
      inp.value = shown(sel.options[row.i]);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      sync();
    }, sync);
    inp.addEventListener("focus", function () {
      var op = current();
      inp.value = "";
      inp.placeholder = op ? shown(op) + " (type to change)" : (o.placeholder || "Type to search");
      box.render();
      var on = list.querySelector('[aria-selected="true"]');
      if (on) list.scrollTop = Math.max(0, on.offsetTop - 60);
    });
    inp.addEventListener("click", function () { if (list.hidden) box.render(); });
    sel._sync = sync; sel._combo = inp;
    sync();
    return sync;
  }

  /* ---------- bikes dropdown (+ ?bike=z650 from the bike pages) ---------- */
  var sel = $("bkBike");
  BIKES.forEach(function (b) {
    var o = document.createElement("option");
    o.value = b.brand + " " + b.name;
    o.textContent = b.brand + " " + b.name + (rnrBookedNote(b) ? " — " + rnrBookedNote(b).replace("Fully", "fully") : "");
    o.dataset.id = b.id;
    sel.appendChild(o);
  });
  var want = (location.search.match(/[?&]bike=([a-z0-9-]+)/) || [])[1];
  if (want) for (var i = 0; i < sel.options.length; i++) if (sel.options[i].dataset.id === want) { sel.selectedIndex = i; break; }
  function bikeId() { var o = sel.options[sel.selectedIndex]; return (o && o.dataset.id) || ""; }

  /* ---------- auto-capitalise names and addresses ---------- */
  function smartCaps(s) {
    return String(s || "").replace(/\s+/g, " ").trim().split(" ").map(function (w) {
      if (/^(ii|iii|iv|vi|vii|viii|ix|jr\.?|sr\.?)$/i.test(w)) return /^(jr|sr)/i.test(w) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w.toUpperCase();
      if (w !== w.toLowerCase() && w !== w.toUpperCase()) return w;          // mixed case (McDonald): keep as typed
      return w.toLowerCase().replace(/(^|[-'’(.\/])(\S)/g, function (m, a, b) { return a + b.toUpperCase(); });
    }).join(" ");
  }
  ["bkName", "bkStreet", "bkDestOther", "bkAddress"].forEach(function (id) {
    var el = $(id); if (el) el.addEventListener("blur", function () { el.value = smartCaps(el.value); });
  });

  /* ---------- phone with country code ---------- */
  var CC = [["+63", "🇵🇭 +63 Philippines"], ["+81", "🇯🇵 +81 Japan"], ["+82", "🇰🇷 +82 Korea"], ["+1", "🇺🇸 +1 USA / Canada"],
    ["+44", "🇬🇧 +44 UK"], ["+61", "🇦🇺 +61 Australia"], ["+86", "🇨🇳 +86 China"], ["+852", "🇭🇰 +852 Hong Kong"], ["+886", "🇹🇼 +886 Taiwan"],
    ["+65", "🇸🇬 +65 Singapore"], ["+60", "🇲🇾 +60 Malaysia"], ["+62", "🇮🇩 +62 Indonesia"], ["+66", "🇹🇭 +66 Thailand"], ["+84", "🇻🇳 +84 Vietnam"],
    ["+91", "🇮🇳 +91 India"], ["+971", "🇦🇪 +971 UAE"], ["+966", "🇸🇦 +966 Saudi Arabia"], ["+33", "🇫🇷 +33 France"], ["+49", "🇩🇪 +49 Germany"],
    ["+39", "🇮🇹 +39 Italy"], ["+34", "🇪🇸 +34 Spain"], ["+31", "🇳🇱 +31 Netherlands"], ["+64", "🇳🇿 +64 New Zealand"], ["other", "🌐 Other (type +code)"]];
  var ccSel = $("bkCC");
  CC.forEach(function (c) { var o = document.createElement("option"); o.value = c[0]; o.textContent = c[1]; ccSel.appendChild(o); });
  comboSelect(ccSel, { placeholder: "Type a country", short: function (t) { return t.replace(/^(\S+ \+\d+).*$/, "$1").replace(/^(\S+ Other).*$/, "$1"); } });
  ccSel.addEventListener("change", function () {
    $("bkPhone").placeholder = ccSel.value === "+63" ? "917 123 4567" : (ccSel.value === "other" ? "+code number" : "Phone number");
  });
  function phoneValue() {
    var cc = ccSel.value, raw = $("bkPhone").value, d = raw.replace(/\D/g, "");
    if (cc === "+63") { d = d.replace(/^63/, "").replace(/^0/, ""); return /^9\d{9}$/.test(d) ? "0" + d : null; }
    if (cc === "other") { var m = raw.replace(/[\s().-]/g, ""); return /^\+\d{7,15}$/.test(m) ? m : null; }
    d = d.replace(/^0/, "");
    return d.length >= 6 && d.length <= 14 ? cc + " " + d : null;
  }
  $("bkPhone").addEventListener("blur", function () {
    if (!$("bkPhone").value) return setErr("bkPhone", "");
    setErr("bkPhone", phoneValue() ? "" : (ccSel.value === "+63" ? "Enter a PH mobile number, e.g. 0917 123 4567." : "Please check the number."));
  });

  /* ---------- email: format + typo check ---------- */
  var DOMAINS = ["gmail.com", "yahoo.com", "yahoo.com.ph", "outlook.com", "hotmail.com", "icloud.com", "live.com", "ymail.com", "me.com",
    "proton.me", "protonmail.com", "aol.com", "msn.com", "naver.com", "daum.net", "qq.com", "163.com", "yahoo.co.jp", "gmx.de", "mail.com"];
  function lev(a, b) {
    var m = [], i, j;
    for (i = 0; i <= b.length; i++) m[i] = [i];
    for (j = 0; j <= a.length; j++) m[0][j] = j;
    for (i = 1; i <= b.length; i++) for (j = 1; j <= a.length; j++)
      m[i][j] = Math.min(m[i - 1][j - 1] + (b.charAt(i - 1) === a.charAt(j - 1) ? 0 : 1), m[i][j - 1] + 1, m[i - 1][j] + 1);
    return m[b.length][a.length];
  }
  function emailOk(v) { return /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(v) && v.indexOf("..") < 0; }
  function emailSuggest(v) {
    var p = v.split("@"); if (p.length !== 2) return "";
    var dom = p[1].toLowerCase(); if (DOMAINS.indexOf(dom) >= 0) return "";
    var best = "", bd = 3;
    DOMAINS.forEach(function (d) { var x = lev(dom, d); if (x < bd) { bd = x; best = d; } });
    return best && bd <= 2 ? p[0] + "@" + best : "";
  }
  function checkEmail() {
    var el = $("bkEmail"), v = el.value.trim().toLowerCase(), hint = $("bkEmailHint");
    el.value = v; hint.innerHTML = "";
    if (!v) { setErr("bkEmail", ""); return false; }
    if (!emailOk(v)) { setErr("bkEmail", "That email doesn't look right — please check it."); return false; }
    setErr("bkEmail", "");
    var s = emailSuggest(v);
    if (s) {
      hint.innerHTML = 'Did you mean <button type="button" class="link-btn">' + esc(s) + "</button>?";
      hint.querySelector("button").onclick = function () { el.value = s; hint.innerHTML = ""; };
    }
    return true;
  }
  $("bkEmail").addEventListener("blur", checkEmail);

  /* ---------- dates, days and booked dates ---------- */
  var ranges = [];
  function refreshRanges() {
    ranges = RNR_AVAIL.forBike(window._rnrAvail || [], bikeId(), sel.value);
    if (fpPick) fpPick.redraw(); if (fpRet) fpRet.redraw();
    checkClash(); pickedNote();
  }
  function dayDisabled(d) { return !!bikeId() && RNR_AVAIL.dayState(d, ranges) === "full"; }
  function dayCreate(dObj, dStr, fp, day) { if (bikeId()) RNR_AVAIL.paintDay(day, ranges); }
  // Note under the dates: what is booked on a tapped / picked day
  function dayNote(m) {
    var n = $("bkDayNote");
    if (!m) { n.style.display = "none"; return; }
    n.textContent = m.text; n.className = "field full avail-status is-" + m.cls; n.style.display = "block";
  }
  function pickedNote() {   // show the orange-day hours for the picked days (red never gets picked)
    if (!bikeId()) { dayNote(null); return; }
    var p = fpPick && fpPick.selectedDates[0], r = fpRet && fpRet.selectedDates[0], m = null;
    [p, r].forEach(function (d) { if (d && !m && RNR_AVAIL.dayState(d, ranges) === "part") m = RNR_AVAIL.dayMessage(d, ranges); });
    dayNote(m);
  }
  function calReady(s, str, fp) {
    fp.calendarContainer.appendChild(RNR_AVAIL.legend());
    fp.calendarContainer.addEventListener("click", function (e) {   // booked days can't be picked — still say why
      var day = e.target.closest(".flatpickr-day.bk-full");
      if (day && day.dateObj) dayNote(RNR_AVAIL.dayMessage(day.dateObj, ranges));
    }, true);
  }
  var fpPick = null, fpRet = null;
  if (typeof flatpickr !== "undefined") {
    var opts = { enableTime: true, dateFormat: "Y-m-d h:i K", minDate: "today", minuteIncrement: 30, disableMobile: true,
      disable: [dayDisabled], onDayCreate: dayCreate, onReady: calReady, onChange: function () { updDays(); checkClash(); pickedNote(); } };
    fpRet = flatpickr("#bkReturn", opts);
    fpPick = flatpickr("#bkPick", Object.assign({}, opts, { onChange: function (s) {
      if (s[0] && fpRet) { fpRet.set("minDate", s[0]); if (fpRet.selectedDates[0] && fpRet.selectedDates[0] <= s[0]) fpRet.clear(); }
      updDays(); checkClash(); pickedNote();
    } }));
  }
  function dates() {
    var p = fpPick && fpPick.selectedDates[0], r = fpRet && fpRet.selectedDates[0];
    return p && r && r > p ? [p, r] : null;
  }
  function updDays() {
    var d = dates(), out = $("bkDays"), note = $("bkDaysNote");
    if (!d) { out.value = ""; note.textContent = ""; estimate(); return; }
    var hrs = (RNR_AVAIL.ph(d[1]) - RNR_AVAIL.ph(d[0])) / 36e5, days = Math.max(1, Math.floor(hrs / 24)),
        extra = hrs < 24 ? 0 : Math.ceil(hrs - days * 24 - 1e-9);
    out.value = days;
    note.textContent = hrs < 24 ? "Less than 24 hours counts as 1 day." :
      (extra ? days + (days > 1 ? " days" : " day") + " + " + extra + (extra > 1 ? " hours" : " hour") + " extension (charged per hour)." : "");
    route();
  }
  // Bikes that are free for the picked dates (same engine class first) — shown under the "Not available" box
  function freeBikes(d) {
    var box = $("bkClashAlts"); if (!box) return;
    box.innerHTML = "";
    if (!d) return;
    var cur = BIKES.filter(function (x) { return x.id === bikeId(); })[0], list = window._rnrAvail || [];
    var free = BIKES.filter(function (b) {
      if (b.id === bikeId() || !b.rates || !b.rates.length) return false;
      var t = RNR_AVAIL.bookedUntil(b); if (t && t > RNR_AVAIL.ph(d[0])) return false;
      return !RNR_AVAIL.clashes(RNR_AVAIL.forBike(list, b.id, b.brand + " " + b.name), d[0], d[1]).length;
    });
    if (cur) free.sort(function (a, b) { return (b.klass === cur.klass) - (a.klass === cur.klass); });
    if (!free.length) { box.appendChild(document.createTextNode("All other bikes are booked on these dates too — please try other dates or chat with us.")); return; }
    var p = document.createElement("p"); p.innerHTML = "✅ <b>You can pick these motorcycles</b> &mdash; they're free on your dates. Tap one to switch:";
    var row = document.createElement("div"); row.className = "bk-alts";
    free.slice(0, 8).forEach(function (b) {
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "chip-btn";
      btn.textContent = b.brand + " " + b.name;
      btn.onclick = function () { sel.value = b.brand + " " + b.name; refreshRanges(); estimate(); depositNote(); sel.scrollIntoView({ block: "center" }); };
      row.appendChild(btn);
    });
    box.appendChild(p); box.appendChild(row);
  }
  function checkClash() {   // true = the picked dates overlap a booking of this bike
    var d = dates(), w = $("bkClash"), hits = d && bikeId() ? RNR_AVAIL.clashes(ranges, d[0], d[1]) : [];
    if (hits.length) $("bkClashText").innerHTML = "⛔ <b>Not available:</b> this bike is already booked <b>" +
      hits.map(RNR_AVAIL.rangeText).join("</b> and <b>") + "</b>" + RNR_AVAIL.gapNote() + ". Please change your pick-up / return time or choose another bike &mdash; the request can't be sent with these dates.";
    w.style.display = hits.length ? "block" : "none";
    freeBikes(hits.length ? d : null);
    return hits.length > 0;
  }
  function depositNote() {
    var b = BIKES.filter(function (x) { return x.id === bikeId(); })[0], dep = rnrDeposit(b), n = $("bkDeposit");
    if (!n) return;
    n.innerHTML = dep ? "🔒 <b>Security deposit for this bike: ₱" + dep.std.toLocaleString("en-US") + "</b> (₱" + dep.pp.toLocaleString("en-US") +
      " with a valid Philippine passport, local citizens only). Paid in person at pick-up and refunded when you return the bike." : "";
  }
  sel.addEventListener("change", function () { refreshRanges(); estimate(); depositNote(); });
  depositNote();
  RNR_AVAIL.load(function (list) { window._rnrAvail = list; refreshRanges(); });

  /* ---------- destinations (multi-select, road km from the shop) ---------- */
  var chosen = [];   // ids
  var DMAP = {}; RNR_DESTS.forEach(function (d) { DMAP[d.id] = d; });
  function buildDestList(filter) {
    filter = (filter || "").toLowerCase();
    var html = '<label class="dest-opt"><input type="checkbox" value="metro"' + (chosen.indexOf("metro") >= 0 ? " checked" : "") + '> Within Metro Manila <small>city riding</small></label>';
    var areas = [];
    RNR_DESTS.forEach(function (d) { if (areas.indexOf(d.area) < 0) areas.push(d.area); });
    areas.forEach(function (a) {
      var list = RNR_DESTS.filter(function (d) { return d.area === a && (!filter || (d.name + " " + d.area).toLowerCase().indexOf(filter) >= 0); });
      if (!list.length) return;
      html += '<div class="dest-area">' + esc(a) + "</div>" + list.map(function (d) {
        return '<label class="dest-opt"><input type="checkbox" value="' + d.id + '"' + (chosen.indexOf(d.id) >= 0 ? " checked" : "") + "> " +
          esc(d.name) + " <small>≈ " + RNR_DEST_KM[0][d.i] + " km</small></label>";
      }).join("");
    });
    $("bkDestList").innerHTML = html;
  }
  $("bkDestList").addEventListener("change", function (e) {
    var v = e.target.value; if (!v) return;
    if (e.target.checked) { if (chosen.indexOf(v) < 0) chosen.push(v); } else chosen = chosen.filter(function (x) { return x !== v; });
    drawChips(); route();
  });
  $("bkDestBtn").addEventListener("click", function () {
    var p = $("bkDestPanel"), open = p.hasAttribute("hidden");
    if (open) { p.removeAttribute("hidden"); buildDestList($("bkDestSearch").value); $("bkDestSearch").focus(); } else p.setAttribute("hidden", "");
    $("bkDestBtn").setAttribute("aria-expanded", open ? "true" : "false");
  });
  $("bkDestSearch").addEventListener("input", function () { buildDestList(this.value); });
  document.addEventListener("click", function (e) {
    var p = $("bkDestPanel");
    if (!p.hasAttribute("hidden") && !e.target.closest(".dest-pick")) { p.setAttribute("hidden", ""); $("bkDestBtn").setAttribute("aria-expanded", "false"); }
  });
  function destName(id) { return id === "metro" ? "Within Metro Manila" : DMAP[id].name; }
  function drawChips() {
    $("bkDestChips").innerHTML = chosen.map(function (id) {
      return '<span class="dest-chip">' + esc(destName(id)) + ' <button type="button" data-x="' + id + '" aria-label="Remove">×</button></span>';
    }).join("");
    $("bkDestBtn").textContent = chosen.length ? chosen.length + " selected — tap to change ▾" : "Select destination/s ▾";
  }
  $("bkDestChips").addEventListener("click", function (e) {
    var x = e.target.getAttribute("data-x"); if (!x) return;
    chosen = chosen.filter(function (c) { return c !== x; }); drawChips(); route();
    if (!$("bkDestPanel").hasAttribute("hidden")) buildDestList($("bkDestSearch").value);
  });
  // Shortest loop: shop → all chosen places → shop (exact for up to 7 stops)
  function bestLoop(idx) {
    var K = RNR_DEST_KM, best = null, bestKm = Infinity;
    function cost(order) { var km = 0, prev = 0; order.forEach(function (i) { km += K[prev][i]; prev = i; }); return km + K[prev][0]; }
    if (idx.length <= 7) {
      (function perm(a, n) {
        if (n === a.length) { var c = cost(a); if (c < bestKm) { bestKm = c; best = a.slice(); } return; }
        for (var i = n; i < a.length; i++) { var t = a[n]; a[n] = a[i]; a[i] = t; perm(a, n + 1); t = a[n]; a[n] = a[i]; a[i] = t; }
      })(idx.slice(), 0);
    } else {
      var left = idx.slice(), cur = 0; best = [];
      while (left.length) { left.sort(function (x, y) { return K[cur][x] - K[cur][y]; }); cur = left.shift(); best.push(cur); }
      bestKm = cost(best);
    }
    return { order: best, km: bestKm };
  }
  var routeKm = "";
  function route() {
    var idx = chosen.filter(function (id) { return id !== "metro"; }).map(function (id) { return DMAP[id].i; });
    var out = $("bkRoute");
    if (!idx.length) { routeKm = ""; out.innerHTML = ""; estimate(); return; }
    var r = bestLoop(idx), byI = {}; RNR_DESTS.forEach(function (d) { byI[d.i] = d; });
    routeKm = r.km;
    var days = Number($("bkDays").value) || 0;
    out.innerHTML = "🧭 <b>Estimated route:</b> Shop → " + r.order.map(function (i) { return esc(byI[i].name.split(" (")[0]); }).join(" → ") +
      " → Shop ≈ <b>" + r.km + " km</b> round trip" + (days ? " (≈ " + Math.round(r.km / days) + " km/day)" : "") +
      '.<br><small>Most rates include a daily km allowance (150 or 250 km/day); some bikes are unlimited km. Extra km beyond the allowance are charged per km — see Excess Usage above. Distances are estimates.</small>';
    estimate();
  }

  /* ---------- price estimate (rental + km over + extension hours + helmets/jackets) ---------- */
  function peso(n) { return "₱" + Math.round(n).toLocaleString("en-US"); }
  var lastEstimate = 0;
  function estimate() {
    var box = $("bkEstimate"); if (!box) return;
    var d = dates(), b = BIKES.filter(function (x) { return x.id === bikeId(); })[0];
    var e = d && b ? rnrEstimate(b, (RNR_AVAIL.ph(d[1]) - RNR_AVAIL.ph(d[0])) / 36e5, routeKm, $("bkHelmets").value, $("bkJackets").value) : null;
    lastEstimate = e ? e.total : 0;
    if (!e) { box.hidden = true; box.innerHTML = ""; return; }
    var rows = [[e.days + (e.days > 1 ? " days" : " day") + " × " + peso(e.dayRate) + " <small>(" + esc(e.pkg) + ")</small>", e.rental]];
    if (e.extraH) rows.push([e.extraH + (e.extraH > 1 ? " hours" : " hour") + " extension × " + peso(e.hrRate), e.extFee]);
    if (e.kmOver) rows.push(["≈ " + e.kmOver + " km over the allowance × " + peso(e.kmRate), e.kmFee]);
    var gearN = e.helmets + e.jackets, gearWhat = [e.helmets ? e.helmets + (e.helmets > 1 ? " helmets" : " helmet") : "", e.jackets ? e.jackets + (e.jackets > 1 ? " jackets" : " jacket") : ""].filter(Boolean).join(" + ");
    if (gearN) rows.push([gearWhat + " × " + peso(e.gearRate) + "/day × " + e.days + (e.helmets ? " <small>(free balaclava)</small>" : ""), e.gearFee]);
    var gloves = Math.max(0, Math.round(Number($("bkGloves").value) || 0)), dep = rnrDeposit(b);
    var resv = e.days * 1000 + e.gearFee;
    box.innerHTML = '<div class="est-h">💰 Estimated Rental Cost</div>' +
      rows.map(function (r) { return '<div class="est-row"><span>' + r[0] + '</span><b>' + peso(r[1]) + '</b></div>'; }).join("") +
      '<div class="est-row est-total"><span>Estimate</span><b>' + peso(e.total) + '</b></div>' +
      (gloves ? '<div class="est-row est-sub"><span>' + gloves + ' pair' + (gloves > 1 ? 's' : '') + ' of gloves</span><b>price on request</b></div>' : '') +
      '<div class="est-row est-sub"><span>Reservation to pay once we confirm <small>(₱1,000/day' + (gearN ? ' + riding gear, paid in advance' : '') + ')</small></span><b>' + peso(resv) + '</b></div>' +
      (dep ? '<div class="est-row est-sub"><span>Security deposit at pick-up <small>(refundable · ' + peso(dep.pp) + ' with a PH passport)</small></span><b>' + peso(dep.std) + '</b></div>' : '') +
      '<small>Plus delivery / pick-up fee if any. Vouchers are taken off in your quote. ' +
      (routeKm ? "Km are estimated from your route." : "Add your destination for a km estimate.") + ' We confirm the final amount before you pay.</small>';
    box.hidden = false;
  }
  ["bkHelmets", "bkJackets", "bkGloves"].forEach(function (id) { $(id).addEventListener("input", estimate); });
  drawChips();

  /* ---------- delivery address: quick find, province → city → barangay → ZIP, map pin ---------- */
  var addrIndex = null, provData = null, provCache = {}, provSeq = 0;
  function getJSON(url, cb) { fetch(url).then(function (r) { return r.json(); }).then(cb).catch(function () { cb(null); }); }
  function opt(v, t) { var o = document.createElement("option"); o.value = v; o.textContent = t; return o; }
  function fillSelect(el, first, items) { el.innerHTML = ""; el.appendChild(opt("", first)); items.forEach(function (x) { el.appendChild(opt(x[0], x[1])); }); el.disabled = !items.length; if (el._sync) el._sync(); }
  function cityLabel(n) { return n.replace(/^City of (.+)$/, "$1 City").replace(/^Science City of (.+)$/, "$1 (Science City)"); }
  comboSelect($("bkProv"), { placeholder: "Type a province", waiting: "Loading…" });
  comboSelect($("bkCity"), { placeholder: "Type a city / municipality", waiting: "Choose a province first" });
  comboSelect($("bkBrgy"), { placeholder: "Type a barangay", waiting: "Choose a city first" });
  function loadIndex(cb) {
    if (addrIndex) return cb && cb();
    getJSON("assets/address/index.json", function (j) {
      if (addrIndex) return cb && cb();
      addrIndex = j || [];
      fillSelect($("bkProv"), "— Province —", addrIndex.map(function (p) { return [p.id, p.n]; }));
      if (!j) setErr("bkProv", "Couldn't load the list — please type your full address in Notes.");
      if (cb) cb();
    });
  }
  function loadProv(id, cb) {
    if (provCache[id]) return cb(provCache[id]);
    getJSON("assets/address/" + id + ".json", function (d) { if (d) provCache[id] = d; cb(d); });
  }
  function showAddress() {
    var need = $("bkDelivery").value !== "No";
    $("bkAddrBlock").hidden = !need;
    $("bkHomeAddr").hidden = need;
    if (need) { loadIndex(); loadMap(); }
  }
  $("bkDelivery").addEventListener("change", showAddress);
  function setProv(id, cb) {
    provData = null; fillSelect($("bkCity"), "— City / Municipality —", []); fillSelect($("bkBrgy"), "— Barangay —", []); $("bkZip").value = "";
    var seq = ++provSeq;
    if (!id) return;
    loadProv(id, function (d) {
      if (seq !== provSeq) return;
      provData = d;
      if (d) fillSelect($("bkCity"), "— City / Municipality —", d.cities.map(function (c, i) { return [String(i), cityLabel(c.n)]; }));
      if (cb) cb();
    });
  }
  $("bkProv").addEventListener("change", function () { setErr("bkProv", ""); setProv(this.value); });
  function city() { return provData && provData.cities[Number($("bkCity").value)]; }
  function cityChanged() {
    var c = $("bkCity").value !== "" && city();
    fillSelect($("bkBrgy"), "— Barangay —", c ? c.b.map(function (b) { var n = Array.isArray(b) ? b[0] : b; return [n, n]; }) : []);
    $("bkZip").value = c ? c.z : "";
  }
  function brgyChanged() {
    var c = city(); if (!c) return;
    var hit = c.b.filter(function (b) { return Array.isArray(b) && b[0] === $("bkBrgy").value; })[0];
    $("bkZip").value = hit ? hit[1] : c.z;
  }
  $("bkCity").addEventListener("change", function () { setErr("bkCity", ""); cityChanged(); autoPin(); });
  $("bkBrgy").addEventListener("change", function () { setErr("bkBrgy", ""); brgyChanged(); autoPin(); });
  $("bkStreet").addEventListener("change", autoPin);
  function fullAddress() {
    var c = city(), prov = provData ? provData.p : "", mark = $("bkLandmark").value.replace(/\s+/g, " ").trim();
    return [smartCaps($("bkStreet").value), $("bkBrgy").value ? "Brgy. " + $("bkBrgy").value : "", c ? cityLabel(c.n) : "", prov].filter(Boolean).join(", ") +
      ($("bkZip").value ? " " + $("bkZip").value.trim() : "") + (mark ? " · Landmark: " + mark : "");
  }

  // Quick find: type a barangay or city from any province on our list; picking one fills Province, City, Barangay and ZIP.
  var areaRows = null, areaLoading = false;
  function buildArea() {
    if (areaRows || areaLoading) return;
    areaLoading = true;
    loadIndex(function () {
      var left = addrIndex.length, rows = [];
      if (!left) { areaRows = []; areaLoading = false; return; }
      addrIndex.forEach(function (p) {
        loadProv(p.id, function (d) {
          if (d) d.cities.forEach(function (c, ci) {
            var town = cityLabel(c.n);
            rows.push({ p: p.id, c: ci, b: "", name: town, where: p.n, n: norm(town), all: norm(town + " " + p.n), city: 1 });
            c.b.forEach(function (b) {
              var bn = Array.isArray(b) ? b[0] : b;
              rows.push({ p: p.id, c: ci, b: bn, name: bn, where: town + ", " + p.n, n: norm(bn), all: norm(bn + " " + town + " " + p.n), city: 0 });
            });
          });
          if (--left === 0) { areaRows = rows; areaLoading = false; if (document.activeElement === $("bkArea") && $("bkArea").value) area.render(); }
        });
      });
    });
  }
  var area = searchList($("bkArea"), $("bkAreaList"), function (q) {
    var nq = norm(q);
    if (nq.length < 2) return { rows: [], msg: q.trim() ? "Keep typing…" : "" };
    if (!areaRows) { buildArea(); return { rows: [], msg: "Loading the list…" }; }
    var words = nq.split(" "), hits = [];
    for (var i = 0; i < areaRows.length && hits.length < 2000; i++) {
      var r = areaRows[i];
      if (words.every(function (w) { return r.all.indexOf(w) >= 0; }))
        hits.push({ r: r, score: (r.n.indexOf(nq) === 0 ? 4 : r.n.indexOf(nq) >= 0 ? 2 : 0) + r.city });
    }
    hits.sort(function (a, b) { return (b.score - a.score) || (a.r.name.length - b.r.name.length); });
    var rows = hits.slice(0, 40).map(function (h) {
      return { r: h.r, html: "<b>" + esc(h.r.name) + "</b><small>" + (h.r.city ? "City / Municipality · " : "") + esc(h.r.where) + "</small>" };
    });
    return { rows: rows, msg: rows.length ? "" : "Not found. Check the spelling, or fill in the boxes below." };
  }, function (row) { chooseArea(row.r); });
  $("bkArea").addEventListener("focus", buildArea);
  function chooseArea(r) {
    $("bkArea").value = r.b ? r.name + ", " + r.where : r.name + ", " + r.where;
    loadIndex(function () {
      $("bkProv").value = r.p; $("bkProv")._sync(); setErr("bkProv", "");
      setProv(r.p, function () {
        $("bkCity").value = String(r.c); $("bkCity")._sync(); setErr("bkCity", "");
        cityChanged();
        if (r.b) { $("bkBrgy").value = r.b; $("bkBrgy")._sync(); setErr("bkBrgy", ""); brgyChanged(); }
        autoPin();
        if (!$("bkStreet").value.trim()) $("bkStreet").focus();
      });
    });
  }

  // Map pin (OpenStreetMap + Leaflet, loaded only when delivery is chosen)
  var map = null, marker = null, pin = "", pinByHand = false, pendingPin = null;
  var touchMap = window.matchMedia && matchMedia("(pointer: coarse)").matches;   // phones: one finger scrolls the page, not the small map
  function loadMap() {
    if (map || window._rnrLeafletLoading) return;
    window._rnrLeafletLoading = true;
    var css = document.createElement("link"); css.rel = "stylesheet"; css.href = "assets/vendor/leaflet-1.9.4/leaflet.css"; document.head.appendChild(css);
    var s = document.createElement("script"); s.src = "assets/vendor/leaflet-1.9.4/leaflet.js";
    s.onload = initMap; s.onerror = function () { $("bkMapNote").textContent = "Map couldn't load — the address above is enough."; };
    document.head.appendChild(s);
  }
  function setPin(lat, lng, zoom, note) {
    if (!map) { pendingPin = [lat, lng, zoom, note]; return; }
    pin = lat.toFixed(6) + "," + lng.toFixed(6);
    if (!marker) { marker = L.marker([lat, lng], { draggable: true }).addTo(map); marker.on("dragend", function () { var p = marker.getLatLng(); pinByHand = true; setPin(p.lat, p.lng); }); }
    else marker.setLatLng([lat, lng]);
    if (zoom) map.setView([lat, lng], zoom);
    $("bkMapNote").innerHTML = (note || "📍 Pin set. Drag it or tap the map to adjust.") + " <button type=\"button\" class=\"link-btn\" id=\"bkPinClear\">Remove pin</button>";
    $("bkPinClear").onclick = function () { map.removeLayer(marker); marker = null; pin = ""; pinByHand = true; $("bkMapNote").textContent = "Search a place or tap the map to drop a pin on your exact spot (optional)."; };
  }

  // Auto pin: look up the chosen address on OpenStreetMap (free) — street first, then barangay, then city.
  // Skipped once the customer places the pin by hand (tap, drag, search or Use My Location).
  var geoTimer = null, geoSeq = 0;
  function nominatim(q, limit) {
    return fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=ph&accept-language=en&limit=" + limit + "&q=" + encodeURIComponent(q))
      .then(function (r) { return r.json(); });
  }
  function geocode(q, cb) {
    nominatim(q, 1).then(function (j) { cb(j && j[0] ? [Number(j[0].lat), Number(j[0].lon)] : null); }).catch(function () { cb(null); });
  }
  function autoPin() {
    if (pinByHand) return;
    clearTimeout(geoTimer);
    geoTimer = setTimeout(function () {
      var c = city(); if (!c) return;
      var prov = provData ? provData.p : "", town = cityLabel(c.n), brgy = $("bkBrgy").value, street = $("bkStreet").value.trim();
      var tries = [];
      if (street && brgy) tries.push([street + ", " + brgy + ", " + town + ", " + prov, 17, "📍 Pin placed from your address — drag it to your exact gate if needed."]);
      if (brgy) tries.push([brgy + ", " + town + ", " + prov, 15, "📍 Pin placed at your barangay — drag it to your exact spot, search a place, or tap 📍 Use My Location."]);
      tries.push([town + ", " + prov, 13, "📍 Pin placed at your city — please search a place, drag the pin, or tap 📍 Use My Location."]);
      var seq = ++geoSeq;
      $("bkMapNote").textContent = "Finding your address on the map…";
      (function next(i) {
        if (seq !== geoSeq || pinByHand) return;
        if (i >= tries.length) { $("bkMapNote").textContent = "We couldn't find that address on the map — search a place, tap 📍 Use My Location, or tap the map."; return; }
        geocode(tries[i][0], function (ll) {
          if (seq !== geoSeq || pinByHand) return;
          if (!ll) { setTimeout(function () { next(i + 1); }, 1100); return; }   // OpenStreetMap asks for max 1 lookup per second
          setPin(ll[0], ll[1], tries[i][1], tries[i][2]);
        });
      })(0);
    }, 700);
  }
  function initMap() {
    map = L.map("bkMap", { scrollWheelZoom: false, dragging: !touchMap }).setView([14.65, 121.05], 11);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }).addTo(map);
    map.on("click", function (e) { pinByHand = true; geoSeq++; setPin(e.latlng.lat, e.latlng.lng); });
    setTimeout(function () { map.invalidateSize(); if (pendingPin) setPin.apply(null, pendingPin); pendingPin = null; }, 200);
  }
  $("bkLocate").addEventListener("click", function () {
    if (!navigator.geolocation) { $("bkMapNote").textContent = "Your browser can't share location — search a place or tap the map instead."; return; }
    $("bkMapNote").textContent = "Finding your location…";
    navigator.geolocation.getCurrentPosition(function (p) { pinByHand = true; geoSeq++; setPin(p.coords.latitude, p.coords.longitude, 17, "📍 Pin set to your current location. Drag it to adjust."); },
      function () { $("bkMapNote").textContent = "Location not allowed — search a place or tap the map instead."; }, { enableHighAccuracy: true, timeout: 12000 });
  });

  // Search a place (mall, gas station, office…) and move the pin there. One search per tap: OpenStreetMap's free search
  // doesn't allow search-as-you-type.
  var mapBusy = false, mapHits = [];
  function mapSearch() {
    var q = $("bkMapQ").value.replace(/\s+/g, " ").trim(), out = $("bkMapRes");
    out.hidden = false;
    if (q.length < 3) { out.innerHTML = '<li class="combo-none">Type a place name, e.g. SM North EDSA or Shell Commonwealth.</li>'; return; }
    if (mapBusy) return;
    mapBusy = true; $("bkMapGo").disabled = true;
    out.innerHTML = '<li class="combo-none">Searching…</li>';
    function done(j) {
      setTimeout(function () { mapBusy = false; $("bkMapGo").disabled = false; }, 1100);
      mapHits = j || [];
      if (!j) { out.innerHTML = '<li class="combo-none">Search isn\'t working right now — tap the map or use your location.</li>'; return; }
      if (!j.length) { out.innerHTML = '<li class="combo-none">No place found. Try a shorter name or a nearby landmark, or tap the map.</li>'; return; }
      out.innerHTML = j.map(function (r, k) {
        var parts = String(r.display_name || "").split(", ");
        return '<li><button type="button" data-k="' + k + '"><b>' + esc(parts[0]) + "</b><small>" + esc(parts.slice(1, 4).join(", ")) + "</small></button></li>";
      }).join("");
    }
    nominatim(q, 5).then(done).catch(function () { done(null); });
  }
  $("bkMapGo").addEventListener("click", mapSearch);
  $("bkMapQ").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); mapSearch(); } });
  $("bkMapRes").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-k]"); if (!b) return;
    var r = mapHits[Number(b.getAttribute("data-k"))]; if (!r) return;
    $("bkMapRes").hidden = true;
    pinByHand = true; geoSeq++;
    setPin(Number(r.lat), Number(r.lon), 17, "📍 Pin set at " + esc(String(r.display_name || "").split(", ")[0]) + ". Drag it to the exact spot if needed.");
  });

  // Bigger map: the map fills the screen so it's easy to move around and zoom; Done goes back to the form.
  function bigMap(on) {
    var w = $("bkMapWrap");
    if (w.classList.contains("map-full") === on) return;
    w.classList.toggle("map-full", on);
    document.documentElement.classList.toggle("rnr-sheet-open", on);
    if (map) {
      if (touchMap) { if (on) map.dragging.enable(); else map.dragging.disable(); }
      setTimeout(function () { map.invalidateSize(); if (marker) map.panTo(marker.getLatLng()); }, 60);
    }
    if (on) $("bkMapDone").focus(); else { w.scrollIntoView({ block: "center" }); $("bkMapBig").focus(); }
  }
  $("bkMapBig").addEventListener("click", function () { bigMap(true); });
  $("bkMapDone").addEventListener("click", function () { bigMap(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("bkMapWrap").classList.contains("map-full")) bigMap(false); });

  /* ---------- voucher ---------- */
  var voucherOk = "";
  function checkVoucher(cb) {
    var code = $("bkVoucher").value.trim().toUpperCase(), out = $("bkVoucherMsg");
    $("bkVoucher").value = code; voucherOk = "";
    if (!code) { out.textContent = ""; if (cb) cb(true); return; }
    if (!emailOk($("bkEmail").value.trim())) { out.textContent = "Enter your email first — the voucher is linked to it."; if (cb) cb(false); return; }
    out.textContent = "Checking…";
    var q = "?a=voucher&code=" + encodeURIComponent(code) + "&email=" + encodeURIComponent($("bkEmail").value.trim()) + "&contact=" + encodeURIComponent(phoneValue() || "");
    fetch(RNR_BOOKING_API + q).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.valid) { voucherOk = code; out.innerHTML = "✅ <b>" + j.percent + "% off</b> your rental fee will be applied in your quote (valid until " + esc(j.expires) + ")."; if (cb) cb(true); }
      else { out.textContent = "❌ " + ({ "not-found": "We can't find that code.", used: "This code was already used.", expired: "This code has expired.",
        "not-yours": "This code is linked to a different email or number.", "in-use": "This code is already on another booking." }[j && j.reason] || "This code can't be used."); if (cb) cb(false); }
    }).catch(function () { out.textContent = "Couldn't check the code right now — we'll check it when we confirm your booking."; voucherOk = code; if (cb) cb(true); });
  }
  $("bkVoucherBtn").addEventListener("click", function () { checkVoucher(); });

  /* ---------- Meta: count once when someone starts filling in the form ---------- */
  var started = false;
  $("bkName").closest(".form-wrap").addEventListener("input", function () {
    if (started) return; started = true;
    if (window.fbq) fbq("track", "InitiateCheckout", { content_name: sel.value || "", content_type: "product", currency: "PHP" });
  });

  /* ---------- submit ---------- */
  function validate() {
    var first = null;
    function need(id, ok, msg) { setErr(id, ok ? "" : msg); if (!ok && !first) first = id; }
    $("bkName").value = smartCaps($("bkName").value);
    need("bkName", $("bkName").value.trim().split(" ").length >= 2, "Please enter your full name (first and last).");
    need("bkPhone", !!phoneValue(), ccSel.value === "+63" ? "Enter a PH mobile number, e.g. 0917 123 4567." : "Please check your number.");
    need("bkEmail", checkEmail(), "Please enter a valid email — we send your confirmation and invoice there.");
    need("bkSocial", $("bkSocial").value.trim().length >= 3, "Please add a social media profile (for verification).");
    need("bkBike", !!sel.value, "Please choose a motorcycle.");
    need("bkPick", !!(fpPick ? fpPick.selectedDates[0] : $("bkPick").value), "Pick your pick-up date and time.");
    need("bkReturn", !!dates(), "Pick a return date/time after your pick-up.");
    if ($("bkDelivery").value !== "No") {
      need("bkStreet", $("bkStreet").value.trim().length >= 3, "House no. / unit and street, please.");
      need("bkProv", !!$("bkProv").value, "Choose a province.");
      need("bkCity", $("bkCity").value !== "", "Choose a city / municipality.");
      need("bkBrgy", !!$("bkBrgy").value, "Choose a barangay.");
    }
    if (first) { var el = $(first); el = el._combo || el; el.scrollIntoView({ block: "center" }); try { el.focus({ preventScroll: true }); } catch (e) {} }
    return !first;
  }

  window.submitBooking = function () {
    if (!validate()) return;
    if (checkClash()) { $("bkClash").scrollIntoView({ block: "center" }); return; }
    var code = $("bkVoucher").value.trim().toUpperCase();
    if (code && code !== voucherOk) { checkVoucher(function (ok) { if (ok) window.submitBooking(); }); return; }
    var deliver = $("bkDelivery").value !== "No";
    var dests = chosen.map(destName); if ($("bkDestOther").value.trim()) dests.push(smartCaps($("bkDestOther").value));
    var data = {
      formType: "booking", name: $("bkName").value.trim(), contact: phoneValue(), email: $("bkEmail").value.trim(), social: $("bkSocialType").value + ": " + $("bkSocial").value.trim(),
      bike: sel.value, bikeId: bikeId(), pickup: $("bkPick").value, ret: $("bkReturn").value, days: $("bkDays").value,
      destination: dests.join(" + "), routeKm: routeKm, helmets: $("bkHelmets").value, jackets: $("bkJackets").value, gloves: $("bkGloves").value, delivery: $("bkDelivery").value,
      address: deliver ? fullAddress() : smartCaps($("bkAddress").value), pin: deliver ? pin : "", voucher: code, notes: $("bkNotes").value.trim(),
      website: $("bkWebsite") ? $("bkWebsite").value : "", src: window.RNR_adSource ? RNR_adSource() : ""
    };
    $("bkBusy").style.display = "none";
    var btn = $("bkSubmit");
    btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = "Checking availability…";
    postJSON(data, function (ok, res) {
      btn.disabled = false; btn.textContent = btn.dataset.t || "Send Booking Request";
      if (!ok || !res || !res.ok) {
        var e = res && res.error;
        if (e === "voucher") { $("bkVoucherMsg").textContent = "❌ That voucher can't be used on this booking — remove it or check the code."; $("bkVoucher").scrollIntoView({ block: "center" }); return; }
        alert(e === "dates" ? "The return date must be after the pick-up date." : e === "missing" ? "Please complete the required fields." :
          e === "limit" ? "You've already sent a few booking requests in the last hour. We'll get back to you soon. For anything urgent, chat with us or call 0994 969 1188." :
          "Sorry, we couldn’t send that automatically. Please try again, or chat with us / call 0994 969 1188.");
        return;
      }
      if (res.available === false) { showAlternatives(data, res.busy || []); return; }
      bookingSent(res.ref, data);
    });
  };

  function bookingSent(ref, data) {
    if (window.fbq) fbq("track", "Lead", { content_name: data.bike, content_ids: [data.bikeId], content_type: "product",
      value: lastEstimate || 0, currency: "PHP" });
    $("bkRef").textContent = ref ? "Your reference: " + ref + "." : "";
    var box = $("bkResult"); box.style.display = "block"; box.scrollIntoView({ block: "center" });
    ["bkName", "bkPhone", "bkEmail", "bkSocial", "bkDays", "bkDestOther", "bkHelmets", "bkJackets", "bkGloves", "bkAddress", "bkStreet", "bkZip", "bkLandmark", "bkArea", "bkMapQ", "bkNotes", "bkVoucher"].forEach(function (id) { var e = $(id); if (e) e.value = ""; });
    if (fpPick) fpPick.clear(); if (fpRet) fpRet.clear();
    chosen = []; drawChips(); route(); $("bkSocialType").selectedIndex = 0; $("bkVoucherMsg").textContent = ""; $("bkEmailHint").innerHTML = ""; $("bkDaysNote").textContent = "";
  }

  // The chosen bike is taken: suggest free bikes (same engine class first)
  function showAlternatives(data, busy) {
    var chosenBike = BIKES.filter(function (b) { return b.id === data.bikeId; })[0];
    var pick = dates() ? dates()[0] : new Date(), lock = function (b) { var t = RNR_AVAIL.bookedUntil(b); return t && t > pick; };
    var free = BIKES.filter(function (b) { return busy.indexOf(b.id) < 0 && busy.indexOf(b.brand + " " + b.name) < 0 && busy.indexOf(b.brand + " " + b.name + " (" + b.ccLabel + ")") < 0 && b.id !== data.bikeId && !lock(b) && b.rates && b.rates.length; });
    if (chosenBike) free.sort(function (a, b) { return (b.klass === chosenBike.klass) - (a.klass === chosenBike.klass); });
    $("bkBusyBike").textContent = data.bike || "That bike";
    var alts = $("bkAlts"); alts.innerHTML = "";
    free.slice(0, 6).forEach(function (b) {
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "chip-btn";
      btn.textContent = b.brand + " " + b.name;
      btn.onclick = function () { sel.value = b.brand + " " + b.name; refreshRanges(); estimate(); depositNote(); $("bkBusy").style.display = "none"; sel.scrollIntoView({ block: "center" }); };
      alts.appendChild(btn);
    });
    if (!free.length) alts.textContent = "All bikes are booked on those dates — try other dates or chat with us.";
    var box = $("bkBusy"); box.style.display = "block"; box.scrollIntoView({ block: "center" });
  }
})();

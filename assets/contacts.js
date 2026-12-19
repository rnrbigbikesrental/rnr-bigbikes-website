/* RNR BIGBIKES — contact numbers & chat links.
   Edit this ONE file and every page updates (contact list, quick contacts, chat buttons).

   apps: which buttons to show for that number
     call, sms, whatsapp, viber, telegram, line
   LINE has no "open chat by phone number" link, so the LINE button copies the
   number and opens LINE's "Add friends" screen (customer pastes it in Search → Phone number). */

// Messenger chat — TEMPORARY page while the main page has technical difficulties.
// To switch back later, change this one link (e.g. "https://m.me/BestBigbikeRental").
var RNR_MSGR = "https://m.me/134176836440338";
var RNR_MSGR_NOTE = "Our main Facebook page is having technical difficulties, so Messenger chats go to our temporary page for now.";

var ALL_APPS = ["call", "sms", "whatsapp", "viber", "telegram", "line"];

var RNR_CONTACTS = [
  { name: "ALEX",   num: "09949691188", apps: ALL_APPS },
  { name: "SHAI",   num: "09074123556", apps: ["call", "sms"], note: "Text & call only" },
  { name: "SHAI",   num: "09301592731", apps: ALL_APPS },
  { name: "JESSIE", num: "09265734667", apps: ALL_APPS },
  { name: "KIKO",   num: "09064328085", apps: ALL_APPS }
];

// Other lines (call / text only) — shown on the Contact page.
var RNR_OTHER_LINES = [];   // add numbers here, e.g. ["09xxxxxxxxx"]

// Main call number (the ☎ pop-up opens for taps on this number)
var RNR_MAIN = "09949691188";

// Number used for "chat with us" buttons (WhatsApp, Viber… for payment questions, ID upload help, etc.) — SHAI
var RNR_CHAT = "09301592731";

/* ---------------- no need to edit below ---------------- */
(function () {
  function pretty(n) { return n.replace(/^(\d{4})(\d{3})(\d{4})$/, "$1 $2 $3"); }
  function intl(n) { return "63" + n.replace(/^0/, ""); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function contactFor(num) {
    for (var i = 0; i < RNR_CONTACTS.length; i++) if (RNR_CONTACTS[i].num === num) return RNR_CONTACTS[i];
    return { num: num, apps: ["call", "sms"] };
  }

  var LABEL = { call: "Call", sms: "Text", whatsapp: "WhatsApp", viber: "Viber", telegram: "Telegram", line: "LINE", messenger: "Messenger" };

  // Build one app button. text = optional pre-filled message (WhatsApp / Messenger only)
  function link(app, c, text) {
    var n = c ? c.num : "", href;
    switch (app) {
      case "call": href = "tel:" + n; break;
      case "sms": href = "sms:" + n; break;
      case "whatsapp": href = "https://wa.me/" + intl(n) + (text ? "?text=" + encodeURIComponent(text) : ""); break;
      case "viber": href = "viber://chat?number=%2B" + intl(n); break;
      case "telegram": href = "https://t.me/+" + intl(n); break;
      case "line": href = "https://line.me/R/nv/addFriends"; break;
      case "messenger": href = RNR_MSGR + (text ? "?text=" + encodeURIComponent(text) : ""); break;
      default: return "";
    }
    var ext = /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : "";
    var copy = app === "line" ? ' data-copy="' + n + '" title="Copies ' + pretty(n) + ' and opens LINE"' : "";
    return '<a class="app-chip ' + app + '" href="' + esc(href) + '"' + ext + copy + '>' + LABEL[app] + "</a>";
  }

  function chips(c, text) {
    return c.apps.map(function (a) { return link(a, c, text); }).join("");
  }

  // Full contact cards (Contact page)
  function renderList(el) {
    var h = '<div class="ct-grid">' + RNR_CONTACTS.map(function (c) {
      return '<div class="ct-card"><div class="ct-top"><span class="ct-name">' + esc(c.name) + '</span>' +
        '<a class="ct-num" href="tel:' + c.num + '">' + pretty(c.num) + "</a></div>" +
        (c.note ? '<div class="ct-note">' + esc(c.note) + "</div>" : "") +
        '<div class="app-row">' + chips(c) + "</div></div>";
    }).join("") + "</div>";
    if (RNR_OTHER_LINES.length) {
      h += '<div class="ct-other"><span>Other lines (call / text):</span> ' + RNR_OTHER_LINES.map(function (n) {
        return '<a href="tel:' + n + '">' + pretty(n) + "</a>";
      }).join(" &middot; ") + "</div>";
    }
    el.innerHTML = h;
  }

  // Compact quick view (Ready To Ride boxes)
  function renderQuick(el) {
    el.innerHTML = '<div class="qc-grid">' + RNR_CONTACTS.map(function (c) {
      return '<div class="qc"><div class="qc-top"><b>' + esc(c.name) + '</b><a href="tel:' + c.num + '">' + pretty(c.num) + "</a></div>" +
        '<div class="app-row sm">' + chips(c) + "</div></div>";
    }).join("") + "</div>";
  }

  // Row of chat buttons for one number + Messenger
  function renderChat(el) {
    var c = contactFor(el.getAttribute("data-num") || RNR_CHAT);
    var text = el.getAttribute("data-text") || "";
    var want = (el.getAttribute("data-apps") || "messenger,whatsapp,viber,telegram,line,sms").split(",");
    el.innerHTML = '<div class="app-row">' + want.map(function (a) {
      a = a.trim();
      if (a === "messenger") return link("messenger", c, text);
      return c.apps.indexOf(a) >= 0 ? link(a, c, text) : "";
    }).join("") + "</div>";
  }

  // LINE: copy the number, show how to add us, then LINE opens in the new tab
  function toast(msg) {
    var t = document.createElement("div");
    t.className = "rnr-toast"; t.setAttribute("role", "status"); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add("out"); }, 6000);
    setTimeout(function () { t.parentNode && t.parentNode.removeChild(t); }, 6600);
  }
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-copy]");
    if (!a) return;
    var n = a.getAttribute("data-copy");
    try { navigator.clipboard && navigator.clipboard.writeText(n); } catch (x) {}
    toast("LINE: number " + pretty(n) + " copied. In LINE, tap Add friends → Search → Phone number, then paste it.");
  });

  // Quick views (pop-ups):
  //  - "Call" buttons for our main number open a list of all our numbers, so the customer picks who to call.
  //    Links inside contact lists, or marked data-direct (e.g. the emergency button), still dial straight away.
  //  - The round 💬 button (or any link marked data-msg-sheet) opens Messenger + each number's chat apps.
  var sheet = null, lastFocus = null;
  function closeSheet() {
    if (!sheet) return;
    sheet.classList.remove("open"); document.documentElement.classList.remove("rnr-sheet-open");
    var s = sheet; sheet = null; setTimeout(function () { s.parentNode && s.parentNode.removeChild(s); }, 200);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function callBody() {
    return '<p class="rnr-sheet-sub">Tap a number to call. We answer 24/7.</p>' +
      RNR_CONTACTS.map(function (c) {
        return '<a class="rnr-line" href="tel:' + c.num + '" data-direct><span class="rnr-line-n"><b>' + esc(c.name) + '</b>' +
          (c.note ? '<small>' + esc(c.note) + '</small>' : '') + '</span><span class="rnr-line-num">' + pretty(c.num) + '</span><span class="rnr-line-ic">&#9742;</span></a>';
      }).join("") +
      '<div class="rnr-sheet-foot"><a href="#" data-msg-sheet>Prefer to chat? Messenger, Viber, WhatsApp, Telegram, LINE &rarr;</a></div>';
  }
  function msgBody() {
    return '<p class="rnr-sheet-sub">Pick the app you use. We reply 24/7.</p>' +
      '<a class="rnr-msgr" href="' + esc(RNR_MSGR) + '" target="_blank" rel="noopener">&#128172; Facebook Messenger</a>' +
      (RNR_MSGR_NOTE ? '<p class="rnr-msgr-note">' + esc(RNR_MSGR_NOTE) + '</p>' : '') +
      RNR_CONTACTS.map(function (c) {
        return '<div class="rnr-person"><div class="rnr-person-top"><b>' + esc(c.name) + '</b><span>' + pretty(c.num) +
          (c.note ? ' &middot; ' + esc(c.note) : '') + '</span></div><div class="app-row">' +
          ["viber", "whatsapp", "telegram", "line", "sms", "call"].filter(function (a) { return c.apps.indexOf(a) >= 0; })
            .map(function (a) { return link(a, c); }).join("") + '</div></div>';
      }).join("");
  }
  function openSheet(kind) {
    closeSheet();
    lastFocus = document.activeElement;
    var msg = kind === "msg";
    var el = document.createElement("div");
    el.className = "rnr-sheet";
    el.innerHTML = '<div class="rnr-sheet-bg" data-close></div>' +
      '<div class="rnr-sheet-box" role="dialog" aria-modal="true" aria-labelledby="rnrSheetH">' +
      '<div class="rnr-sheet-head"><b id="rnrSheetH">' + (msg ? '&#128172; Message RNR BIGBIKES' : '&#9742; Call RNR BIGBIKES') +
      '</b><button type="button" class="rnr-sheet-x" data-close aria-label="Close">&times;</button></div>' +
      (msg ? msgBody() : callBody()) + '</div>';
    document.body.appendChild(el);
    sheet = el;
    document.documentElement.classList.add("rnr-sheet-open");
    requestAnimationFrame(function () { el.classList.add("open"); var f = el.querySelector(".rnr-line, .rnr-msgr"); if (f) f.focus(); });
    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) { closeSheet(); return; }
      if (e.target.closest("[data-msg-sheet]")) { e.preventDefault(); openSheet("msg"); return; }
      if (e.target.closest("a")) setTimeout(closeSheet, 400); // app opened: tidy up behind it
    });
  }
  document.addEventListener("keydown", function (e) { if (sheet && e.key === "Escape") closeSheet(); });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="tel:"]');
    if (!a || a.hasAttribute("data-direct") || a.closest("[data-rnr-contacts], .rnr-sheet")) return;
    var n = a.getAttribute("href").replace(/^tel:/, "").replace(/[^\d]/g, "");
    if (n !== RNR_MAIN || RNR_CONTACTS.length < 2) return;
    e.preventDefault();
    openSheet("call");
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest(".fab .msgr, [data-msg-sheet]");
    if (!a || a.closest(".rnr-sheet")) return;
    e.preventDefault();
    openSheet("msg");
  });

  function run() {
    // Point every Messenger link at the current chat page (keeps any ?text=)
    var as = document.querySelectorAll('a[href*="m.me/"]');
    for (var i = 0; i < as.length; i++) {
      var q = as[i].getAttribute("href").split("?")[1];
      as[i].setAttribute("href", RNR_MSGR + (q ? "?" + q : ""));
    }
    var els = document.querySelectorAll("[data-rnr-contacts]");
    for (var j = 0; j < els.length; j++) {
      var kind = els[j].getAttribute("data-rnr-contacts");
      if (kind === "list") renderList(els[j]);
      else if (kind === "quick") renderQuick(els[j]);
      else if (kind === "chat") renderChat(els[j]);
    }
    var notes = document.querySelectorAll("[data-rnr-msgr-note]");
    for (var k = 0; k < notes.length; k++) notes[k].textContent = RNR_MSGR_NOTE;
  }

  window.RNR_chatLinks = function (text) { // used by pages that build links in script (e.g. Pay page)
    var c = contactFor(RNR_CHAT);
    return { messenger: RNR_MSGR + (text ? "?text=" + encodeURIComponent(text) : ""), whatsapp: "https://wa.me/" + intl(c.num) + (text ? "?text=" + encodeURIComponent(text) : "") };
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
  else run();
})();

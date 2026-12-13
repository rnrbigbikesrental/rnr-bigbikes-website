/* RNR BIGBIKES — site-wide script: Meta Pixel + cookie consent notice */

/* ===== Meta (Facebook) Pixel =====
   Paste your Pixel ID between the quotes below. Leave blank to disable. */
var FB_PIXEL_ID = "1192031119999458";   // RNR BIGBIKES RENTAL business portfolio (Dec 2026)

(function () {
  if (!FB_PIXEL_ID) return;
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', FB_PIXEL_ID);
  fbq('track', 'PageView');

  // Bike pages: tell Meta which bike was viewed (for ads to people who looked at a bike)
  var bm = location.pathname.match(/bike-([a-z0-9-]+)\.html$/);
  if (bm && typeof BIKES !== 'undefined') {
    var bk = BIKES.filter(function (x) { return x.id === bm[1]; })[0];
    if (bk) fbq('track', 'ViewContent', { content_ids: [bk.id], content_name: bk.brand + ' ' + bk.name, content_type: 'product',
      content_category: bk.klass, value: bk.rates && bk.rates[0] ? Number(String(bk.rates[0].price).replace(/[^0-9.]/g, '')) || 0 : 0, currency: 'PHP' });
  }

  // "Contact" = the visitor actually picked a way to reach RNR: call, text, Messenger, Viber, WhatsApp, Telegram or LINE.
  // Opening the call / message pop-up isn't counted (that click is cancelled to show the list), and other numbers
  // on the site (911, MMDA, hospitals on the Need Help? page) aren't counted either.
  function channel(a) {
    var h = a.getAttribute('href') || '';
    if (/^tel:/.test(h)) return 'Call';
    if (/^sms:/.test(h)) return 'Text';
    if (/m\.me\//.test(h)) return 'Messenger';
    if (/^viber:/.test(h)) return 'Viber';
    if (/wa\.me\//.test(h)) return 'WhatsApp';
    if (/t\.me\//.test(h)) return 'Telegram';
    if (/line\.me\//.test(h)) return 'LINE';
    return '';
  }
  function ours(a) {
    var h = a.getAttribute('href') || '';
    if (!/^(tel|sms):/.test(h)) return true;
    var n = h.replace(/^(tel|sms):/, '').replace(/\D/g, '').replace(/^63/, '0');
    if (typeof RNR_CONTACTS === 'undefined') return n === '09949691188';
    return RNR_CONTACTS.some(function (c) { return c.num === n; });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var ch = channel(a);
    if (!ch || !ours(a)) return;
    setTimeout(function () {   // after the other click handlers: skip clicks that only opened a pop-up
      if (!e.defaultPrevented && window.fbq) fbq('track', 'Contact', { content_name: ch, content_category: location.pathname.replace(/^\/|\.html$/g, '') || 'home' });
    }, 0);
  });
})();

/* ===== Where the visitor came from =====
   Remembers (on this device, for 30 days) the ad or site that brought the visitor, so a booking can show
   "came from: Facebook/Instagram ad". Meta ads should use the URL parameters
   utm_source=facebook&utm_medium=paid&utm_campaign={{campaign.name}}&utm_content={{ad.name}}  */
(function () {
  var KEY = 'rnr_src', DAYS = 30;
  function label() {
    var q = new URLSearchParams(location.search), src = (q.get('utm_source') || '').slice(0, 40), med = q.get('utm_medium') || '',
      camp = (q.get('utm_campaign') || '').slice(0, 40), ad = (q.get('utm_content') || '').slice(0, 40);
    var ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    var meta = /^(fb|facebook|ig|instagram|meta|an|msg|messenger)$/i.test(src) || q.has('fbclid');
    var paid = /^(paid|cpc|ppc|ads?|paid_social|paidsocial)$/i.test(med);
    var out = '';
    if (src || q.has('fbclid')) {
      out = meta ? (paid ? 'Facebook/Instagram ad' : (src ? 'Facebook/Instagram' : 'Facebook/Instagram (link or ad)')) : src + (med ? ' (' + med + ')' : '');
      if (camp) out += ' · ' + camp;
      if (ad) out += ' · ' + ad;
    } else if (ref && ref.replace(/^www\./, '') !== location.hostname.replace(/^www\./, '')) {
      out = /facebook|fb\.|instagram|messenger/i.test(ref) ? 'Facebook/Instagram (link)' : /google\./i.test(ref) ? 'Google search' : ref;
    }
    return out.replace(/[^\w .·:()\/&+-]/g, '').slice(0, 100);
  }
  try {
    var now = label();
    if (now) localStorage.setItem(KEY, JSON.stringify({ s: now, t: Date.now() }));
  } catch (e) {}
  window.RNR_adSource = function () {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || 'null');
      return v && Date.now() - v.t < DAYS * 864e5 ? v.s : '';
    } catch (e) { return ''; }
  };
})();

/* cookie consent notice */
(function () {
  try { if (localStorage.getItem('rnr_cookie_ok')) return; } catch (e) {}
  function build() {
    var bar = document.createElement('div');
    bar.className = 'cookie-bar';
    bar.innerHTML =
      '<span>This site uses cookies, including the Meta (Facebook) Pixel, to measure our ads. By continuing to browse, you agree. See our <a href="privacy.html">Privacy Policy</a>.</span>' +
      '<button type="button" class="cookie-ok">Got it</button>';
    document.body.appendChild(bar);
    bar.addEventListener('click', function (e) {
      if (e.target && e.target.classList.contains('cookie-ok')) {
        try { localStorage.setItem('rnr_cookie_ok', '1'); } catch (e2) {}
        bar.parentNode && bar.parentNode.removeChild(bar);
      }
    });
  }
  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build);
})();

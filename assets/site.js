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
  // Track taps on any Call button as a "Contact" lead
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="tel:"]');
    if (a && window.fbq) fbq('track', 'Contact');
  });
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

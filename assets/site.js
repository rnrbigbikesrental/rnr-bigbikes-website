/* RNR BIGBIKES — site-wide: cookie consent notice */
(function () {
  try { if (localStorage.getItem('rnr_cookie_ok')) return; } catch (e) {}
  function build() {
    var bar = document.createElement('div');
    bar.className = 'cookie-bar';
    bar.innerHTML =
      '<span>We use cookies and similar tools (including Google &amp; Meta) to improve your experience and measure our ads. See our <a href="privacy.html">Privacy Policy</a>.</span>' +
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

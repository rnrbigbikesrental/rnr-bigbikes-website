/* RNR BIGBIKES — shared form helpers (booking, feedback, contact).
   The Google Sheet address lives HERE only, used by every form on the site. */
function val(id){var e=document.getElementById(id);return e?e.value.trim():'';}
function mailto(subject, lines){
  var body=lines.filter(function(l){return l;}).join('\n');
  window.location.href='mailto:rnrbigbikesrental@gmail.com?subject='+
    encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}

/* ===== Google Sheet intake =====
   Paste your Apps Script Web App /exec URL between the quotes below.
   (See _setup/SETUP-INSTRUCTIONS.md.) Leave blank to fall back to email. */
var RNR_SHEET_ENDPOINT = "https://script.google.com/macros/s/AKfycbw2zlpzKw0t0ojY6kVg-IvUOQcY8j-5el5f7HQaJ0CaJQxtRbOP-egJzfT5jcmnZeU/exec";

function postToSheet(data, done){
  if(!RNR_SHEET_ENDPOINT){ done(false,'not-configured'); return; }
  try{
    fetch(RNR_SHEET_ENDPOINT,{method:'POST',mode:'no-cors',body:new URLSearchParams(data)})
      .then(function(){ done(true); })
      .catch(function(){ done(false,'network'); });
  }catch(err){ done(false,'error'); }
}
function isEmail(s){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); }

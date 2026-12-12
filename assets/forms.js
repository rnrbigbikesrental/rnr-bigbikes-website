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

/* ===== Smart booking (RNR booking automation script) =====
   Paste the NEW web app /exec URL from apps-script/SETUP.md here.
   While empty, the site keeps using the old sheet address above (no availability check, no reference no.). */
var RNR_BOOKING_API = "https://script.google.com/macros/s/AKfycbwoLK9kpC9ieU6bD4Wh_6-hx7Td_lVzV2QTerESRdTZEAjxwiWyEQQv8LeWZNLfonOXNA/exec";

/* Sends to the smart booking script and reads its answer: done(ok, json) */
function postJSON(data, done){
  try{
    fetch(RNR_BOOKING_API,{method:'POST',body:new URLSearchParams(data)})
      .then(function(r){ return r.json(); })
      .then(function(j){ done(true, j); })
      .catch(function(){ done(false); });
  }catch(err){ done(false); }
}

function postToSheet(data, done){
  var url = RNR_BOOKING_API || RNR_SHEET_ENDPOINT;
  if(!url){ done(false,'not-configured'); return; }
  try{
    fetch(url,{method:'POST',mode:'no-cors',body:new URLSearchParams(data)})
      .then(function(){ done(true); })
      .catch(function(){ done(false,'network'); });
  }catch(err){ done(false,'error'); }
}
function isEmail(s){ return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); }

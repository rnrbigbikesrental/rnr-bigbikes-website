/**
 * RNR BIGBIKES RENTAL — booking automation (Google Apps Script)
 *
 * What it does:
 *  - Receives booking requests from the website, checks the bike is free, gives a reference no.
 *  - Emails the owner with APPROVE / DECLINE buttons.
 *  - On Approve: emails the customer the Pay page link (24 hours to pay).
 *  - Unpaid after 24 hours: releases the slot and tells the customer (checked every hour).
 *  - On Mark Paid: makes a PDF invoice, emails it to the customer, saves a copy in Drive.
 *  - After payment: gives the customer a private link to upload their IDs + proof of billing.
 *    Files go to a private Drive folder; the owner reviews them (IDs OK / Ask again).
 *  - Every day: moves ID files to Drive Trash 6 months after the rental ended.
 *  - Gives the website the booked dates (no names) for the booking calendar.
 *  - Keeps a Google Calendar "RNR Bookings" in sync (share it with staff).
 *  - After the ride: asks for feedback; first-time customers get a one-time 30% voucher by email.
 *  - Saves website feedback.
 *
 *  - Alerts the owner by email AND Telegram (and SMS via Semaphore, if a key is set).
 *
 * Setup: see apps-script/SETUP.md. Run `setup` once after pasting this file.
 * Nothing secret is written in this file. Keys live in Project Settings → Script properties:
 *   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID   (Telegram group alerts)
 *   SEMAPHORE_API_KEY, SMS_TO              (optional SMS alerts)
 *   SIGNATURE_FILE_ID                      (optional invoice signature)
 *   SITE_URL                               (optional, while testing on a preview)
 *   SECRET, NEXT_REF, NEXT_INVOICE, CALENDAR_ID   (created by setup)
 */

const CFG = {
  OWNER_EMAIL: 'rnrbigbikesrental@gmail.com',
  SITE_URL: 'https://rnrbigbikesrental.com',   // can be overridden by the SITE_URL script property while testing
  // The booking web app's public address (same as RNR_BOOKING_API in assets/forms.js). Used for the Staff page link and
  // the Approve / Mark paid / Review IDs buttons. Never make a "New deployment" — that changes this address.
  WEBAPP_URL: 'https://script.google.com/macros/s/AKfycbwoLK9kpC9ieU6bD4Wh_6-hx7Td_lVzV2QTerESRdTZEAjxwiWyEQQv8LeWZNLfonOXNA/exec',
  // Names in the "Who are you?" picker (Approve, Decline, Mark paid, Review IDs, Staff page).
  // To change without editing code: Script property STAFF_NAMES = "Shai, Jessie, Francis".
  STAFF_NAMES: ['Shai', 'Jessie', 'Francis'],
  CANCEL_REASONS: ['Customer changed plans', 'Did not pay within 24 hours', 'Bike under repair / maintenance', 'Bad weather',
    'Did not meet the requirements (IDs)', 'Double booking'],
  DECLINE_REASONS: ['Bike is not available on those dates', 'Bike is under repair / maintenance', 'Outside our delivery area',
    'Could not verify the customer', 'Customer asked to cancel'],
  LATE_ALERT_MINUTES: 60,          // Telegram alert when a bike is this late (In use, past the return time)
  TZ: 'Asia/Manila',
  HOLD_HOURS: 24,
  RES_PER_DAY: 1000,
  PAYPAL_FEE: 0.05,
  INVOICE_PREFIX: 'INV',
  INVOICE_FIRST: 7,          // first invoice number this script will issue (INV0007)
  REF_FIRST: 1001,           // first booking reference (RNR-1001)
  BOOKINGS_SHEET: 'RNR Bookings',
  FEEDBACK_SHEET: 'RNR Feedback',
  VOUCHER_SHEET: 'RNR Vouchers',
  CALENDAR_NAME: 'RNR Bookings',
  VOUCHER_PERCENT: 30,             // first-time customer voucher, off the rental fee
  VOUCHER_MONTHS: 6,               // voucher is valid this many months
  FEEDBACK_WITHIN_DAYS: 7,         // ask for feedback if the return date was in the last 7 days
  INVOICE_FOLDER: 'RNR Invoices',
  ID_FOLDER: 'RNR Customer IDs',   // private: only the owner's Google account can open it
  ID_KEEP_MONTHS: 6,               // ID files are trashed this many months after the return date
  ID_MAX_MB: 6,                    // per file, after the website shrinks the photo
  BUSINESS: {
    name: 'RNR BIGBIKES RENTAL',
    jp: 'RNR大型バイクレンタル',
    address: '262m Dakila St, Batasan Hills, Quezon City',
    phone: '0994 969 1188',
    email: 'rnrbigbikesrental@gmail.com',
    messenger: 'https://m.me/134176836440338'   // temporary page while the main page has technical difficulties
  },
  METHODS: ['GCash', 'BDO', 'UnionBank', 'GoTyme', 'EastWest', 'PayPal', 'Cash'],
  // Statuses that make a bike unavailable for those dates
  // Minutes the bike needs between one return and the next pick-up (cleaning, checking, delivery)
  GAP_MINUTES: 60,
  BLOCKING: ['APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE', 'MAINTENANCE'],
  // Statuses where the customer may upload IDs
  UPLOAD_OPEN: ['APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE']
};

// What the customer uploads: [form field, file name, required?]
const ID_SLOTS = [['f1', 'Drivers license', true], ['f2', 'Second valid ID', true], ['f3', 'Proof of billing', true], ['f4', 'Extra', false]];

// New columns are added to the right of an existing sheet automatically.
const COLS = ['Ref', 'Created', 'Status', 'Name', 'Contact', 'Email', 'Address', 'Bike', 'BikeId',
  'Pickup', 'Return', 'Days', 'Destination', 'Helmets', 'Delivery', 'Notes',
  'Reservation', 'Full total', 'Approved at', 'Pay by', 'Paid type', 'Paid amount', 'Paid via', 'Paid at',
  'Invoice no', 'Invoice PDF', 'Source', 'Staff notes',
  'IDs', 'IDs note', 'IDs folder', 'IDs uploaded at', 'IDs deleted at',
  'Social', 'Route km', 'Map pin', 'Voucher', 'Cal event', 'Cal sync', 'Feedback asked', 'Feedback at',
  'IDs redo', 'IDs extra',
  'Jackets', 'Gloves', 'Rate per day', 'Delivery fee', 'Pick-up fee', 'Deposit', 'Approved by',
  'Released at', 'Deposit received', 'Returned at', 'Deposit returned', 'Late alert', 'ID copy'];
const VCOLS = ['Code', 'Status', 'Percent', 'Name', 'Email', 'Contact', 'From ref', 'Issued', 'Expires', 'Used ref', 'Used at', 'Note'];
// Google Calendar colours by status (5 yellow, 9 blue, 10 green, 6 orange, 8 grey, 2 light green)
const CAL_COLOR = { 'APPROVED': '5', 'PAID-RESERVATION': '9', 'PAID-FULL': '10', 'DOCS-OK': '10', 'BOOKED': '10', 'IN-USE': '6', 'MAINTENANCE': '8', 'DONE': '2' };
const CAL_LABEL = { 'APPROVED': 'waiting for payment', 'PAID-RESERVATION': 'reservation paid', 'PAID-FULL': 'paid in full', 'DOCS-OK': 'IDs OK', 'BOOKED': 'booked', 'IN-USE': 'in use (bike is out)', 'MAINTENANCE': 'maintenance', 'DONE': 'returned' };
const PAID_STATUSES = ['PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE', 'DONE'];

/* ======================================================================
 * One-time setup — run this once from the Apps Script editor
 * ==================================================================== */
function setup() {
  const ss = book_();
  let sh = ss.getSheetByName(CFG.BOOKINGS_SHEET);
  if (!sh) sh = ss.insertSheet(CFG.BOOKINGS_SHEET);
  if (sh.getLastRow() === 0) {
    sh.appendRow(COLS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLS.length).setFontWeight('bold').setBackground('#0c0c0e').setFontColor('#1fd9ff');
    const statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(['REQUESTED', 'APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE',
        'MAINTENANCE', 'DONE', 'DECLINED', 'EXPIRED', 'CANCELLED'], true).setAllowInvalid(true).build();
    sh.getRange(2, col_('Status'), 1000, 1).setDataValidation(statusRule);
  }
  ensureCols_(sh);
  let fb = ss.getSheetByName(CFG.FEEDBACK_SHEET);
  if (!fb) { fb = ss.insertSheet(CFG.FEEDBACK_SHEET); fb.appendRow(['Date', 'Name', 'Rating', 'Bike', 'Message', 'May feature', 'Ref', 'Voucher']); fb.setFrozenRows(1); }
  vsheet_();

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('NEXT_REF')) props.setProperty('NEXT_REF', String(CFG.REF_FIRST));
  if (!props.getProperty('NEXT_INVOICE')) props.setProperty('NEXT_INVOICE', String(CFG.INVOICE_FIRST));

  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'releaseExpired') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('releaseExpired').timeBased().everyHours(1).create();
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'purgeOldIds') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('purgeOldIds').timeBased().everyDays(1).atHour(3).create();
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'afterRide') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('afterRide').timeBased().everyDays(1).atHour(10).create();

  folder_(CFG.INVOICE_FOLDER);
  folder_(CFG.ID_FOLDER);
  calendar_();
  syncCalendar();
  // Touch Gmail + external fetch so Google asks for all permissions now, not later.
  MailApp.getRemainingDailyQuota();
  try { UrlFetchApp.fetch(siteUrl_() + '/robots.txt', { muteHttpExceptions: true }); } catch (e) {}
  Logger.log('Setup done. Sheets: "%s", "%s". Next ref RNR-%s, next invoice %s. Telegram alerts: %s.',
    CFG.BOOKINGS_SHEET, CFG.FEEDBACK_SHEET, props.getProperty('NEXT_REF'), invoiceNo_(Number(props.getProperty('NEXT_INVOICE'))),
    props.getProperty('TELEGRAM_BOT_TOKEN') && props.getProperty('TELEGRAM_CHAT_ID') ? 'ON' : 'OFF — add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Script properties');
  Logger.log('Google Calendar "%s" is ready — share it with your staff from Google Calendar (Settings → Share with specific people).', CFG.CALENDAR_NAME);
  staffLink();
}

/** Run from the editor to check that email + Telegram alerts arrive. */
function testAlert() {
  alert_('🔔 RNR TEST ALERT', 'Kung nakita mo ito sa Telegram group at/o email, gumagana na ang alerts! 🏍️', [], true);
}

/** Run from the editor: logs the ID upload link of every open booking that has no verified IDs yet
 *  (handy for customers without email — send the link on Messenger). */
function uploadLinks() {
  const open = bookings_().filter(b => CFG.UPLOAD_OPEN.indexOf(b.Status) >= 0 && ['OK', 'DELETED'].indexOf(b.IDs) < 0);
  if (!open.length) Logger.log('No open bookings waiting for IDs.');
  open.forEach(b => Logger.log('%s · %s · %s\n%s', b.Ref, b.Name, b.Status, uploadLink_(b)));
}

/* ======================================================================
 * Web endpoints
 * ==================================================================== */
function doPost(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.formType === 'booking') return json_(handleBooking_(p));
    if (p.formType === 'feedback') return json_(handleFeedback_(p));
    if (p.formType === 'ids') return json_(handleIds_(p));
    return json_({ ok: false, error: 'unknown-form' });
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ ok: false, error: 'server' });
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.a === 'availability') return json_(availability_());
  if (p.a === 'upinfo') return json_(uploadInfo_(p.ref, p.k));
  if (p.a === 'voucher') return json_(checkVoucher_(p.code, p.email, p.contact, ''));
  if (p.a === 'staff') return staffOk_(p.k) ? staffPage_(p.k) : page_('Link not valid', '<p>This staff link is not valid or was changed. Ask the owner for the new link.</p>');
  if (p.a === 'approve' || p.a === 'decline' || p.a === 'paid' || p.a === 'ids') {
    if (!verify_(p.a, p.ref, p.s)) return page_('Link not valid', '<p>This link is not valid. Please use the button from the latest RNR email.</p>');
    const b = findBooking_(p.ref);
    if (!b) return page_('Booking not found', '<p>No booking with reference ' + esc_(p.ref) + '.</p>');
    return ownerPage_(p.a, b, p.s);
  }
  return page_('RNR BIGBIKES RENTAL', '<p>Booking system is running.</p>');
}

/* ======================================================================
 * Booking request from the website
 * ==================================================================== */
// Spam guard: the booking form has a hidden "website" box that people never see (bots fill it in),
// and each email / number can send only a few requests per hour, with an overall cap per hour.
// This protects the Telegram group and the Gmail daily sending limit from fake-booking floods.
const SPAM = { PER_PERSON_HOUR: 4, BOOKINGS_HOUR: 25, FEEDBACK_HOUR: 20 };
function tooMany_(key, max) {
  const cache = CacheService.getScriptCache(), n = Number(cache.get(key) || 0);
  if (n >= max) return true;
  cache.put(key, String(n + 1), 3600);
  return false;
}

function handleBooking_(p) {
  if (String(p.website || '').trim()) return { ok: true, ref: '' };   // hidden box filled in = bot: pretend it worked, save nothing
  const name = clip_(p.name, 80), contact = clip_(p.contact, 40), email = clip_(p.email, 120);
  const pickup = parseDT_(p.pickup), ret = parseDT_(p.ret);
  if (!name || !contact || !pickup || !ret) return { ok: false, error: 'missing' };
  if (ret <= pickup) return { ok: false, error: 'dates' };
  const bike = clip_(p.bike, 80), bikeId = clip_(p.bikeId, 40);

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const rows = bookings_();
    if (bike || bikeId) {
      const clash = rows.some(r => isBlocking_(r) && sameBike_(r, bikeId, bike) && overlaps_(r.Pickup, r.Return, pickup, ret));
      if (clash || blockedUntil_(bikeId, pickup)) {
        const busy = rows.filter(r => isBlocking_(r) && overlaps_(r.Pickup, r.Return, pickup, ret)).map(r => r.BikeId || r.Bike);
        return { ok: true, available: false, busy: unique_(busy.concat(clash ? [] : [bikeId])) };
      }
    }
    const voucher = clip_(p.voucher, 20).toUpperCase();
    if (voucher) {
      const v = checkVoucher_(voucher, email, contact, '');
      if (!v.valid) return { ok: false, error: 'voucher', reason: v.reason };
    }
    const digits = contact.replace(/\D/g, '').slice(-10);
    if ((digits && tooMany_('bk:n:' + digits, SPAM.PER_PERSON_HOUR)) || (email && tooMany_('bk:e:' + email.toLowerCase(), SPAM.PER_PERSON_HOUR)) ||
        tooMany_('bk:all', SPAM.BOOKINGS_HOUR)) return { ok: false, error: 'limit' };
    const days = daysFor_(pickup, ret);
    const pin = /^-?\d{1,2}\.\d{3,7},-?\d{1,3}\.\d{3,7}$/.test(String(p.pin || '')) ? String(p.pin) : '';
    const ref = nextRef_();
    const row = {
      'Ref': ref, 'Created': new Date(), 'Status': 'REQUESTED', 'Name': name, 'Contact': contact, 'Email': email,
      'Address': clip_(p.address, 300), 'Bike': bike, 'BikeId': bikeId, 'Pickup': pickup, 'Return': ret, 'Days': days,
      'Destination': clip_(p.destination, 300), 'Helmets': gearN_(p.helmets), 'Jackets': gearN_(p.jackets), 'Gloves': gearN_(p.gloves),
      'Delivery': clip_(p.delivery, 10), 'Notes': clip_(p.notes, 1000), 'Source': sourceOf_(p.src),
      'Social': clip_(p.social, 200), 'Route km': Number(p.routeKm) > 0 ? Math.round(Number(p.routeKm)) : '', 'Map pin': pin, 'Voucher': voucher
    };
    row['Reservation'] = days * CFG.RES_PER_DAY + gearFee_(row);   // brand-new riding gear is pre-order: paid with the reservation
    appendBooking_(row);
    SpreadsheetApp.flush();
    notifyOwnerNew_(row);
    if (email) sendMail_(email, 'Booking request received — ' + ref,
      '<p>Hi ' + esc_(first_(name)) + ',</p>' +
      '<p>Thanks for choosing RNR BIGBIKES RENTAL! We received your request <b>' + ref + '</b> for <b>' + esc_(bike || 'a big bike') +
      '</b>, ' + fmt_(pickup) + ' to ' + fmt_(ret) + '.</p>' +
      (voucher ? '<p>🎟️ Voucher <b>' + esc_(voucher) + '</b> is noted — the discount will be in your quote.</p>' : '') +
      '<p><b>Please don\'t pay yet.</b> We\'ll check the bike and confirm your slot shortly. Once confirmed, you\'ll get a second email with your payment details and have ' + CFG.HOLD_HOURS + ' hours to pay.</p>' +
      '<p>📬 <b>Watch for our next email</b> from ' + CFG.BUSINESS.email + '. If it isn\'t in your Inbox, please check <b>Spam</b> or <b>Promotions</b> and mark it "Not spam". ' +
      'Adding us to your contacts helps too.</p>' +
      footer_());
    return { ok: true, available: true, ref: ref };
  } finally {
    lock.releaseLock();
  }
}

function gearN_(x) { const n = Math.round(Number(x) || 0); return n > 0 ? Math.min(n, 6) : ''; }

function handleFeedback_(p) {
  const sh = book_().getSheetByName(CFG.FEEDBACK_SHEET) || book_().insertSheet(CFG.FEEDBACK_SHEET);
  if (sh.getLastColumn() < 8) sh.getRange(1, 1, 1, 8).setValues([['Date', 'Name', 'Rating', 'Bike', 'Message', 'May feature', 'Ref', 'Voucher']]);
  // Feedback from the "How was your ride?" email link is tied to the booking
  const ref = clip_(p.ref, 20), b = ref && verify_('feedback', ref, p.k) ? findBooking_(ref) : null;
  if (!b && tooMany_('fb:all', SPAM.FEEDBACK_HOUR)) return { ok: false, error: 'limit' };   // feedback not from an email link
  let code = '';
  if (b) {
    const lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      if (!b['Feedback at']) update_(b, { 'Feedback at': new Date() });
      if (voucherEligible_(b)) code = issueVoucher_(b);
    } finally { lock.releaseLock(); }
  }
  sh.appendRow([new Date(), clip_(p.name, 80), clip_(p.rating, 2), clip_(p.bike, 80), clip_(p.message, 2000), clip_(p.consent, 3), b ? b.Ref : '', code].map(safe_));
  alert_('⭐ New Feedback — RNR BIGBIKES', 'Rating: ' + clip_(p.rating, 2) + '/5\nName: ' + (clip_(p.name, 80) || '(anonymous)') +
    (b ? '\nBooking: ' + b.Ref + ' · ' + b.Name : '') +
    '\nBike: ' + (clip_(p.bike, 80) || '-') + '\nFeedback: ' + clip_(p.message, 2000) + '\nMay feature: ' + (clip_(p.consent, 3) || 'No') +
    (code ? '\n🎟️ First-time voucher ' + code + ' (' + CFG.VOUCHER_PERCENT + '%) emailed to the customer.' : ''), [], true);
  return { ok: true, voucher: !!code };
}

/* ======================================================================
 * Owner actions (pages opened from the owner's email buttons)
 * ==================================================================== */
function ownerPage_(action, b, sig) {
  const info = '<table class="t">' +
    tr_('Ref', b.Ref) + tr_('Status', b.Status) + tr_('Customer', b.Name) + tr_('Contact', b.Contact) + tr_('Email', b.Email || '—') +
    tr_('Bike', b.Bike) + tr_('Pick-up', fmt_(b.Pickup)) + tr_('Return', fmt_(b.Return)) + tr_('Days', b.Days + (extraHours_(b.Pickup, b.Return) ? ' + ' + extraHours_(b.Pickup, b.Return) + ' h extension' : '')) +
    tr_('Destination', b.Destination) + (b['Route km'] ? tr_('Route (est.)', b['Route km'] + ' km round trip') : '') +
    tr_('Delivery', b.Delivery) + (b.Address ? tr_('Address', b.Address) : '') + (b['Social'] ? tr_('Social', b['Social']) : '') +
    (b.Voucher ? tr_('Voucher', b.Voucher) : '') + tr_('Notes', b.Notes) + '</table>' +
    (b['Map pin'] ? '<p><a href="' + mapUrl_(b['Map pin']) + '" target="_blank">📍 Open delivery pin in Google Maps</a></p>' : '');
  const ref = JSON.stringify(String(b.Ref)), s = JSON.stringify(String(sig));
  const run = (fn, args) => 'go(function(r){return r.' + fn + '(' + ref + ',' + s + ',' + args + ')})';

  const dep = deposit_(b);
  const depRow = dep ? '<table class="t">' + tr_('Security deposit', peso_(dep.std) + ' at pick-up (' + peso_(dep.pp) + ' with PH passport)') + '</table>' : '';
  if (action === 'approve') {
    if (['REQUESTED', 'EXPIRED'].indexOf(b.Status) < 0) return page_('Already ' + b.Status, info + '<p>This booking is already <b>' + esc_(b.Status) + '</b>.</p>');
    const est = estimate_(b), days = est ? est.days : Math.max(1, Number(b.Days) || 1);
    const want = String(b.Delivery || 'No');
    const calc = est ? '<script>function rnrCalc(){var n=function(i){return Math.max(0,Math.round(Number(document.getElementById(i).value)||0))};' +
      'var r=n("rate")*' + est.days + ',t=r-Math.round(r*' + (est.pct || 0) + '/100)+' + est.other + '+n("dlv")+n("pu");document.getElementById("full").value=t}</script>' : '';
    return page_('Approve ' + b.Ref, info + depRow + calc +
      (est ? '<table class="t">' + est.lines.map(l => tr_(l[0], peso_(l[1]))).join('') + tr_('Estimate', peso_(est.total)) + '</table>' +
        '<label>Rate per day (₱) <span class="hint">— website price ' + peso_(est.siteRate) + '; change it for a discount or special rate</span><input id="rate" type="number" min="0" inputmode="numeric" value="' + est.siteRate + '" oninput="rnrCalc()"></label>' : '') +
      '<p class="hint" style="margin-top:14px">Customer asked for: <b>' + esc_(want === 'No' ? 'shop pick-up & return (no delivery)' : want === 'Both' ? 'delivery AND pick-up' : want === 'Delivery' ? 'delivery only' : 'pick-up (we collect) only') + '</b>. Type each fee separately (traffic & tolls change the price).</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<label>Delivery fee (₱)<input id="dlv" type="number" min="0" inputmode="numeric" placeholder="0"' + (est ? ' oninput="rnrCalc()"' : '') + '></label>' +
      '<label>Pick-up fee (₱)<input id="pu" type="number" min="0" inputmode="numeric" placeholder="0"' + (est ? ' oninput="rnrCalc()"' : '') + '></label></div>' +
      '<label>Full total for this rental (₱)<input id="full" type="number" min="0" inputmode="numeric" placeholder="e.g. 8997"' + (est ? ' value="' + est.total + '"' : '') + '></label>' +
      '<p class="hint">' + (est ? 'Adds up by itself from the rate, extension hours, km over the allowance, riding gear' + (est.discount ? ', voucher' : '') + ' and the two fees. You can still change it. ' : 'Rental + riding gear + delivery/pick-up fees. ') + 'Leave empty if not final yet — the customer can still pay the reservation.</p>' +
      (b.Voucher && !est ? '<p class="hint" style="color:#ffcf3a">🎟️ Voucher ' + esc_(b.Voucher) + ': ' + voucherPercent_(b.Voucher) + '% off the RENTAL fee (not deposit or delivery). Take it off before you type the full total.</p>' : '') +
      (Number(b.Gloves) > 0 ? '<p class="hint" style="color:#ffcf3a">🧤 Customer wants ' + esc_(gearText_({ Gloves: b.Gloves }, true)) + ' — add the gloves price to the total (and reservation) if they will pay it in advance.</p>' : '') +
      '<label>Reservation amount (₱) <span class="hint">— ₱1,000/day' + (gearCount_(b) ? ' + riding gear (paid in advance)' : '') + '</span><input id="res" type="number" min="0" value="' + Number(b.Reservation || days * CFG.RES_PER_DAY + gearFee_(b)) + '"></label>' +
      whoPicker_() +
      '<button onclick="' + esc_(run('approveBooking', 'val(\'full\'),val(\'res\'),val(\'who\'),val(\'rate\'),val(\'dlv\'),val(\'pu\')'))+ '">✅ Approve &amp; send payment link</button>');
  }
  if (action === 'decline') {
    if (b.Status !== 'REQUESTED') return page_('Already ' + b.Status, info);
    return page_('Decline ' + b.Ref, info +
      reasonPicker_('why', CFG.DECLINE_REASONS, 'Reason (the customer sees it)', 'e.g. bike is reserved for a group ride') + whoPicker_() +
      '<button class="no" onclick="' + esc_(run('declineBooking', 'reason(\'why\'),val(\'who\')'))+ '">❌ Decline booking</button>');
  }
  if (action === 'paid') {
    if (['APPROVED', 'EXPIRED', 'PAID-RESERVATION'].indexOf(b.Status) < 0) return page_('Already ' + b.Status, info + '<p>This booking is <b>' + esc_(b.Status) + '</b>.</p>');
    const opts = CFG.METHODS.map(m => '<option>' + m + '</option>').join('');
    const fullN = Number(b['Full total']) || 0, paidN = Number(b['Paid amount']) || 0;
    const suggest = b.Status === 'PAID-RESERVATION' && fullN ? Math.max(0, fullN - paidN) : Number(b['Reservation'] || 0);
    return page_('Mark paid ' + b.Ref, info +
      '<label>Payment type<select id="type"><option value="RESERVATION">Reservation</option><option value="FULL">Full payment</option>' +
      (b.Status === 'PAID-RESERVATION' ? '<option value="BALANCE">Balance (after reservation)</option>' : '') + '</select></label>' +
      '<label>Amount received, without PayPal fee (₱)<input id="amt" type="number" min="1" value="' + suggest + '"></label>' +
      '<label>Paid via<select id="via">' + opts + '</select></label>' +
      '<p class="hint">If paid via PayPal, the 5% fee is added to the invoice as a separate line. Check the money is really in the account first.</p>' + whoPicker_() +
      '<button onclick="' + esc_(run('markPaid', 'val(\'type\'),val(\'amt\'),val(\'via\'),val(\'who\')'))+ '">💰 Mark paid &amp; send invoice</button>');
  }
  if (action === 'ids') {
    const state = '<p>IDs: <b>' + esc_(b.IDs || 'not uploaded yet') + '</b>' +
      (b['IDs uploaded at'] instanceof Date ? ' · uploaded ' + fmt_(b['IDs uploaded at']) : '') + '</p>';
    const folder = liveIdFolder_(b);
    const copy = folder ? '<p>' + (b['ID copy'] ? '<a href="' + esc_(b['ID copy']) + '" target="_blank">🖨️ Open the printable ID copy (A4 PDF)</a>' :
      '<span class="hint">No printable copy yet.</span>') + '</p><button class="alt" onclick="' + esc_(run('idCopy', '0')) + '">🖨️ ' + (b['ID copy'] ? 'Make the print copy again' : 'Make a printable ID copy') + '</button>' : '';
    if (!folder) return page_('IDs ' + b.Ref, info + state +
      '<p>Customer\'s upload link (send on Messenger if needed):<br><a href="' + uploadLink_(b) + '">' + uploadLink_(b) + '</a></p>');
    const files = [];
    const it = folder.getFiles();
    while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) files.push(f); }
    files.sort((x, y) => x.getName() < y.getName() ? -1 : 1);
    // Links open in Google Drive, which only lets the owner's Google account see the files.
    const list = '<p class="hint">Files open in Google Drive — only the RNR Google account can see them. ' +
      'In Telegram, tap ⋮ → Open in browser if Drive asks you to sign in.</p><ul>' +
      files.map(f => '<li><a href="' + f.getUrl() + '" target="_blank">' + esc_(f.getName()) + '</a> (' + Math.ceil(f.getSize() / 1024) + ' KB)</li>').join('') +
      '</ul><p><a href="' + folder.getUrl() + '" target="_blank">Open the whole folder</a></p>';
    if (b.IDs !== 'UPLOADED') return page_('IDs ' + b.Ref, info + state + list + copy);
    return page_('Review IDs ' + b.Ref, info + state + list + copy + whoPicker_() +
      '<p class="hint">Check: driver\'s license is valid and matches the name; 2nd ID matches; proof of billing is recent.</p>' +
      '<button onclick="' + esc_(run('idsOk', 'val(\'who\')')) + '">✅ IDs OK</button>' +
      '<p style="margin-top:26px"><b>Or ask the customer to upload again</b><br><span class="hint">Tick only the file(s) with a problem — the good ones stay saved.</span></p>' +
      ID_SLOTS.filter(x => x[2]).map(x => '<label class="ck"><input type="checkbox" class="redo" value="' + x[0] + '"> ' + esc_(slotName_(x[0])) + '</label>').join('') +
      '<label>Need another file too? (optional — the customer gets an extra upload box)<input id="extra" maxlength="80" placeholder="e.g. Back of your driver\'s license"></label>' +
      '<label>Reason (the customer will see this)<input id="why" placeholder="e.g. license photo is blurry, please retake"></label>' +
      '<button class="no" onclick="' + esc_(run('idsAgain', 'val(\'why\'),ticked(),val(\'extra\'),val(\'who\')')) + '">↩️ Ask to upload again</button>');
  }
}

/** Called from the owner's Approve page. */
function approveBooking(ref, sig, full, res, who, rate, dlv, pu) {
  if (!verify_('approve', ref, sig)) throw new Error('Link not valid');
  who = whoOk_(who);
  const b = findBooking_(ref);
  if (!b || ['REQUESTED', 'EXPIRED'].indexOf(b.Status) < 0) throw new Error('This booking can no longer be approved.');
  const clash = bookings_().some(r => r.Ref !== b.Ref && isBlocking_(r) && sameBike_(r, b.BikeId, b.Bike) && overlaps_(r.Pickup, r.Return, b.Pickup, b.Return));
  if (clash) throw new Error('This bike is already booked on these dates. Decline it or change the bike first.');
  const n = x => Math.max(0, Math.round(Number(x) || 0));
  const fullN = n(full), resN = n(res) || (b.Days * CFG.RES_PER_DAY + gearFee_(b)), dlvN = n(dlv), puN = n(pu);
  const est = estimate_(b), rateN = n(rate), changed = est && rateN && rateN !== est.siteRate;
  const dep = deposit_(b);
  const payBy = new Date(Date.now() + CFG.HOLD_HOURS * 3600000);
  update_(b, { 'Status': 'APPROVED', 'Reservation': resN, 'Full total': fullN || '', 'Approved at': new Date(), 'Pay by': payBy,
    'Rate per day': rateN || '', 'Delivery fee': dlvN || '', 'Pick-up fee': puN || '', 'Deposit': dep ? dep.std : '', 'Approved by': who,
    'Staff notes': addNote_(b, 'Approved by ' + who + ' on ' + stamp_() + (changed ? ' · rate ' + peso_(est.siteRate) + ' → ' + peso_(rateN) + '/day' : '')) });
  const link = payLink_(b, resN, fullN);
  const fees = (dlvN ? 'Delivery fee: <b>' + peso_(dlvN) + '</b><br>' : '') + (puN ? 'Pick-up fee: <b>' + peso_(puN) + '</b><br>' : '');
  // Calm wording + a visible link: "Secure your slot" / "secure payment page" buttons made Gmail file this as spam.
  if (b.Email) sendMail_(b.Email, 'Your RNR booking ' + b.Ref + ' is confirmed',
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p>' +
    '<p>Good news — your <b>' + esc_(b.Bike) + '</b> is available for ' + fmt_(b.Pickup) + ' to ' + fmt_(b.Return) + ', and we are holding it for you.</p>' +
    '<p>Please settle the reservation within <b>' + CFG.HOLD_HOURS + ' hours (until ' + fmt_(payBy) + ')</b> to keep this slot. After that, it opens up to other riders.</p>' +
    '<p>Reservation: <b>' + peso_(resN) + '</b>' + (fullN ? ' &middot; Full amount: <b>' + peso_(fullN) + '</b>' : '') +
    (gearCount_(b) ? '<br>Includes your riding gear (' + esc_(gearText_(b)) + '), paid in advance.' : '') + '</p>' +
    (fees ? '<p>' + fees + '</p>' : '') +
    (dep ? '<p>Security deposit: <b>' + peso_(dep.std) + '</b> (' + peso_(dep.pp) + ' with a valid Philippine passport) — paid in person at pick-up and refunded when you return the bike.</p>' : '') +
    button_('View booking &amp; payment details', link) + linkLine_(link) +
    '<p>Please pay only to the accounts shown on that page. Questions? Call or text ' + CFG.BUSINESS.phone + '.</p>' + footer_());
  sendMail_(CFG.OWNER_EMAIL, 'Approved ' + b.Ref + ' — waiting for payment',
    '<p>Payment link sent to ' + esc_(b.Email || '(no email — send the link below by Messenger)') + '.</p>' +
    '<p>Pay link: <a href="' + link + '">' + link + '</a></p>' +
    '<p>When the payment arrives:</p>' + button_('💰 Mark paid & send invoice', actionUrl_('paid', b.Ref)));
  alert_('✅ Approved ' + b.Ref + ' — by ' + who, b.Name + ' · ' + b.Bike + '\nWaiting for payment · pay by: ' + fmt_(payBy) +
    '\nReservation ' + peso_(resN) + (fullN ? ' · full ' + peso_(fullN) : '') + (dlvN ? ' · delivery ' + peso_(dlvN) : '') + (puN ? ' · pick-up ' + peso_(puN) : '') +
    (changed ? '\nRate changed: ' + peso_(est.siteRate) + ' → ' + peso_(rateN) + '/day' : '') +
    (b.Email ? '' : '\nNo email — send this pay link on Messenger:\n' + link), [['💰 Mark paid & send invoice', actionUrl_('paid', b.Ref)]]);
  syncCalendarSafe_();
  return 'Approved. ' + (b.Email ? 'Payment link emailed to the customer.' : 'No customer email — copy this link and send it on Messenger:') +
    '<br><br><a href="' + link + '">' + link + '</a><br><br>You\'ll get an email with the "Mark paid" button.';
}

/** Called from the owner's Decline page. */
function declineBooking(ref, sig, reason, who) {
  if (!verify_('decline', ref, sig)) throw new Error('Link not valid');
  who = whoOk_(who);
  const b = findBooking_(ref);
  if (!b || b.Status !== 'REQUESTED') throw new Error('This booking can no longer be declined here.');
  reason = clip_(reason, 300);
  update_(b, { 'Status': 'DECLINED', 'Staff notes': addNote_(b, 'Declined by ' + who + ' on ' + stamp_() + (reason ? ': ' + reason : '')) });
  alert_('❌ Declined ' + b.Ref + ' — by ' + who, b.Name + ' · ' + b.Bike + (reason ? '\nReason: ' + reason : ''), []);
  if (b.Email) sendMail_(b.Email, 'About your booking request — ' + b.Ref,
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Sorry — we can\'t confirm <b>' + esc_(b.Bike) + '</b> for ' + fmt_(b.Pickup) + ' to ' + fmt_(b.Return) + '.' +
    (reason ? ' Reason: ' + esc_(reason) + '.' : '') + '</p>' +
    '<p>Other bikes may be free on your dates — see our <a href="' + siteUrl_() + '/fleet.html">fleet</a> or message us and we\'ll help you choose.</p>' + footer_());
  syncCalendarSafe_();
  return 'Declined.' + (b.Email ? ' The customer was emailed.' : ' No customer email — please tell them on Messenger.');
}

/** Called from the owner's Mark paid page. Makes and sends the invoice. */
function markPaid(ref, sig, type, amount, via, who) {
  if (!verify_('paid', ref, sig)) throw new Error('Link not valid');
  who = whoOk_(who);
  const b = findBooking_(ref);
  if (!b || ['APPROVED', 'EXPIRED', 'PAID-RESERVATION'].indexOf(b.Status) < 0) throw new Error('This booking can no longer be marked paid.');
  return markPaidCore_(b, type, amount, via, who).html;
}
/** Records a payment, makes + emails the invoice. Used by Mark paid (email/Telegram) and 💰 Fully paid (Staff page). */
function markPaidCore_(b, type, amount, via, who) {
  type = ['RESERVATION', 'FULL', 'BALANCE'].indexOf(type) >= 0 ? type : 'FULL';
  const amt = Math.round(Number(amount) || 0);
  if (amt <= 0) throw new Error('Enter the amount received.');
  via = CFG.METHODS.indexOf(via) >= 0 ? via : 'Other';
  const fee = via === 'PayPal' ? Math.ceil(amt * CFG.PAYPAL_FEE) : 0;

  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let invNo;
  try { invNo = nextInvoice_(); } finally { lock.releaseLock(); }

  const pdf = invoicePdf_(b, invNo, type, amt, fee, via);
  const file = folder_(CFG.INVOICE_FOLDER).createFile(pdf);
  const status = type === 'RESERVATION' ? 'PAID-RESERVATION' : 'PAID-FULL';
  const prevPaid = Number(b['Paid amount']) || 0;
  const keep = b.Status === 'IN-USE' ? 'IN-USE' : status;   // bike already out: stays "in use"
  update_(b, { 'Status': keep, 'Paid type': type, 'Paid amount': prevPaid + amt + fee, 'Paid via': via, 'Paid at': new Date(),
    'Invoice no': b['Invoice no'] ? b['Invoice no'] + ', ' + invNo : invNo, 'Invoice PDF': file.getUrl(),
    'Staff notes': addNote_(b, 'Paid ' + peso_(amt + fee) + ' via ' + via + ' (' + type.toLowerCase() + ') — marked by ' + who + ' on ' + stamp_()) });
  if (b.Voucher) useVoucher_(b.Voucher, b.Ref);
  syncCalendarSafe_();

  const full = Number(b['Full total']) || 0;
  const balance = type === 'RESERVATION' && full ? Math.max(0, full - amt) : 0;
  const dep = deposit_(b);
  const needIds = ['OK', 'UPLOADED'].indexOf(b.IDs) < 0;
  if (b.Email) sendMail_(b.Email, 'Payment received — ' + b.Ref + ' (' + invNo + ')',
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>We received your payment of <b>' + peso_(amt + fee) + '</b> via ' + via +
    '. Your slot for <b>' + esc_(b.Bike) + '</b> (' + fmt_(b.Pickup) + ' to ' + fmt_(b.Return) + ') is locked in. Your invoice is attached.</p>' +
    (balance ? '<p>Balance due at pick-up: <b>' + peso_(balance) + '</b>.</p>' : '') +
    (needIds ?
      '<p><b>Next step — upload your requirements:</b> 2 valid IDs (one must be your driver\'s license) and 1 recent proof of billing. ' +
      'Foreign riders: passport + driver\'s license or IDP + hotel/Airbnb booking.</p>' +
      button_('🪪 Upload your IDs', uploadLink_(b)) + linkLine_(uploadLink_(b)) +
      '<p style="color:#777;font-size:13px">Only our team can see your files, and they are deleted ' + CFG.ID_KEEP_MONTHS + ' months after your rental.</p>' : '') +
    '<p>Bring the original IDs at pick-up. The refundable security deposit' + (dep ? ' of <b>' + peso_(dep.std) + '</b> (' + peso_(dep.pp) + ' with a valid Philippine passport)' : '') + ' is paid at pick-up.</p>' +
    '<p>Need to reschedule? One free reschedule, subject to availability, within 7 days of your original date. Beyond 7 days, the payment is forfeited.</p>' +
    '<p>🆘 <b>Save this for your ride:</b> <a href="' + siteUrl_() + '/help.html">Need help on the road?</a> — call 911 or RNR, share your location, and find the nearest hospital, vulcanizing shop or gas station.</p>' + footer_(),
    [pdf]);
  alert_('💰 Paid ' + b.Ref + ' — ' + invNo + ' — by ' + who, b.Name + ' · ' + b.Bike + '\n' + peso_(amt + fee) + ' via ' + via + ' (' + type.toLowerCase() + ')' +
    (balance ? '\nBalance at pick-up: ' + peso_(balance) : '') + '\nPick-up: ' + fmt_(b.Pickup) +
    (needIds ? '\nIDs: ' + (b.Email ? 'upload link emailed to the customer' : 'NO EMAIL — send the ID upload link on Messenger:\n' + uploadLink_(b)) : ''),
    [['📄 Invoice PDF', file.getUrl()]]);
  return { invNo: invNo, status: keep, html: 'Marked ' + keep + '. Invoice ' + invNo + (b.Email ? ' emailed to the customer.' : ' saved (no customer email — send it on Messenger).') +
    '<br><br><a href="' + file.getUrl() + '" target="_blank">Open invoice PDF</a>' +
    (needIds ? '<br><br>Customer\'s ID upload link' + (b.Email ? ' (already emailed)' : ' — send it on Messenger') + ':<br><a href="' + uploadLink_(b) + '">' + uploadLink_(b) + '</a>' : '') };
}

/* ======================================================================
 * ID upload (website upload.html → private Drive folder → owner review)
 * ==================================================================== */

/** What the upload page shows before the customer uploads (only with a valid link). */
function uploadInfo_(ref, k) {
  ref = clip_(ref, 20);
  if (!verify_('upload', ref, k)) return { ok: false, error: 'link' };
  const b = findBooking_(ref);
  if (!b) return { ok: false, error: 'link' };
  return {
    ok: true, ref: b.Ref, first: first_(b.Name), bike: String(b.Bike || ''), pickup: fmt_(b.Pickup),
    state: b.IDs === 'OK' ? 'verified' : (b.IDs === 'DELETED' || CFG.UPLOAD_OPEN.indexOf(b.Status) < 0 ? 'closed' :
      (b.IDs === 'UPLOADED' ? 'received' : (b.IDs === 'REUPLOAD' ? 'again' : 'open'))),
    reason: b.IDs === 'REUPLOAD' ? String(b['IDs note'] || '') : '',
    redo: b.IDs === 'REUPLOAD' ? redoSlots_(b) : [],      // empty = upload everything again
    extra: b.IDs === 'REUPLOAD' ? String(b['IDs extra'] || '') : ''
  };
}

/** Customer-facing names of the upload slots (same as upload.html). */
function slotName_(field) {
  return { f1: 'Driver\'s license', f2: 'Second valid ID', f3: 'Proof of billing', f4: 'Extra file' }[field] || field;
}
/** Slots the customer must upload again after "Ask to upload again". Empty = all (no earlier files kept). */
function redoSlots_(b) {
  if (!liveIdFolder_(b)) return [];
  const valid = ID_SLOTS.map(x => x[0]);
  return String(b['IDs redo'] || '').split(',').map(x => x.trim()).filter(x => valid.indexOf(x) >= 0);
}

/** Receives the files from upload.html. Each file arrives as a data: URL (photos already shrunk by the page). */
function handleIds_(p) {
  const ref = clip_(p.ref, 20);
  if (!verify_('upload', ref, p.k)) return { ok: false, error: 'link' };
  if (p.consent !== 'yes') return { ok: false, error: 'consent' };
  const b = findBooking_(ref);
  if (!b) return { ok: false, error: 'link' };
  if (b.IDs === 'OK') return { ok: false, error: 'verified' };
  if (b.IDs === 'DELETED' || CFG.UPLOAD_OPEN.indexOf(b.Status) < 0) return { ok: false, error: 'closed' };

  // After "Ask to upload again" with ticked files, only those slots are needed — the good files stay.
  const redo = b.IDs === 'REUPLOAD' ? redoSlots_(b) : [];
  const extra = b.IDs === 'REUPLOAD' ? String(b['IDs extra'] || '') : '';
  const files = [], slots = [];
  for (let i = 0; i < ID_SLOTS.length; i++) {
    const field = ID_SLOTS[i][0];
    if (redo.length && redo.indexOf(field) < 0) continue;
    const label = field === 'f4' && extra ? 'Extra - ' + extra.replace(/[^\w .,'()-]/g, '').slice(0, 60) : ID_SLOTS[i][1];
    const required = redo.length ? true : ID_SLOTS[i][2];
    const blob = dataUrlBlob_(p[field]);
    if (blob === null) { if (required) return { ok: false, error: 'missing', slot: field }; continue; }
    if (blob === 'type') return { ok: false, error: 'type', slot: field };
    if (blob === 'size') return { ok: false, error: 'size', slot: field };
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }[blob.getContentType()];
    files.push(blob.setName(b.Ref + ' ' + (i + 1) + ' ' + label + '.' + ext));
    slots.push(field);
  }

  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let folder;
  try {
    folder = liveIdFolder_(b) || subFolder_(folder_(CFG.ID_FOLDER), b.Ref);
    // A full upload replaces all earlier files; a partial one replaces only the re-sent slots.
    const prefixes = slots.map(f => b.Ref + ' ' + (ID_SLOTS.map(x => x[0]).indexOf(f) + 1) + ' ');
    const old = folder.getFiles();
    while (old.hasNext()) {
      const f = old.next();
      if (!redo.length || prefixes.some(x => f.getName().indexOf(x) === 0)) f.setTrashed(true);
    }
    files.forEach(f => folder.createFile(f));
    update_(b, { 'IDs': 'UPLOADED', 'IDs note': '', 'IDs redo': '', 'IDs extra': '', 'IDs folder': folder.getUrl(), 'IDs uploaded at': new Date() });
  } finally { lock.releaseLock(); }

  let copyUrl = '';
  try { copyUrl = makeIdCopy_(b, folder); } catch (e) { console.error('ID copy ' + b.Ref + ': ' + e); }   // never block the upload
  const review = actionUrl_('ids', b.Ref);
  const what = redo.length ? 're-sent ' + slots.map(f => f === 'f4' && extra ? extra : slotName_(f)).join(', ') + ' (other files kept)' : 'uploaded ' + files.length + ' file(s)';
  sendMail_(CFG.OWNER_EMAIL, '🪪 IDs ' + (redo.length ? 're-sent' : 'uploaded') + ' — ' + b.Ref + ' ' + b.Name,
    '<p><b>' + esc_(b.Name) + '</b> ' + esc_(what) + ' for <b>' + esc_(b.Ref) + '</b> · ' + esc_(b.Bike) + ' · ' + fmt_(b.Pickup) + '.</p>' +
    (copyUrl ? button_('🖨️ Print ID copy', copyUrl) : '') + button_('🔍 Review IDs', review, '#cfd2da') +
    '<p style="color:#777;font-size:13px">The print copy opens in Google Drive (only the RNR Google account can see it) and is deleted together with the IDs.</p>');
  alert_('🪪 IDs ' + (redo.length ? 're-sent' : 'uploaded') + ' — ' + b.Ref, b.Name + ' · ' + b.Bike + '\nPick-up: ' + fmt_(b.Pickup) + '\n' + what.charAt(0).toUpperCase() + what.slice(1) + '. Tap to review (files open only in the RNR Google account).',
    (copyUrl ? [['🖨️ Print ID copy', copyUrl]] : []).concat([['🔍 Review IDs', review]]));
  if (b.Email) sendMail_(b.Email, 'We received your IDs — ' + b.Ref,
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Thanks! We received your documents for <b>' + esc_(b.Ref) + '</b>. ' +
    'We\'ll check them and let you know if anything else is needed.</p>' +
    '<p>Please bring the original IDs at pick-up (' + fmt_(b.Pickup) + ').</p>' + footer_());
  return { ok: true, count: files.length };
}

/* ---------- Printable ID copy: one A4 page, booking details on top, the IDs at real card size ---------- */
const ID_COPY_SUFFIX = ' ID copy.pdf';
/** Width / height in pixels of a JPEG or PNG (bytes from a Blob), or null. */
function imgSize_(bytes) {
  const u = i => bytes[i] & 255;
  if (u(0) === 0x89 && u(1) === 0x50) return { w: (u(16) << 24 | u(17) << 16 | u(18) << 8 | u(19)), h: (u(20) << 24 | u(21) << 16 | u(22) << 8 | u(23)) };
  if (u(0) !== 0xFF || u(1) !== 0xD8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (u(i) !== 0xFF) { i++; continue; }
    const m = u(i + 1), len = u(i + 2) << 8 | u(i + 3);
    if (m >= 0xC0 && m <= 0xCF && [0xC4, 0xC8, 0xCC].indexOf(m) < 0) return { w: u(i + 7) << 8 | u(i + 8), h: u(i + 5) << 8 | u(i + 6) };
    i += 2 + len;
  }
  return null;
}
/** Builds "<Ref> ID copy.pdf" in the booking's private ID folder (replacing an older one). Returns its link. */
function makeIdCopy_(b, folder) {
  folder = folder || liveIdFolder_(b);
  if (!folder) return '';
  const files = [], it = folder.getFiles();
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) files.push(f); }
  files.filter(f => f.getName().slice(-ID_COPY_SUFFIX.length) === ID_COPY_SUFFIX).forEach(f => f.setTrashed(true));
  const ids = files.filter(f => f.getName().slice(-ID_COPY_SUFFIX.length) !== ID_COPY_SUFFIX).sort((x, y) => x.getName() < y.getName() ? -1 : 1);
  const cells = ids.map(f => {
    const name = f.getName().replace(new RegExp('^' + String(b.Ref).replace(/[^\w-]/g, '') + ' \\d+ '), '').replace(/\.\w+$/, '');
    const bl = f.getBlob(), type = bl.getContentType();
    if (type === 'application/pdf') return '<td class="c"><div class="cap">' + esc_(name) + '</div><div class="pdf">PDF file — print it from the ID folder</div></td>';
    const bytes = bl.getBytes(), sz = imgSize_(bytes), doc = /billing/i.test(name);
    const boxW = doc ? 120 : 86, boxH = doc ? 110 : 62;          // mm: IDs at card size (85.6 × 54), proof of billing a bit bigger
    let w = boxW, h = boxH;
    if (sz && sz.w && sz.h) { const k = Math.min(boxW / sz.w, boxH / sz.h); w = Math.round(sz.w * k); h = Math.round(sz.h * k); }
    return '<td class="c"' + (doc ? ' colspan="2"' : '') + '><div class="cap">' + esc_(name) + '</div><img src="data:' + type + ';base64,' + Utilities.base64Encode(bytes) +
      '" style="width:' + w + 'mm;height:' + h + 'mm"></td>';
  });
  // two ID cards per row; proof of billing gets its own row
  const rows = []; let cur = [];
  cells.forEach(c => { if (c.indexOf('colspan') >= 0) { if (cur.length) rows.push(cur); rows.push([c]); cur = []; } else { cur.push(c); if (cur.length === 2) { rows.push(cur); cur = []; } } });
  if (cur.length) rows.push(cur);
  const B = CFG.BUSINESS;
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;font-size:11px;color:#111;margin:18px}' +
    'h1{font-size:16px;margin:0}.d{width:100%;border-collapse:collapse;margin:8px 0 10px}.d td{border:1px solid #bbb;padding:4px 6px;vertical-align:top}.d td.k{width:16%;color:#555}' +
    '.g{border-collapse:collapse}.c{padding:6px 10px 10px 0;vertical-align:top}.cap{font-weight:bold;font-size:10px;margin-bottom:3px}img{border:1px solid #999}' +
    '.pdf{border:1px dashed #999;padding:14px;width:70mm;color:#555}.s{width:100%;margin-top:18px;border-collapse:collapse}.s td{padding-top:26px;width:33%}.s span{border-top:1px solid #111;display:block;padding-top:3px;margin-right:16px}' +
    '</style></head><body><h1>' + esc_(B.name) + ' — ID copy</h1><div>' + esc_(B.address) + ' · ' + esc_(B.phone) + '</div>' +
    '<table class="d"><tr><td class="k">Booking ref</td><td><b>' + esc_(b.Ref) + '</b></td><td class="k">Bike</td><td>' + esc_(b.Bike) + '</td></tr>' +
    '<tr><td class="k">Customer</td><td><b>' + esc_(b.Name) + '</b></td><td class="k">Contact</td><td>' + esc_(b.Contact) + '</td></tr>' +
    '<tr><td class="k">Email</td><td>' + esc_(b.Email || '—') + '</td><td class="k">Social</td><td>' + esc_(b['Social'] || '—') + '</td></tr>' +
    '<tr><td class="k">Pick-up</td><td>' + fmt_(b.Pickup) + '</td><td class="k">Return</td><td>' + fmt_(b.Return) + '</td></tr>' +
    '<tr><td class="k">Address</td><td colspan="3">' + esc_(b.Address || '—') + '</td></tr></table>' +
    '<table class="g">' + rows.map(r => '<tr>' + r.join('') + '</tr>').join('') + '</table>' +
    '<table class="s"><tr><td><span>Customer signature</span></td><td><span>Released by (staff)</span></td><td><span>Date</span></td></tr></table>' +
    '<p style="color:#777;font-size:9px;margin-top:12px">Printed ' + stamp_() + ' · For RNR rental records only. Keep with the rental contract; shred when no longer needed.</p></body></html>';
  const pdf = Utilities.newBlob(html, 'text/html', b.Ref + ' ID copy.html').getAs('application/pdf').setName(b.Ref + ID_COPY_SUFFIX);
  const url = folder.createFile(pdf).getUrl();
  update_(b, { 'ID copy': url });
  return url;
}
/** Owner page button: make (or remake) the printable ID copy. */
function idCopy(ref, sig) {
  if (!verify_('ids', ref, sig)) throw new Error('Link not valid');
  const b = findBooking_(ref);
  if (!b || !liveIdFolder_(b)) throw new Error('No ID files for this booking.');
  const url = makeIdCopy_(b);
  return 'Printable ID copy ready: <a href="' + url + '" target="_blank">🖨️ Open it (A4 PDF)</a>';
}

/** Owner: IDs are fine. */
function idsOk(ref, sig, who) {
  if (!verify_('ids', ref, sig)) throw new Error('Link not valid');
  who = whoOk_(who);
  const b = findBooking_(ref);
  if (!b || b.IDs !== 'UPLOADED') throw new Error('Nothing to review for this booking right now.');
  update_(b, { 'IDs': 'OK', 'Staff notes': addNote_(b, 'IDs checked OK by ' + who + ' on ' + stamp_()) });
  alert_('✅ IDs OK — ' + b.Ref + ' — by ' + who, b.Name + ' · ' + b.Bike + ' · ' + fmt_(b.Pickup), b['ID copy'] ? [['🖨️ Print ID copy', String(b['ID copy'])]] : []);
  if (b.Email) sendMail_(b.Email, 'Documents verified — ' + b.Ref,
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Your documents for <b>' + esc_(b.Ref) + '</b> are verified ✅. ' +
    'See you at pick-up on ' + fmt_(b.Pickup) + '! Please bring the original IDs and the security deposit.</p>' + footer_());
  return 'Marked IDs OK.' + (b.Email ? ' The customer was emailed.' : '');
}

/** Owner: ask the customer to upload again (blurry photo, wrong document...). */
// slots: ticked files to redo, e.g. "f1,f3" (none ticked and no extra = everything again); extra: another file to add
function idsAgain(ref, sig, reason, slots, extra, who) {
  if (!verify_('ids', ref, sig)) throw new Error('Link not valid');
  who = whoOk_(who);
  const b = findBooking_(ref);
  if (!b || b.IDs !== 'UPLOADED') throw new Error('Nothing to review for this booking right now.');
  reason = clip_(reason, 300);
  extra = clip_(extra, 80);
  const valid = ID_SLOTS.filter(x => x[2]).map(x => x[0]);
  let redo = String(slots || '').split(',').map(x => x.trim()).filter((x, i, a) => valid.indexOf(x) >= 0 && a.indexOf(x) === i);
  if (extra) redo.push('f4');
  if (!liveIdFolder_(b)) redo = [];   // earlier files are gone: everything again
  update_(b, { 'IDs': 'REUPLOAD', 'IDs note': reason, 'IDs redo': redo.join(','), 'IDs extra': extra,
    'Staff notes': addNote_(b, 'Asked to upload IDs again by ' + who + ' on ' + stamp_() + (reason ? ': ' + reason : '')) });
  const link = uploadLink_(b);
  const need = redo.length ? redo.map(f => f === 'f4' && extra ? extra : slotName_(f)) : ['all documents'];
  alert_('↩️ IDs: asked to upload again — ' + b.Ref + ' — by ' + who, b.Name + '\nFiles: ' + need.join(', ') + (reason ? '\nReason: ' + reason : ''), []);
  if (b.Email) sendMail_(b.Email, 'Please upload ' + (redo.length ? 'a document' : 'your IDs') + ' again — ' + b.Ref,
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>We need ' + (redo.length ? 'the following for <b>' + esc_(b.Ref) + '</b>:</p><ul>' +
      need.map(x => '<li><b>' + esc_(x) + '</b></li>').join('') + '</ul><p>Your other documents are saved — no need to send them again.' :
      'a clearer copy of your documents for <b>' + esc_(b.Ref) + '</b>.') +
    (reason ? '</p><p>Note from us: <b>' + esc_(reason) + '</b>' : '') + '</p>' + button_('🪪 Upload now', link) + linkLine_(link) + footer_());
  return 'Asked to upload again: ' + esc_(need.join(', ')) + '.' + (b.Email ? ' The customer was emailed.' : ' No customer email — send this link on Messenger:') +
    '<br><br><a href="' + link + '">' + link + '</a>';
}

/** Daily: move ID files to Drive Trash ID_KEEP_MONTHS after the return date (Drive empties Trash after 30 days). */
function purgeOldIds() {
  const now = new Date();
  bookings_().forEach(b => {
    if (!b['IDs folder'] || b.IDs === 'DELETED') return;
    const end = b.Return instanceof Date ? b.Return : (b['IDs uploaded at'] instanceof Date ? b['IDs uploaded at'] : null);
    if (!end || keepUntil_(end) > now) return;
    try {
      const folder = idFolderOf_(b);
      if (folder) folder.setTrashed(true);
      update_(b, { 'IDs': 'DELETED', 'IDs folder': '', 'IDs deleted at': now });
    } catch (e) { console.error('purgeOldIds ' + b.Ref + ': ' + e); }   // tries again tomorrow
  });
}
function keepUntil_(end) { const d = new Date(end.getTime()); d.setMonth(d.getMonth() + CFG.ID_KEEP_MONTHS); return d; }

/* ======================================================================
 * Hourly: release unpaid slots after 24 hours
 * ==================================================================== */
function releaseExpired() {
  const now = new Date();
  bookings_().filter(r => r.Status === 'APPROVED' && r['Pay by'] instanceof Date && r['Pay by'] < now).forEach(b => {
    update_(b, { 'Status': 'EXPIRED' });
    if (b.Email) sendMail_(b.Email, 'Booking released — ' + b.Ref,
      '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>We didn\'t receive payment for <b>' + b.Ref + '</b> within ' + CFG.HOLD_HOURS +
      ' hours, so the slot was released. If you still want to ride, message us — we\'ll check if it\'s still free.</p>' + footer_());
    sendMail_(CFG.OWNER_EMAIL, 'Released (unpaid) — ' + b.Ref, '<p>' + esc_(b.Name) + ' · ' + esc_(b.Bike) + ' · ' + fmt_(b.Pickup) +
      '</p><p>If they pay late, you can still use:</p>' + button_('💰 Mark paid & send invoice', actionUrl_('paid', b.Ref)));
    alert_('⌛ Released (unpaid 24h) — ' + b.Ref, b.Name + ' · ' + b.Bike + ' · ' + fmt_(b.Pickup), [['💰 Paid late? Mark paid', actionUrl_('paid', b.Ref)]]);
  });
  lateAlerts_(now);
  syncCalendarSafe_();   // hourly: also picks up changes typed into the Sheet (e.g. CANCELLED, MAINTENANCE)
}
/** Telegram alert (once) when a bike that is out (IN-USE) is past its return time. */
function lateAlerts_(now) {
  const late = (CFG.LATE_ALERT_MINUTES || 60) * 60000;
  bookings_().filter(r => r.Status === 'IN-USE' && r.Return instanceof Date && now - r.Return > late && !r['Late alert']).forEach(b => {
    update_(b, { 'Late alert': now });
    alert_('⏰ LATE — ' + b.Ref + ' not returned yet', b.Name + ' · ' + b.Bike + (b.Contact ? '\n📞 ' + b.Contact : '') + '\nWas due: ' + fmt_(b.Return) +
      '\nCall the customer. Extension hours are charged per hour. Tap ✅ Returned on the Staff page when the bike is back.', []);
  });
}

/* ======================================================================
 * Availability for the website (no customer details)
 * ==================================================================== */
function availability_() {
  const cache = CacheService.getScriptCache();
  try { const c = cache.get('avail'); if (c) return JSON.parse(c); } catch (e) {}
  const out = availabilityFresh_();
  try { cache.put('avail', JSON.stringify(out), 60); } catch (e) {}   // the website reads at most once a minute from the Sheet
  return out;
}
/** Forget the cached availability (called whenever a booking row changes). */
function availChanged_() { try { CacheService.getScriptCache().remove('avail'); } catch (e) {} }
function availabilityFresh_() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const items = bookings_().filter(r => isBlocking_(r) && r.Return instanceof Date && r.Return >= today).map(r => ({
    bike: String(r.BikeId || r.Bike || ''),
    from: r.Pickup instanceof Date ? r.Pickup.toISOString() : '',
    to: r.Return.toISOString(),
    status: r.Status === 'MAINTENANCE' ? 'maintenance' : (r.Status === 'APPROVED' ? 'hold' : 'booked')
  }));
  const info = bikeInfo_(), now = new Date();
  Object.keys(info).forEach(id => {
    const end = info[id].until ? parseDT_(info[id].until + ' 23:59') : null;
    if (end && end > now) items.push({ bike: id, from: now.toISOString(), to: end.toISOString(), status: 'maintenance' });
  });
  return { ok: true, updated: new Date().toISOString(), gap: CFG.GAP_MINUTES || 0, items: items };
}

/* ======================================================================
 * Invoice PDF (same layout as the RNR invoice)
 * ==================================================================== */
function invoicePdf_(b, invNo, type, amt, fee, via) {
  const logo = img_(siteUrl_() + '/assets/logo.jpg');
  const bikeImg = b.BikeId ? img_(siteUrl_() + '/assets/bikes/' + encodeURIComponent(b.BikeId) + '.jpg') : '';
  const sigId = PropertiesService.getScriptProperties().getProperty('SIGNATURE_FILE_ID');
  let sigImg = '';
  if (sigId) { try { const bl = DriveApp.getFileById(sigId).getBlob(); sigImg = 'data:' + bl.getContentType() + ';base64,' + Utilities.base64Encode(bl.getBytes()); } catch (e) {} }

  const days = Number(b.Days) || 1;
  const label = type === 'RESERVATION' ? 'Reservation for ' : (type === 'BALANCE' ? 'Balance payment for ' : 'Full payment for ');
  const lines = [{ img: bikeImg, item: label + b.Bike, sub: fmt_(b.Pickup) + ' – ' + fmt_(b.Return) + (extraHours_(b.Pickup, b.Return) ? ' (' + days + (days > 1 ? ' days' : ' day') + ' + ' + extraHours_(b.Pickup, b.Return) + ' h extension)' : '') + ' · Ref ' + b.Ref +
    (b.Voucher ? ' · Voucher ' + b.Voucher + ' (' + voucherPercent_(b.Voucher) + '% off rental) applied' : ''), unit: 'days', qty: days, cost: amt / days, total: amt }];
  if (fee) lines.push({ img: '', item: 'PayPal processing fee (5%)', sub: '', unit: '', qty: 1, cost: fee, total: fee });
  const total = amt + fee, today = fmtD_(new Date()), B = CFG.BUSINESS;
  const full = Number(b['Full total']) || 0;
  const balance = type === 'RESERVATION' && full ? Math.max(0, full - amt) : 0;

  const html = '<html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;color:#222;font-size:12px;margin:28px}' +
    '.h{width:100%;border-collapse:collapse}.h td{vertical-align:top}.biz b{font-size:15px}.inv{text-align:right}.inv h1{font-size:26px;margin:0 0 6px;letter-spacing:1px}' +
    '.items{width:100%;border-collapse:collapse;margin-top:18px}.items th{background:#eee;text-align:left;padding:8px;font-size:12px}.items td{padding:8px;border-bottom:1px solid #e5e5e5;vertical-align:middle}' +
    '.r{text-align:right}.sub{color:#888;font-size:11px}.tot{width:45%;margin-left:55%;border-collapse:collapse;margin-top:12px}.tot td{padding:6px 8px}.tot tr.g td{border-top:1px solid #ccc;font-weight:bold;font-size:14px}' +
    '.paid{display:inline-block;border:3px solid #4aa3df;color:#4aa3df;font-size:26px;font-weight:bold;padding:6px 18px;border-radius:8px;letter-spacing:3px}' +
    '</style></head><body>' +
    '<table class="h"><tr><td style="width:90px">' + (logo ? '<img src="' + logo + '" width="80">' : '') + '</td>' +
    '<td class="biz"><b>' + B.name + '/<br>' + B.jp + '</b><br>' + B.address + '<br>' + B.phone + '<br>' + B.email + '</td>' +
    '<td class="inv"><h1>INVOICE</h1>#' + invNo + '<br>Booking Ref: ' + esc_(b.Ref) + '<br>Date: ' + today + '<br>Due Date: ' + today + '</td></tr></table>' +
    '<p style="margin-top:22px"><b>Bill To: ' + esc_(b.Name) + '</b><br>' + (b.Address ? esc_(b.Address) + '<br>' : '') + esc_(b.Contact) + (b.Email ? '<br>' + esc_(b.Email) : '') + '</p>' +
    '<table class="items"><tr><th>#</th><th>Image</th><th>Items</th><th>Unit</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Total</th></tr>' +
    lines.map((l, i) => '<tr><td>' + (i + 1) + '</td><td>' + (l.img ? '<img src="' + l.img + '" width="90">' : '') + '</td><td>' + esc_(l.item) +
      (l.sub ? '<div class="sub">' + esc_(l.sub) + '</div>' : '') + '</td><td>' + l.unit + '</td><td class="r">' + l.qty + '</td><td class="r">' + money_(l.cost) +
      '</td><td class="r">' + money_(l.total) + '</td></tr>').join('') + '</table>' +
    '<table class="tot"><tr><td>Subtotal</td><td class="r">' + money_(total) + '</td></tr><tr class="g"><td>Total</td><td class="r">' + money_(total) + '</td></tr>' +
    (balance ? '<tr><td>Balance due at pick-up</td><td class="r">' + money_(balance) + '</td></tr>' : '') + '</table>' +
    '<table class="h" style="margin-top:26px"><tr><td style="text-align:center;width:55%"><span class="paid">PAID</span><div class="sub" style="margin-top:6px">via ' + esc_(via) + '</div></td>' +
    '<td style="text-align:center">' + (sigImg ? '<img src="' + sigImg + '" height="60"><br>' : '<br><br><br>') + B.name + '/<br>' + B.jp + '<br>' + today + '</td></tr></table>' +
    '<p style="margin-top:30px"><b>Terms &amp; Conditions:</b><br>Reservation fee is deductible from the total rental fee and non-refundable. One free reschedule, subject to availability, within 7 days of the original date; beyond that the payment is forfeited. The refundable security deposit is paid at pick-up.</p>' +
    '</body></html>';
  return Utilities.newBlob(html, 'text/html', invNo + '.html').getAs('application/pdf').setName(invNo + ' ' + b.Ref + ' ' + b.Name + '.pdf');
}

/* ======================================================================
 * Google Calendar "RNR Bookings" (share it with staff in Google Calendar)
 * ==================================================================== */
function calendar_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('CALENDAR_ID');
  if (id) { const c = CalendarApp.getCalendarById(id); if (c) return c; }
  const found = CalendarApp.getCalendarsByName(CFG.CALENDAR_NAME)[0];
  const cal = found || CalendarApp.createCalendar(CFG.CALENDAR_NAME, { timeZone: CFG.TZ, summary: 'Bookings from the RNR booking system (updates automatically).' });
  props.setProperty('CALENDAR_ID', cal.getId());
  return cal;
}

/** Puts every active booking on the calendar, updates changes, removes cancelled ones. Safe to run any time. */
function syncCalendar() {
  const lock = LockService.getUserLock();          // one sync at a time (stops two runs making the same event twice)
  try { lock.waitLock(30000); } catch (e) { console.error('syncCalendar busy: ' + e); return; }
  try {
    const cal = calendar_(), old = Date.now() - 2 * 86400000;
    bookings_().forEach(b => {
      const active = (isBlocking_(b) || b.Status === 'DONE') && b.Pickup instanceof Date && b.Return instanceof Date;   // returned rides stay on the calendar
      if (active && b.Return.getTime() < old) return;                       // past rides stay as they are
      const sig = active ? [b.Status, b.Bike, b.Pickup.getTime(), b.Return.getTime(), b.Name, b.Contact, b.Delivery, b.Address, b.Destination, b.IDs, b['Paid amount']].join('|') : '';
      if (sig === String(b['Cal sync'] || '')) return;                      // nothing changed
      try {
        let ev = null;
        if (b['Cal event']) { try { ev = cal.getEventById(String(b['Cal event'])); } catch (e) { ev = null; } }
        if (!active) {
          if (ev) ev.deleteEvent();
          eventsForRef_(cal, b).forEach(x => x.deleteEvent());              // any copy left behind
          update_(b, { 'Cal event': '', 'Cal sync': '' });
          return;
        }
        const title = b.Status === 'MAINTENANCE' ? '🔧 ' + b.Bike + ' — maintenance' :
          '🏍️ ' + b.Bike + ' — ' + first_(b.Name) + ' (' + b.Ref + ') · ' + (CAL_LABEL[b.Status] || b.Status.toLowerCase());
        const deliver = b.Delivery && b.Delivery !== 'No';
        const desc = [['Ref', b.Ref], ['Status', b.Status], ['Customer', b.Name], ['Contact', b.Contact], ['Delivery', deliver ? b.Delivery : 'Shop pick-up'],
          ['Address', deliver ? b.Address : ''], ['Map pin', b['Map pin'] ? mapUrl_(b['Map pin']) : ''], ['Destination', b.Destination],
          ['Helmets', b.Helmets], ['Paid', b['Paid amount'] ? peso_(b['Paid amount']) + ' (' + String(b['Paid type'] || '').toLowerCase() + ')' : 'not yet'],
          ['IDs', b.IDs || 'not uploaded'], ['Notes', b.Notes]].filter(x => x[1]).map(x => x[0] + ': ' + x[1]).join('\n');
        const opts = { description: desc, location: deliver ? String(b.Address || '') : CFG.BUSINESS.address };
        if (!ev) ev = eventsForRef_(cal, b)[0] || null;                     // re-use a copy instead of making another
        if (ev) { ev.setTitle(title); ev.setTime(b.Pickup, b.Return); ev.setDescription(opts.description); ev.setLocation(opts.location); }
        else ev = cal.createEvent(title, b.Pickup, b.Return, opts);
        if (CAL_COLOR[b.Status]) ev.setColor(CAL_COLOR[b.Status]);
        const keep = ev.getId();
        eventsForRef_(cal, b).forEach(x => { if (x.getId() !== keep) x.deleteEvent(); });   // remove duplicates
        update_(b, { 'Cal event': keep, 'Cal sync': sig });
      } catch (e) { console.error('syncCalendar ' + b.Ref + ': ' + e); }   // tries again next hour
    });
  } finally { lock.releaseLock(); }
}
/** Calendar events that belong to this booking (found by "Ref: RNR-…" in the description or "(RNR-…)" in the title). */
function eventsForRef_(cal, b) {
  if (!b.Ref) return [];
  const ref = String(b.Ref), day = 86400000;
  const from = b.Pickup instanceof Date ? new Date(b.Pickup.getTime() - 3 * day) : new Date(Date.now() - 60 * day);
  const to = b.Return instanceof Date ? new Date(b.Return.getTime() + 3 * day) : new Date(Date.now() + 400 * day);
  return cal.getEvents(from, to).filter(ev => refOfEvent_(ev) === ref);
}
function refOfEvent_(ev) {
  const d = /(?:^|\n)Ref: (\S+)/.exec(String(ev.getDescription() || '')), t = /\((RNR-[^)\s]+)\)/.exec(String(ev.getTitle() || ''));
  return d ? d[1] : (t ? t[1] : '');
}
/** Run from the editor if the calendar shows a booking the Sheet doesn't (cancelled, deleted or doubled):
 *  removes those events, then puts every active booking back. Events you typed in yourself (no "Ref:") are not touched. */
function cleanCalendar() {
  const cal = calendar_(), rows = {}, keep = {};
  bookings_().forEach(b => { if (b.Ref) rows[String(b.Ref)] = b; });
  let removed = 0;
  cal.getEvents(new Date(Date.now() - 60 * 86400000), new Date(Date.now() + 400 * 86400000)).forEach(ev => {
    const ref = refOfEvent_(ev); if (!ref) return;
    const b = rows[ref], active = b && (isBlocking_(b) || b.Status === 'DONE');
    if (active && !keep[ref]) { keep[ref] = ev.getId(); return; }
    ev.deleteEvent(); removed++;
  });
  Object.keys(rows).forEach(ref => {                                   // make the Sheet match what is left
    const b = rows[ref], active = isBlocking_(b) || b.Status === 'DONE';
    if (active && keep[ref] && String(b['Cal event']) !== keep[ref]) update_(b, { 'Cal event': keep[ref], 'Cal sync': '' });
    else if (active && !keep[ref] && b['Cal event']) update_(b, { 'Cal event': '', 'Cal sync': '' });
    else if (!active && (b['Cal event'] || b['Cal sync'])) update_(b, { 'Cal event': '', 'Cal sync': '' });
  });
  syncCalendar();
  console.log('Calendar cleaned: removed ' + removed + ' event(s).');
  return removed;
}
function syncCalendarSafe_() { try { syncCalendar(); } catch (e) { console.error('calendar: ' + e); } }

/* ======================================================================
 * After the ride: feedback request + first-time customer voucher
 * ==================================================================== */
/** Daily: emails "How was your ride?" to customers whose rental ended in the last few days. */
function afterRide() {
  const now = new Date(), from = new Date(now.getTime() - CFG.FEEDBACK_WITHIN_DAYS * 86400000);
  bookings_().filter(b => PAID_STATUSES.indexOf(b.Status) >= 0 && b.Email && !b['Feedback asked'] &&
      b.Return instanceof Date && b.Return < now && b.Return > from).forEach(b => {
    const link = siteUrl_() + '/?feedback=' + encodeURIComponent(b.Ref) + '&k=' + sign_('feedback', b.Ref) + '&bike=' + encodeURIComponent(b.Bike || '');
    const offer = voucherEligible_(b);
    sendMail_(b.Email, 'How was your ride? — ' + b.Ref,
      '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Thank you for riding with RNR BIGBIKES RENTAL! We hope you enjoyed the <b>' + esc_(b.Bike) + '</b>. 🏍️</p>' +
      '<p>Could you tell us how it went? It takes one minute.</p>' + button_('⭐ Rate your ride', link) +
      (offer ? '<p><b>First ride with us?</b> Send your feedback and we\'ll email you a <b>one-time ' + CFG.VOUCHER_PERCENT + '% voucher</b> for your next rental (valid ' + CFG.VOUCHER_MONTHS + ' months). Any honest feedback counts.</p>' : '') +
      '<p>Want to help other riders? You can also leave a review on our <a href="https://www.facebook.com/BestBigbikeRental/reviews">Facebook page</a>.</p>' + footer_());
    update_(b, { 'Feedback asked': now });
  });
}

/** First-time customer: their earliest paid rental is this one, and no voucher was ever issued to them. */
function voucherEligible_(b) {
  if (!b.Email || PAID_STATUSES.indexOf(b.Status) < 0) return false;
  const em = String(b.Email).toLowerCase(), ph = phoneKey_(b.Contact);
  const mine = r => (em && String(r.Email || '').toLowerCase() === em) || (ph && phoneKey_(r.Contact) === ph);
  const earlier = bookings_().some(r => r.Ref !== b.Ref && mine(r) && (PAID_STATUSES.indexOf(r.Status) >= 0 || r['Paid at']) &&
    r.Pickup instanceof Date && b.Pickup instanceof Date && r.Pickup < b.Pickup);
  if (earlier) return false;
  return !vouchers_().some(v => (em && String(v.Email || '').toLowerCase() === em) || (ph && phoneKey_(v.Contact) === ph));
}

function issueVoucher_(b) {
  const sh = vsheet_(), have = vouchers_().map(v => String(v.Code).toUpperCase());
  const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code;
  do { code = 'RNR-'; for (let i = 0; i < 5; i++) code += A.charAt(Math.floor(Math.random() * A.length)); } while (have.indexOf(code) >= 0);
  const exp = new Date(); exp.setMonth(exp.getMonth() + CFG.VOUCHER_MONTHS);
  const row = { 'Code': code, 'Status': 'ACTIVE', 'Percent': CFG.VOUCHER_PERCENT, 'Name': b.Name, 'Email': String(b.Email).toLowerCase(),
    'Contact': b.Contact, 'From ref': b.Ref, 'Issued': new Date(), 'Expires': exp, 'Note': 'First-time customer feedback' };
  sh.appendRow(VCOLS.map(h => row[h] === undefined ? '' : safe_(row[h])));
  sendMail_(b.Email, 'Your ' + CFG.VOUCHER_PERCENT + '% voucher — thank you for your feedback!',
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Thank you for your feedback! Here is your one-time voucher for your next ride:</p>' +
    '<p style="font-size:26px;font-weight:bold;letter-spacing:3px;background:#0c0c0e;color:#1fd9ff;display:inline-block;padding:12px 20px;border-radius:10px">' + code + '</p>' +
    '<p><b>' + CFG.VOUCHER_PERCENT + '% off the rental fee</b> · valid until ' + Utilities.formatDate(exp, CFG.TZ, 'MMMM d, yyyy') + ' · one use only · for you only (same email or mobile number) · ' +
    'not combinable with other promos · does not cover the security deposit or delivery fees.</p>' +
    '<p>Type the code in the <b>Voucher Code</b> box when you book on our website.</p>' + button_('🏍️ Book your next ride', siteUrl_() + '/rates.html#booking') + footer_());
  return code;
}

/** Website check (booking form) and server check (when the booking arrives). */
function checkVoucher_(code, email, contact, exceptRef) {
  code = clip_(code, 20).toUpperCase();
  const v = vouchers_().filter(x => String(x.Code).trim().toUpperCase() === code)[0];
  if (!code || !v || String(v.Status).toUpperCase() === 'CANCELLED') return { ok: true, valid: false, reason: 'not-found' };
  if (String(v.Status).toUpperCase() === 'USED') return { ok: true, valid: false, reason: 'used' };
  const exp = toDate_(v.Expires);
  if (exp && exp < new Date()) return { ok: true, valid: false, reason: 'expired' };
  const em = String(email || '').trim().toLowerCase(), ph = phoneKey_(contact);
  const mine = (em && String(v.Email || '').trim().toLowerCase() === em) || (ph && phoneKey_(v.Contact) === ph);
  if (!mine) return { ok: true, valid: false, reason: 'not-yours' };
  const busy = bookings_().some(r => r.Ref !== exceptRef && String(r.Voucher || '').toUpperCase() === code &&
    ['REQUESTED', 'APPROVED'].concat(PAID_STATUSES).indexOf(r.Status) >= 0);
  if (busy) return { ok: true, valid: false, reason: 'in-use' };
  return { ok: true, valid: true, percent: Number(v.Percent) || CFG.VOUCHER_PERCENT, expires: exp ? Utilities.formatDate(exp, CFG.TZ, 'MMM d, yyyy') : '' };
}
function useVoucher_(code, ref) {
  const sh = vsheet_(), head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  vouchers_().forEach(v => {
    if (String(v.Code).toUpperCase() !== String(code).toUpperCase() || String(v.Status).toUpperCase() !== 'ACTIVE') return;
    sh.getRange(v._row, head.indexOf('Status') + 1).setValue('USED');
    sh.getRange(v._row, head.indexOf('Used ref') + 1).setValue(safe_(String(ref)));
    sh.getRange(v._row, head.indexOf('Used at') + 1).setValue(new Date());
  });
}
function voucherPercent_(code) {
  const v = vouchers_().filter(x => String(x.Code).toUpperCase() === String(code).toUpperCase())[0];
  return v ? Number(v.Percent) || CFG.VOUCHER_PERCENT : CFG.VOUCHER_PERCENT;
}
function vsheet_() {
  const ss = book_();
  let sh = ss.getSheetByName(CFG.VOUCHER_SHEET);
  if (!sh) {
    sh = ss.insertSheet(CFG.VOUCHER_SHEET);
    sh.appendRow(VCOLS); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, VCOLS.length).setFontWeight('bold').setBackground('#0c0c0e').setFontColor('#1fd9ff');
  }
  return sh;
}
function vouchers_() {
  const sh = vsheet_();
  if (sh.getLastRow() < 2) return [];
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  return sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues().map((v, i) => {
    const o = { _row: i + 2 }; head.forEach((h, j) => { o[h] = v[j]; }); return o;
  }).filter(o => o.Code);
}
/** Last 10 digits, so 0917…, +63 917… and 63917… match. */
function phoneKey_(s) { const d = String(s || '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-10) : ''; }
function mapUrl_(pin) { return 'https://www.google.com/maps?q=' + encodeURIComponent(String(pin)); }

/* ======================================================================
 * Helpers
 * ==================================================================== */
function book_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}
function sheet_() { return book_().getSheetByName(CFG.BOOKINGS_SHEET); }
function col_(name) { return COLS.indexOf(name) + 1; }

function bookings_() {
  const sh = sheet_();
  if (!sh || sh.getLastRow() < 2) return [];
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  return sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues().map((v, i) => {
    const o = { _row: i + 2 };
    head.forEach((h, j) => { o[h] = v[j]; });
    o.Status = String(o.Status || '').trim().toUpperCase();
    o.Pickup = toDate_(o.Pickup); o.Return = toDate_(o.Return);
    o.IDs = String(o.IDs || '').trim().toUpperCase();
    // Older rows: the sheet turned 09171234567 into the number 9171234567 — put the 0 back.
    if (typeof o.Contact === 'number') { const c = String(o.Contact); o.Contact = /^9\d{9}$/.test(c) ? '0' + c : c; }
    return o;
  }).filter(o => o.Ref || o.Bike || o.BikeId);
}
function findBooking_(ref) { return bookings_().filter(r => String(r.Ref) === String(ref))[0] || null; }
function update_(b, values) {
  const sh = sheet_();
  const head = ensureCols_(sh);
  Object.keys(values).forEach(k => { const c = head.indexOf(k); if (c >= 0) sh.getRange(b._row, c + 1).setValue(safe_(values[k])); b[k] = values[k]; });
  if (['Status', 'Pickup', 'Return', 'Bike', 'BikeId'].some(k => k in values)) availChanged_();
}
function appendBooking_(row) {
  const sh = sheet_();
  const head = ensureCols_(sh);
  sh.appendRow(head.map(h => row[h] === undefined ? '' : safe_(row[h])));
  availChanged_();
}
/** Adds any missing columns (from COLS) to the right of the header row. Returns the header. */
function ensureCols_(sh) {
  const head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  const missing = COLS.filter(c => head.indexOf(c) < 0);
  if (missing.length) {
    sh.getRange(1, head.length + 1, 1, missing.length).setValues([missing])
      .setFontWeight('bold').setBackground('#0c0c0e').setFontColor('#1fd9ff');
    return head.concat(missing);
  }
  return head;
}
/** Text is saved as plain text: keeps the 0 in 0917…, keeps +63…, and never runs "=…" as a formula. */
function safe_(v) { return typeof v === 'string' && v !== '' ? "'" + v : v; }

function isBlocking_(r) { return CFG.BLOCKING.indexOf(r.Status) >= 0; }
function sameBike_(r, id, name) {
  const a = String(r.BikeId || '').toLowerCase(), n = String(r.Bike || '').toLowerCase();
  id = String(id || '').toLowerCase(); name = String(name || '').toLowerCase();
  return (id && a && a === id) || (name && n && (n === name || n.indexOf(name) === 0 || name.indexOf(n) === 0));
}
function overlaps_(aStart, aEnd, bStart, bEnd) {   // a = existing booking, b = requested dates; includes the gap between rentals
  if (!(aStart instanceof Date) || !(aEnd instanceof Date)) return false;
  const gap = (CFG.GAP_MINUTES || 0) * 60000;
  return aStart.getTime() - gap < bEnd.getTime() && bStart.getTime() < aEnd.getTime() + gap;
}
function unique_(a) { return a.filter((x, i) => x && a.indexOf(x) === i); }

/** Accepts the website's "2026-12-20 09:00 AM", a plain date, or a Date from the sheet. */
function parseDT_(s) {
  if (s instanceof Date) return s;
  s = String(s || '').trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})\s*(AM|PM)?)?/i);
  if (!m) return null;
  let h = Number(m[4] || 9), min = Number(m[5] || 0);
  if (m[6]) { const pm = m[6].toUpperCase() === 'PM'; if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
  const iso = m[1] + '-' + m[2] + '-' + m[3] + 'T' + pad_(h) + ':' + pad_(min) + ':00+08:00';
  const d = new Date(iso);
  return isNaN(d) ? null : d;
}
function toDate_(v) { return v instanceof Date ? v : parseDT_(v); }
function pad_(n) { return (n < 10 ? '0' : '') + n; }

function fmt_(d) { return d instanceof Date ? Utilities.formatDate(d, CFG.TZ, 'EEE, MMM d yyyy, h:mm a') : String(d || ''); }
function fmtD_(d) { return Utilities.formatDate(d, CFG.TZ, 'MM/dd/yyyy'); }
function peso_(n) { return '₱' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
function money_(n) { return (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function first_(name) { return String(name || '').split(' ')[0] || 'Rider'; }
function clip_(s, n) { return String(s == null ? '' : s).trim().slice(0, n); }
function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function tr_(k, v) { return '<tr><th>' + esc_(k) + '</th><td>' + esc_(v instanceof Date ? fmt_(v) : v) + '</td></tr>'; }

function siteUrl_() { return (PropertiesService.getScriptProperties().getProperty('SITE_URL') || CFG.SITE_URL).replace(/\/$/, ''); }
function payLink_(b, res, full, bal) {
  const q = ['ref=' + encodeURIComponent(b.Ref), 'bike=' + encodeURIComponent(b.Bike || ''), 'days=' + encodeURIComponent(b.Days || '')];
  if (bal) q.push('bal=' + Math.round(bal)); else q.push('res=' + res);
  if (full && !bal) q.push('full=' + full);
  const dep = deposit_(b);
  if (dep) q.push('dep=' + dep.std, 'depp=' + dep.pp);
  return siteUrl_() + '/pay.html?' + q.join('&');
}

function nextRef_() {
  const props = PropertiesService.getScriptProperties();
  const n = Number(props.getProperty('NEXT_REF') || CFG.REF_FIRST);
  props.setProperty('NEXT_REF', String(n + 1));
  return 'RNR-' + n;
}
function nextInvoice_() {
  const props = PropertiesService.getScriptProperties();
  const n = Number(props.getProperty('NEXT_INVOICE') || CFG.INVOICE_FIRST);
  props.setProperty('NEXT_INVOICE', String(n + 1));
  return invoiceNo_(n);
}
function invoiceNo_(n) { return CFG.INVOICE_PREFIX + ('0000' + n).slice(-4); }

function sign_(action, ref) {
  const secret = PropertiesService.getScriptProperties().getProperty('SECRET') || '';
  const raw = Utilities.computeHmacSha256Signature(action + '|' + ref, secret);
  return raw.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('').slice(0, 32);
}
function verify_(action, ref, sig) { return !!ref && !!sig && sign_(action, ref) === String(sig); }
function actionUrl_(action, ref) { return webAppUrl_() + '?a=' + action + '&ref=' + encodeURIComponent(ref) + '&s=' + sign_(action, ref); }
/** The public /exec address. (Run from the editor, ScriptApp.getService().getUrl() gives the private /dev test address.) */
function webAppUrl_() {
  const p = PropertiesService.getScriptProperties().getProperty('WEBAPP_URL');
  return String(p || CFG.WEBAPP_URL || ScriptApp.getService().getUrl()).replace(/\/$/, '');
}
/** Staff names for the "Who are you?" picker. */
function staffNames_() {
  const p = PropertiesService.getScriptProperties().getProperty('STAFF_NAMES');
  const list = p ? String(p).split(',').map(x => x.trim()).filter(Boolean) : CFG.STAFF_NAMES;
  return list.length ? list : ['Staff'];
}
/** The picked name, exactly as in the list. Throws if nobody was picked (so every action has a name). */
function whoOk_(who) {
  const w = String(who || '').trim().toLowerCase(), n = staffNames_().filter(x => x.toLowerCase() === w)[0];
  if (!n) throw new Error('Please choose your name first (Who are you?).');
  return n;
}
/** <select> for the "Who are you?" picker on the owner pages (remembers the choice on this phone). */
function whoPicker_() {
  return '<label>👤 Who are you?<select id="who"><option value="">— Choose your name —</option>' +
    staffNames_().map(n => '<option>' + esc_(n) + '</option>').join('') + '</select></label>';
}
/** Reason picker: common reasons + "Other" (opens a text box). */
function reasonPicker_(id, list, label, ph) {
  return '<label>' + esc_(label) + '<select id="' + id + 'Sel" onchange="document.getElementById(\'' + id + 'Other\').style.display=this.value===\'Other\'?\'block\':\'none\'">' +
    '<option value="">— Choose a reason —</option>' + list.map(r => '<option>' + esc_(r) + '</option>').join('') + '<option>Other</option></select></label>' +
    '<input id="' + id + 'Other" style="display:none" maxlength="250" placeholder="' + esc_(ph || 'Type the reason') + '">';
}
/** Helmet or riding jacket, ₱ per item per day (same as rnrGearRate() in assets/bikes.js). */
function gearRate_(days) { days = Math.max(1, Number(days) || 1); return days >= 8 ? 300 : days >= 4 ? 350 : [500, 450, 400][days - 1]; }
function gearCount_(b) { return Math.max(0, Math.round(Number(b.Helmets) || 0)) + Math.max(0, Math.round(Number(b.Jackets) || 0)); }
function gearFee_(b) { const d = Math.max(1, Number(b.Days) || 1); return gearCount_(b) * gearRate_(d) * d; }
/** Security deposit by engine size: {std, pp} (pp = with a valid PH passport). Null if the size is unknown. */
function deposit_(b) {
  const info = bikeInfo_()[String(b.BikeId || '')];
  let cc = info && info.cc ? info.cc : 0;
  if (!cc) { const m = /\((\d{3,4})cc\)/.exec(String(b.Bike || '')); cc = m ? Number(m[1]) : 0; }
  if (!cc) return null;
  return cc >= 550 ? { std: 15000, pp: 10000 } : { std: 10000, pp: 5000 };
}

function folder_(name) {
  const it = DriveApp.getFoldersByName(name);
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; }
  return DriveApp.createFolder(name);
}
function subFolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  while (it.hasNext()) { const f = it.next(); if (!f.isTrashed()) return f; }
  return parent.createFolder(name);
}
function idFolderOf_(b) {
  const id = (String(b['IDs folder'] || '').match(/folders\/([\w-]+)/) || [])[1];
  return id ? DriveApp.getFolderById(id) : null;
}
function liveIdFolder_(b) { try { const f = idFolderOf_(b); return f && !f.isTrashed() ? f : null; } catch (e) { return null; } }
function uploadLink_(b) { return siteUrl_() + '/upload.html?ref=' + encodeURIComponent(b.Ref) + '&k=' + sign_('upload', b.Ref); }
/** data:image/jpeg;base64,… → Blob. Returns null (empty), 'type' (not JPG/PNG/PDF) or 'size' (too big). */
function dataUrlBlob_(s) {
  s = String(s || '');
  if (!s) return null;
  const m = s.match(/^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!m) return 'type';
  if (m[2].length * 0.75 > CFG.ID_MAX_MB * 1048576) return 'size';
  const bytes = Utilities.base64Decode(m[2].replace(/\s/g, ''));
  const head = bytes.slice(0, 4).map(x => x & 255);   // check the file really is what it says
  const ok = m[1] === 'image/jpeg' ? head[0] === 0xFF && head[1] === 0xD8 :
    m[1] === 'image/png' ? head[0] === 0x89 && head[1] === 0x50 : String.fromCharCode.apply(null, head) === '%PDF';
  return ok ? Utilities.newBlob(bytes, m[1]) : 'type';
}
function img_(url) {
  try {
    const r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return '';
    const bl = r.getBlob();
    return 'data:' + bl.getContentType() + ';base64,' + Utilities.base64Encode(bl.getBytes());
  } catch (e) { return ''; }
}

function sendMail_(to, subject, html, attachments) {
  // body = plain-text copy of the same email: HTML-only emails look more like spam to Gmail.
  const opt = { to: to, subject: subject, body: plainText_(html), htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222">' + html + '</div>', name: CFG.BUSINESS.name, replyTo: CFG.BUSINESS.email };
  if (attachments) opt.attachments = attachments;
  MailApp.sendEmail(opt);
}
/** Email HTML → readable plain text (links become "text: url"). */
function plainText_(html) {
  return String(html || '')
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, url, txt) => {
      const t = txt.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim(), u = url.replace(/&amp;/g, '&');
      return !t || t === url || t === u || t === u.replace(/^https?:\/\//, '') ? u : t + ': ' + u;
    })
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|tr|h\d|ul|table)>/gi, '\n\n').replace(/<li[^>]*>/gi, '• ').replace(/<\/(li|th)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&middot;/g, '·').replace(/&mdash;/g, '—').replace(/&times;/g, '×')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** Small line under a customer button that shows where the link goes (hidden links look like phishing). */
function linkLine_(url) {
  return '<p style="color:#555;font-size:13px;word-break:break-all">Or open this link: <a href="' + url + '">' + esc_(url) + '</a></p>';
}
function button_(label, url, bg) {
  return '<p style="margin:14px 0"><a href="' + url + '" style="background:' + (bg || '#1fd9ff') + ';color:#0c0c0e;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">' + label + '</a></p>';
}
function footer_() {
  const B = CFG.BUSINESS;
  return '<p style="color:#777;font-size:13px;margin-top:24px">— ' + B.name + ' · ' + B.address + '<br>Call/Text ' + B.phone + ' · <a href="' + B.messenger + '">Messenger</a> · <a href="' + siteUrl_() + '">' + siteUrl_().replace(/^https?:\/\//, '') + '</a></p>';
}
// Where a website booking came from (e.g. "Website · Facebook/Instagram ad · Dec test · video1"), sent by the site.
function sourceOf_(src) {
  const s = String(src || '').replace(/[^\w .·:()\/&+-]/g, '').trim().slice(0, 100);
  return s ? 'Website · ' + s : 'Website';
}

function notifyOwnerNew_(r) {
  const from = String(r.Source || '').replace(/^Website( · )?/, '');
  const rows = [['Ref', r.Ref], ['Customer', r.Name], ['Contact', r.Contact], ['Email', r.Email || '—'], ['Social', r['Social']],
    ['Came from', from], ['Bike', r.Bike || '—'],
    ['Pick-up', fmt_(r.Pickup)], ['Return', fmt_(r.Return)], ['Days', r.Days], ['Destination', r.Destination],
    ['Route (est.)', r['Route km'] ? r['Route km'] + ' km round trip' : ''], ['Delivery', r.Delivery],
    ['Address', r.Address], ['Map pin', r['Map pin'] ? mapUrl_(r['Map pin']) : ''], ['Riding gear', gearText_(r, true)],
    ['Deposit', deposit_(r) ? peso_(deposit_(r).std) + ' at pick-up' : ''],
    ['Voucher', r.Voucher ? r.Voucher + ' (' + voucherPercent_(r.Voucher) + '% off rental)' : ''], ['Notes', r.Notes]];
  sendMail_(CFG.OWNER_EMAIL, '🏍️ New booking ' + r.Ref + ' — ' + (r.Bike || 'bike') + ', ' + Utilities.formatDate(r.Pickup, CFG.TZ, 'MMM d'),
    '<table cellpadding="6" style="border-collapse:collapse">' + rows.filter(x => x[1] !== '' && x[1] != null).map(x => '<tr><td style="color:#777">' + x[0] + '</td><td><b>' + esc_(x[1]) + '</b></td></tr>').join('') + '</table>' +
    '<p>The bike was free on these dates when the request came in.</p>' +
    button_('✅ Approve', actionUrl_('approve', r.Ref)) + button_('❌ Decline', actionUrl_('decline', r.Ref), '#ff9a85'));
  alert_('🏍️ NEW BOOKING ' + r.Ref + ' — ' + r.Name,
    rows.filter(x => x[1] !== '' && x[1] != null).map(x => x[0] + ': ' + x[1]).join('\n'),
    [['✅ Approve', actionUrl_('approve', r.Ref)], ['❌ Decline', actionUrl_('decline', r.Ref)]].concat(r['Map pin'] ? [['📍 Delivery pin', mapUrl_(r['Map pin'])]] : []), false, true);
}

/**
 * Team alerts: Telegram group (with tap buttons) + optional SMS.
 * withEmail: also send a plain email (used where no HTML email is sent already).
 * sms: also send an SMS (only for new bookings, if a Semaphore key is set).
 */
function alert_(title, text, buttons, withEmail, sms) {
  const props = PropertiesService.getScriptProperties();
  if (withEmail) { try { MailApp.sendEmail(CFG.OWNER_EMAIL, title, text); } catch (e) { console.error(e); } }
  const token = props.getProperty('TELEGRAM_BOT_TOKEN'), chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (token && chat) {
    try {
      const body = { chat_id: chat, text: (title + '\n\n' + text).slice(0, 4000), disable_web_page_preview: true };
      if (buttons && buttons.length) body.reply_markup = { inline_keyboard: buttons.map(b => [{ text: b[0], url: b[1] }]) };
      let res = telegramSend_(token, body);
      if (!res.ok && body.reply_markup) {
        // Telegram refused it (e.g. a button) — send it again with the links written in the text, so the alert is never lost
        delete body.reply_markup;
        body.text = (title + '\n\n' + text + '\n\n' + buttons.map(b => b[0] + ': ' + b[1]).join('\n')).slice(0, 4000);
        res = telegramSend_(token, body);
      }
      if (!res.ok) telegramError_(title, res.error);
    } catch (e) { telegramError_(title, String(e)); }
  }
  const key = props.getProperty('SEMAPHORE_API_KEY'), to = props.getProperty('SMS_TO');
  if (sms && key && to) {
    try {
      UrlFetchApp.fetch('https://api.semaphore.co/api/v4/messages',
        { method: 'post', payload: { apikey: key, number: to, message: title }, muteHttpExceptions: true });
    } catch (e) { console.error(e); }
  }
}

function telegramSend_(token, body) {
  try {
    const r = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage',
      { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
    if (r.getResponseCode() === 200) return { ok: true };
    let t = '', d = ''; try { t = String(r.getContentText()); d = JSON.parse(t).description || ''; } catch (e) { d = t.slice(0, 200); }
    return { ok: false, error: r.getResponseCode() + ' ' + d };
  } catch (e) { return { ok: false, error: String(e) }; }
}
/** Saves the last Telegram problem (Script property TELEGRAM_LAST_ERROR) so it can be checked with testTelegram. */
function telegramError_(title, err) {
  console.error('Telegram alert not sent (' + title + '): ' + err);
  try { PropertiesService.getScriptProperties().setProperty('TELEGRAM_LAST_ERROR', stamp_() + ' · ' + String(title).slice(0, 60) + ' · ' + String(err).slice(0, 300)); } catch (e) {}
}
/** Run from the editor: sends a test message and shows Telegram's answer + the last saved problem. */
function testTelegram() {
  const props = PropertiesService.getScriptProperties(), token = props.getProperty('TELEGRAM_BOT_TOKEN'), chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chat) { Logger.log('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is missing in Script properties.'); return; }
  const r = telegramSend_(token, { chat_id: chat, text: '🔔 RNR Telegram test — gumagana! (' + stamp_() + ')',
    reply_markup: { inline_keyboard: [[{ text: '🌐 Website', url: siteUrl_() }]] } });
  Logger.log('Test message: %s', r.ok ? 'SENT ✅' : 'FAILED ❌ ' + r.error);
  Logger.log('Last saved problem: %s', props.getProperty('TELEGRAM_LAST_ERROR') || '(none)');
}

function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function page_(title, body) {
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc_(title) + '</title><style>' +
    'body{font-family:Arial,sans-serif;background:#0c0c0e;color:#f2f3f5;margin:0;padding:20px;font-size:16px}main{max-width:560px;margin:0 auto}' +
    'h1{font-size:24px;color:#1fd9ff}.t{width:100%;border-collapse:collapse;margin:12px 0 18px}.t th{text-align:left;color:#a6a9b4;font-weight:normal;padding:6px 8px 6px 0;width:34%;vertical-align:top}.t td{padding:6px 0}' +
    'label{display:block;margin:14px 0 4px;color:#a6a9b4}input,select{display:block;width:100%;box-sizing:border-box;font-size:16px;padding:12px;margin-top:6px;border-radius:8px;border:1px solid #2c2e38;background:#1c1d24;color:#fff}' +
    'button{margin-top:20px;width:100%;padding:16px;font-size:17px;font-weight:bold;border:0;border-radius:10px;background:#1fd9ff;color:#0c0c0e;cursor:pointer}button.no{background:#ff9a85}button.alt{background:#2c2e38;color:#fff;margin-top:8px}' +
    'label.ck{display:flex;align-items:center;gap:10px;margin:10px 0;color:#f2f3f5}label.ck input{width:22px;height:22px;margin:0;flex:none}' +
    '.hint{color:#a6a9b4;font-size:14px;margin:4px 0}#out{margin-top:20px;padding:14px;border-radius:10px;background:#15161b;display:none}a{color:#1fd9ff;word-break:break-all}</style></head>' +
    '<body><main><h1>' + esc_(title) + '</h1>' + body + '<div id="out"></div></main><script>' +
    'function val(id){var e=document.getElementById(id);return e?e.value:""}' +
    'function reason(id){var s=val(id+"Sel");return s==="Other"?val(id+"Other"):s}' +
    '(function(){var w=document.getElementById("who");if(!w)return;try{var v=localStorage.getItem("rnrStaff");if(v)w.value=v}catch(e){}' +
    'w.addEventListener("change",function(){try{localStorage.setItem("rnrStaff",w.value)}catch(e){}})})();' +
    'function ticked(){return [].slice.call(document.querySelectorAll("input.redo:checked")).map(function(x){return x.value}).join(",")}' +
    'function go(call){var all=[].slice.call(document.querySelectorAll("button")),a=document.activeElement,b=a&&a.tagName==="BUTTON"?a:all[0],t=b?b.textContent:"";' +
    'all.forEach(function(x){x.disabled=true});if(b)b.textContent="Working…";var o=document.getElementById("out");' +
    'call(google.script.run.withSuccessHandler(function(m){o.style.display="block";o.innerHTML=m;all.forEach(function(x){x.style.display="none"})}).withFailureHandler(function(e){o.style.display="block";o.textContent="Error: "+e.message;all.forEach(function(x){x.disabled=false});if(b)b.textContent=t}))}' +
    '</script></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ======================================================================
 * Staff page — add whiteboard / phone / walk-in bookings, block a bike,
 * cancel, change dates, mark returned. Private link: run staffLink() in the
 * editor (setup logs it too). To stop an old link working, run newStaffLink().
 * ==================================================================== */
// Fallback bike list (the page also reads the website's assets/bikes.js, so new bikes appear by themselves)
const BIKE_LIST = [
  ['z1000', 'Kawasaki Z1000 (1043cc)'], ['zx6r', 'Kawasaki Ninja ZX-6R (636cc)'], ['zx4rr', 'Kawasaki Ninja ZX-4RR (399cc)'],
  ['z650', 'Kawasaki Z650 (649cc)'], ['ninja400-krt', 'Kawasaki Ninja 400 (Black/Green KRT) (399cc)'],
  ['ninja400-gold', 'Kawasaki Ninja 400 (Black/Gold) (399cc)'], ['eliminator450', 'Kawasaki Eliminator 450 (451cc)'],
  ['versys1000', 'Kawasaki Versys 1000 SE (1043cc)'], ['cbr650r', 'Honda CBR650R (649cc)'], ['cb400', 'Honda CB400 Super Four (Revo) (399cc)'], ['xciting-vs400', 'Kymco Xciting VS400 (Grey/Orange) (400cc)'],
  ['cb1300', 'Honda CB1300 Super Four (1284cc)'], ['venturi500', 'Bristol Venturi 500 (471cc)'], ['trk502x', 'Benelli TRK 502X (500cc)'],
  ['450srs', 'CFMoto 450SR-S (449cc)'], ['r1250gs', 'BMW R1250 GS Adventure (GSA) (1254cc)'], ['rninet', 'BMW R nineT (R9T 1200) (1170cc)'],
  ['burgman400', 'Suzuki Burgman 400 (400cc)']];
const STAFF_STATUSES = ['BOOKED', 'PAID-RESERVATION', 'PAID-FULL'];
const STAFF_ACTIVE = ['REQUESTED', 'APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE', 'MAINTENANCE'];
const STAFF_RELEASE = ['PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED'];      // may be handed to the customer (🏍️ Release)
const STAFF_HISTORY = ['DONE', 'CANCELLED', 'DECLINED', 'EXPIRED'];

function staffKey_() {
  const props = PropertiesService.getScriptProperties();
  let k = props.getProperty('STAFF_KEY');
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); props.setProperty('STAFF_KEY', k); }
  return k;
}
function staffOk_(k) {
  const key = PropertiesService.getScriptProperties().getProperty('STAFF_KEY');
  return !!key && String(k || '') === key;
}
function staffUrl_() { return webAppUrl_() + '?a=staff&k=' + staffKey_(); }
/** Run from the editor: shows the private Staff page link (bookmark it on staff phones). */
function staffLink() { Logger.log('Staff page (keep private, share only with staff):\n%s', staffUrl_()); }
/** Run from the editor: makes a NEW staff link — the old one stops working right away. */
function newStaffLink() {
  PropertiesService.getScriptProperties().deleteProperty('STAFF_KEY');
  staffLink();
}

function bikes_() {
  let list = [];
  try {
    const cache = CacheService.getScriptCache(), c = cache.get('bikes');
    if (c) return JSON.parse(c);
    const r = UrlFetchApp.fetch(siteUrl_() + '/assets/bikes.js', { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      const re = /id:"([^"]+)",\s*brand:"([^"]+)",\s*name:"([^"]+)",\s*ccNum:\d+,\s*ccLabel:"([^"]+)"/g, t = r.getContentText();
      let m; while ((m = re.exec(t))) list.push([m[1], m[2] + ' ' + m[3] + ' (' + m[4] + ')']);
    }
    if (!list.length) list = BIKE_LIST;
    cache.put('bikes', JSON.stringify(list), 21600);
  } catch (e) { if (!list.length) list = BIKE_LIST; }
  return list;
}
/** Prices, extension rates and bookedUntil per bike, read from the website's assets/bikes.js (cached 6 hours). */
function bikeInfo_() {
  const cache = CacheService.getScriptCache(), c = cache.get('bikeinfo2');   // '2': entries now include cc
  if (c) { try { return JSON.parse(c); } catch (e) {} }
  const out = {};
  try {
    const r = UrlFetchApp.fetch(siteUrl_() + '/assets/bikes.js', { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      r.getContentText().split(/\n\s*\{\s*\n\s*id:"/).slice(1).forEach(chunk => {
        const id = chunk.slice(0, chunk.indexOf('"')), rates = [], rm = /rates:\[([^\]]*)\]/.exec(chunk);
        if (rm) { const re = /label:"([^"]*)",\s*price:"([^"]*)"/g; let m; while ((m = re.exec(rm[1]))) rates.push({ label: m[1], price: m[2] }); }
        const em = /ext:\{\s*km:(\d+),\s*hr:(\d+)\s*\}/.exec(chunk), um = /bookedUntil:"(\d{4}-\d{2}-\d{2})"/.exec(chunk), cm = /ccNum:(\d+)/.exec(chunk);
        out[id] = { rates: rates, ext: em ? { km: Number(em[1]), hr: Number(em[2]) } : null, until: um ? um[1] : '', cc: cm ? Number(cm[1]) : 0 };
      });
    }
  } catch (e) {}
  if (Object.keys(out).length) { try { cache.put('bikeinfo2', JSON.stringify(out), 21600); } catch (e) {} }
  return out;
}
/** End of the website block (bookedUntil) if it covers this pick-up, else null. */
function blockedUntil_(bikeId, pickup) {
  const i = bikeInfo_()[String(bikeId || '')];
  if (!i || !i.until) return null;
  const end = parseDT_(i.until + ' 23:59');
  return end && end > new Date() && (!(pickup instanceof Date) || pickup < end) ? end : null;
}
/** Each full 24 hours = 1 day (minimum 1); leftover hours are extension hours. */
function daysFor_(pickup, ret) { return Math.max(1, Math.floor((ret - pickup) / 86400000)); }
function extraHours_(pickup, ret) {
  if (!(pickup instanceof Date) || !(ret instanceof Date)) return 0;
  const h = (ret - pickup) / 3600000;
  return h < 24 ? 0 : Math.ceil(h - daysFor_(pickup, ret) * 24 - 1e-9);
}
function num_(x) { return Number(String(x || '').replace(/[^0-9.]/g, '')) || 0; }
/** Price estimate for the approve page — same rules as rnrEstimate() in the website's bikes.js. */
// rate: optional ₱ per day typed by the owner (override); otherwise the cheapest website package for the route.
function estimate_(b, rate) {
  const info = bikeInfo_()[String(b.BikeId || '')];
  if (!info || !info.rates.length || !(b.Pickup instanceof Date) || !(b.Return instanceof Date) || b.Return <= b.Pickup) return null;
  const days = daysFor_(b.Pickup, b.Return), extraH = extraHours_(b.Pickup, b.Return);
  const ext = info.ext || { km: 0, hr: 0 }, km = Math.max(0, Math.round(Number(b['Route km']) || 0));
  let best = null;
  info.rates.forEach(r => {
    const limit = /unlimited/i.test(r.label) ? Infinity : num_(r.label), price = num_(r.price);
    const over = limit === Infinity ? 0 : Math.max(0, km - limit * days), cost = price * days + over * ext.km;
    if (!best || cost < best.cost || (cost === best.cost && price < best.price)) best = { label: r.label, price: price, over: over, cost: cost };
  });
  const site = best.price, r = Math.round(Number(rate) || 0) > 0 ? Math.round(Number(rate)) : site;
  const g = gearCount_(b), gRate = gearRate_(days), gearFee = g * gRate * days;
  const rental = r * days, pct = b.Voucher ? Number(voucherPercent_(b.Voucher)) || 0 : 0, discount = Math.round(rental * pct / 100);
  const lines = [[days + (days > 1 ? ' days' : ' day') + ' × ' + peso_(r) + (r !== site ? ' (owner rate; website ' + peso_(site) + ')' : ' (' + best.label + ')'), rental]];
  if (extraH) lines.push([extraH + ' h extension × ' + peso_(ext.hr), extraH * ext.hr]);
  if (best.over) lines.push(['≈ ' + best.over + ' km over × ' + peso_(ext.km), best.over * ext.km]);
  if (g) lines.push([gearText_(b) + ' × ' + peso_(gRate) + '/day × ' + days, gearFee]);
  if (discount) lines.push(['Voucher ' + b.Voucher + ' (' + pct + '% off rental)', -discount]);
  return { days: days, extraH: extraH, lines: lines, discount: discount, pct: pct, siteRate: site, rate: r, gearFee: gearFee,
    other: (extraH * ext.hr) + (best.over * ext.km) + gearFee, total: lines.reduce((a, l) => a + l[1], 0) };
}
function staffWho_(who) { return whoOk_(who); }
/** "1 helmet + 1 jacket" (+ gloves) — what riding gear the customer asked for. */
function gearText_(b, withGloves) {
  const h = Math.round(Number(b.Helmets) || 0), j = Math.round(Number(b.Jackets) || 0), gl = Math.round(Number(b.Gloves) || 0);
  const out = [];
  if (h > 0) out.push(h + (h > 1 ? ' helmets' : ' helmet'));
  if (j > 0) out.push(j + (j > 1 ? ' jackets' : ' jacket'));
  if (withGloves && gl > 0) out.push(gl + (gl > 1 ? ' pairs of gloves' : ' pair of gloves') + ' (price on request)');
  return out.join(' + ');
}
function stamp_() { return Utilities.formatDate(new Date(), CFG.TZ, 'MMM d, h:mm a'); }
function addNote_(b, text) { return clip_((b['Staff notes'] ? String(b['Staff notes']) + '\n' : '') + text, 1000); }
/** "2027-01-15" + "13:30" → Date (Philippine time) */
function staffDT_(day, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(day || ''))) return null;
  const t = /^\d{1,2}:\d{2}$/.test(String(time || '')) ? String(time) : '09:00';
  return parseDT_(day + ' ' + t);
}
function clashesFor_(bikeId, bike, pickup, ret, exceptRef) {
  const until = blockedUntil_(bikeId, pickup);
  return (until ? ['Website shows this bike fully booked until ' + fmt_(until) + ' (bookedUntil in assets/bikes.js)'] : []).concat(bookings_().filter(r => r.Ref !== exceptRef && isBlocking_(r) && sameBike_(r, bikeId, bike) && overlaps_(r.Pickup, r.Return, pickup, ret))
    .map(r => (r.Ref || 'row ' + r._row) + ' · ' + (r.Status === 'MAINTENANCE' ? 'maintenance' : first_(r.Name)) + ' · ' + fmt_(r.Pickup) + ' → ' + fmt_(r.Return)));
}
function staffRow_(b) {
  const d = x => x instanceof Date ? Utilities.formatDate(x, CFG.TZ, 'yyyy-MM-dd') : '';
  const t = x => x instanceof Date ? Utilities.formatDate(x, CFG.TZ, 'HH:mm') : '';
  return { ref: String(b.Ref || ''), status: b.Status, label: CAL_LABEL[b.Status] || b.Status.toLowerCase(), bike: String(b.Bike || b.BikeId || ''),
    name: String(b.Name || ''), contact: String(b.Contact || ''), email: String(b.Email || ''), pickup: fmt_(b.Pickup), ret: fmt_(b.Return),
    pDay: d(b.Pickup), pTime: t(b.Pickup), rDay: d(b.Return), rTime: t(b.Return), start: b.Pickup instanceof Date ? b.Pickup.getTime() : 0,
    delivery: String(b.Delivery || ''), address: String(b.Address || ''), notes: String(b.Notes || ''), staffNotes: String(b['Staff notes'] || ''),
    paid: b['Paid amount'] ? peso_(b['Paid amount']) : '', source: String(b.Source || ''),
    paidN: Number(b['Paid amount']) || 0, fullN: Number(b['Full total']) || 0, resN: Number(b['Reservation']) || 0,
    rate: Number(b['Rate per day']) || 0, dlvFee: Number(b['Delivery fee']) || 0, puFee: Number(b['Pick-up fee']) || 0,
    gear: gearText_(b, true), deposit: (function () { const d = deposit_(b); return d ? d.std : 0; })(),
    depIn: String(b['Deposit received'] || ''), released: b['Released at'] instanceof Date ? fmt_(b['Released at']) : '',
    returned: b['Returned at'] instanceof Date ? fmt_(b['Returned at']) : '', depOut: String(b['Deposit returned'] || ''),
    ids: String(b.IDs || ''), idCopy: String(b['ID copy'] || ''),
    late: b.Status === 'IN-USE' && b.Return instanceof Date && b.Return.getTime() < Date.now() ? Math.round((Date.now() - b.Return.getTime()) / 60000) : 0,
    links: b.Status === 'REQUESTED' ? { approve: actionUrl_('approve', b.Ref), decline: actionUrl_('decline', b.Ref) } :
      (['APPROVED', 'EXPIRED', 'PAID-RESERVATION'].indexOf(b.Status) >= 0 ? { paid: actionUrl_('paid', b.Ref) } : {}),
    idsLink: b['IDs folder'] ? actionUrl_('ids', b.Ref) : '' };
}

/** Staff page data: bikes + upcoming / ongoing bookings (anything not finished). */
function staffData(k) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  const from = Date.now() - 12 * 3600000;
  const items = bookings_().filter(b => b.Ref && STAFF_ACTIVE.indexOf(b.Status) >= 0 && b.Return instanceof Date && b.Return.getTime() >= from)
    .map(staffRow_).sort((a, b) => a.start - b.start);
  return { bikes: bikes_(), items: items, gap: CFG.GAP_MINUTES || 0, staff: staffNames_(), reasons: CFG.CANCEL_REASONS, methods: CFG.METHODS };
}

/** History tab: finished bookings (returned, cancelled, declined, expired), newest first, 30 at a time.
 *  Without a search it shows the last 60 days; a search (name / ref / number) looks through everything. */
function staffHistory(k, q, bike, offset) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  q = String(q || '').trim().toLowerCase(); offset = Math.max(0, Number(offset) || 0);
  const since = Date.now() - 60 * 86400000;
  const rows = bookings_().filter(b => b.Ref && (STAFF_HISTORY.indexOf(b.Status) >= 0 || (b.Status !== 'REQUESTED' && STAFF_ACTIVE.indexOf(b.Status) >= 0 && b.Return instanceof Date && b.Return.getTime() < Date.now() - 12 * 3600000)))
    .filter(b => !bike || String(b.Bike || b.BikeId) === bike)
    .filter(b => q ? (b.Name + ' ' + b.Ref + ' ' + b.Contact + ' ' + b.Email).toLowerCase().indexOf(q) >= 0 : (b.Pickup instanceof Date && b.Pickup.getTime() >= since))
    .sort((a, b) => (b.Pickup instanceof Date ? b.Pickup.getTime() : 0) - (a.Pickup instanceof Date ? a.Pickup.getTime() : 0));
  return { ok: true, total: rows.length, items: rows.slice(offset, offset + 30).map(staffRow_), next: offset + 30 < rows.length ? offset + 30 : 0 };
}

/** 💰 Fully paid: the balance (or the whole amount for offline bookings) was received. Makes the invoice like Mark paid. */
function staffFullPaid(k, ref, amount, via, who) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  who = staffWho_(who);
  const b = findBooking_(ref);
  if (!b || ['PAID-RESERVATION', 'BOOKED', 'APPROVED', 'EXPIRED', 'IN-USE'].indexOf(b.Status) < 0) return { ok: false, error: 'This booking can\'t be marked fully paid here — refresh the list.' };
  if (Math.round(Number(String(amount || '').replace(/[^\d.]/g, '')) || 0) <= 0) return { ok: false, error: 'Type the amount received.' };
  const type = (Number(b['Paid amount']) || 0) > 0 ? 'BALANCE' : 'FULL';
  const r = markPaidCore_(b, type, String(amount).replace(/[^\d.]/g, ''), via, who);
  return { ok: true, invoice: r.invNo };
}

/** 🏍️ Release: the customer took the bike. Records the deposit received. Status → IN-USE (bike stays blocked). */
function staffRelease(k, ref, depAmt, depVia, idsChecked, who) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  who = staffWho_(who);
  const b = findBooking_(ref);
  if (!b || STAFF_RELEASE.indexOf(b.Status) < 0) return { ok: false, error: 'This booking can\'t be released now (pay first, or refresh the list).' };
  const amt = Math.round(Number(String(depAmt || '').replace(/[^\d.]/g, '')) || 0), via = clip_(depVia, 20) || 'Cash';
  const full = Number(b['Full total']) || 0, paid = Number(b['Paid amount']) || 0, bal = full ? Math.max(0, full - paid) : 0;
  update_(b, { 'Status': 'IN-USE', 'Released at': new Date(), 'Deposit received': amt ? peso_(amt) + ' ' + via : '',
    'Staff notes': addNote_(b, 'Released to customer by ' + who + ' on ' + stamp_() + (amt ? ' · deposit ' + peso_(amt) + ' ' + via : ' · no deposit recorded') + (idsChecked ? ' · original IDs checked' : '')) });
  syncCalendarSafe_();
  alert_('🏍️ Released — ' + b.Ref + ' — by ' + who, b.Name + ' · ' + b.Bike + '\nReturn by: ' + fmt_(b.Return) +
    (amt ? '\nDeposit: ' + peso_(amt) + ' ' + via : '\n⚠️ No deposit recorded') + (bal ? '\n⚠️ Balance not yet paid: ' + peso_(bal) : ''), []);
  return { ok: true, balance: bal };
}

/** 💲 Edit charges: change the rate per day, delivery fee or pick-up fee after approval. Recomputes the total;
 *  optionally emails the customer the new total with a link to pay the balance. */
function staffCharges(k, ref, rate, dlv, pu, notify, who) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  who = staffWho_(who);
  const b = findBooking_(ref);
  if (!b || ['APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE'].indexOf(b.Status) < 0) return { ok: false, error: 'Charges can only be changed on approved or paid bookings — refresh the list.' };
  const n = x => Math.max(0, Math.round(Number(String(x == null ? '' : x).replace(/[^\d.]/g, '')) || 0));
  const dlvN = n(dlv), puN = n(pu), oldD = Number(b['Delivery fee']) || 0, oldP = Number(b['Pick-up fee']) || 0, oldFull = Number(b['Full total']) || 0;
  const est = estimate_(b), days = est ? est.days : Math.max(1, Number(b.Days) || 1), pct = est ? est.pct || 0 : 0;
  const oldRate = Number(b['Rate per day']) || (est ? est.siteRate : 0), rateN = n(rate) || oldRate;
  // Change only what was edited, so anything the owner added by hand to the total (gloves, extras) stays in it
  const rentDelta = (rateN - oldRate) * days - Math.round((rateN - oldRate) * days * pct / 100);
  const full = oldFull ? oldFull + rentDelta + (dlvN - oldD) + (puN - oldP) : (est ? estimate_(b, rateN).total + dlvN + puN : 0);
  if (!full) return { ok: false, error: 'No total to update yet — type the full total on the approve page first.' };
  const paid = Number(b['Paid amount']) || 0, bal = Math.max(0, full - paid);
  const what = [];
  if (rateN && rateN !== oldRate) what.push('rate ' + peso_(oldRate) + ' → ' + peso_(rateN) + '/day');
  if (dlvN !== oldD) what.push('delivery ' + peso_(oldD) + ' → ' + peso_(dlvN));
  if (puN !== oldP) what.push('pick-up ' + peso_(oldP) + ' → ' + peso_(puN));
  what.push('total ' + peso_(oldFull) + ' → ' + peso_(full));
  const back = b.Status === 'PAID-FULL' && bal > 0 ? 'PAID-RESERVATION' : null;   // more to pay now: not "paid in full" anymore
  update_(b, Object.assign({ 'Full total': full, 'Rate per day': rateN || '', 'Delivery fee': dlvN || '', 'Pick-up fee': puN || '',
    'Staff notes': addNote_(b, 'Charges changed by ' + who + ' on ' + stamp_() + ': ' + what.join(', ')) }, back ? { 'Status': back } : {}));
  syncCalendarSafe_();
  const link = bal > 0 ? payLink_(b, 0, 0, bal) : '';
  alert_('💲 Charges updated — ' + b.Ref + ' — by ' + who, b.Name + ' · ' + b.Bike + '\n' + what.join('\n') + '\nPaid so far: ' + peso_(paid) + ' · balance: ' + peso_(bal), []);
  let mailed = false;
  if (notify && b.Email) {
    sendMail_(b.Email, 'Updated total for your booking ' + b.Ref,
      '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>We updated the charges for your booking <b>' + esc_(b.Ref) + '</b> (' + esc_(b.Bike) + ', ' + fmt_(b.Pickup) + ').</p><p>' +
      (dlvN ? 'Delivery fee: <b>' + peso_(dlvN) + '</b><br>' : '') + (puN ? 'Pick-up fee: <b>' + peso_(puN) + '</b><br>' : '') +
      'New total: <b>' + peso_(full) + '</b><br>Paid so far: <b>' + peso_(paid) + '</b><br>Balance: <b>' + peso_(bal) + '</b></p>' +
      (link ? button_('View balance &amp; payment details', link) + linkLine_(link) + '<p>You can pay the balance online or at pick-up. Please pay only to the accounts shown on that page.</p>' : '') +
      '<p>Questions? Call or text ' + CFG.BUSINESS.phone + '.</p>' + footer_());
    mailed = true;
  }
  return { ok: true, full: full, balance: bal, link: link, mailed: mailed };
}

/** Add a booking (or block a bike for maintenance). Returns {ok, ref} or {ok:false, clash:[...]} / {ok:false, error}. */
function staffSave(k, d) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  d = d || {};
  const maint = d.status === 'MAINTENANCE';
  const status = maint ? 'MAINTENANCE' : (STAFF_STATUSES.indexOf(d.status) >= 0 ? d.status : 'BOOKED');
  const bike = bikes_().filter(x => x[0] === d.bike)[0];
  if (!bike) return { ok: false, error: 'Please choose a bike.' };
  const pickup = staffDT_(d.pDay, d.pTime), ret = staffDT_(d.rDay, d.rTime);
  if (!pickup || !ret) return { ok: false, error: 'Please choose the dates.' };
  if (ret <= pickup) return { ok: false, error: 'The return must be after the pick-up.' };
  const name = clip_(d.name, 80);
  if (!maint && !name) return { ok: false, error: 'Please type the customer name.' };
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  let row;
  try {
    const clash = clashesFor_(bike[0], bike[1], pickup, ret, '');
    if (clash.length && !d.force) return { ok: false, clash: clash };
    const who = staffWho_(d.who), paid = Number(String(d.paid || '').replace(/[^\d.]/g, '')) || 0;
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.email || '').trim()) ? String(d.email).trim().slice(0, 120) : '';
    row = {
      'Ref': nextRef_(), 'Created': new Date(), 'Status': status, 'Name': maint ? 'Maintenance' : name,
      'Contact': clip_(String(d.contact || '').replace(/[^\d+ ]/g, ''), 20), 'Email': maint ? '' : email,
      'Bike': bike[1], 'BikeId': bike[0], 'Pickup': pickup, 'Return': ret, 'Days': daysFor_(pickup, ret),
      'Delivery': maint ? '' : clip_(d.delivery, 20), 'Address': maint ? '' : clip_(d.address, 300), 'Notes': clip_(d.notes, 1000),
      'Source': 'Staff', 'Staff notes': 'Added by ' + who + ' on ' + stamp_() + (clash.length ? ' (saved over a clash)' : '')
    };
    if (paid > 0 && !maint) { row['Paid amount'] = paid; row['Paid type'] = status === 'PAID-FULL' ? 'FULL' : 'RESERVATION'; row['Paid via'] = clip_(d.via, 30) || 'Recorded by staff'; row['Paid at'] = new Date(); }
    appendBooking_(row);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  syncCalendarSafe_();
  alert_((maint ? '🔧 Bike blocked — ' : '📝 Booking added — ') + row.Ref,
    row.Bike + '\n' + fmt_(pickup) + ' → ' + fmt_(ret) + (maint ? (row.Notes ? '\nReason: ' + row.Notes : '') : '\n' + row.Name + (row.Contact ? ' · ' + row.Contact : '') + '\nStatus: ' + (CAL_LABEL[status] || status)) +
    '\nBy ' + staffWho_(d.who) + ' (Staff page)', []);
  return { ok: true, ref: row.Ref };
}

/** Cancel: frees the dates, removes it from the calendar. Optionally emails the customer. */
function staffCancel(k, ref, reason, refund, who, notify) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  const b = findBooking_(ref);
  if (!b || STAFF_ACTIVE.indexOf(b.Status) < 0) return { ok: false, error: 'This booking is not active anymore — refresh the list.' };
  const maint = b.Status === 'MAINTENANCE';
  reason = clip_(reason, 300);
  const amt = Number(String(refund || '').replace(/[^\d.]/g, '')) || 0;
  update_(b, { 'Status': 'CANCELLED', 'Staff notes': addNote_(b, 'Cancelled by ' + staffWho_(who) + ' on ' + stamp_() + (reason ? ': ' + reason : '') + (amt ? ' · refund ' + peso_(amt) : '')) });
  syncCalendarSafe_();
  alert_('❌ Cancelled — ' + b.Ref, b.Name + ' · ' + b.Bike + '\n' + fmt_(b.Pickup) + ' → ' + fmt_(b.Return) + (reason ? '\nReason: ' + reason : '') + (amt ? '\nRefund: ' + peso_(amt) : '') + '\nBy ' + staffWho_(who) + ' (Staff page)', []);
  let mailed = false;
  if (notify && b.Email && !maint) {
    sendMail_(b.Email, 'Booking cancelled — ' + b.Ref,
      '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Your booking <b>' + esc_(b.Ref) + '</b> (' + esc_(b.Bike) + ', ' + fmt_(b.Pickup) + ') is now <b>cancelled</b>.</p>' +
      (reason ? '<p>' + esc_(reason) + '</p>' : '') + (amt ? '<p>Refund: <b>' + peso_(amt) + '</b>. We\'ll message you once it\'s sent.</p>' : '') +
      '<p>Questions? Message us anytime.</p>' + footer_());
    mailed = true;
  }
  return { ok: true, mailed: mailed };
}

/** Change dates (reschedule / extend). Checks the new dates first unless force. */
function staffMove(k, ref, pDay, pTime, rDay, rTime, who, force, notify) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  const b = findBooking_(ref);
  if (!b || STAFF_ACTIVE.indexOf(b.Status) < 0) return { ok: false, error: 'This booking is not active anymore — refresh the list.' };
  const pickup = staffDT_(pDay, pTime), ret = staffDT_(rDay, rTime);
  if (!pickup || !ret) return { ok: false, error: 'Please choose the dates.' };
  if (ret <= pickup) return { ok: false, error: 'The return must be after the pick-up.' };
  const maint = b.Status === 'MAINTENANCE', was = fmt_(b.Pickup) + ' → ' + fmt_(b.Return);
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const clash = clashesFor_(b.BikeId, b.Bike, pickup, ret, b.Ref);
    if (clash.length && !force) return { ok: false, clash: clash };
    update_(b, { 'Pickup': pickup, 'Return': ret, 'Days': daysFor_(pickup, ret), 'Late alert': '',
      'Staff notes': addNote_(b, 'Dates changed by ' + staffWho_(who) + ' on ' + stamp_() + ' (was ' + was + ')') });
  } finally { lock.releaseLock(); }
  syncCalendarSafe_();
  alert_('📅 Dates changed — ' + b.Ref, b.Name + ' · ' + b.Bike + '\nNow: ' + fmt_(pickup) + ' → ' + fmt_(ret) + '\nWas: ' + was + '\nBy ' + staffWho_(who) + ' (Staff page)', []);
  let mailed = false;
  if (notify && b.Email && !maint) {
    sendMail_(b.Email, 'New dates for your booking — ' + b.Ref,
      '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Your booking <b>' + esc_(b.Ref) + '</b> (' + esc_(b.Bike) + ') now runs <b>' + fmt_(pickup) + '</b> to <b>' + fmt_(ret) + '</b>.</p>' +
      '<p>Questions? Message us anytime.</p>' + footer_());
    mailed = true;
  }
  return { ok: true, mailed: mailed };
}

/** Bike is back: marks the booking DONE so any remaining days are free again (it stays on the calendar). */
function staffDone(k, ref, who, depBack, note) {
  if (!staffOk_(k)) throw new Error('Staff link not valid');
  who = staffWho_(who);
  const b = findBooking_(ref);
  if (!b || STAFF_ACTIVE.indexOf(b.Status) < 0) return { ok: false, error: 'This booking is not active anymore — refresh the list.' };
  const maint = b.Status === 'MAINTENANCE';
  const back = Math.round(Number(String(depBack || '').replace(/[^\d.]/g, '')) || 0);
  note = clip_(note, 200);
  const extra = maint ? '' : (back ? ' · deposit returned ' + peso_(back) : '') + (note ? ' · ' + note : '');
  update_(b, Object.assign({ 'Status': maint ? 'CANCELLED' : 'DONE', 'Staff notes': addNote_(b, (maint ? 'Maintenance finished' : 'Returned') + ' — marked by ' + who + ' on ' + stamp_() + extra) },
    maint ? {} : { 'Returned at': new Date(), 'Deposit returned': back ? peso_(back) + (note ? ' (' + note + ')' : '') : (note || '') }));
  syncCalendarSafe_();
  alert_((maint ? '🔧 Bike available again — ' : '✅ Returned — ') + b.Ref, b.Bike + (maint ? '' : ' · ' + b.Name) + (extra ? '\n' + extra.replace(/^ · /, '').replace(/ · /g, '\n') : '') + '\nBy ' + who + ' (Staff page)', []);
  return { ok: true };
}

function staffPage_(k) {
  const html = STAFF_HTML.replace('__K__', JSON.stringify(String(k))).replace('__GAP__', String(CFG.GAP_MINUTES || 0));
  return HtmlService.createHtmlOutput(html).setTitle('RNR Staff').addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

const STAFF_HTML = String.raw`<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RNR Staff</title><style>
*{box-sizing:border-box}body{font-family:Arial,sans-serif;background:#0c0c0e;color:#f2f3f5;margin:0;font-size:16px}
header{position:sticky;top:0;z-index:5;background:#121317;border-bottom:1px solid #2c2e38;padding:10px 14px}
h1{font-size:20px;color:#1fd9ff;margin:0}main{max-width:640px;margin:0 auto;padding:14px}
.hrow{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px}
.hrow select{width:auto;max-width:55%;padding:8px 10px;font-size:15px;margin:0}.hrow select.need{border-color:#ff8a7d;box-shadow:0 0 0 2px rgba(255,138,125,.35)}
.tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}.tabs.two{grid-template-columns:1fr 1fr;margin-top:6px}
.tabs button{padding:10px 4px;border-radius:9px;border:1px solid #2c2e38;background:#1c1d24;color:#cfd2da;font-size:14px;font-weight:bold;cursor:pointer}
.tabs button.on{background:#1fd9ff;color:#06141a;border-color:#1fd9ff}
label{display:block;margin:12px 0 4px;color:#a6a9b4;font-size:14px}
input,select,textarea{display:block;width:100%;font-size:16px;padding:11px;border-radius:8px;border:1px solid #2c2e38;background:#1c1d24;color:#fff;font-family:inherit;margin-top:6px}
textarea{min-height:70px}.row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.row3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}
button.main{margin-top:14px;width:100%;padding:15px;font-size:17px;font-weight:bold;border:0;border-radius:10px;background:#1fd9ff;color:#06141a;cursor:pointer}
button.warn{background:#ffb347}button.bad{background:#ff8a7d}button.good{background:#43c47a}button:disabled{opacity:.6}
.card{border:1px solid #2c2e38;border-radius:12px;padding:12px 13px;margin:10px 0;background:#15161b}.card.late{border-color:#ff5b4a;box-shadow:0 0 0 1px #ff5b4a}
.card .top{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}
.card b.bk{font-size:16px}.chip{font-size:11px;font-weight:bold;text-transform:uppercase;padding:3px 8px;border-radius:20px;white-space:nowrap;background:#2c2e38}
.s-MAINTENANCE{background:#555a66}.s-APPROVED,.s-REQUESTED{background:#c9a400;color:#111}.s-PAID-RESERVATION{background:#3b6fd8}.s-PAID-FULL,.s-BOOKED,.s-DOCS-OK{background:#2e9d5b}
.s-IN-USE{background:#e8812c;color:#111}.s-DONE{background:#3c5a46}.s-CANCELLED,.s-DECLINED,.s-EXPIRED{background:#5a3c3c}
.lateb{display:inline-block;margin-top:6px;background:#ff5b4a;color:#fff;font-weight:bold;font-size:13px;padding:3px 9px;border-radius:6px}
.meta{color:#cfd2da;font-size:14px;margin-top:6px;line-height:1.5}.meta a{color:#1fd9ff}.small{color:#8d909b;font-size:12px;white-space:pre-wrap}
.money{margin-top:4px}.bal{color:#ffcf3a;font-weight:bold}
.acts{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}.acts button,.acts a{flex:1 1 30%;padding:10px 6px;border-radius:8px;border:1px solid #2c2e38;background:#1c1d24;color:#fff;font-size:13px;font-weight:bold;cursor:pointer;text-align:center;text-decoration:none}
.acts .pri{background:#123a46;border-color:#1fd9ff}.acts .go{background:#163b26;border-color:#43c47a}
.box{margin-top:10px;padding:10px;border-radius:10px;background:#1c1d24;border:1px solid #2c2e38}.box button.main{margin-top:10px;padding:12px;font-size:15px}
.msg{margin:10px 0;padding:11px;border-radius:9px;background:#15161b;border:1px solid #2c2e38;font-size:14px;line-height:1.45}.msg.ok{border-color:#2e9d5b}.msg.err{border-color:#ff8a7d}.msg.warn{border-color:#ffcf3a}
.msg ul{margin:6px 0 0;padding-left:18px}.filters{display:grid;grid-template-columns:1fr 1fr;gap:8px}.filters input,.filters select{margin:0}.day{margin:16px 0 4px;color:#1fd9ff;font-weight:bold;font-size:14px}
.empty{color:#8d909b;text-align:center;padding:30px 0}.ck{display:flex;gap:8px;align-items:center;color:#cfd2da}.ck input{width:20px;height:20px;margin:0}
</style></head><body>
<header><div class="hrow"><h1>🏍️ RNR Staff</h1><select id="who" aria-label="Who are you?"><option value="">👤 Who are you?</option></select></div>
<div class="tabs"><button data-tab="list" class="on">📋 Upcoming</button><button data-tab="out" id="outTab">🏍️ In use</button><button data-tab="hist">🕘 History</button></div>
<div class="tabs two"><button data-tab="add">➕ Add booking</button><button data-tab="block">🔧 Block bike</button></div></header>
<main>
<div id="flash"></div>
<section id="t-list">
  <div class="filters"><select id="fBike"><option value="">All bikes</option></select><input id="fText" placeholder="Search name / ref / number"></div>
  <div id="list"><p class="empty">Loading…</p></div>
</section>
<section id="t-out" hidden><p class="small">Bikes the customer has right now. Red = past the return time.</p><div id="outList"></div></section>
<section id="t-hist" hidden>
  <p class="small">Returned, cancelled, declined and expired bookings. Shows the last 60 days; search to look further back.</p>
  <div class="filters"><select id="hBike"><option value="">All bikes</option></select><input id="hText" placeholder="Name / ref / number"></div>
  <button class="main" id="hGo" style="margin-top:8px;padding:11px">🔍 Search history</button>
  <div id="hList"></div><button class="main" id="hMore" hidden style="background:#2c2e38;color:#fff">Load more</button>
</section>
<section id="t-add" hidden>
  <label>Bike *</label><select id="aBike"></select>
  <div class="row2"><div><label>Pick-up date *</label><input type="date" id="aPD"></div><div><label>Time</label><input type="time" id="aPT" value="09:00" step="1800"></div></div>
  <div class="row2"><div><label>Return date *</label><input type="date" id="aRD"></div><div><label>Time</label><input type="time" id="aRT" value="09:00" step="1800"></div></div>
  <label>Status</label><select id="aStatus"><option value="BOOKED">Booked (not paid yet / pay at pick-up)</option><option value="PAID-RESERVATION">Reservation paid</option><option value="PAID-FULL">Paid in full</option></select>
  <label>Customer name *</label><input id="aName" autocapitalize="words">
  <div class="row2"><div><label>Contact number</label><input id="aContact" type="tel" inputmode="tel"></div><div><label>Amount paid (₱)</label><input id="aPaid" inputmode="numeric" placeholder="0"></div></div>
  <label>Email (optional — gets the after-ride email &amp; voucher)</label><input id="aEmail" type="email" autocapitalize="off">
  <label>Delivery</label><select id="aDel"><option value="No">No — shop pick-up &amp; return</option><option value="Delivery">Delivery</option><option value="Pick-up">Pick-up (we collect)</option><option value="Both">Delivery &amp; pick-up</option></select>
  <label>Address (if delivery)</label><input id="aAddr">
  <label>Notes</label><textarea id="aNotes" placeholder="e.g. from whiteboard, 2 helmets, Tanay ride"></textarea>
  <div id="aOut"></div>
  <button class="main" id="aSave">Save booking</button>
</section>
<section id="t-block" hidden>
  <p class="small">Blocks the bike on the website and calendar (repairs, personal use, etc.).</p>
  <label>Bike *</label><select id="bBike"></select>
  <div class="row2"><div><label>From *</label><input type="date" id="bPD"></div><div><label>Time</label><input type="time" id="bPT" value="09:00" step="1800"></div></div>
  <div class="row2"><div><label>Until *</label><input type="date" id="bRD"></div><div><label>Time</label><input type="time" id="bRT" value="18:00" step="1800"></div></div>
  <label>Reason</label><input id="bNotes" placeholder="e.g. change oil, tire replacement">
  <div id="bOut"></div>
  <button class="main" id="bSave">Block bike</button>
</section>
</main>
<script>
var K = __K__, GAP = __GAP__, DATA = { bikes: [], items: [], staff: [], reasons: [], methods: [] }, HIST = { next: 0 };
function $(id){ return document.getElementById(id); }
function el(tag, props, kids){ var e = document.createElement(tag); if (props) for (var p in props) { if (props[p] == null) continue; if (p === 'text') e.textContent = props[p]; else if (p === 'cls') e.className = props[p]; else e.setAttribute(p, props[p]); }
  (kids || []).forEach(function(c){ if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }); return e; }
function peso(n){ return '₱' + Math.round(Number(n) || 0).toLocaleString('en-US'); }
function num(s){ return Number(String(s || '').replace(/[^\d.]/g, '')) || 0; }
function who(){ return $('who').value; }
function needWho(){ if (who()) return true; $('who').classList.add('need'); flash('👤 Choose your name first (top right), then try again.'); return false; }
$('who').addEventListener('change', function(){ $('who').classList.remove('need'); try { localStorage.setItem('rnrStaff', who()); } catch (e) {} });
function flash(text, ok){ var f = $('flash'); f.innerHTML = ''; if (!text) return; f.appendChild(el('div', { cls: 'msg ' + (ok ? 'ok' : 'err'), text: text })); window.scrollTo(0, 0); }
function run(fn, args, done){ var r = google.script.run.withSuccessHandler(done).withFailureHandler(function(e){ done({ ok: false, error: e && e.message || String(e) }); }); r[fn].apply(r, args); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function opts(sel, list, first){ sel.innerHTML = ''; if (first) sel.appendChild(el('option', { value: '', text: first })); list.forEach(function(x){ sel.appendChild(el('option', { value: x, text: x })); }); return sel; }
// tabs
[].forEach.call(document.querySelectorAll('.tabs button'), function(b){ b.onclick = function(){ show(b.getAttribute('data-tab')); }; });
function show(t){ [].forEach.call(document.querySelectorAll('.tabs button'), function(b){ b.classList.toggle('on', b.getAttribute('data-tab') === t); });
  ['list', 'out', 'hist', 'add', 'block'].forEach(function(x){ $('t-' + x).hidden = x !== t; }); flash('');
  if (t === 'hist' && !$('hList').children.length) loadHist(false); }
// load
function load(){ run('staffData', [K], function(d){ if (d && d.ok === false) { $('list').innerHTML = ''; $('list').appendChild(el('p', { cls: 'empty', text: 'Could not load: ' + d.error })); return; }
  DATA = d; fillWho(); fillBikes(); render(); }); }
function fillWho(){ var keep = who(); if (!keep) { try { keep = localStorage.getItem('rnrStaff') || ''; } catch (e) {} }
  opts($('who'), DATA.staff || [], '👤 Who are you?'); if ((DATA.staff || []).indexOf(keep) >= 0) $('who').value = keep; }
function fillBikes(){ ['aBike', 'bBike', 'fBike', 'hBike'].forEach(function(id){ var s = $(id), keep = s.value; s.innerHTML = '';
  s.appendChild(el('option', { value: '', text: id === 'fBike' || id === 'hBike' ? 'All bikes' : '— Choose bike —' }));
  DATA.bikes.forEach(function(b){ s.appendChild(el('option', { value: id === 'fBike' || id === 'hBike' ? b[1] : b[0], text: b[1] })); }); s.value = keep; }); }
$('fBike').onchange = render; $('fText').oninput = render;
function render(){ var L = $('list'), O = $('outList'), fb = $('fBike').value, ft = $('fText').value.trim().toLowerCase(); L.innerHTML = ''; O.innerHTML = '';
  var out = DATA.items.filter(function(x){ return x.status === 'IN-USE'; }).sort(function(a, b){ return b.late - a.late; });
  $('outTab').textContent = '🏍️ In use (' + out.length + ')' + (out.some(function(x){ return x.late; }) ? ' ⏰' : '');
  if (!out.length) O.appendChild(el('p', { cls: 'empty', text: 'No bikes out right now.' }));
  out.forEach(function(x){ O.appendChild(card(x)); });
  var items = DATA.items.filter(function(x){ return x.status !== 'IN-USE' && (!fb || x.bike === fb) && (!ft || (x.name + ' ' + x.ref + ' ' + x.contact).toLowerCase().indexOf(ft) >= 0); });
  if (!items.length) { L.appendChild(el('p', { cls: 'empty', text: 'No upcoming bookings' + (fb || ft ? ' for this search.' : '.') })); return; }
  var lastDay = '';
  items.forEach(function(x){ var day = x.pickup.split(',').slice(0, 2).join(','); if (day !== lastDay) { L.appendChild(el('div', { cls: 'day', text: day })); lastDay = day; } L.appendChild(card(x)); }); }
function money(x){
  if (x.status === 'MAINTENANCE') return null;
  var bal = x.fullN ? Math.max(0, x.fullN - x.paidN) : 0;
  var parts = [];
  if (x.fullN) parts.push('💰 Paid ' + peso(x.paidN) + ' of ' + peso(x.fullN)); else if (x.paidN) parts.push('💰 Paid ' + peso(x.paidN)); else parts.push('💰 Not paid yet');
  var d = el('div', { cls: 'money' }, [ parts.join('') ]);
  if (bal) d.appendChild(el('span', { cls: 'bal', text: ' · balance ' + peso(bal) }));
  if (x.dlvFee || x.puFee) d.appendChild(el('div', { cls: 'small', text: '🚚 Fees: ' + (x.dlvFee ? 'delivery ' + peso(x.dlvFee) : '') + (x.dlvFee && x.puFee ? ' · ' : '') + (x.puFee ? 'pick-up ' + peso(x.puFee) : '') + (x.rate ? ' · rate ' + peso(x.rate) + '/day' : '') }));
  else if (x.rate) d.appendChild(el('div', { cls: 'small', text: 'Rate ' + peso(x.rate) + '/day' }));
  if (x.depIn || (x.deposit && !/^(CANCELLED|DECLINED|EXPIRED|DONE)$/.test(x.status))) d.appendChild(el('div', { cls: 'small', text: '🔒 Deposit ' + (x.depIn ? 'received ' + x.depIn : peso(x.deposit) + ' (collect at release)') + (x.depOut ? ' · returned ' + x.depOut : '') }));
  return d; }
function card(x, readOnly){
  var maint = x.status === 'MAINTENANCE', bal = x.fullN ? Math.max(0, x.fullN - x.paidN) : 0;
  var c = el('div', { cls: 'card' + (x.late ? ' late' : '') }, [
    el('div', { cls: 'top' }, [ el('div', null, [ el('b', { cls: 'bk', text: x.bike }), el('div', { cls: 'small', text: x.ref + (x.source ? ' · ' + x.source : '') }) ]), el('span', { cls: 'chip s-' + x.status, text: x.label }) ]),
    x.late ? el('span', { cls: 'lateb', text: '⏰ LATE by ' + (x.late >= 120 ? Math.floor(x.late / 60) + ' h ' + (x.late % 60) + ' min' : x.late + ' min') }) : null,
    el('div', { cls: 'meta' }, [ maint ? '🔧 Maintenance' + (x.notes ? ' — ' + x.notes : '') : el('span', null, [ '👤 ' + x.name + ' ', x.contact ? el('a', { href: 'tel:' + x.contact.replace(/[^\d+]/g, ''), text: '📞 ' + x.contact }) : null ]),
      el('br'), '🟢 ' + x.pickup, el('br'), '🔴 ' + x.ret,
      x.delivery && x.delivery !== 'No' ? el('div', { text: '🚚 ' + x.delivery + (x.address ? ' — ' + x.address : '') }) : null,
      x.gear ? el('div', { text: '🪖 ' + x.gear }) : null,
      money(x),
      x.released ? el('div', { cls: 'small', text: '🏍️ Released ' + x.released }) : null,
      x.returned ? el('div', { cls: 'small', text: '✅ Returned ' + x.returned }) : null,
      !maint && x.notes ? el('div', { cls: 'small', text: '📝 ' + x.notes }) : null,
      x.staffNotes ? el('div', { cls: 'small', text: x.staffNotes }) : null ])
  ]);
  if (readOnly) { if (x.idCopy) c.appendChild(el('div', { cls: 'acts' }, [ el('a', { href: x.idCopy, target: '_blank', text: '🖨️ ID copy' }) ])); return c; }
  var box = el('div'), acts = el('div', { cls: 'acts' });
  function btn(text, cls, fn){ var b = el('button', { text: text, cls: cls || null }); b.onclick = function(){ box.innerHTML = ''; fn(b); }; acts.appendChild(b); return b; }
  function link(text, href, cls){ acts.appendChild(el('a', { href: href, target: '_blank', text: text, cls: cls || null })); }
  var L = x.links || {}, st = x.status;
  if (L.approve) { link('✅ Approve', L.approve, 'go'); link('❌ Decline', L.decline); }
  if (L.paid) link('💰 Mark paid', L.paid, 'pri');
  if (['PAID-RESERVATION', 'BOOKED', 'IN-USE'].indexOf(st) >= 0 && (bal > 0 || (!x.fullN && st === 'BOOKED'))) btn('💰 Fully paid', 'pri', function(){ fullPaid(x, box, bal); });
  if (['PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED'].indexOf(st) >= 0) btn('🏍️ Release', 'go', function(){ release(x, box, bal); });
  if (st === 'IN-USE') btn('✅ Returned', 'go', function(){ returned(x, box); });
  if (['APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'IN-USE'].indexOf(st) >= 0) btn('💲 Edit charges', '', function(){ charges(x, box); });
  btn(st === 'IN-USE' ? '📅 Extend / dates' : '📅 Change dates', '', function(){ move(x, box, maint); });
  if (maint) btn('✅ Bike ready', '', function(b){ if (!needWho() || !confirm('Bike is ready — remove the block now?')) return; b.disabled = true;
    run('staffDone', [K, x.ref, who(), '', ''], function(r){ if (r && r.ok) { flash('✅ ' + x.ref + ' — bike available again.', true); load(); } else { b.disabled = false; flash((r && r.error) || 'Could not save.'); } }); });
  if (st !== 'IN-USE') btn(maint ? '✖ Remove block' : '✖ Cancel', '', function(){ cancel(x, box, maint); });
  if (x.idsLink) link('🪪 IDs', x.idsLink);
  if (x.idCopy) link('🖨️ ID copy', x.idCopy);
  c.appendChild(acts); c.appendChild(box);
  return c;
}
function methodSel(first){ return opts(el('select'), DATA.methods || ['Cash'], first); }
function done(r, okText, btn){ if (r && r.ok) { flash(okText, true); load(); if (!$('t-hist').hidden) loadHist(false); return true; } if (btn) btn.disabled = false; flash((r && r.error) || 'Could not save.'); return false; }
function fullPaid(x, box, bal){
  var amt = el('input', { inputmode: 'numeric', placeholder: 'Amount received ₱', value: bal || '' }), via = methodSel(), go = el('button', { cls: 'main', text: '💰 Save payment & send invoice' });
  box.appendChild(el('div', { cls: 'box' }, [ el('label', { text: 'Payment received (' + (x.paidN ? 'balance' : 'full amount') + '). Check the money is really in the account first.' }), amt, el('label', { text: 'Paid via' }), via, go ]));
  go.onclick = function(){ if (!needWho()) return; go.disabled = true; run('staffFullPaid', [K, x.ref, amt.value, via.value, who()], function(r){ done(r, '💰 ' + x.ref + ' — payment saved' + (r && r.invoice ? ', invoice ' + r.invoice : '') + '.', go); }); }; }
function release(x, box, bal){
  var amt = el('input', { inputmode: 'numeric', value: x.deposit || '', placeholder: 'Deposit received ₱' }), via = methodSel(), ids = el('input', { type: 'checkbox' }), go = el('button', { cls: 'main good', text: '🏍️ Release bike to ' + x.name.split(' ')[0] });
  via.value = 'Cash';
  box.appendChild(el('div', { cls: 'box' }, [ bal ? el('div', { cls: 'msg warn', text: '⚠️ Balance not paid yet: ' + peso(bal) + '. Collect it first (💰 Fully paid), or release anyway if the owner agreed.' }) : null,
    el('label', { text: 'Security deposit received (₱)' + (x.deposit ? ' — standard for this bike: ' + peso(x.deposit) : '') }), amt, el('label', { text: 'Deposit paid via' }), via,
    el('label', { cls: 'ck' }, [ ids, 'Original IDs checked (and handed back)' ]), go ]));
  go.onclick = function(){ if (!needWho()) return; go.disabled = true; run('staffRelease', [K, x.ref, amt.value, via.value, ids.checked, who()], function(r){ done(r, '🏍️ ' + x.ref + ' released — now under "In use".', go); }); }; }
function returned(x, box){
  var back = el('input', { inputmode: 'numeric', value: num(x.depIn) || '', placeholder: 'Deposit returned ₱' }), note = el('input', { placeholder: 'Deductions / notes (e.g. ₱500 fuel, 2 h late)' }), go = el('button', { cls: 'main good', text: '✅ Bike is back' });
  box.appendChild(el('div', { cls: 'box' }, [ el('label', { text: 'Deposit returned to the customer (₱)' }), back, el('label', { text: 'Deductions / notes' }), note, go ]));
  go.onclick = function(){ if (!needWho()) return; go.disabled = true; run('staffDone', [K, x.ref, who(), back.value, note.value], function(r){ done(r, '✅ ' + x.ref + ' returned — moved to History.', go); }); }; }
function charges(x, box){
  var rate = el('input', { inputmode: 'numeric', value: x.rate || '', placeholder: 'Website price' }), dl = el('input', { inputmode: 'numeric', value: x.dlvFee || '', placeholder: '0' }), pu = el('input', { inputmode: 'numeric', value: x.puFee || '', placeholder: '0' });
  var mail = el('input', { type: 'checkbox' }), go = el('button', { cls: 'main', text: '💲 Save charges' });
  box.appendChild(el('div', { cls: 'box' }, [ el('label', { text: 'Change the price after approval (e.g. customer added pick-up, traffic or toll changed). Only the change is added to or taken off the total.' }),
    el('div', { cls: 'row3' }, [ el('div', null, [ el('label', { text: 'Rate / day ₱' }), rate ]), el('div', null, [ el('label', { text: 'Delivery ₱' }), dl ]), el('div', null, [ el('label', { text: 'Pick-up ₱' }), pu ]) ]),
    x.email ? el('label', { cls: 'ck' }, [ mail, 'Email the customer the new total + pay link' ]) : null, go ]));
  if (x.email) mail.checked = true;
  go.onclick = function(){ if (!needWho()) return; go.disabled = true; run('staffCharges', [K, x.ref, rate.value, dl.value, pu.value, mail.checked, who()], function(r){
    done(r, '💲 ' + x.ref + ' — new total ' + peso(r && r.full) + ', balance ' + peso(r && r.balance) + (r && r.mailed ? ' (customer emailed).' : '.') + (r && r.link && !r.mailed ? ' Pay link for Messenger: ' + r.link : ''), go); }); }; }
function cancel(x, box, maint){
  if (maint) { if (needWho() && confirm('Remove this maintenance block?')) doCancel(x, '', '', false, null); return; }
  var why = opts(el('select'), (DATA.reasons || []).concat(['Other']), '— Choose a reason —'), other = el('input', { placeholder: 'Type the reason', maxlength: '250' }), ref = el('input', { inputmode: 'numeric', placeholder: 'Refund amount ₱ (optional)' });
  other.style.display = 'none'; why.onchange = function(){ other.style.display = why.value === 'Other' ? 'block' : 'none'; };
  var mail = el('input', { type: 'checkbox' }); var go = el('button', { cls: 'main bad', text: 'Yes, cancel ' + x.ref });
  box.appendChild(el('div', { cls: 'box' }, [ el('label', { text: 'Cancel this booking? The dates become free right away.' }), why, other, ref,
    x.email ? el('label', { cls: 'ck' }, [ mail, 'Email the customer (' + x.email + ')' ]) : null, go ]));
  go.onclick = function(){ if (!needWho()) return; var r = why.value === 'Other' ? other.value.trim() : why.value; if (!r) { flash('Choose a reason (or Other and type it).'); return; }
    go.disabled = true; doCancel(x, r, ref.value, mail.checked, go); }; }
function move(x, box, maint){
  var pd = el('input', { type: 'date', value: x.pDay }), pt = el('input', { type: 'time', value: x.pTime, step: '1800' }), rd = el('input', { type: 'date', value: x.rDay }), rt = el('input', { type: 'time', value: x.rTime, step: '1800' });
  var mail = el('input', { type: 'checkbox' }), out = el('div'), go = el('button', { cls: 'main', text: 'Save new dates' });
  box.appendChild(el('div', { cls: 'box' }, [ el('label', { text: 'Pick-up' }), el('div', { cls: 'row2' }, [ pd, pt ]), el('label', { text: 'Return' }), el('div', { cls: 'row2' }, [ rd, rt ]),
    x.email && !maint ? el('label', { cls: 'ck' }, [ mail, 'Email the customer the new dates' ]) : null, out, go ]));
  var force = false;
  go.onclick = function(){ if (!needWho()) return; go.disabled = true; run('staffMove', [K, x.ref, pd.value, pt.value, rd.value, rt.value, who(), force, mail.checked], function(r){ go.disabled = false;
    if (r && r.ok) { flash('📅 New dates saved for ' + x.ref + (r.mailed ? ' — customer emailed.' : '.'), true); load(); return; }
    if (r && r.clash) { force = true; go.textContent = 'Save anyway'; go.className = 'main warn'; clashMsg(out, r.clash); return; }
    out.innerHTML = ''; out.appendChild(el('div', { cls: 'msg err', text: (r && r.error) || 'Could not save.' })); }); }; }
function doCancel(x, why, refund, mail, btn){ run('staffCancel', [K, x.ref, why, refund, who(), mail], function(r){
  if (r && r.ok) { flash('✖ ' + x.ref + ' cancelled — dates are free again' + (r.mailed ? ', customer emailed.' : '.'), true); load(); }
  else { if (btn) btn.disabled = false; flash((r && r.error) || 'Could not cancel.'); } }); }
function clashMsg(out, list){ out.innerHTML = ''; var ul = el('ul'); list.forEach(function(t){ ul.appendChild(el('li', { text: t })); });
  out.appendChild(el('div', { cls: 'msg err' }, [ el('b', { text: '⚠️ This bike is already booked' + (GAP ? ' (incl. ' + GAP + '-min gap)' : '') + ':' }), ul, el('div', { text: 'Change the dates, or tap "Save anyway" only if you are sure.' }) ])); }
// history
function loadHist(more){ var H = $('hList'), m = $('hMore');
  if (!more) { H.innerHTML = ''; H.appendChild(el('p', { cls: 'empty', text: 'Loading…' })); HIST.next = 0; }
  m.disabled = true;
  run('staffHistory', [K, $('hText').value, $('hBike').value, more ? HIST.next : 0], function(r){ m.disabled = false;
    if (!more) H.innerHTML = '';
    if (!r || r.ok === false) { H.appendChild(el('p', { cls: 'empty', text: 'Could not load: ' + ((r && r.error) || '') })); return; }
    if (!more) H.appendChild(el('p', { cls: 'small', text: r.total + ' booking' + (r.total === 1 ? '' : 's') + ' found.' }));
    r.items.forEach(function(x){ H.appendChild(card(x, true)); });
    if (!r.total) H.appendChild(el('p', { cls: 'empty', text: 'Nothing found.' }));
    HIST.next = r.next; m.hidden = !r.next; }); }
$('hGo').onclick = function(){ loadHist(false); }; $('hMore').onclick = function(){ loadHist(true); };
$('hText').addEventListener('keydown', function(e){ if (e.key === 'Enter') loadHist(false); });
// add / block
function saveForm(pfx, maint){ if (!needWho()) return; var btn = $(pfx + 'Save'), out = $(pfx + 'Out');
  var d = { who: who(), bike: $(pfx + 'Bike').value, pDay: $(pfx + 'PD').value, pTime: $(pfx + 'PT').value, rDay: $(pfx + 'RD').value, rTime: $(pfx + 'RT').value, notes: $(pfx + 'Notes').value, force: btn.dataset.force === '1' };
  if (maint) d.status = 'MAINTENANCE'; else { d.status = $('aStatus').value; d.name = $('aName').value; d.contact = $('aContact').value; d.email = $('aEmail').value; d.paid = $('aPaid').value; d.delivery = $('aDel').value; d.address = $('aAddr').value; }
  btn.disabled = true; out.innerHTML = '';
  run('staffSave', [K, d], function(r){ btn.disabled = false;
    if (r && r.ok) { btn.dataset.force = ''; btn.className = 'main'; btn.textContent = maint ? 'Block bike' : 'Save booking';
      ['Name', 'Contact', 'Email', 'Paid', 'Addr', 'Notes'].forEach(function(f){ var e = $(pfx + f); if (e) e.value = ''; });
      flash((maint ? '🔧 Bike blocked — ' : '📝 Booking saved — ') + r.ref + '. It\'s on the website calendar and Google Calendar now.', true); show('list'); load(); return; }
    if (r && r.clash) { btn.dataset.force = '1'; btn.className = 'main warn'; btn.textContent = 'Save anyway'; clashMsg(out, r.clash); return; }
    out.appendChild(el('div', { cls: 'msg err', text: (r && r.error) || 'Could not save.' })); }); }
['aBike', 'aPD', 'aPT', 'aRD', 'aRT', 'bBike', 'bPD', 'bPT', 'bRD', 'bRT'].forEach(function(id){ $(id).addEventListener('change', function(){ var p = id[0], b = $(p + 'Save'); b.dataset.force = ''; b.className = 'main'; b.textContent = p === 'b' ? 'Block bike' : 'Save booking'; $(p + 'Out').innerHTML = ''; }); });
$('aSave').onclick = function(){ saveForm('a', false); }; $('bSave').onclick = function(){ saveForm('b', true); };
['aPD', 'aRD', 'bPD', 'bRD'].forEach(function(id){ $(id).value = today(); });
load();
</script></body></html>`;

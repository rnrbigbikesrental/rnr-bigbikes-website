/**
 * RNR BIGBIKES RENTAL — booking automation (Google Apps Script)
 *
 * What it does:
 *  - Receives booking requests from the website, checks the bike is free, gives a reference no.
 *  - Emails the owner with APPROVE / DECLINE buttons.
 *  - On Approve: emails the customer the Pay page link (24 hours to pay).
 *  - Unpaid after 24 hours: releases the slot and tells the customer (checked every hour).
 *  - On Mark Paid: makes a PDF invoice, emails it to the customer, saves a copy in Drive.
 *  - Gives the website the booked dates (no names) for the Schedule page.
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
 *   SECRET, NEXT_REF, NEXT_INVOICE         (created by setup)
 */

const CFG = {
  OWNER_EMAIL: 'rnrbigbikesrental@gmail.com',
  SITE_URL: 'https://rnrbigbikesrental.com',   // can be overridden by the SITE_URL script property while testing
  TZ: 'Asia/Manila',
  HOLD_HOURS: 24,
  RES_PER_DAY: 1000,
  PAYPAL_FEE: 0.05,
  INVOICE_PREFIX: 'INV',
  INVOICE_FIRST: 7,          // first invoice number this script will issue (INV0007)
  REF_FIRST: 1001,           // first booking reference (RNR-1001)
  BOOKINGS_SHEET: 'RNR Bookings',
  FEEDBACK_SHEET: 'RNR Feedback',
  INVOICE_FOLDER: 'RNR Invoices',
  BUSINESS: {
    name: 'RNR BIGBIKES RENTAL',
    jp: 'RNR大型バイクレンタル',
    address: '262m Dakila St Batasan Hills Quezon City',
    phone: '09949691188',
    email: 'rnrbigbikesrental@gmail.com',
    messenger: 'https://m.me/BestBigbikeRental'
  },
  METHODS: ['GCash', 'BDO', 'UnionBank', 'GoTyme', 'EastWest', 'PayPal', 'Cash'],
  // Statuses that make a bike unavailable for those dates
  BLOCKING: ['APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED', 'MAINTENANCE']
};

const COLS = ['Ref', 'Created', 'Status', 'Name', 'Contact', 'Email', 'Address', 'Bike', 'BikeId',
  'Pickup', 'Return', 'Days', 'Destination', 'Helmets', 'Delivery', 'Notes',
  'Reservation', 'Full total', 'Approved at', 'Pay by', 'Paid type', 'Paid amount', 'Paid via', 'Paid at',
  'Invoice no', 'Invoice PDF', 'Source', 'Staff notes'];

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
      .requireValueInList(['REQUESTED', 'APPROVED', 'PAID-RESERVATION', 'PAID-FULL', 'DOCS-OK', 'BOOKED',
        'MAINTENANCE', 'DONE', 'DECLINED', 'EXPIRED', 'CANCELLED'], true).setAllowInvalid(true).build();
    sh.getRange(2, col_('Status'), 1000, 1).setDataValidation(statusRule);
  }
  let fb = ss.getSheetByName(CFG.FEEDBACK_SHEET);
  if (!fb) { fb = ss.insertSheet(CFG.FEEDBACK_SHEET); fb.appendRow(['Date', 'Name', 'Rating', 'Bike', 'Message', 'May feature']); fb.setFrozenRows(1); }

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  if (!props.getProperty('NEXT_REF')) props.setProperty('NEXT_REF', String(CFG.REF_FIRST));
  if (!props.getProperty('NEXT_INVOICE')) props.setProperty('NEXT_INVOICE', String(CFG.INVOICE_FIRST));

  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'releaseExpired') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('releaseExpired').timeBased().everyHours(1).create();

  folder_(CFG.INVOICE_FOLDER);
  // Touch Gmail + external fetch so Google asks for all permissions now, not later.
  MailApp.getRemainingDailyQuota();
  try { UrlFetchApp.fetch(siteUrl_() + '/robots.txt', { muteHttpExceptions: true }); } catch (e) {}
  Logger.log('Setup done. Sheets: "%s", "%s". Next ref RNR-%s, next invoice %s. Telegram alerts: %s.',
    CFG.BOOKINGS_SHEET, CFG.FEEDBACK_SHEET, props.getProperty('NEXT_REF'), invoiceNo_(Number(props.getProperty('NEXT_INVOICE'))),
    props.getProperty('TELEGRAM_BOT_TOKEN') && props.getProperty('TELEGRAM_CHAT_ID') ? 'ON' : 'OFF — add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Script properties');
}

/** Run from the editor to check that email + Telegram alerts arrive. */
function testAlert() {
  alert_('🔔 RNR TEST ALERT', 'Kung nakita mo ito sa Telegram group at/o email, gumagana na ang alerts! 🏍️', [], true);
}

/* ======================================================================
 * Web endpoints
 * ==================================================================== */
function doPost(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.formType === 'booking') return json_(handleBooking_(p));
    if (p.formType === 'feedback') return json_(handleFeedback_(p));
    return json_({ ok: false, error: 'unknown-form' });
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ ok: false, error: 'server' });
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.a === 'availability') return json_(availability_());
  if (p.a === 'approve' || p.a === 'decline' || p.a === 'paid') {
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
function handleBooking_(p) {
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
      if (clash) {
        const busy = rows.filter(r => isBlocking_(r) && overlaps_(r.Pickup, r.Return, pickup, ret)).map(r => r.BikeId || r.Bike);
        return { ok: true, available: false, busy: unique_(busy) };
      }
    }
    const days = Number(p.days) || Math.max(1, Math.ceil((ret - pickup) / 86400000));
    const ref = nextRef_();
    const row = {
      'Ref': ref, 'Created': new Date(), 'Status': 'REQUESTED', 'Name': name, 'Contact': contact, 'Email': email,
      'Address': clip_(p.address, 200), 'Bike': bike, 'BikeId': bikeId, 'Pickup': pickup, 'Return': ret, 'Days': days,
      'Destination': clip_(p.destination, 80), 'Helmets': clip_(p.helmets, 4), 'Delivery': clip_(p.delivery, 10),
      'Notes': clip_(p.notes, 1000), 'Reservation': days * CFG.RES_PER_DAY, 'Source': 'Website'
    };
    sheet_().appendRow(COLS.map(c => row[c] === undefined ? '' : row[c]));
    SpreadsheetApp.flush();
    notifyOwnerNew_(row);
    if (email) sendMail_(email, 'Booking request received — ' + ref,
      '<p>Hi ' + esc_(first_(name)) + ',</p>' +
      '<p>Thanks for choosing RNR BIGBIKES RENTAL! We received your request <b>' + ref + '</b> for <b>' + esc_(bike || 'a big bike') +
      '</b>, ' + fmt_(pickup) + ' to ' + fmt_(ret) + '.</p>' +
      '<p><b>Please don\'t pay yet.</b> We\'ll check the bike and confirm your slot shortly. Once confirmed, you\'ll get a secure payment link and have ' + CFG.HOLD_HOURS + ' hours to pay.</p>' +
      footer_());
    return { ok: true, available: true, ref: ref };
  } finally {
    lock.releaseLock();
  }
}

function handleFeedback_(p) {
  const sh = book_().getSheetByName(CFG.FEEDBACK_SHEET) || book_().insertSheet(CFG.FEEDBACK_SHEET);
  sh.appendRow([new Date(), clip_(p.name, 80), clip_(p.rating, 2), clip_(p.bike, 80), clip_(p.message, 2000), clip_(p.consent, 3)]);
  alert_('⭐ New Feedback — RNR BIGBIKES', 'Rating: ' + clip_(p.rating, 2) + '/5\nName: ' + (clip_(p.name, 80) || '(anonymous)') +
    '\nBike: ' + (clip_(p.bike, 80) || '-') + '\nFeedback: ' + clip_(p.message, 2000) + '\nMay feature: ' + (clip_(p.consent, 3) || 'No'), [], true);
  return { ok: true };
}

/* ======================================================================
 * Owner actions (pages opened from the owner's email buttons)
 * ==================================================================== */
function ownerPage_(action, b, sig) {
  const info = '<table class="t">' +
    tr_('Ref', b.Ref) + tr_('Status', b.Status) + tr_('Customer', b.Name) + tr_('Contact', b.Contact) + tr_('Email', b.Email || '—') +
    tr_('Bike', b.Bike) + tr_('Pick-up', fmt_(b.Pickup)) + tr_('Return', fmt_(b.Return)) + tr_('Days', b.Days) +
    tr_('Destination', b.Destination) + tr_('Delivery', b.Delivery) + tr_('Notes', b.Notes) + '</table>';
  const ref = JSON.stringify(String(b.Ref)), s = JSON.stringify(String(sig));
  const run = (fn, args) => 'go(function(r){return r.' + fn + '(' + ref + ',' + s + ',' + args + ')})';

  if (action === 'approve') {
    if (['REQUESTED', 'EXPIRED'].indexOf(b.Status) < 0) return page_('Already ' + b.Status, info + '<p>This booking is already <b>' + esc_(b.Status) + '</b>.</p>');
    return page_('Approve ' + b.Ref, info +
      '<label>Full total for this rental (₱)<input id="full" type="number" min="0" inputmode="numeric" placeholder="e.g. 8997"></label>' +
      '<p class="hint">Rental + delivery/pick-up fees if any. Leave empty if not final yet — the customer can still pay the reservation.</p>' +
      '<label>Reservation amount (₱)<input id="res" type="number" min="0" value="' + Number(b.Reservation || b.Days * CFG.RES_PER_DAY) + '"></label>' +
      '<button onclick="' + esc_(run('approveBooking', 'val(\'full\'),val(\'res\')'))+ '">✅ Approve &amp; send payment link</button>');
  }
  if (action === 'decline') {
    if (b.Status !== 'REQUESTED') return page_('Already ' + b.Status, info);
    return page_('Decline ' + b.Ref, info +
      '<label>Reason for the customer (optional)<input id="why" placeholder="e.g. bike is under maintenance on those dates"></label>' +
      '<button class="no" onclick="' + esc_(run('declineBooking', 'val(\'why\')'))+ '">❌ Decline booking</button>');
  }
  if (action === 'paid') {
    if (['APPROVED', 'EXPIRED', 'PAID-RESERVATION'].indexOf(b.Status) < 0) return page_('Already ' + b.Status, info + '<p>This booking is <b>' + esc_(b.Status) + '</b>.</p>');
    const opts = CFG.METHODS.map(m => '<option>' + m + '</option>').join('');
    return page_('Mark paid ' + b.Ref, info +
      '<label>Payment type<select id="type"><option value="RESERVATION">Reservation</option><option value="FULL">Full payment</option>' +
      (b.Status === 'PAID-RESERVATION' ? '<option value="BALANCE">Balance (after reservation)</option>' : '') + '</select></label>' +
      '<label>Amount received, without PayPal fee (₱)<input id="amt" type="number" min="1" value="' + Number(b['Reservation'] || 0) + '"></label>' +
      '<label>Paid via<select id="via">' + opts + '</select></label>' +
      '<p class="hint">If paid via PayPal, the 5% fee is added to the invoice as a separate line.</p>' +
      '<button onclick="' + esc_(run('markPaid', 'val(\'type\'),val(\'amt\'),val(\'via\')'))+ '">💰 Mark paid &amp; send invoice</button>');
  }
}

/** Called from the owner's Approve page. */
function approveBooking(ref, sig, full, res) {
  if (!verify_('approve', ref, sig)) throw new Error('Link not valid');
  const b = findBooking_(ref);
  if (!b || ['REQUESTED', 'EXPIRED'].indexOf(b.Status) < 0) throw new Error('This booking can no longer be approved.');
  const clash = bookings_().some(r => r.Ref !== b.Ref && isBlocking_(r) && sameBike_(r, b.BikeId, b.Bike) && overlaps_(r.Pickup, r.Return, b.Pickup, b.Return));
  if (clash) throw new Error('This bike is already booked on these dates. Decline it or change the bike first.');
  const fullN = Math.max(0, Math.round(Number(full) || 0)), resN = Math.max(0, Math.round(Number(res) || 0)) || b.Days * CFG.RES_PER_DAY;
  const payBy = new Date(Date.now() + CFG.HOLD_HOURS * 3600000);
  update_(b, { 'Status': 'APPROVED', 'Reservation': resN, 'Full total': fullN || '', 'Approved at': new Date(), 'Pay by': payBy });
  const link = payLink_(b, resN, fullN);
  if (b.Email) sendMail_(b.Email, 'Confirmed! Secure your slot — ' + b.Ref,
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p>' +
    '<p>Good news — your <b>' + esc_(b.Bike) + '</b> is available for ' + fmt_(b.Pickup) + ' to ' + fmt_(b.Return) + '.</p>' +
    '<p>Please pay within <b>' + CFG.HOLD_HOURS + ' hours (until ' + fmt_(payBy) + ')</b> to lock your slot. After that, it is released to other riders.</p>' +
    '<p style="margin:22px 0"><a href="' + link + '" style="background:#1fd9ff;color:#0c0c0e;padding:14px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Open secure payment page</a></p>' +
    '<p>Reservation: <b>' + peso_(resN) + '</b>' + (fullN ? ' &middot; Full payment: <b>' + peso_(fullN) + '</b>' : '') + '</p>' +
    '<p>Only pay to the accounts on that page. Unsure? Call ' + CFG.BUSINESS.phone + '.</p>' + footer_());
  sendMail_(CFG.OWNER_EMAIL, 'Approved ' + b.Ref + ' — waiting for payment',
    '<p>Payment link sent to ' + esc_(b.Email || '(no email — send the link below by Messenger)') + '.</p>' +
    '<p>Pay link: <a href="' + link + '">' + link + '</a></p>' +
    '<p>When the payment arrives:</p>' + button_('💰 Mark paid & send invoice', actionUrl_('paid', b.Ref)));
  alert_('✅ Approved ' + b.Ref + ' — waiting for payment', b.Name + ' · ' + b.Bike + '\nPay by: ' + fmt_(payBy) +
    (b.Email ? '' : '\nNo email — send this pay link on Messenger:\n' + link), [['💰 Mark paid & send invoice', actionUrl_('paid', b.Ref)]]);
  return 'Approved. ' + (b.Email ? 'Payment link emailed to the customer.' : 'No customer email — copy this link and send it on Messenger:') +
    '<br><br><a href="' + link + '">' + link + '</a><br><br>You\'ll get an email with the "Mark paid" button.';
}

/** Called from the owner's Decline page. */
function declineBooking(ref, sig, reason) {
  if (!verify_('decline', ref, sig)) throw new Error('Link not valid');
  const b = findBooking_(ref);
  if (!b || b.Status !== 'REQUESTED') throw new Error('This booking can no longer be declined here.');
  update_(b, { 'Status': 'DECLINED', 'Staff notes': clip_(reason, 300) });
  alert_('❌ Declined ' + b.Ref, b.Name + ' · ' + b.Bike + (reason ? '\nReason: ' + clip_(reason, 300) : ''), []);
  if (b.Email) sendMail_(b.Email, 'About your booking request — ' + b.Ref,
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>Sorry — we can\'t confirm <b>' + esc_(b.Bike) + '</b> for ' + fmt_(b.Pickup) + ' to ' + fmt_(b.Return) + '.' +
    (reason ? ' ' + esc_(clip_(reason, 300)) : '') + '</p>' +
    '<p>Other bikes may be free on your dates — see our <a href="' + siteUrl_() + '/fleet.html">fleet</a> or message us and we\'ll help you choose.</p>' + footer_());
  return 'Declined.' + (b.Email ? ' The customer was emailed.' : ' No customer email — please tell them on Messenger.');
}

/** Called from the owner's Mark paid page. Makes and sends the invoice. */
function markPaid(ref, sig, type, amount, via) {
  if (!verify_('paid', ref, sig)) throw new Error('Link not valid');
  const b = findBooking_(ref);
  if (!b || ['APPROVED', 'EXPIRED', 'PAID-RESERVATION'].indexOf(b.Status) < 0) throw new Error('This booking can no longer be marked paid.');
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
  update_(b, { 'Status': status, 'Paid type': type, 'Paid amount': prevPaid + amt + fee, 'Paid via': via, 'Paid at': new Date(),
    'Invoice no': b['Invoice no'] ? b['Invoice no'] + ', ' + invNo : invNo, 'Invoice PDF': file.getUrl() });

  const full = Number(b['Full total']) || 0;
  const balance = type === 'RESERVATION' && full ? Math.max(0, full - amt) : 0;
  if (b.Email) sendMail_(b.Email, 'Payment received — ' + b.Ref + ' (' + invNo + ')',
    '<p>Hi ' + esc_(first_(b.Name)) + ',</p><p>We received your payment of <b>' + peso_(amt + fee) + '</b> via ' + via +
    '. Your slot for <b>' + esc_(b.Bike) + '</b> (' + fmt_(b.Pickup) + ' to ' + fmt_(b.Return) + ') is locked in. Your invoice is attached.</p>' +
    (balance ? '<p>Balance due at pick-up: <b>' + peso_(balance) + '</b>.</p>' : '') +
    '<p><b>Please prepare:</b> 2 valid IDs (one must be your driver\'s license) and 1 recent proof of billing. ' +
    'Foreign riders: passport + driver\'s license or IDP + hotel/Airbnb booking. Bring the originals at pick-up. ' +
    'The refundable security deposit is paid at pick-up.</p>' +
    '<p>Need to reschedule? One free reschedule, subject to availability, within 7 days of your original date.</p>' + footer_(),
    [pdf]);
  alert_('💰 Paid ' + b.Ref + ' — ' + invNo, b.Name + ' · ' + b.Bike + '\n' + peso_(amt + fee) + ' via ' + via + ' (' + type.toLowerCase() + ')' +
    (balance ? '\nBalance at pick-up: ' + peso_(balance) : '') + '\nPick-up: ' + fmt_(b.Pickup), [['📄 Invoice PDF', file.getUrl()]]);
  return 'Marked ' + status + '. Invoice ' + invNo + (b.Email ? ' emailed to the customer.' : ' saved (no customer email — send it on Messenger).') +
    '<br><br><a href="' + file.getUrl() + '" target="_blank">Open invoice PDF</a>';
}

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
}

/* ======================================================================
 * Availability for the website (no customer details)
 * ==================================================================== */
function availability_() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const items = bookings_().filter(r => isBlocking_(r) && r.Return instanceof Date && r.Return >= today).map(r => ({
    bike: String(r.BikeId || r.Bike || ''),
    from: r.Pickup instanceof Date ? r.Pickup.toISOString() : '',
    to: r.Return.toISOString(),
    status: r.Status === 'MAINTENANCE' ? 'maintenance' : (r.Status === 'APPROVED' ? 'hold' : 'booked')
  }));
  return { ok: true, updated: new Date().toISOString(), items: items };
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
  const lines = [{ img: bikeImg, item: label + b.Bike, sub: fmt_(b.Pickup) + ' – ' + fmt_(b.Return) + ' · Ref ' + b.Ref, unit: 'days', qty: days, cost: amt / days, total: amt }];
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
    return o;
  }).filter(o => o.Ref || o.Bike || o.BikeId);
}
function findBooking_(ref) { return bookings_().filter(r => String(r.Ref) === String(ref))[0] || null; }
function update_(b, values) {
  const sh = sheet_();
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  Object.keys(values).forEach(k => { const c = head.indexOf(k); if (c >= 0) sh.getRange(b._row, c + 1).setValue(values[k]); b[k] = values[k]; });
}

function isBlocking_(r) { return CFG.BLOCKING.indexOf(r.Status) >= 0; }
function sameBike_(r, id, name) {
  const a = String(r.BikeId || '').toLowerCase(), n = String(r.Bike || '').toLowerCase();
  id = String(id || '').toLowerCase(); name = String(name || '').toLowerCase();
  return (id && a && a === id) || (name && n && (n === name || n.indexOf(name) === 0 || name.indexOf(n) === 0));
}
function overlaps_(aStart, aEnd, bStart, bEnd) {
  if (!(aStart instanceof Date) || !(aEnd instanceof Date)) return false;
  return aStart < bEnd && bStart < aEnd;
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
function payLink_(b, res, full) {
  const q = ['ref=' + encodeURIComponent(b.Ref), 'bike=' + encodeURIComponent(b.Bike || ''), 'days=' + encodeURIComponent(b.Days || ''), 'res=' + res];
  if (full) q.push('full=' + full);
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
function actionUrl_(action, ref) { return ScriptApp.getService().getUrl() + '?a=' + action + '&ref=' + encodeURIComponent(ref) + '&s=' + sign_(action, ref); }

function folder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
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
  const opt = { to: to, subject: subject, htmlBody: '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222">' + html + '</div>', name: CFG.BUSINESS.name, replyTo: CFG.BUSINESS.email };
  if (attachments) opt.attachments = attachments;
  MailApp.sendEmail(opt);
}
function button_(label, url, bg) {
  return '<p style="margin:14px 0"><a href="' + url + '" style="background:' + (bg || '#1fd9ff') + ';color:#0c0c0e;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">' + label + '</a></p>';
}
function footer_() {
  const B = CFG.BUSINESS;
  return '<p style="color:#777;font-size:13px;margin-top:24px">— ' + B.name + ' · ' + B.address + '<br>Call/Text ' + B.phone + ' · <a href="' + B.messenger + '">Messenger</a> · <a href="' + siteUrl_() + '">' + siteUrl_().replace(/^https?:\/\//, '') + '</a></p>';
}
function notifyOwnerNew_(r) {
  const rows = [['Ref', r.Ref], ['Customer', r.Name], ['Contact', r.Contact], ['Email', r.Email || '—'], ['Bike', r.Bike || '—'],
    ['Pick-up', fmt_(r.Pickup)], ['Return', fmt_(r.Return)], ['Days', r.Days], ['Destination', r.Destination], ['Delivery', r.Delivery],
    ['Address', r.Address], ['Helmets', r.Helmets], ['Notes', r.Notes]];
  sendMail_(CFG.OWNER_EMAIL, '🏍️ New booking ' + r.Ref + ' — ' + (r.Bike || 'bike') + ', ' + Utilities.formatDate(r.Pickup, CFG.TZ, 'MMM d'),
    '<table cellpadding="6" style="border-collapse:collapse">' + rows.map(x => '<tr><td style="color:#777">' + x[0] + '</td><td><b>' + esc_(x[1]) + '</b></td></tr>').join('') + '</table>' +
    '<p>The bike was free on these dates when the request came in.</p>' +
    button_('✅ Approve', actionUrl_('approve', r.Ref)) + button_('❌ Decline', actionUrl_('decline', r.Ref), '#ff9a85'));
  alert_('🏍️ NEW BOOKING ' + r.Ref + ' — ' + r.Name,
    rows.filter(x => x[1] !== '' && x[1] != null).map(x => x[0] + ': ' + x[1]).join('\n'),
    [['✅ Approve', actionUrl_('approve', r.Ref)], ['❌ Decline', actionUrl_('decline', r.Ref)]], false, true);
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
      UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage',
        { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
    } catch (e) { console.error(e); }
  }
  const key = props.getProperty('SEMAPHORE_API_KEY'), to = props.getProperty('SMS_TO');
  if (sms && key && to) {
    try {
      UrlFetchApp.fetch('https://api.semaphore.co/api/v4/messages',
        { method: 'post', payload: { apikey: key, number: to, message: title }, muteHttpExceptions: true });
    } catch (e) { console.error(e); }
  }
}

function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }
function page_(title, body) {
  const html = '<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc_(title) + '</title><style>' +
    'body{font-family:Arial,sans-serif;background:#0c0c0e;color:#f2f3f5;margin:0;padding:20px;font-size:16px}main{max-width:560px;margin:0 auto}' +
    'h1{font-size:24px;color:#1fd9ff}.t{width:100%;border-collapse:collapse;margin:12px 0 18px}.t th{text-align:left;color:#a6a9b4;font-weight:normal;padding:6px 8px 6px 0;width:34%;vertical-align:top}.t td{padding:6px 0}' +
    'label{display:block;margin:14px 0 4px;color:#a6a9b4}input,select{display:block;width:100%;box-sizing:border-box;font-size:16px;padding:12px;margin-top:6px;border-radius:8px;border:1px solid #2c2e38;background:#1c1d24;color:#fff}' +
    'button{margin-top:20px;width:100%;padding:16px;font-size:17px;font-weight:bold;border:0;border-radius:10px;background:#1fd9ff;color:#0c0c0e;cursor:pointer}button.no{background:#ff9a85}' +
    '.hint{color:#a6a9b4;font-size:14px;margin:4px 0}#out{margin-top:20px;padding:14px;border-radius:10px;background:#15161b;display:none}a{color:#1fd9ff;word-break:break-all}</style></head>' +
    '<body><main><h1>' + esc_(title) + '</h1>' + body + '<div id="out"></div></main><script>' +
    'function val(id){var e=document.getElementById(id);return e?e.value:""}' +
    'function go(call){var b=document.querySelector("button");if(b){b.disabled=true;b.textContent="Working…"}var o=document.getElementById("out");' +
    'call(google.script.run.withSuccessHandler(function(m){o.style.display="block";o.innerHTML=m;if(b)b.style.display="none"}).withFailureHandler(function(e){o.style.display="block";o.textContent="Error: "+e.message;if(b){b.disabled=false;b.textContent="Try again"}}))}' +
    '</script></body></html>';
  return HtmlService.createHtmlOutput(html).setTitle(title).addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

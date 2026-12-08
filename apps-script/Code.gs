/**
 * Genius Mind HQ – Trial Class booking backend (Google Apps Script web app).
 *
 * Bound to its OWN Google Sheet (not shared with Puchong Jaya).
 * Customer data lives only in that Sheet. PINs live only in Script Properties:
 *   STAFF_PIN – teachers: open dates, bookings, attendance, settings
 *   VIEW_PIN  – optional read-only calendar password
 * Set them in Apps Script: Project Settings > Script Properties. Never in the pages.
 *
 * First time: run setup() once from the editor, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone).
 */

var TZ = 'Asia/Kuala_Lumpur';
var TZ_MS = 8 * 3600000;          // Malaysia is UTC+8 all year
var CLASS_MIN = 90;               // Trial Class = 1.5 hours
var MAX_CAP = 5;                  // max parents per time slot
var MAX_KIDS = 3;

var TABS = {
  Bookings: ['Timestamp', 'Ref', 'Status', 'Parent', 'Phone', 'Email', 'No. of children', 'Children', 'Date', 'Time', 'Booked by', 'Date changes', 'Attendance', 'Notes', 'Last updated'],
  Parents: ['Phone', 'Parent', 'Email', 'Created', 'Last updated', 'Consultant'],
  Kids: ['Phone', 'Parent', 'Child', 'Gender', 'Age', 'Last updated'],
  Availability: ['Date', 'Time', 'Parents per slot', 'Last updated'],
  Spins: ['Timestamp', 'Ref', 'Phone', 'Parent', 'Children', 'Prize', 'Status', 'Expires', 'Used at', 'Code', 'Consultant'],
  Prizes: ['Prize (EN)', 'Prize (中文)', 'Weight', 'Valid days', 'Active', 'Worth'],
  Settings: ['Key', 'Value', 'Notes'],
  Log: ['Timestamp', 'Who', 'Action', 'Ref', 'Details'],
  Registrations: ['Timestamp', 'Ref', 'Payment', 'Status', 'Parent', 'Phone', 'Email', 'Class type', 'Branch', 'Language', 'Package',
    'No. of children', 'Children', 'Amount (RM)', 'Bank slip', 'Class date (staff)', 'Notes', 'Last updated']
};

var DEFAULT_SETTINGS = [
  ['MAX_CHANGES', 2, 'How many times a parent may change the date of one booking'],
  ['LOCK_HOURS', 24, 'Parents cannot change the date within this many hours of the class'],
  ['CUTOFF_HOURS', 12, 'Booking closes this many hours before the class starts'],
  ['NOTIFY_EMAIL', '', 'Email(s) for new booking / change notices, comma separated'],
  ['SPIN_ENABLED', 'yes', 'yes / no'],
  ['AVAIL_SAVED', '', 'Filled automatically when teachers first save open dates'],
  ['PRIZE_TRIAL_FROM', '2026-12-08', 'First date parents can book (Trial Class and Brain Test), yyyy-mm-dd'],
  ['PRIZE_TRIAL_TO', '2027-01-31', 'Last date parents can book (Trial Class and Brain Test), yyyy-mm-dd'],
  ['PRIZE_TRIAL_HOLIDAYS', '2026-12-11,2026-12-25,2027-01-01,2027-01-22', 'Closed days, yyyy-mm-dd, comma separated'],
  ['PRIZE_TRIAL_MAX_KIDS', 10, 'Trial Class: most children per class (free prize + paid together)'],
  ['BRAIN_PER_SLOT', 1, 'Brain Test: children per 30-minute slot (free prize + paid together)'],
  ['PAID_TRIAL_PRICE', 39, 'Paid Trial Class price per child (RM)'],
  ['PAID_BRAIN_PRICE', 388, 'Paid Brain Test Analysis price per child (RM)']
];
function ensureSettings_() {   // add any new setting rows (with defaults) so teachers can see and change them
  var have = {}; rows_('Settings').forEach(function (r) { have[r.Key] = 1; });
  DEFAULT_SETTINGS.forEach(function (r) { if (!have[r[0]]) append_('Settings', { Key: r[0], Value: String(r[1]), Notes: r[2] }); });
}

// Demo prizes only – HQ must confirm the real list and weights (weight = relative chance).
var DEMO_PRIZES = [
  ['Free Gift', '精美礼物', 30, 30, 'yes'],
  ['RM50 Voucher', 'RM50 现金券', 10, 30, 'yes'],
  ['Stationery Set', '文具套装', 25, 30, 'yes'],
  ['Thank You', '谢谢参与', 35, 0, 'yes']
];

/* ------------------------------------------------------------------ setup */

function setup() {
  var ss = SpreadsheetApp.getActive();
  Object.keys(TABS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    sh.getRange('A:Z').setNumberFormat('@');   // keep phones (60…) and dates as text
  });
  var st = ss.getSheetByName('Settings');
  var have = {}; st.getDataRange().getValues().slice(1).forEach(function (r) { have[r[0]] = 1; });
  DEFAULT_SETTINGS.forEach(function (r) { if (!have[r[0]]) st.appendRow([r[0], String(r[1]), r[2]]); });
  var pz = ss.getSheetByName('Prizes');
  if (pz.getLastRow() < 2) DEMO_PRIZES.forEach(function (r) { pz.appendRow(r.map(String)); });
  var s1 = ss.getSheetByName('Sheet1'); if (s1 && ss.getSheets().length > 1 && s1.getLastRow() === 0) ss.deleteSheet(s1);
}

/* ---------------------------------------------------------------- routing */

function doGet(e) {
  var a = (e && e.parameter && e.parameter.action) || '';
  if (a === 'booked') return out_(openSlots_());
  if (a === 'prizes') return out_(publicPrizes_());
  if (a === 'prize_slots') return out_(e.parameter.kind === 'brain' ? brainSlots_() : prizeSlots_());
  return out_({ ok: true, app: 'gma-hq' });
}

function doPost(e) {
  var b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out_({ ok: false, error: 'bad_json' }); }
  try { return out_(route_(b)); }
  catch (err) { log_('system', 'error', b.ref || '', String(err && err.stack || err)); return out_({ ok: false, error: 'server' }); }
}

function route_(b) {
  var a = b.action || 'book';
  var parent = { book: book_, lookup: lookup_, reschedule: reschedule_, spin: spin_, apply: mspApply_, msp_apply: mspApply_, msp_lookup: mspLookup_, paid_book: paidBook_, event_register: eventRegister_, event_spin: eventSpin_, prize_book: prizeBook_ };
  if (parent[a]) return withLock_(function () { return parent[a](b); });
  var staff = {
    staff_check: function () { return { ok: true }; },
    staff_avail: staffAvail_, staff_avail_save: staffAvailSave_,
    cal_bookings: calBookings_, cal_mark: calMark_,
    staff_book: staffBook_, staff_reschedule: staffReschedule_, staff_cancel: staffCancel_,
    staff_spins: staffSpins_, staff_set_prize: staffSetPrize_, staff_redeem: staffRedeem_, staff_settings: staffSettings_, staff_settings_save: staffSettingsSave_
  };
  if (!staff[a]) return { ok: false, error: 'unknown' };
  var who = auth_(b.pin);
  if (!who.ok) return who;
  var viewOk = { staff_check: 1, cal_bookings: 1, staff_spins: 1 };
  if (who.role !== 'staff' && !viewOk[a]) return { ok: false, error: 'auth' };
  b._role = who.role;
  return withLock_(function () { return staff[a](b); });
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'busy' };
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ------------------------------------------------------------------- auth */

function auth_(pin) {
  var props = PropertiesService.getScriptProperties();
  var staffPin = props.getProperty('STAFF_PIN') || '', viewPin = props.getProperty('VIEW_PIN') || '';
  if (!staffPin) return { ok: false, error: 'disabled' };
  var cache = CacheService.getScriptCache(), fails = +(cache.get('pinfail') || 0);
  if (fails >= 10) return { ok: false, error: 'locked' };
  pin = String(pin || '');
  if (pin && pin === staffPin) return { ok: true, role: 'staff' };
  if (pin && viewPin && pin === viewPin) return { ok: true, role: 'view' };
  cache.put('pinfail', String(fails + 1), 600);
  return { ok: false, error: 'auth' };
}

/* ---------------------------------------------------------------- helpers */

function sh_(n) { return SpreadsheetApp.getActive().getSheetByName(n); }
function rows_(n) {
  var s = sh_(n), v = s.getDataRange().getValues(), h = v[0], out = [];
  for (var i = 1; i < v.length; i++) { var o = { _row: i + 1 }; for (var j = 0; j < h.length; j++) o[h[j]] = v[i][j]; out.push(o); }
  return out;
}
function setCells_(n, row, obj) {
  ensureHeaders_(n);
  var s = sh_(n), h = TABS[n];
  Object.keys(obj).forEach(function (k) { var c = h.indexOf(k); if (c >= 0) s.getRange(row, c + 1).setValue(obj[k] == null ? '' : String(obj[k])); });
}
var headersChecked_ = {};
function ensureHeaders_(n) {   // add header cells for new columns (e.g. Consultant) to tabs made before they existed
  if (headersChecked_[n]) return; headersChecked_[n] = true;
  try {
    var s = sh_(n); if (!s || !TABS[n] || !s.getLastRow()) return;
    var have = s.getRange(1, 1, 1, Math.max(1, s.getLastColumn())).getValues()[0].map(String);
    TABS[n].forEach(function (h, i) {
      if (!have[i]) { if (s.getMaxColumns() < i + 1) s.insertColumnsAfter(s.getMaxColumns(), i + 1 - s.getMaxColumns()); s.getRange(1, i + 1).setValue(h).setFontWeight('bold'); }
    });
  } catch (x) {}   // never block saving a row
}
function append_(n, obj) {
  ensureHeaders_(n);
  sh_(n).appendRow(TABS[n].map(function (k) { return obj[k] == null ? '' : String(obj[k]); }));
}
function now_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function dstr_(v) {   // cell → 'yyyy-MM-dd'
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var s = String(v || '').trim(), m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return m ? m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2) : s;
}
function tstr_(v) {   // cell → 'HH:mm'
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'HH:mm');
  var m = String(v || '').trim().match(/^(\d{1,2}):(\d{2})/);
  return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function validDate_(d) { return /^\d{4}-\d{2}-\d{2}$/.test(d); }
function validTime_(t) { var m = /^(\d{2}):(\d{2})$/.exec(t); return !!m && +m[1] < 24 && +m[2] < 60; }
function startMs_(d, t) {   // Malaysia wall time → epoch ms
  var p = d.split('-'), q = t.split(':');
  return Date.UTC(+p[0], +p[1] - 1, +p[2], +q[0], +q[1]) - TZ_MS;
}
function hoursUntil_(d, t) { return (startMs_(d, t) - Date.now()) / 3600000; }
function label_(t) {
  function f(m) { var h = Math.floor(m / 60) % 24, mm = m % 60, ap = h < 12 ? 'am' : 'pm'; return (h % 12 || 12) + ':' + ('0' + mm).slice(-2) + ap; }
  var q = t.split(':'), s = +q[0] * 60 + +q[1];
  return f(s) + '–' + f(s + CLASS_MIN);
}
function normPhone_(p) {
  var d = String(p || '').replace(/\D/g, '');
  if (d.indexOf('0') === 0) d = '6' + d;
  else if (d.indexOf('1') === 0) d = '60' + d;
  return /^601\d{8,9}$/.test(d) ? d : '';
}
function clean_(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n || 100); }
function setting_(k, def) {
  var r = rows_('Settings').filter(function (x) { return x.Key === k; })[0];
  var v = r ? r.Value : '';
  if (v instanceof Date) v = Utilities.formatDate(v, TZ, 'yyyy-MM-dd');   // Sheets turns typed dates into Date cells
  return String(v) !== '' ? String(v) : def;
}
function num_(k, def) { var v = parseFloat(setting_(k, '')); return isNaN(v) ? def : v; }
function log_(who, action, ref, details) { try { append_('Log', { Timestamp: now_(), Who: who, Action: action, Ref: ref, Details: details }); } catch (x) {} }
function active_(b) { return b.Status !== 'Cancelled'; }
function isBrain_(b) { return String(b.Notes || '').indexOf('Brain ') === 0; }

/* ------------------------------------------------------------ availability */

function capMap_() {   // 'date|time' → parents per slot
  var m = {};
  rows_('Availability').forEach(function (r) {
    var d = dstr_(r.Date), t = tstr_(r.Time), c = +r['Parents per slot'] || 0;
    if (validDate_(d) && validTime_(t)) m[d + '|' + t] = c;
  });
  return m;
}
function countMap_(exceptRef) {
  var m = {};
  rows_('Bookings').forEach(function (b) {
    if (!active_(b) || isBrain_(b) || (exceptRef && b.Ref === exceptRef)) return;
    var k = dstr_(b.Date) + '|' + tstr_(b.Time); m[k] = (m[k] || 0) + 1;
  });
  return m;
}
function openSlots_() {
  if (!setting_('AVAIL_SAVED', '')) return { ok: true, ready: false, slots: [] };
  var cap = capMap_(), cnt = countMap_(), cut = num_('CUTOFF_HOURS', 12), out = [];
  Object.keys(cap).forEach(function (k) {
    var p = k.split('|');
    if (cap[k] <= 0 || hoursUntil_(p[0], p[1]) < cut) return;
    out.push({ d: p[0], t: p[1], label: label_(p[1]), left: Math.max(0, cap[k] - (cnt[k] || 0)) });
  });
  out.sort(function (a, b) { return (a.d + a.t) < (b.d + b.t) ? -1 : 1; });
  return { ok: true, ready: true, cutoffHours: cut, slots: out };
}
function slotCheck_(d, t, exceptRef, staff) {
  if (!validDate_(d) || !validTime_(t)) return 'bad_slot';
  var cap = capMap_()[d + '|' + t] || 0;
  if (!staff) {
    if (!setting_('AVAIL_SAVED', '') || cap <= 0) return 'closed';
    if (hoursUntil_(d, t) < num_('CUTOFF_HOURS', 12)) return 'toolate';
  }
  if (cap > 0 && (countMap_(exceptRef)[d + '|' + t] || 0) >= cap) return 'full';
  return '';
}

/* ---------------------------------------------------------------- parents */

function parentInfo_(phone) {
  var p = rows_('Parents').filter(function (r) { return String(r.Phone) === phone; })[0];
  var kids = rows_('Kids').filter(function (r) { return String(r.Phone) === phone; })
    .map(function (r) { return { name: String(r.Child), gender: String(r.Gender), age: +r.Age || '' }; });
  return { parent: p ? String(p.Parent) : '', email: p ? String(p.Email) : '', kids: kids };
}
function bookingsOf_(phone) {
  var lim = num_('MAX_CHANGES', 2), lock = num_('LOCK_HOURS', 24);
  var spins = rows_('Spins');
  return rows_('Bookings').filter(function (b) { return String(b.Phone) === phone && active_(b); }).map(function (b) {
    var d = dstr_(b.Date), t = tstr_(b.Time), used = +b['Date changes'] || 0, sp = spins.filter(function (s) { return s.Ref === b.Ref; })[0];
    return {
      ref: b.Ref, status: b.Status, date: d, time: t, label: isBrain_(b) ? labelM_(t, (+b['No. of children'] || 1) * brainCfg_().mins) : label_(t), kids: +b['No. of children'] || 0,
      changes: used, maxChanges: lim, lockHours: lock,
      canChange: used < lim && hoursUntil_(d, t) >= lock, past: hoursUntil_(d, t) < 0,
      spin: sp ? spinOut_(sp) : null
    };
  });
}
function lookup_(b) {
  var phone = normPhone_(b.phone);
  if (!phone) return { ok: false, error: 'phone' };
  var info = parentInfo_(phone);
  // Anyone can type a phone number, so only a masked name is returned (PDPA) – no children's details.
  return { ok: true, found: !!info.parent, parent: mask_(info.parent), kidsComplete: !!cleanKids_(info.kids), bookings: bookingsOf_(phone), regs: regsOf_(phone), spinEnabled: setting_('SPIN_ENABLED', 'yes') === 'yes' };
}
function mask_(name) {
  return String(name || '').split(/\s+/).filter(String).map(function (w) { return w.charAt(0) + (w.length > 1 ? '***' : ''); }).join(' ');
}
function cleanKids_(list) {
  var kids = (list || []).slice(0, MAX_KIDS).map(function (c) {
    return { name: clean_(c.name, 60), gender: c.gender === 'M' || c.gender === 'F' ? c.gender : '', age: Math.round(+c.age) || 0 };
  });
  if (!kids.length || kids.some(function (c) { return !c.name || !c.gender || c.age < 3 || c.age > 15; })) return null;
  return kids;
}
function saveParent_(phone, parent, email, kids, consultant) {
  var p = rows_('Parents').filter(function (r) { return String(r.Phone) === phone; })[0];
  var upd = { Parent: parent, Email: email, 'Last updated': now_() };
  if (consultant) upd.Consultant = consultant;
  if (p) setCells_('Parents', p._row, upd);
  else append_('Parents', { Phone: phone, Parent: parent, Email: email, Created: now_(), 'Last updated': now_(), Consultant: consultant || '' });
  var s = sh_('Kids'), old = rows_('Kids').filter(function (r) { return String(r.Phone) === phone; });
  for (var i = old.length - 1; i >= 0; i--) s.deleteRow(old[i]._row);   // replace this parent's kids list (data stays in the new rows)
  kids.forEach(function (c) { append_('Kids', { Phone: phone, Parent: parent, Child: c.name, Gender: c.gender, Age: c.age, 'Last updated': now_() }); });
}
function kidsText_(kids) { return kids.map(function (c) { return c.name + ' (' + c.gender + ', ' + c.age + ')'; }).join('; '); }
function newRef_(d) {
  var pre = 'HQ' + d.replace(/-/g, '').slice(2) + '-', n = 0;
  rows_('Bookings').forEach(function (b) { var r = String(b.Ref); if (r.indexOf(pre) === 0) n = Math.max(n, +r.slice(pre.length) || 0); });
  return pre + ('00' + (n + 1)).slice(-3);
}
function createBooking_(b, by, staff) {
  var phone = normPhone_(b.phone), parent = clean_(b.parent, 80), email = clean_(b.email, 100), kids = cleanKids_(b.kids);
  var d = dstr_(b.date), t = tstr_(b.time);
  if (!phone) return { ok: false, error: 'phone' };
  if (!parent) return { ok: false, error: 'parent' };
  if (!kids) return { ok: false, error: 'kids' };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'email' };
  if (!staff && bookingsOf_(phone).some(function (x) { return !x.past; })) return { ok: false, error: 'exists', bookings: bookingsOf_(phone) };
  var err = slotCheck_(d, t, '', staff);
  if (err && !(staff && err === 'full' && b.force)) return { ok: false, error: err };
  saveParent_(phone, parent, email, kids);
  var ref = newRef_(d);
  append_('Bookings', {
    Timestamp: now_(), Ref: ref, Status: 'Booked', Parent: parent, Phone: phone, Email: email,
    'No. of children': kids.length, Children: kidsText_(kids), Date: d, Time: t, 'Booked by': by,
    'Date changes': 0, Notes: clean_(b.notes, 300), 'Last updated': now_()
  });
  log_(by, 'book', ref, d + ' ' + t);
  notify_('New Trial Class booking ' + ref, [
    'Ref: ' + ref, 'Date: ' + d + ' ' + label_(t), 'Parent: ' + parent, 'Phone: +' + phone,
    'Children: ' + kidsText_(kids), 'Booked by: ' + by
  ]);
  return { ok: true, ref: ref, date: d, time: t, label: label_(t), bookings: bookingsOf_(phone) };
}
function book_(b) { return createBooking_(b, 'parent', false); }

function findBooking_(ref) { return rows_('Bookings').filter(function (r) { return r.Ref === String(ref || ''); })[0]; }
function moveBooking_(bk, d, t, by, count) {
  var old = dstr_(bk.Date) + ' ' + tstr_(bk.Time);
  var upd = { Date: d, Time: t, 'Last updated': now_() };
  if (count) upd['Date changes'] = (+bk['Date changes'] || 0) + 1;
  setCells_('Bookings', bk._row, upd);
  log_(by, 'reschedule', bk.Ref, old + ' → ' + d + ' ' + t);
  notify_('Trial Class date changed ' + bk.Ref, [
    'Ref: ' + bk.Ref, 'From: ' + old, 'To: ' + d + ' ' + label_(t), 'Parent: ' + bk.Parent, 'Phone: +' + bk.Phone, 'Changed by: ' + by
  ]);
}
function reschedule_(b) {
  var phone = normPhone_(b.phone), bk = findBooking_(b.ref);
  if (!bk || String(bk.Phone) !== phone || !active_(bk)) return { ok: false, error: 'notfound' };
  var lim = num_('MAX_CHANGES', 2), used = +bk['Date changes'] || 0;
  if (used >= lim) return { ok: false, error: 'limit' };
  if (hoursUntil_(dstr_(bk.Date), tstr_(bk.Time)) < num_('LOCK_HOURS', 24)) return { ok: false, error: 'locked_change' };
  var d = dstr_(b.date), t = tstr_(b.time), err = slotCheck_(d, t, bk.Ref, false);
  if (err) return { ok: false, error: err };
  moveBooking_(bk, d, t, 'parent', true);
  return { ok: true, ref: bk.Ref, date: d, time: t, label: label_(t), bookings: bookingsOf_(phone) };
}


/* -------------------------------------------- trial class registration + bank slip */
// No date picking: parent fills details, pays by bank transfer, uploads the slip.
// Staff check the slip in the Registrations tab, set Payment to Verified, then arrange the class date.

var PACKAGES = {
  brain90: { en: '90 min Brain Activation', price: 39 },
  speedhack: { en: 'speedHACK Trial Class', price: 39 },
  hellohack: { en: 'helloHack Trial Class', price: 100 },
  memokid: { en: 'memoKID Trial Class', price: 39 }
};
var REG_MAX_KIDS = 5;
var SLIP_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'application/pdf': 'pdf' };
var SLIP_MAX_BYTES = 8 * 1024 * 1024;

function ensureTab_(n) {
  var ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(n);
  if (!sh) {
    sh = ss.insertSheet(n);
    sh.getRange(1, 1, 1, TABS[n].length).setValues([TABS[n]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:Z').setNumberFormat('@');
  }
  return sh;
}
function slipFolder_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('SLIP_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (x) {} }
  var f = DriveApp.createFolder('GMA HQ Trial Class – Bank Slips');
  props.setProperty('SLIP_FOLDER_ID', f.getId());
  return f;
}
function regRef_() {
  var pre = 'TC' + today_().replace(/-/g, '').slice(2) + '-', n = 0;
  rows_('Registrations').forEach(function (r) { var x = String(r.Ref); if (x.indexOf(pre) === 0) n = Math.max(n, +x.slice(pre.length) || 0); });
  return pre + ('00' + (n + 1)).slice(-3);
}
function regKids_(list) {
  var kids = (list || []).slice(0, REG_MAX_KIDS).map(function (c) { return { name: clean_(c.name, 60), age: Math.round(+c.age) || 0 }; });
  if (!kids.length || kids.some(function (c) { return !c.name || c.age < 2 || c.age > 17; })) return null;
  return kids;
}
function regsOf_(phone) {
  ensureTab_('Registrations');
  return rows_('Registrations').filter(function (r) { return String(r.Phone) === phone && r.Status !== 'Cancelled'; }).map(function (r) {
    return { ref: String(r.Ref), at: r.Timestamp instanceof Date ? Utilities.formatDate(r.Timestamp, TZ, 'yyyy-MM-dd') : String(r.Timestamp).slice(0, 10), payment: String(r.Payment), status: String(r.Status),
      mode: String(r['Class type']), branch: String(r.Branch), pkg: String(r.Package), n: +r['No. of children'] || 0,
      amount: String(r['Amount (RM)']), classDate: String(r['Class date (staff)']) };
  });
}
function apply_(b) {
  var phone = normPhone_(b.phone), parent = clean_(b.parent, 80), email = clean_(b.email, 100), kids = regKids_(b.kids);
  var mode = b.mode === 'online' ? 'Online (Master Zoom)' : b.mode === 'physical' ? 'Physical (Memoschool)' : '';
  var branch = b.mode === 'physical' ? clean_(b.branch, 80) : 'Online – HQ';
  var lang = b.lang === 'English' || b.lang === 'Chinese' ? b.lang : '';
  var pkg = PACKAGES[b.pkg];
  if (!phone) return { ok: false, error: 'phone' };
  if (!parent) return { ok: false, error: 'parent' };
  if (!kids) return { ok: false, error: 'kids' };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'email' };
  if (!mode || !branch || !lang || !pkg) return { ok: false, error: 'fields' };
  var slip = b.slip || {}, ext = SLIP_TYPES[String(slip.type || '').toLowerCase()];
  if (!ext || !slip.data) return { ok: false, error: 'slip' };
  var bytes;
  try { bytes = Utilities.base64Decode(String(slip.data)); } catch (x) { return { ok: false, error: 'slip' }; }
  if (!bytes.length || bytes.length > SLIP_MAX_BYTES) return { ok: false, error: 'slip_size' };
  ensureTab_('Registrations');
  var ref = regRef_(), amount = pkg.price * kids.length;
  var file = slipFolder_().createFile(Utilities.newBlob(bytes, slip.type, ref + ' ' + parent.replace(/[\\/:*?"<>|]/g, '') + ' slip.' + ext));
  var kidsTxt = kids.map(function (c) { return c.name + ' (' + c.age + ')'; }).join('; ');
  append_('Registrations', {
    Timestamp: now_(), Ref: ref, Payment: 'Pending check', Status: 'New', Parent: parent, Phone: phone, Email: email,
    'Class type': mode, Branch: branch, Language: lang, Package: pkg.en, 'No. of children': kids.length, Children: kidsTxt,
    'Amount (RM)': amount, 'Bank slip': file.getUrl(), Notes: clean_(b.notes, 300), 'Last updated': now_()
  });
  var p = rows_('Parents').filter(function (r) { return String(r.Phone) === phone; })[0];
  if (p) setCells_('Parents', p._row, { Parent: parent, Email: email, 'Last updated': now_() });
  else append_('Parents', { Phone: phone, Parent: parent, Email: email, Created: now_(), 'Last updated': now_() });
  log_('parent', 'apply', ref, pkg.en + ' x' + kids.length + ' / ' + branch);
  notify_('New Trial Class registration ' + ref + ' (RM' + amount + ')', [
    'Ref: ' + ref, 'Parent: ' + parent, 'Phone: +' + phone, email ? 'Email: ' + email : '',
    'Class type: ' + mode, 'Branch: ' + branch, 'Language: ' + lang, 'Package: ' + pkg.en,
    'Children (' + kids.length + '): ' + kidsTxt, 'Amount: RM' + amount, 'Bank slip: ' + file.getUrl(),
    '', 'Please check the slip, set Payment to "Verified" in the Registrations tab and contact the parent to arrange the class date.'
  ].filter(function (x) { return x !== null; }));
  return { ok: true, ref: ref, amount: amount, regs: regsOf_(phone) };
}

/* Paid Trial Class at HQ (RM39, was RM100): same class slots as the Spin & Win prize, sharing the
   10-children limit; the parent uploads a bank slip and a teacher verifies it in Registrations. */
function paidBook_(b) {
  var phone = normPhone_(b.phone), parent = clean_(b.parent, 80), email = clean_(b.email, 100), kids = regKids_(b.kids);
  if (!phone) return { ok: false, error: 'phone' };
  if (!parent) return { ok: false, error: 'parent' };
  if (!kids) return { ok: false, error: 'kids' };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'email' };
  var brain = b.kind === 'brain', d = dstr_(b.date), t = tstr_(b.time), n = kids.length;
  var cls = brain ? (brainTimes_(d).indexOf(t) >= 0 ? 'Brain Test' : '') : prizeClass_(d, t);
  if (!cls) return { ok: false, error: 'closed' };
  if (hoursUntil_(d, t) < num_('CUTOFF_HOURS', 12)) return { ok: false, error: 'toolate' };
  if (brain) { var fit = brainFits_(d, t, n, ''); if (fit) return { ok: false, error: fit }; }
  else {
    var used = kidsAt_()[d + '|' + t] || 0, max = prizeCfg_().max;
    if (used + n > max) return { ok: false, error: 'full', left: Math.max(0, max - used) };
  }
  var slip = b.slip || {}, ext = SLIP_TYPES[String(slip.type || '').toLowerCase()];
  if (!ext || !slip.data) return { ok: false, error: 'slip' };
  var bytes;
  try { bytes = Utilities.base64Decode(String(slip.data)); } catch (x) { return { ok: false, error: 'slip' }; }
  if (!bytes.length || bytes.length > SLIP_MAX_BYTES) return { ok: false, error: 'slip_size' };
  ensureTab_('Registrations');
  var ref = regRef_(), price = brain ? num_('PAID_BRAIN_PRICE', 388) : num_('PAID_TRIAL_PRICE', 39), amount = price * n;
  var lbl = brain ? labelM_(t, n * brainCfg_().mins) : label_(t), when = d + ' ' + lbl, pkgName = brain ? 'Brain Test Analysis' : '90-Minute Trial Class';
  var file = slipFolder_().createFile(Utilities.newBlob(bytes, slip.type, ref + ' ' + parent.replace(/[\\/:*?"<>|]/g, '') + ' slip.' + ext));
  var kidsTxt = kids.map(function (c) { return c.name + ' (' + c.age + ')'; }).join('; ');
  append_('Registrations', {
    Timestamp: now_(), Ref: ref, Payment: 'Pending check', Status: 'New', Parent: parent, Phone: phone, Email: email,
    'Class type': 'Physical (HQ)', Branch: 'HQ Petaling Jaya', Language: brain ? '' : cls, Package: pkgName, 'No. of children': n, Children: kidsTxt,
    'Amount (RM)': amount, 'Bank slip': file.getUrl(), 'Class date (staff)': when + ' · ' + cls, Notes: clean_(b.notes, 300), 'Last updated': now_()
  });
  var bref = newRef_(d);
  append_('Bookings', {
    Timestamp: now_(), Ref: bref, Status: 'Booked', Parent: parent, Phone: phone, Email: email, 'No. of children': n, Children: kidsTxt,
    Date: d, Time: t, 'Booked by': 'paid RM' + amount, 'Date changes': 0, Notes: (brain ? 'Brain ' : 'Paid ') + ref + ' · ' + cls + ' · paid, payment pending check', 'Last updated': now_()
  });
  var p = rows_('Parents').filter(function (r) { return String(r.Phone) === phone; })[0];
  if (p) setCells_('Parents', p._row, { Parent: parent, Email: email, 'Last updated': now_() });
  else append_('Parents', { Phone: phone, Parent: parent, Email: email, Created: now_(), 'Last updated': now_() });
  log_('parent', 'paid_book', ref, bref + ' ' + when + ' ' + cls + ' x' + n);
  notify_('New paid ' + pkgName + ' ' + ref + ' (RM' + amount + ') ' + when, [
    'Ref: ' + ref + ' / booking ' + bref, 'Date: ' + when, 'Class: ' + cls, 'Parent: ' + parent, 'Phone: +' + phone, email ? 'Email: ' + email : '',
    'Children (' + n + '): ' + kidsTxt, 'Amount: RM' + amount, 'Bank slip: ' + file.getUrl(),
    '', 'Please check the slip and set Payment to "Verified" in the Registrations tab.'
  ]);
  return { ok: true, ref: ref, booking: bref, amount: amount, date: d, time: t, label: lbl, cls: cls, clsZh: brain ? '脑测分析' : PRIZE_ZH[cls] || cls, regs: regsOf_(phone) };
}

/* ------------------------------------------------------------ spin & win */

function prizeList_() {
  upgradePrizes_();
  return rows_('Prizes').filter(function (r) { return String(r.Active).toLowerCase() !== 'no' && String(r['Prize (EN)']); }).map(function (r) {
    return { en: String(r['Prize (EN)']), zh: String(r['Prize (中文)'] || r['Prize (EN)']), w: Math.max(0, +r.Weight || 0), days: +r['Valid days'] || 0, worth: String(r.Worth || '') };
  });
}
function publicPrizes_() {   // names only – weights stay on the server
  try { ensureSettings_(); } catch (x) {}
  var odds = wheelOdds_(), pct = {};
  odds.list.forEach(function (o) { pct[o.idx] = Math.round(o.w / odds.total * 1000) / 10; });
  return { ok: true, enabled: setting_('SPIN_ENABLED', 'yes') === 'yes', prizes: prizeList_().map(function (p, i) { return { en: p.en, zh: p.zh, worth: p.worth, pct: pct[i] }; }) };
}
function ts_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd HH:mm:ss') : String(v || ''); }
function spinOut_(s) {
  var st = String(s.Status), exp = dstr_(s.Expires);
  if (st === 'Won' && exp && exp < today_()) st = 'Expired';
  var zh = prizeList_().filter(function (p) { return p.en === String(s.Prize); })[0];
  return { prize: String(s.Prize), prizeZh: zh ? zh.zh : String(s.Prize), status: st, expires: exp, code: String(s.Code), at: ts_(s.Timestamp) };
}
function spin_(b) {
  if (setting_('SPIN_ENABLED', 'yes') !== 'yes') return { ok: false, error: 'spin_off' };
  var phone = normPhone_(b.phone), bk = findBooking_(b.ref);
  if (!bk || String(bk.Phone) !== phone || !active_(bk)) return { ok: false, error: 'notfound' };
  var kids = parentInfo_(phone).kids;
  if (!cleanKids_(kids)) return { ok: false, error: 'kids' };   // children's details must be complete first
  var done = rows_('Spins').filter(function (s) { return s.Ref === bk.Ref; })[0];
  if (done) return { ok: true, already: true, spin: spinOut_(done), index: indexOf_(String(done.Prize)) };
  var list = prizeList_(), total = list.reduce(function (a, p) { return a + p.w; }, 0);
  if (!list.length || total <= 0) return { ok: false, error: 'no_prizes' };
  var r = Math.random() * total, i = 0;
  for (; i < list.length - 1; i++) { r -= list[i].w; if (r < 0) break; }
  var p = list[i], exp = '';
  if (p.days > 0) exp = Utilities.formatDate(new Date(Date.now() + p.days * 86400000), TZ, 'yyyy-MM-dd');
  var code = p.days > 0 ? 'P' + Math.random().toString(36).slice(2, 8).toUpperCase() : '';
  var row = { Timestamp: now_(), Ref: bk.Ref, Phone: phone, Parent: bk.Parent, Children: bk.Children, Prize: p.en, Status: p.days > 0 ? 'Won' : 'No prize', Expires: exp, Code: code };
  append_('Spins', row);
  log_('parent', 'spin', bk.Ref, p.en);
  return { ok: true, index: i, spin: spinOut_(row) };
}

/* -------------------------------------------- event Spin & Win (QR at booking.geniusmind.com.my) */
// Physical wheel at the event. Parent registers (name, phone, children) → spins the real wheel →
// taps the prize it landed on (once). Teachers can correct it and mark it given. One row per phone in Spins (Ref SW…).

var EVENT_PRIZES = [   // Joseph's wheel (3 Brain Test, 3 Trial Class, 2 Mystery Gift slices); Weight = % chance
  ['Brain Test Analysis', '脑测分析', '45', '60', 'yes', 'RM388'],
  ['90-Minute Trial Class', '90 分钟试课', '45', '60', 'yes', 'RM150'],
  ['Mystery Gift', '神秘礼物', '10', '0', 'yes', '']
];
var upgradedPrizes_ = false;
function upgradePrizes_() {   // replaces only the original demo prizes; never touches prizes a teacher has edited
  if (upgradedPrizes_) return; upgradedPrizes_ = true;
  var sh = sh_('Prizes'); if (!sh) return;
  var v = sh.getDataRange().getValues(), head = v[0].map(String);
  if (head.indexOf('Worth') < 0) sh.getRange(1, head.length + 1).setValue('Worth');
  var names = v.slice(1).map(function (r) { return String(r[0]); }).join('|');
  if (names !== 'Free Gift|RM50 Voucher|Stationery Set|Thank You') return;
  if (v.length > 1) sh.getRange(2, 1, v.length - 1, Math.max(head.length, 6)).clearContent();
  sh.getRange(2, 1, EVENT_PRIZES.length, 6).setValues(EVENT_PRIZES);
  log_('system', 'prizes', '', 'demo prizes replaced with event prizes');
}
function eventRef_() {
  var pre = 'SW' + today_().replace(/-/g, '').slice(2) + '-', n = 0;
  rows_('Spins').forEach(function (r) { var x = String(r.Ref); if (x.indexOf(pre) === 0) n = Math.max(n, +x.slice(pre.length) || 0); });
  return pre + ('00' + (n + 1)).slice(-3);
}
/* ------------- Trial Class prize: parent picks a weekly slot (max children per class, holidays blocked) */
var PRIZE_WEEK = {   // weekday (0 = Sun) → [start time, class]
  2: [['14:30', 'English Class']],
  3: [['15:00', 'Chinese Class']],
  6: [['09:00', 'Chinese Class'], ['11:00', 'Bilingual Class'], ['13:30', 'Bilingual Class'], ['15:30', 'Chinese Class']]
};
var PRIZE_ZH = { 'English Class': '英文班', 'Chinese Class': '中文班', 'Bilingual Class': '双语班' };
var PRIZE_CFG_ = null;
function prizeCfg_() {
  if (PRIZE_CFG_) return PRIZE_CFG_;
  return PRIZE_CFG_ = {
    from: dstr_(setting_('PRIZE_TRIAL_FROM', '2026-12-08')), to: dstr_(setting_('PRIZE_TRIAL_TO', '2027-01-31')),
    max: num_('PRIZE_TRIAL_MAX_KIDS', 10),
    holidays: setting_('PRIZE_TRIAL_HOLIDAYS', '2026-12-11,2026-12-25,2027-01-01,2027-01-22').split(/[,\s]+/).map(dstr_).filter(validDate_)
  };
}
function prizeClass_(d, t) {   // the class at this date/time, or '' if it is not a prize slot
  var c = prizeCfg_();
  if (!validDate_(d) || d < c.from || d > c.to || c.holidays.indexOf(d) >= 0) return '';
  var p = d.split('-'), wd = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
  var m = (PRIZE_WEEK[wd] || []).filter(function (x) { return x[0] === t; })[0];
  return m ? m[1] : '';
}
function kidsAt_(exceptRef) {   // children already booked per 'date|time'
  var m = {};
  rows_('Bookings').forEach(function (b) {
    if (!active_(b) || isBrain_(b) || (exceptRef && b.Ref === exceptRef)) return;
    var k = dstr_(b.Date) + '|' + tstr_(b.Time); m[k] = (m[k] || 0) + (+b['No. of children'] || 1);
  });
  return m;
}
function prizeSlots_() {
  var c = prizeCfg_(), used = kidsAt_(), cut = num_('CUTOFF_HOURS', 12), out = [];
  var d = c.from, guard = 0;
  while (d <= c.to && guard++ < 400) {
    if (c.holidays.indexOf(d) < 0) {
      var p = d.split('-'), wd = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
      (PRIZE_WEEK[wd] || []).forEach(function (x) {
        if (hoursUntil_(d, x[0]) < cut) return;
        out.push({ d: d, t: x[0], label: label_(x[0]), cls: x[1], clsZh: PRIZE_ZH[x[1]] || x[1], left: Math.max(0, c.max - (used[d + '|' + x[0]] || 0)) });
      });
    }
    var q = d.split('-'); d = Utilities.formatDate(new Date(Date.UTC(+q[0], +q[1] - 1, +q[2] + 1, 4)), 'UTC', 'yyyy-MM-dd');
  }
  return { ok: true, price: num_('PAID_TRIAL_PRICE', 39), slots: out, max: c.max, holidays: c.holidays, from: c.from, to: c.to };
}
/* Brain Test Analysis prize: 30-minute slots, one child per slot (BRAIN_PER_SLOT); a parent with
   several children gets consecutive slots starting at the time they pick. */
var BRAIN_CFG_ = null;   // read once per request: each setting_ call reads the Settings tab
function brainCfg_() {
  if (BRAIN_CFG_) return BRAIN_CFG_;
  return BRAIN_CFG_ = {
    from: dstr_(setting_('BRAIN_FROM', setting_('PRIZE_TRIAL_FROM', '2026-12-08'))), to: dstr_(setting_('BRAIN_TO', setting_('PRIZE_TRIAL_TO', '2027-01-31'))),
    per: num_('BRAIN_PER_SLOT', 1), mins: num_('BRAIN_MIN', 30),
    days: setting_('BRAIN_DAYS', '2,3,4,5,6').split(/[,\s]+/).map(Number),
    sessions: setting_('BRAIN_SESSIONS', '09:00-12:30,13:30-17:00').split(/[,\s]+/).filter(String).map(function (x) { return x.split('-').map(tstr_); }),
    holidays: setting_('BRAIN_HOLIDAYS', setting_('PRIZE_TRIAL_HOLIDAYS', '2026-12-11,2026-12-25,2027-01-01,2027-01-22')).split(/[,\s]+/).map(dstr_).filter(validDate_)
  };
}
function mins_(t) { var q = t.split(':'); return +q[0] * 60 + +q[1]; }
function hhmm_(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
function labelM_(t, len) {
  function f(m) { var h = Math.floor(m / 60) % 24, mm = m % 60; return (h % 12 || 12) + ':' + ('0' + mm).slice(-2) + (h < 12 ? 'am' : 'pm'); }
  return f(mins_(t)) + '–' + f(mins_(t) + len);
}
function brainTimes_(d) {   // the day's slot start times, [] if closed
  var c = brainCfg_();
  if (!validDate_(d) || d < c.from || d > c.to || c.holidays.indexOf(d) >= 0) return [];
  var p = d.split('-'), wd = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay();
  if (c.days.indexOf(wd) < 0) return [];
  var out = [];
  c.sessions.forEach(function (s) { for (var m = mins_(s[0]); m + c.mins <= mins_(s[1]); m += c.mins) out.push(hhmm_(m)); });
  return out;
}
function brainUsed_(exceptRef) {   // children tested per 'date|time'
  var m = {}, len = brainCfg_().mins;
  rows_('Bookings').forEach(function (b) {
    if (!active_(b) || !isBrain_(b) || (exceptRef && b.Ref === exceptRef)) return;
    var d = dstr_(b.Date), t0 = mins_(tstr_(b.Time)), n = +b['No. of children'] || 1;
    for (var i = 0; i < n; i++) { var k = d + '|' + hhmm_(t0 + i * len); m[k] = (m[k] || 0) + 1; }
  });
  return m;
}
function brainFits_(d, t, n, exceptRef) {   // '' if n children can start at d t, else an error code
  var c = brainCfg_(), times = brainTimes_(d), used = brainUsed_(exceptRef);
  if (times.indexOf(t) < 0) return 'closed';
  for (var i = 0; i < n; i++) {
    var ti = hhmm_(mins_(t) + i * c.mins);
    if (times.indexOf(ti) < 0) return 'closed';
    if ((used[d + '|' + ti] || 0) >= c.per) return 'full';
  }
  return '';
}
function brainSlots_() {
  var c = brainCfg_(), used = brainUsed_(), cut = num_('CUTOFF_HOURS', 12), out = [], d = c.from, guard = 0;
  while (d <= c.to && guard++ < 400) {
    brainTimes_(d).forEach(function (t) {
      if (hoursUntil_(d, t) < cut) return;
      out.push({ d: d, t: t, label: labelM_(t, c.mins), cls: 'Brain Test', clsZh: '脑测', left: Math.max(0, c.per - (used[d + '|' + t] || 0)) });
    });
    var q = d.split('-'); d = Utilities.formatDate(new Date(Date.UTC(+q[0], +q[1] - 1, +q[2] + 1, 4)), 'UTC', 'yyyy-MM-dd');
  }
  return { ok: true, kind: 'brain', price: num_('PAID_BRAIN_PRICE', 388), slots: out, mins: c.mins, per: c.per, holidays: c.holidays, from: c.from, to: c.to };
}
function prizeBookingRow_(swRef) {
  return rows_('Bookings').filter(function (b) {
    var n = String(b.Notes); return active_(b) && (n.indexOf('Prize ' + swRef) === 0 || n.indexOf('Brain ' + swRef) === 0);
  })[0];
}
function prizeBookingOut_(swRef) {
  var b = prizeBookingRow_(swRef); if (!b) return null;
  var d = dstr_(b.Date), t = tstr_(b.Time), brain = isBrain_(b), n = +b['No. of children'] || 0;
  var cls = brain ? 'Brain Test' : prizeClass_(d, t) || String(b.Notes).split(' · ')[1] || '';
  return { ref: String(b.Ref), kind: brain ? 'brain' : 'trial', date: d, time: t, label: brain ? labelM_(t, Math.max(1, n) * brainCfg_().mins) : label_(t),
    cls: cls, clsZh: brain ? '脑测' : PRIZE_ZH[cls] || cls, kids: n,
    changes: +b['Date changes'] || 0, maxChanges: num_('MAX_CHANGES', 2), canChange: (+b['Date changes'] || 0) < num_('MAX_CHANGES', 2) && hoursUntil_(d, t) >= num_('LOCK_HOURS', 24) };
}
function prizeBook_(b) {
  var phone = normPhone_(b.phone), r = eventFind_(phone);
  if (!r || String(r.Ref) !== String(b.ref || '')) return { ok: false, error: 'notfound' };
  var brain = /brain/i.test(String(r.Prize));
  if (!brain && !/trial/i.test(String(r.Prize))) return { ok: false, error: 'not_trial' };
  if (String(r.Status) !== 'Won' && String(r.Status) !== 'Used') return { ok: false, error: 'status_' + spinOut_(r).status };
  var d = dstr_(b.date), t = tstr_(b.time), cls = brain ? (brainTimes_(d).indexOf(t) >= 0 ? 'Brain Test' : '') : prizeClass_(d, t), tag = brain ? 'Brain ' : 'Prize ';
  if (!cls) return { ok: false, error: 'closed' };
  if (hoursUntil_(d, t) < num_('CUTOFF_HOURS', 12)) return { ok: false, error: 'toolate' };
  var kids = parentInfo_(phone).kids, n = Math.max(1, kids.length), old = prizeBookingRow_(String(r.Ref));
  if (old) {
    var info = prizeBookingOut_(String(r.Ref));
    if (info.date === d && info.time === t) return { ok: true, booking: info };
    if ((+old['Date changes'] || 0) >= num_('MAX_CHANGES', 2)) return { ok: false, error: 'limit' };
    if (hoursUntil_(info.date, info.time) < num_('LOCK_HOURS', 24)) return { ok: false, error: 'locked_change' };
  }
  if (brain) { var fit = brainFits_(d, t, n, old ? old.Ref : ''); if (fit) return { ok: false, error: fit }; }
  else {
    var used = kidsAt_(old ? old.Ref : '')[d + '|' + t] || 0;
    if (used + n > prizeCfg_().max) return { ok: false, error: 'full', left: Math.max(0, prizeCfg_().max - used) };
  }
  if (old) {
    moveBooking_(old, d, t, 'parent', true);
    setCells_('Bookings', old._row, { Notes: tag + r.Ref + ' · ' + cls });
  } else {
    var ref = newRef_(d);
    append_('Bookings', {
      Timestamp: now_(), Ref: ref, Status: 'Booked', Parent: String(r.Parent), Phone: phone, Email: parentInfo_(phone).email,
      'No. of children': n, Children: kidsText_(kids), Date: d, Time: t, 'Booked by': 'spin prize',
      'Date changes': 0, Notes: tag + r.Ref + ' · ' + cls, 'Last updated': now_()
    });
    log_('parent', 'prize_book', ref, r.Ref + ' ' + d + ' ' + t + ' ' + cls);
    notify_((brain ? 'Brain Test' : 'Trial Class') + ' (Spin & Win prize) ' + ref, ['Ref: ' + ref, 'Prize: ' + r.Ref,
      'Date: ' + d + ' ' + (brain ? labelM_(t, n * brainCfg_().mins) : label_(t)), 'Class: ' + cls,
      'Parent: ' + r.Parent, 'Phone: +' + phone, 'Children (' + n + '): ' + kidsText_(kids)]);
  }
  return { ok: true, booking: prizeBookingOut_(String(r.Ref)) };
}
function eventFind_(phone) { return rows_('Spins').filter(function (r) { return String(r.Phone) === phone && String(r.Ref).indexOf('SW') === 0; })[0]; }
function eventOut_(r) { return { ref: String(r.Ref), parent: mask_(r.Parent), spin: spinOut_(r), index: r.Prize ? indexOf_(String(r.Prize)) : -1,
  kidsN: String(r.Children || '').split(';').filter(function (x) { return x.trim(); }).length, booking: prizeBookingOut_(String(r.Ref)) }; }
function eventRegister_(b) {   // step 1: details before going to the physical wheel (one per phone number)
  if (setting_('SPIN_ENABLED', 'yes') !== 'yes') return { ok: false, error: 'spin_off' };
  var phone = normPhone_(b.phone), parent = clean_(b.parent, 80), kids = cleanKids_(b.kids), consultant = clean_(b.consultant, 60);
  if (!phone) return { ok: false, error: 'phone' };
  var done = eventFind_(phone);
  if (done) { var o = eventOut_(done); o.ok = true; o.already = true; return o; }
  if (b.check) return { ok: true, found: false };
  if (!parent) return { ok: false, error: 'parent' };
  if (!consultant) return { ok: false, error: 'consultant' };   // required: the consultant (sales) who follows up and gets the commission
  if (!kids) return { ok: false, error: 'kids' };
  if (!b.consent) return { ok: false, error: 'consent' };
  saveParent_(phone, parent, parentInfo_(phone).email, kids, consultant);
  var row = { Timestamp: now_(), Ref: eventRef_(), Phone: phone, Parent: parent, Children: kidsText_(kids), Prize: '', Status: 'Registered', Expires: '', Code: '', Consultant: consultant };
  append_('Spins', row);
  log_('parent', 'event_register', row.Ref, kids.length + ' child(ren)');
  var out = eventOut_(row); out.ok = true; return out;
}
function setPrize_(r, idx, by) {
  var p = prizeList_()[idx]; if (!p) return { ok: false, error: 'bad_prize' };
  var days = Math.min(p.days, PRIZE_MAX_DAYS);   // prize valid for 'Valid days' (at most 60) from the spin
  var exp = days > 0 ? Utilities.formatDate(new Date(Date.now() + days * 86400000), TZ, 'yyyy-MM-dd') : '';
  var code = String(r.Code || '') || 'P' + Math.random().toString(36).slice(2, 8).toUpperCase();
  setCells_('Spins', r._row, { Prize: p.en, Status: 'Won', Expires: exp, Code: code });
  log_(by, 'prize', String(r.Ref), p.en);
  if (by === 'parent') notify_('Spin & Win ' + r.Ref + ': ' + p.en, ['Ref: ' + r.Ref, 'Prize: ' + p.en, 'Code: ' + code, 'Parent: ' + r.Parent, 'Phone: +' + r.Phone, 'Children: ' + r.Children, 'Consultant: ' + (r.Consultant || '-')]);
  var row = eventFind_(String(r.Phone)) || r;
  var o = eventOut_(row); o.ok = true; return o;
}
// The online wheel: 8 slices, clockwise from the top (same order as the poster).
// Odds come from the Weight column of the Prizes tab (now 45 / 45 / 10) and are shown on the page as %.
// The server draws the prize with a secure random number, saves it, then tells the page which slice of
// that prize to stop on – so the result cannot be changed on the phone and is the same if reloaded.
var WHEEL = ['Brain Test Analysis', '90-Minute Trial Class', 'Brain Test Analysis', '90-Minute Trial Class',
  'Mystery Gift', '90-Minute Trial Class', 'Brain Test Analysis', 'Mystery Gift'];
var PRIZE_MAX_DAYS = 60;
function secureRand_() {   // uniform in [0,1): the first 48 bits of a v4 UUID are random
  return parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) / 281474976710656;
}
function wheelOdds_() {   // active prizes that are on the wheel, with their weights
  var list = [];
  prizeList_().forEach(function (p, i) { if (p.w > 0 && WHEEL.indexOf(p.en) >= 0) list.push({ idx: i, en: p.en, w: p.w }); });
  return { list: list, total: list.reduce(function (a, o) { return a + o.w; }, 0) };
}
function drawSlice_() {   // -> { slice, idx, pct }
  var odds = wheelOdds_(); if (!odds.total) return null;
  var x = secureRand_() * odds.total, pick = odds.list[odds.list.length - 1];
  for (var k = 0; k < odds.list.length; k++) { x -= odds.list[k].w; if (x < 0) { pick = odds.list[k]; break; } }
  var slices = []; WHEEL.forEach(function (n, i) { if (n === pick.en) slices.push(i); });
  return { slice: slices[Math.floor(secureRand_() * slices.length)], idx: pick.idx, pct: Math.round(pick.w / odds.total * 1000) / 10 };
}
function eventSpin_(b) {
  if (setting_('SPIN_ENABLED', 'yes') !== 'yes') return { ok: false, error: 'spin_off' };
  var phone = normPhone_(b.phone), r = eventFind_(phone);
  if (!r || String(r.Ref) !== String(b.ref || '')) return { ok: false, error: 'notfound' };
  if (r.Prize) { var o = eventOut_(r); o.ok = true; o.already = true; return o; }   // one spin per parent
  var d = drawSlice_();
  if (!d) return { ok: false, error: 'no_prizes' };
  log_('parent', 'spin', String(r.Ref), WHEEL[d.slice] + ' (chance ' + d.pct + '%), wheel stops on slice ' + (d.slice + 1) + ' of 8');
  var out = setPrize_(r, d.idx, 'parent');
  out.slice = d.slice;
  return out;
}
function eventPick_(b) {   // old self-reported pick (physical wheel) – no longer routed for parents
  var phone = normPhone_(b.phone), r = eventFind_(phone);
  if (!r || String(r.Ref) !== String(b.ref || '')) return { ok: false, error: 'notfound' };
  if (r.Prize) { var o = eventOut_(r); o.ok = true; o.already = true; return o; }
  return setPrize_(r, Math.round(+b.prize), 'parent');
}
function staffSetPrize_(b) {   // teacher records or corrects the prize
  var r = rows_('Spins').filter(function (x) { return String(x.Ref) === String(b.ref || ''); })[0];
  if (!r) return { ok: false, error: 'notfound' };
  if (String(r.Status) === 'Used') return { ok: false, error: 'status_Used' };
  return setPrize_(r, Math.round(+b.prize), 'teacher');
}
function staffSpins_(b) {
  var q = String(b.q || '').toLowerCase().replace(/[\s-]/g, ''), qd = q.replace(/\D/g, '');
  if (qd.charAt(0) === '0') qd = '6' + qd;
  var list = rows_('Spins').map(function (r) {
    var o = spinOut_(r);
    return { ref: String(r.Ref), at: ts_(r.Timestamp), parent: String(r.Parent), phone: String(r.Phone), kids: String(r.Children),
      prize: o.prize, prizeZh: o.prizeZh, status: o.status, expires: o.expires, code: o.code, usedAt: String(r['Used at']) };
  }).filter(function (x) {
    if (!q) return true;
    return (qd.length >= 4 && x.phone.indexOf(qd) >= 0) || (x.parent + x.kids + x.code + x.ref).toLowerCase().replace(/\s/g, '').indexOf(q) >= 0;
  });
  list.reverse();
  return { ok: true, canEdit: b._role === 'staff', spins: list.slice(0, 300), total: list.length };
}
function indexOf_(name) { var l = prizeList_(); for (var i = 0; i < l.length; i++) if (l[i].en === name) return i; return -1; }

/* ---------------------------------------------------------------- teachers */

function staffAvail_(b) {
  var cap = capMap_(), cnt = countMap_(), out = [];
  Object.keys(cap).forEach(function (k) { var p = k.split('|'); out.push({ d: p[0], t: p[1], cap: cap[k], booked: cnt[k] || 0 }); });
  Object.keys(cnt).forEach(function (k) { if (!(k in cap)) { var p = k.split('|'); out.push({ d: p[0], t: p[1], cap: 0, booked: cnt[k] }); } });
  return { ok: true, saved: !!setting_('AVAIL_SAVED', ''), slots: out, times: setting_('SLOT_TIMES', '10:00,14:00,16:00').split(',').map(tstr_).filter(validTime_) };
}
function staffAvailSave_(b) {
  var changes = b.changes || [], cnt = countMap_(), bad = [];
  changes.forEach(function (c) {
    var d = dstr_(c.d), t = tstr_(c.t), n = Math.max(0, Math.min(MAX_CAP, Math.round(+c.cap) || 0));
    if (!validDate_(d) || !validTime_(t)) return;
    if (n < (cnt[d + '|' + t] || 0)) bad.push(d + ' ' + label_(t));
    c._d = d; c._t = t; c._n = n;
  });
  if (bad.length) return { ok: false, error: 'booked', cells: bad };
  var s = sh_('Availability'), idx = {};
  rows_('Availability').forEach(function (r) { idx[dstr_(r.Date) + '|' + tstr_(r.Time)] = r._row; });
  changes.forEach(function (c) {
    if (!c._d) return;
    var k = c._d + '|' + c._t;
    if (idx[k]) setCells_('Availability', idx[k], { 'Parents per slot': c._n, 'Last updated': now_() });
    else { append_('Availability', { Date: c._d, Time: c._t, 'Parents per slot': c._n, 'Last updated': now_() }); idx[k] = s.getLastRow(); }
  });
  if (Array.isArray(b.times)) setSetting_('SLOT_TIMES', b.times.map(tstr_).filter(validTime_).join(','));
  if (!setting_('AVAIL_SAVED', '')) setSetting_('AVAIL_SAVED', now_());
  log_('teacher', 'avail_save', '', changes.length + ' cells');
  return staffAvail_(b);
}
function setSetting_(k, v) {
  var r = rows_('Settings').filter(function (x) { return x.Key === k; })[0];
  if (r) setCells_('Settings', r._row, { Value: v }); else append_('Settings', { Key: k, Value: v });
}
function calBookings_(b) {
  var from = dstr_(b.from) || '0000', to = dstr_(b.to) || '9999', spins = {};
  rows_('Spins').forEach(function (s) { var o = spinOut_(s); o.ref = String(s.Ref); spins[s.Ref] = o; });
  var pay = {}; try { rows_('Registrations').forEach(function (g) { pay[g.Ref] = String(g.Payment); }); } catch (x) {}
  var list = rows_('Bookings').filter(function (r) { var d = dstr_(r.Date); return d >= from && d <= to; }).map(function (r) {
    var t = tstr_(r.Time);
    return {
      ref: r.Ref, status: r.Status, parent: String(r.Parent), phone: String(r.Phone), email: String(r.Email),
      kids: String(r.Children), n: +r['No. of children'] || 0, date: dstr_(r.Date), time: t, label: isBrain_(r) ? labelM_(t, (+r['No. of children'] || 1) * brainCfg_().mins) + ' 🧠' : label_(t),
      by: String(r['Booked by']), changes: +r['Date changes'] || 0, attendance: String(r.Attendance), notes: String(r.Notes),
      spin: spins[r.Ref] || spins[(String(r.Notes).match(/^(?:Prize|Brain) (SW[\d-]+)/) || [])[1]] || null,
      payment: pay[(String(r.Notes).match(/^(?:Paid|Brain) (TC[\d-]+)/) || [])[1]] || ''
    };
  });
  list.sort(function (a, c) { return (a.date + a.time) < (c.date + c.time) ? -1 : 1; });
  return { ok: true, canEdit: b._role === 'staff', bookings: list };
}
function calMark_(b) {
  var bk = findBooking_(b.ref); if (!bk) return { ok: false, error: 'notfound' };
  var v = { attended: 'Attended', noshow: 'No show', '': '' }[b.value || ''];
  if (v === undefined) return { ok: false, error: 'bad' };
  setCells_('Bookings', bk._row, { Attendance: v, 'Last updated': now_() });
  log_('teacher', 'mark', bk.Ref, v);
  return { ok: true };
}
function staffBook_(b) { return createBooking_(b, 'teacher', true); }
function staffReschedule_(b) {
  var bk = findBooking_(b.ref); if (!bk || !active_(bk)) return { ok: false, error: 'notfound' };
  var d = dstr_(b.date), t = tstr_(b.time), err = slotCheck_(d, t, bk.Ref, true);
  if (err && !(err === 'full' && b.force)) return { ok: false, error: err };
  moveBooking_(bk, d, t, 'teacher', false);
  return { ok: true };
}
function staffCancel_(b) {   // marks Cancelled – the row is kept, nothing is deleted
  var bk = findBooking_(b.ref); if (!bk) return { ok: false, error: 'notfound' };
  setCells_('Bookings', bk._row, { Status: b.undo ? 'Booked' : 'Cancelled', 'Last updated': now_() });
  log_('teacher', b.undo ? 'uncancel' : 'cancel', bk.Ref, '');
  if (!b.undo) notify_('Trial Class cancelled ' + bk.Ref, ['Ref: ' + bk.Ref, 'Date: ' + dstr_(bk.Date) + ' ' + label_(tstr_(bk.Time)), 'Parent: ' + bk.Parent, 'Phone: +' + bk.Phone]);
  return { ok: true };
}
function staffRedeem_(b) {
  var s = rows_('Spins').filter(function (x) { return x.Ref === String(b.ref || ''); })[0];
  if (!s) return { ok: false, error: 'notfound' };
  var cur = spinOut_(s);
  if (!b.undo && cur.status !== 'Won') return { ok: false, error: 'status_' + cur.status };
  setCells_('Spins', s._row, b.undo ? { Status: 'Won', 'Used at': '' } : { Status: 'Used', 'Used at': now_() });
  log_('teacher', b.undo ? 'unredeem' : 'redeem', s.Ref, String(s.Prize));
  return { ok: true };
}
var EDITABLE = ['MAX_CHANGES', 'LOCK_HOURS', 'CUTOFF_HOURS', 'NOTIFY_EMAIL', 'SPIN_ENABLED', 'PRIZE_TRIAL_FROM', 'PRIZE_TRIAL_TO', 'PRIZE_TRIAL_HOLIDAYS',
  'PRIZE_TRIAL_MAX_KIDS', 'BRAIN_PER_SLOT', 'PAID_TRIAL_PRICE', 'PAID_BRAIN_PRICE'];
function staffSettings_() {
  var o = {}; EDITABLE.forEach(function (k) { o[k] = setting_(k, ''); });
  return { ok: true, settings: o, prizes: prizeList_() };
}
function staffSettingsSave_(b) {
  var s = b.settings || {};
  EDITABLE.forEach(function (k) {
    if (!(k in s)) return;
    var v = clean_(s[k], 300);
    if (/^(MAX_CHANGES|LOCK_HOURS|CUTOFF_HOURS)$/.test(k) && !(v !== '' && +v >= 0 && +v <= 720)) return;
    if (k === 'SPIN_ENABLED' && v !== 'yes' && v !== 'no') return;
    if (/^(PRIZE_TRIAL_MAX_KIDS|BRAIN_PER_SLOT|PAID_TRIAL_PRICE|PAID_BRAIN_PRICE)$/.test(k) && !(v !== '' && +v >= 0 && +v <= 10000)) return;
    if (/^PRIZE_TRIAL_(FROM|TO)$/.test(k) && !validDate_(v)) return;
    if (k === 'PRIZE_TRIAL_HOLIDAYS') v = v.split(/[,\s]+/).map(dstr_).filter(validDate_).join(',');
    setSetting_(k, v);
  });
  log_('teacher', 'settings', '', JSON.stringify(s).slice(0, 300));
  return staffSettings_();
}

/* ------------------------------------------------------------ notification */

function notify_(subject, lines) {
  var to = setting_('NOTIFY_EMAIL', '');
  if (!to) return;
  try { MailApp.sendEmail(to, '[Genius Mind HQ] ' + subject, lines.join('\n')); } catch (x) { log_('system', 'mail_fail', '', String(x)); }
}

/* ---------------------------------------- MSP: Trial Class at all Memoschool branches */
// msp.html registrations go to their own Google Sheet "GMA MSP Trial Class 2026 · All Branches"
// (tabs Registrations, Summary, Branches), so HQ data stays here. Run setupMsp() once from the editor;
// the sheet id is kept in Script Properties (MSP_SHEET_ID). Slips go to "GMA MSP Trial Class – Bank Slips".
var MSP_TABS = {
  Registrations: ['Timestamp', 'Ref', 'Payment', 'Status', 'State', 'Branch', 'Parent', 'Phone', 'Email', 'Class type', 'Language',
    'Package', 'No. of children', 'Children', 'Amount (RM)', 'Bank slip', 'Person in charge', 'Class date', 'Attendance', 'Notes', 'Last updated'],
  Summary: ['State', 'Branch', 'Registrations', 'Children', 'Verified (RM)', 'Pending check (RM)', 'Attended'],
  Branches: ['State', 'Branch', 'Address', 'Person in charge', 'Phone', 'Notify email']
};
var MSP_ONLINE = 'Online (Zoom)';
var MSP_BRANCHES = [   // first fill of the Branches tab (memoschool.com, Dec 2026); edit the tab, not this list
  ["Selangor", "Damansara, Petaling Jaya (HQ)", "D-1-57, Block Dahlia, 10 Boulevard, Lebuhraya Sprint, PJU 6A, 47400 Petaling Jaya, Selangor"],
  ["Selangor", "Puchong Jaya", "No. 63-1, Jalan OP 1/2, One Puchong Business Park, 47160 Puchong, Selangor"],
  ["Selangor", "Kajang Jade Hills", "No. 15-2, Jalan Dataran Jade 7, Dataran Jade, Jade Hills, 43000 Kajang, Selangor"],
  ["Selangor", "Mahkota Cheras", "63-2, Jalan Temenggung 21/9, Seksyen 9, Bandar Mahkota Cheras, 43200 Selangor"],
  ["Selangor", "Ampang", "154, Jalan Besar Ampang, Pekan Ampang, 68000 Ampang, Selangor"],
  ["Selangor", "Klang", "79-1, Jalan Batu Nilam 4, Bandar Bukit Tinggi 1, 41200 Klang, Selangor"],
  ["Selangor", "Kota Kemuning", "21, 1st Floor, Jalan Anggerik Vanilla N 31/N, Kota Kemuning, 40460 Shah Alam, Selangor"],
  ["Selangor", "Setia Taipan, Shah Alam", "No. 21-1, Jalan Setia Utama U13/AR, Setia Alam, Seksyen U13, 40170 Shah Alam, Selangor"],
  ["Selangor", "Eco Ardence, Shah Alam", "6-1, Jalan Eco Ardence B U12/36B, Eco Ardence Crest, Seksyen U12, 40170 Shah Alam, Selangor"],
  ["Selangor", "Rimbayu", "Blossom Square, 56-2, Jalan Flora 1/1, Bandar Rimbayu, 42500 Telok Panglima Garang, Selangor"],
  ["Kuala Lumpur", "Kepong", "28-2, Jalan Metro Perdana Barat 2, Taman Usahawan Kepong, Kepong Utara, 52100 Kuala Lumpur"],
  ["Kuala Lumpur", "Sri Damansara", "37-2 (Second Floor), Jalan Tanjung SD 13/2, Bandar Sri Damansara, 52200 Kuala Lumpur"],
  ["Kuala Lumpur", "Bukit Jalil", "22-2, Jalan Jalil Jaya 6, Jalil Link, 57000 Bukit Jalil, Kuala Lumpur"],
  ["Kuala Lumpur", "Cheras – Taman Billion", "28-B, Jalan Siput Akek, Taman Billion, 56100 Kuala Lumpur"],
  ["Negeri Sembilan", "Seremban", "No. 15-1 (1st Floor), Jalan S2 B15, Pusat Perdagangan Seremban 2, 70300 Seremban, Negeri Sembilan"],
  ["Johor", "Johor – Skudai", "123A, Jalan Sutera Tanjung 8/2, Taman Sutera Utama, 81300 Skudai, Johor"],
  ["Johor", "Johor – Taman Gaya", "116A, Jalan Gaya 1, Taman Gaya, 81800 Ulu Tiram, Johor"],
  ["Johor", "Johor – Crest Austin", "21-02, Jalan Jaya Putra 7/6, Bandar Jaya Putra, 81100 Johor Bahru, Johor"],
  ["Penang", "Penang Island – Jelutong", "No. 1-L4-08 & 1-L4-09, Metro Avenue, Lintang Hajjah Rehmah, 11600 Bandar Jelutong, Pulau Pinang"],
  ["Penang", "Penang Island – Bayan Lepas", "27-C, Sunway Prima, Lintang Sungai Tiram 5, 11900 Bayan Lepas, Pulau Pinang"],
  ["Penang", "Butterworth", "135, Jalan Oren, 13000 Butterworth, Pulau Pinang"],
  ["Penang", "Penang – Bukit Mertajam", "1-G, Medan Seri Impian 2, Pusat Perniagaan Seri Impian, 14000 Bukit Mertajam, Pulau Pinang"],
  ["Penang", "Penang – Simpang Ampat", "No. 21, 1st Floor, Lorong 22/SS1, Bandar Tasek Mutiara, 14120 Simpang Ampat, Pulau Pinang"],
  ["Penang", "Penang – Nibong Tebal", "2nd Floor, No. 2, Lorong Santuari Merbok 2, Taman Santuari Merbok, 14300 Nibong Tebal, Pulau Pinang"],
  ["Kedah", "Kedah – Sungai Petani", "No. 5, Tingkat 1, Jalan 2 Aman Square, 08000 Sungai Petani, Kedah"],
  ["Kelantan", "Kelantan – Kota Bharu", "PT 391, 2nd Floor, Jalan Pengkalan Chepa, Seksyen 12, 15400 Kota Bharu, Kelantan"],
  ["Sarawak", "Sarawak – Kuching TT3", "Phase 3, 1st Floor, 61, Jalan Canna, Jalan Tabuan Tranquility, 93350 Kuching, Sarawak"],
  ["Sarawak", "Sarawak – Saradise Kuching", "2nd Floor, Block C1 Saradise, Lot 19545, SL38 Shophouses, Jalan Stutong, Jalan Saradise, 93350 Kuching, Sarawak"],
  ["Sarawak", "Sarawak – Batu Kawa", "No. 67, Survey Lot 25, Lorong 2A1A, Jalan Pines Square, Jalan Batu Kawa, 93250 Kuching, Sarawak"],
  ["Sarawak", "Sarawak – Sibu", "No. 22, 1st Floor, Jalan Upper Lanang, Suria Permata Commercial Centre, 96000 Sibu, Sarawak"],
  ["Sabah", "Sabah – Kota Kinabalu", "Lot 8, First Floor, Lido Plaza 2, Jalan Nosoob Hungab, Penampang, 88300 Kota Kinabalu, Sabah"],
  ["Sabah", "Sabah – Sandakan", "Lot 73, Block 6, 1st Floor, Mile 4 Prima Square, 90000 Sandakan, Sabah"],
  ['Online', MSP_ONLINE, 'Online class by Zoom']
];
var MSP_SS_ = null;
function mspSs_() {
  if (MSP_SS_) return MSP_SS_;
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('MSP_SHEET_ID');
  if (id) { try { MSP_SS_ = SpreadsheetApp.openById(id); return MSP_SS_; } catch (x) {} }
  var ss = SpreadsheetApp.create('GMA MSP Trial Class 2026 · All Branches');
  props.setProperty('MSP_SHEET_ID', ss.getId());
  MSP_SS_ = ss;
  mspInit_(ss);
  return ss;
}
function mspInit_(ss) {
  var reg = ss.getSheets()[0];
  reg.setName('Registrations');
  reg.getRange(1, 1, 1, MSP_TABS.Registrations.length).setValues([MSP_TABS.Registrations]);
  reg.getRange('A:Z').setNumberFormat('@');
  reg.getRange('M:M').setNumberFormat('0'); reg.getRange('O:O').setNumberFormat('0');
  var br = ss.insertSheet('Branches');
  br.getRange(1, 1, 1, MSP_TABS.Branches.length).setValues([MSP_TABS.Branches]);
  br.getRange('A:Z').setNumberFormat('@');
  br.getRange(2, 1, MSP_BRANCHES.length, 6).setValues(MSP_BRANCHES.map(function (b) { return [b[0], b[1], b[2], '', '', '']; }));
  var su = ss.insertSheet('Summary', 1);
  su.getRange(1, 1, 1, MSP_TABS.Summary.length).setValues([MSP_TABS.Summary]);
  var R = 'Registrations!', live = R + '$D$2:$D,"<>Cancelled"';
  su.getRange(2, 1, 1, 7).setValues([['ALL', 'All branches 全部',
    '=COUNTIFS(' + R + '$B$2:$B,"<>",' + live + ')', '=SUMIFS(' + R + '$M$2:$M,' + live + ')',
    '=SUMIFS(' + R + '$O$2:$O,' + R + '$C$2:$C,"Verified",' + live + ')', '=SUMIFS(' + R + '$O$2:$O,' + R + '$C$2:$C,"Pending check",' + live + ')',
    '=COUNTIFS(' + R + '$S$2:$S,"Attended")']]);
  su.getRange(3, 1).setFormula('=FILTER(Branches!A2:B,Branches!B2:B<>"")');
  su.getRange(3, 3).setFormula('=ARRAYFORMULA(IF(B3:B="","",COUNTIFS(' + R + '$F$2:$F,B3:B,' + live + ')))');
  // SUMIFS does not spread over B3:B inside ARRAYFORMULA, so use SUMIF on joined keys (branch|payment|status)
  var F = R + '$F$2:$F', C = R + '$C$2:$C', D = R + '$D$2:$D', M = R + '$M$2:$M', O = R + '$O$2:$O';
  var sumPay = function (p) { return 'SUMIF(' + F + '&"|"&' + C + ',B3:B&"|' + p + '",' + O + ')-SUMIF(' + F + '&"|"&' + C + '&"|"&' + D + ',B3:B&"|' + p + '|Cancelled",' + O + ')'; };
  su.getRange(3, 4).setFormula('=ARRAYFORMULA(IF(B3:B="","",SUMIF(' + F + ',B3:B,' + M + ')-SUMIF(' + F + '&"|"&' + D + ',B3:B&"|Cancelled",' + M + ')))');
  su.getRange(3, 5).setFormula('=ARRAYFORMULA(IF(B3:B="","",' + sumPay('Verified') + '))');
  su.getRange(3, 6).setFormula('=ARRAYFORMULA(IF(B3:B="","",' + sumPay('Pending check') + '))');
  su.getRange(3, 7).setFormula('=ARRAYFORMULA(IF(B3:B="","",COUNTIFS(' + R + '$F$2:$F,B3:B,' + R + '$S$2:$S,"Attended")))');
  try { mspStyle_(ss); } catch (x) { log_('system', 'msp_style', '', String(x)); }
}
function mspSh_(n) { return mspSs_().getSheetByName(n); }
function mspRows_(n) {
  var s = mspSh_(n), v = s.getDataRange().getValues(), h = v[0].map(String), out = [];
  for (var i = 1; i < v.length; i++) { var o = { _row: i + 1 }; for (var j = 0; j < h.length; j++) o[h[j]] = v[i][j]; out.push(o); }
  return out;
}
function mspAppend_(n, obj) {
  var s = mspSh_(n), h = s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(String);
  s.appendRow(h.map(function (k) { var v = obj[k]; return v == null ? '' : typeof v === 'number' ? v : String(v); }));
}
function mspBranch_(name) {
  name = String(name || '');
  return mspRows_('Branches').filter(function (r) { return String(r.Branch) === name; })[0] || null;
}
function mspSlipFolder_() {
  var props = PropertiesService.getScriptProperties(), id = props.getProperty('MSP_SLIP_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (x) {} }
  var f = DriveApp.createFolder('GMA MSP Trial Class – Bank Slips');
  props.setProperty('MSP_SLIP_FOLDER_ID', f.getId());
  return f;
}
function mspRef_() {
  var pre = 'MSP' + today_().replace(/-/g, '').slice(2) + '-', n = 0;
  mspRows_('Registrations').forEach(function (r) { var x = String(r.Ref); if (x.indexOf(pre) === 0) n = Math.max(n, +x.slice(pre.length) || 0); });
  return pre + ('00' + (n + 1)).slice(-3);
}
function mspRegsOf_(phone) {
  return mspRows_('Registrations').filter(function (r) { return String(r.Phone) === phone && r.Status !== 'Cancelled'; }).map(function (r) {
    return { ref: String(r.Ref), at: ts_(r.Timestamp).slice(0, 10), payment: String(r.Payment), status: String(r.Status),
      mode: String(r['Class type']), branch: String(r.Branch), pkg: String(r.Package), n: +r['No. of children'] || 0,
      amount: String(r['Amount (RM)']), classDate: r['Class date'] instanceof Date ? Utilities.formatDate(r['Class date'], TZ, 'yyyy-MM-dd') : String(r['Class date'] || '') };
  });
}
function mspLookup_(b) {
  var phone = normPhone_(b.phone);
  if (!phone) return { ok: false, error: 'phone' };
  var regs = mspRegsOf_(phone), last = mspRows_('Registrations').filter(function (r) { return String(r.Phone) === phone; }).pop();
  return { ok: true, found: !!last, parent: last ? mask_(String(last.Parent)) : '', regs: regs };
}
function mspApply_(b) {
  var phone = normPhone_(b.phone), parent = clean_(b.parent, 80), email = clean_(b.email, 100), kids = regKids_(b.kids);
  var online = b.mode === 'online', mode = online ? 'Online (Master Zoom)' : b.mode === 'physical' ? 'Physical (Memoschool)' : '';
  var br = mspBranch_(online ? MSP_ONLINE : clean_(b.branch, 80));
  var lang = b.lang === 'English' || b.lang === 'Chinese' ? b.lang : '';
  var pkg = PACKAGES[b.pkg];
  if (!phone) return { ok: false, error: 'phone' };
  if (!parent) return { ok: false, error: 'parent' };
  if (!kids) return { ok: false, error: 'kids' };
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, error: 'email' };
  if (!mode || !br || !lang || !pkg) return { ok: false, error: 'fields' };
  var slip = b.slip || {}, ext = SLIP_TYPES[String(slip.type || '').toLowerCase()];
  if (!ext || !slip.data) return { ok: false, error: 'slip' };
  var bytes;
  try { bytes = Utilities.base64Decode(String(slip.data)); } catch (x) { return { ok: false, error: 'slip' }; }
  if (!bytes.length || bytes.length > SLIP_MAX_BYTES) return { ok: false, error: 'slip_size' };
  var ref = mspRef_(), amount = pkg.price * kids.length, branch = String(br.Branch);
  var file = mspSlipFolder_().createFile(Utilities.newBlob(bytes, slip.type, ref + ' ' + branch.replace(/[\\/:*?"<>|]/g, '') + ' ' + parent.replace(/[\\/:*?"<>|]/g, '') + ' slip.' + ext));
  var kidsTxt = kids.map(function (c) { return c.name + ' (' + c.age + ')'; }).join('; ');
  mspAppend_('Registrations', {
    Timestamp: now_(), Ref: ref, Payment: 'Pending check', Status: 'New', State: String(br.State), Branch: branch, Parent: parent, Phone: phone, Email: email,
    'Class type': mode, Language: lang, Package: pkg.en, 'No. of children': kids.length, Children: kidsTxt, 'Amount (RM)': amount,
    'Bank slip': file.getUrl(), 'Person in charge': String(br['Person in charge'] || ''), Notes: clean_(b.notes, 300), 'Last updated': now_()
  });
  log_('parent', 'msp_apply', ref, pkg.en + ' x' + kids.length + ' / ' + branch);
  var lines = ['Ref: ' + ref, 'Branch: ' + branch + ' (' + br.State + ')', 'Parent: ' + parent, 'Phone: +' + phone, email ? 'Email: ' + email : '',
    'Class type: ' + mode, 'Language: ' + lang, 'Package: ' + pkg.en, 'Children (' + kids.length + '): ' + kidsTxt, 'Amount: RM' + amount,
    'Bank slip: ' + file.getUrl(), '', 'MSP sheet: ' + mspSs_().getUrl(),
    'Please check the slip, set Payment to "Verified" and contact the parent to arrange the class date.'];
  var to = [setting_('NOTIFY_EMAIL', ''), String(br['Notify email'] || '')].join(',').split(/[,;\s]+/).filter(function (x, i, a) { return /@/.test(x) && a.indexOf(x) === i; });
  if (to.length) { try { MailApp.sendEmail(to.join(','), '[Memoschool MSP] New Trial Class ' + ref + ' · ' + branch + ' (RM' + amount + ')', lines.join('\n')); } catch (x) { log_('system', 'mail_fail', ref, String(x)); } }
  return { ok: true, ref: ref, amount: amount, regs: mspRegsOf_(phone) };
}
function mspStyle_(ss) {
  var colors = { Registrations: '#FB5F3B', Summary: '#2E7D32', Branches: '#5B2A86' };
  var widths = { Timestamp: 150, Ref: 130, Payment: 125, Status: 110, State: 120, Branch: 200, Parent: 170, Phone: 125, Email: 190, 'Class type': 165,
    Language: 95, Package: 185, 'No. of children': 85, Children: 230, 'Amount (RM)': 95, 'Bank slip': 120, 'Person in charge': 150, 'Class date': 110,
    Attendance: 105, Notes: 220, 'Last updated': 150, Address: 420, 'Notify email': 220, Registrations: 110, 'Verified (RM)': 120, 'Pending check (RM)': 140, Attended: 95 };
  var center = ['Ref', 'Payment', 'Status', 'No. of children', 'Amount (RM)', 'Language', 'Class date', 'Attendance', 'Registrations', 'Children', 'Verified (RM)', 'Pending check (RM)', 'Attended'];
  ['Registrations', 'Summary', 'Branches'].forEach(function (name) {
    var sh = ss.getSheetByName(name), heads = MSP_TABS[name], n = heads.length;
    if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
    if (name === 'Registrations' && sh.getMaxRows() < 500) sh.insertRowsAfter(sh.getMaxRows(), 500 - sh.getMaxRows());
    var rows = sh.getMaxRows(), all = sh.getRange(1, 1, rows, n);
    sh.getBandings().forEach(function (x) { x.remove(); });
    all.setFontFamily(STYLE.font).setFontSize(10).setVerticalAlignment('middle').setFontColor('#2B2B2B');
    all.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false).setHeaderRowColor(colors[name]).setFirstRowColor('#FFFFFF').setSecondRowColor(name === 'Summary' ? '#F1F8EE' : '#FFF5F1');
    sh.getRange(1, 1, 1, n).setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true).setHorizontalAlignment('center');
    sh.setRowHeight(1, 40); sh.setRowHeightsForced(2, rows - 1, 30); sh.setFrozenRows(name === 'Summary' ? 2 : 1);
    heads.forEach(function (h, i) {
      var r = sh.getRange(2, i + 1, rows - 1, 1);
      sh.setColumnWidth(i + 1, widths[h] || 130);
      if (center.indexOf(h) >= 0) r.setHorizontalAlignment('center');
      if (h === 'Ref') r.setFontWeight('bold').setFontColor(STYLE.plum);
      if (h === 'Amount (RM)' || h === 'Verified (RM)' || h === 'Pending check (RM)') r.setFontWeight('bold').setFontColor('#C8411F');
      if (h === 'Bank slip') r.setFontColor('#1A73E8');
      if (h === 'Branch') r.setFontWeight('bold');
    });
    sh.setTabColor(colors[name]);
  });
  var su = ss.getSheetByName('Summary');
  su.getRange(2, 1, 1, 7).setFontWeight('bold').setBackground('#E3F4D7');
  var reg = ss.getSheetByName('Registrations'), H = MSP_TABS.Registrations, col = function (h) { return H.indexOf(h) + 1; }, rows2 = reg.getMaxRows() - 1;
  reg.setFrozenColumns(2);
  var pay = reg.getRange(2, col('Payment'), rows2, 1), st = reg.getRange(2, col('Status'), rows2, 1), att = reg.getRange(2, col('Attendance'), rows2, 1);
  var list = function (r, v) { r.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(v, true).setAllowInvalid(true).build()); };
  list(pay, ['Pending check', 'Verified', 'Rejected']);
  list(st, ['New', 'Contacted', 'Scheduled', 'Attended', 'No-show', 'Cancelled']);
  list(att, ['Attended', 'No-show']);
  var tag = function (range, text, bg, fg) { return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(bg).setFontColor(fg).setBold(true).setRanges([range]).build(); };
  var rules = [tag(pay, 'Pending check', '#FFF4D6', '#8A5A00'), tag(pay, 'Verified', '#E3F4D7', '#2E6B0E'), tag(pay, 'Rejected', '#FDE3E5', '#9B1C26'),
    tag(st, 'New', '#E8F0FE', '#1A57C4'), tag(st, 'Contacted', '#F3E8FD', '#6A2FA8'), tag(st, 'Scheduled', '#FFF4D6', '#8A5A00'),
    tag(st, 'Attended', '#E3F4D7', '#2E6B0E'), tag(st, 'No-show', '#FDE3E5', '#9B1C26'), tag(st, 'Cancelled', '#ECEFF1', '#607D8B'),
    tag(att, 'Attended', '#E3F4D7', '#2E6B0E'), tag(att, 'No-show', '#FDE3E5', '#9B1C26')];
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$C2="Verified"').setBackground('#F4FBEF').setRanges([reg.getRange(2, 1, rows2, H.length)]).build());
  reg.setConditionalFormatRules(rules);
  reg.getRange(1, col('Payment')).setNote('Check the bank slip, then choose Verified or Rejected.');
  reg.getRange(1, col('Class date')).setNote('The branch fills in the class date after contacting the parent. Parents see it when they look up their phone number.');
  reg.getRange(1, col('Person in charge')).setNote('Copied from the Branches tab when the parent registers. Fill in each branch\'s person in charge there.');
  ss.getSheetByName('Branches').getRange(1, 6).setNote('Optional: new registrations for this branch are also emailed here (comma separate several).');
  ss.setActiveSheet(reg); ss.moveActiveSheet(1);
}
// Run once from the editor: creates the MSP sheet and bank-slip folder (safe to run again: it only restyles).
function setupMsp() {
  var had = !!PropertiesService.getScriptProperties().getProperty('MSP_SHEET_ID'), ss = mspSs_();
  if (had) mspStyle_(ss);
  console.log('MSP sheet: ' + ss.getUrl());
  console.log('MSP slips: ' + mspSlipFolder_().getUrl());
}

// Run once from the editor to give the script Google Drive access (bank slips folder).
function authorizeDrive() { console.log(slipFolder_().getUrl()); }

/* ------------------------------------------------------------ sheet styling */
// Run once from the editor (or again after adding a tab). Only changes formatting, never data,
// apart from removing the ZZ TEST rows left by the launch test.
var STYLE = {
  font: 'Nunito', brand: '#FB5F3B', plum: '#5B2A86', head: '#FFFFFF', band1: '#FFFFFF', band2: '#FFF5F1',
  tabs: { Registrations: '#FB5F3B', Bookings: '#BDBDBD', Parents: '#8E5CC4', Kids: '#8E5CC4', Availability: '#BDBDBD',
    Spins: '#F4B400', Prizes: '#F4B400', Settings: '#5B2A86', Log: '#9E9E9E' },
  widths: { Timestamp: 150, Ref: 125, Payment: 130, Status: 115, Parent: 170, Phone: 125, Email: 190, 'Class type': 165,
    Branch: 190, Language: 95, Package: 190, 'No. of children': 85, Children: 230, 'Amount (RM)': 95, 'Bank slip': 120,
    'Class date (staff)': 135, Notes: 220, 'Last updated': 150, Date: 105, Time: 80, 'Booked by': 95, 'Date changes': 95,
    Attendance: 105, Child: 160, Gender: 80, Age: 60, Created: 150, 'Parents per slot': 110, Prize: 150, Expires: 105,
    'Used at': 150, Code: 100, 'Prize (EN)': 150, 'Prize (中文)': 150, Weight: 80, 'Valid days': 90, Active: 75,
    Key: 160, Value: 220, Who: 80, Action: 100, Details: 420, Consultant: 150 },
  center: ['Ref', 'Payment', 'Status', 'No. of children', 'Amount (RM)', 'Language', 'Date', 'Time', 'Date changes',
    'Attendance', 'Gender', 'Age', 'Weight', 'Valid days', 'Active', 'Code', 'Class date (staff)']
};
function styleSheets() {
  var ss = SpreadsheetApp.getActive();
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName(), lastCol = sh.getLastColumn();
    if (!lastCol) return;
    var heads = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    while (heads.length && !heads[heads.length - 1]) { heads.pop(); }
    var n = heads.length; if (!n) return;
    if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
    if (sh.getMaxRows() < 500) sh.insertRowsAfter(sh.getMaxRows(), 500 - sh.getMaxRows());
    var rows = sh.getMaxRows(), all = sh.getRange(1, 1, rows, n), body = sh.getRange(2, 1, rows - 1, n);
    sh.getBandings().forEach(function (b) { b.remove(); });
    all.setFontFamily(STYLE.font).setFontSize(10).setVerticalAlignment('middle').setFontColor('#2B2B2B')
      .setBorder(false, false, false, false, false, false);
    var band = all.applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, true, false);
    band.setHeaderRowColor(name === 'Registrations' ? STYLE.brand : STYLE.plum).setFirstRowColor(STYLE.band1).setSecondRowColor(STYLE.band2);
    sh.getRange(1, 1, 1, n).setFontColor(STYLE.head).setFontWeight('bold').setFontSize(10).setWrap(true)
      .setHorizontalAlignment('center').setVerticalAlignment('middle');
    sh.setRowHeight(1, 40);
    body.setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP).setHorizontalAlignment('left')
      .setBorder(null, null, null, null, null, true, '#F1E4DE', SpreadsheetApp.BorderStyle.SOLID);
    sh.setRowHeightsForced(2, rows - 1, 30);
    sh.setFrozenRows(1);
    heads.forEach(function (h, i) {
      var col = i + 1, r = sh.getRange(2, col, rows - 1, 1);
      sh.setColumnWidth(col, STYLE.widths[h] || 130);
      if (STYLE.center.indexOf(h) >= 0) r.setHorizontalAlignment('center');
      if (h === 'Ref') r.setFontWeight('bold').setFontColor(STYLE.plum);
      if (h === 'Amount (RM)') r.setFontWeight('bold').setFontColor('#C8411F');
      if (h === 'Children' || h === 'Notes' || h === 'Details' || h === 'Value') r.setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
      if (h === 'Bank slip') r.setFontColor('#1A73E8');
    });
    if (name === 'Registrations' || name === 'Log' || name === 'Settings' || name === 'Prizes') sh.setFrozenColumns(name === 'Registrations' ? 2 : 0);
    if (STYLE.tabs[name]) sh.setTabColor(STYLE.tabs[name]);
    if (name === 'Registrations') styleRegistrations_(sh, heads, rows);
  });
  var reg = ss.getSheetByName('Registrations');
  if (reg) { ss.setActiveSheet(reg); ss.moveActiveSheet(1); }
  var par = ss.getSheetByName('Parents');   // remove launch-test rows
  if (par) { var v = par.getDataRange().getValues(); for (var i = v.length - 1; i >= 1; i--) if (String(v[i][1]).indexOf('ZZ TEST') === 0) par.deleteRow(i + 1); }
}
function styleRegistrations_(sh, heads, rows) {
  var col = function (h) { return heads.indexOf(h) + 1; };
  var pay = sh.getRange(2, col('Payment'), rows - 1, 1), st = sh.getRange(2, col('Status'), rows - 1, 1);
  pay.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Pending check', 'Verified', 'Rejected'], true).setAllowInvalid(true).build());
  st.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['New', 'Contacted', 'Scheduled', 'Attended', 'No-show', 'Cancelled'], true).setAllowInvalid(true).build());
  var tag = function (range, text, bg, fg) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(bg).setFontColor(fg).setBold(true).setRanges([range]).build();
  };
  var rules = [
    tag(pay, 'Pending check', '#FFF4D6', '#8A5A00'), tag(pay, 'Verified', '#E3F4D7', '#2E6B0E'), tag(pay, 'Rejected', '#FDE3E5', '#9B1C26'),
    tag(st, 'New', '#E8F0FE', '#1A57C4'), tag(st, 'Contacted', '#F3E8FD', '#6A2FA8'), tag(st, 'Scheduled', '#FFF4D6', '#8A5A00'),
    tag(st, 'Attended', '#E3F4D7', '#2E6B0E'), tag(st, 'No-show', '#FDE3E5', '#9B1C26'), tag(st, 'Cancelled', '#ECEFF1', '#607D8B')
  ];
  // whole row turns light green once payment is verified
  var data = sh.getRange(2, 1, rows - 1, heads.length), pc = String.fromCharCode(64 + col('Payment'));
  rules.push(SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + pc + '2="Verified"').setBackground('#F4FBEF').setRanges([data]).build());
  sh.setConditionalFormatRules(rules);
  sh.getRange(1, col('Payment')).setNote('Teachers: check the bank slip, then choose Verified or Rejected.');
  sh.getRange(1, col('Class date (staff)')).setNote('Fill in the class date after contacting the parent. Parents see it when they look up their phone number.');
  sh.getRange(1, col('Status')).setNote('New → Contacted → Scheduled → Attended / No-show. Cancelled hides it from the parent.');
}

// One-time setup for the 45/45/10 odds and the Consultant column (safe to run again).
function setupOddsAndConsultant() {
  ensureHeaders_('Spins'); ensureHeaders_('Parents');
  var sh = sh_('Prizes'), v = sh.getDataRange().getValues(), want = { 'Brain Test Analysis': 45, '90-Minute Trial Class': 45, 'Mystery Gift': 10 };
  var wc = v[0].map(String).indexOf('Weight');
  for (var i = 1; i < v.length; i++) if (want[String(v[i][0])] != null) sh.getRange(i + 1, wc + 1).setValue(String(want[String(v[i][0])]));
  styleSheets();
  console.log(JSON.stringify(publicPrizes_().prizes));
}

const { ctx, sheets } = require('./mock');
const call = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).t);
const get = a => JSON.parse(ctx.doGet({ parameter: { action: a } }).t);
let f = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) f++; };
get('prizes');
const sl = get('prize_slots');
ok(sl.ok && sl.max === 10 && sl.slots.length > 0, 'slots listed: ' + sl.slots.length);
ok(!sl.slots.some(s => ['2026-12-11', '2026-12-25', '2027-01-01', '2027-01-22'].includes(s.d)), 'holidays blocked');
ok(sl.slots.every(s => s.d >= '2026-12-08' && s.d <= '2027-01-31'), 'within 8 Dec – 31 Jan');
const tue = sl.slots.find(s => s.d === '2026-12-08'), sat = sl.slots.filter(s => s.d === '2026-12-12');
ok(tue && tue.t === '14:30' && tue.cls === 'English Class' && tue.clsZh === '英文班' && tue.left === 10, 'Tue English 2:30 ' + (tue && tue.label));
ok(sat.length === 4 && sat.map(s => s.cls).join() === 'Chinese Class,Bilingual Class,Bilingual Class,Chinese Class', 'Sat 4 classes');
ok(!sl.slots.some(s => s.d === '2026-12-10'), 'no Thursday');
// winners
function winner(ph, nk, prize) {
  const kids = Array.from({ length: nk }, (_, i) => ({ name: 'ZZ TEST ' + ph + '-' + i, gender: 'M', age: 6 }));
  const r = call({ action: 'event_register', phone: ph, parent: 'ZZ TEST ' + ph, consultant: 'ZZ Sales', kids, consent: true });
  call({ action: 'staff_set_prize', pin: 'test-staff', ref: r.ref, prize });
  return r.ref;
}
const A = winner('0121000001', 3, 1), B = winner('0121000002', 3, 1), B2 = winner('0121000005', 3, 1), C = winner('0121000003', 2, 1), D = winner('0121000004', 1, 2);
const slot = { date: '2026-12-12', time: '09:00' };
ok(call(Object.assign({ action: 'prize_book', phone: '0121000004', ref: D }, slot)).error === 'not_trial', 'mystery gift cannot book');
ok(call(Object.assign({ action: 'prize_book', phone: '0121000001', ref: A }, { date: '2026-12-25', time: '14:30' })).error === 'closed', 'holiday rejected');
ok(call(Object.assign({ action: 'prize_book', phone: '0121000001', ref: A }, { date: '2026-12-12', time: '10:00' })).error === 'closed', 'wrong time rejected');
let a = call(Object.assign({ action: 'prize_book', phone: '0121000001', ref: A }, slot));
ok(a.ok && a.booking.kids === 3 && a.booking.cls === 'Chinese Class', 'A books 3 kids ' + a.booking.ref);
ok(call(Object.assign({ action: 'prize_book', phone: '0121000002', ref: B }, slot)).ok && call(Object.assign({ action: 'prize_book', phone: '0121000005', ref: B2 }, slot)).ok, 'B + B2 book 3 kids each (9/10)');
let c = call(Object.assign({ action: 'prize_book', phone: '0121000003', ref: C }, slot));
ok(c.error === 'full' && c.left === 1, 'C (2 kids) refused, 1 seat left');
ok(get('prize_slots').slots.find(s => s.d === '2026-12-12' && s.t === '09:00').left === 1, 'seats left shown = 1');
ok(call({ action: 'event_register', phone: '0121000001', check: true }).booking.date === '2026-12-12', 'booking shown on lookup');
// reschedule A twice, third blocked
ok(call({ action: 'prize_book', phone: '0121000001', ref: A, date: '2026-12-15', time: '14:30' }).booking.changes === 1, 'A moves (1)');
ok(get('prize_slots').slots.find(s => s.d === '2026-12-12' && s.t === '09:00').left === 4, 'old slot freed');
ok(call({ action: 'prize_book', phone: '0121000001', ref: A, date: '2026-12-16', time: '15:00' }).booking.changes === 2, 'A moves (2)');
ok(call({ action: 'prize_book', phone: '0121000001', ref: A, date: '2026-12-19', time: '09:00' }).error === 'limit', 'third change blocked');
ok(sheets.Bookings.data.length - 1 === 3, 'only 3 booking rows');
console.log(f ? f + ' FAILED' : 'ALL PASSED');

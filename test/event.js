const { ctx, sheets } = require('./mock');
const call = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).t);
const get = a => JSON.parse(ctx.doGet({ parameter: { action: a } }).t);
let f = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) f++; };
// simulate the live sheet's demo prizes, then upgrade
const pz = get('prizes'); ok(pz.prizes.length === 3 && pz.prizes[0].en === 'Brain Test Analysis' && pz.prizes[0].worth === 'RM388', 'demo prizes upgraded: ' + pz.prizes.map(p => p.en + '/' + p.worth).join(', '));
ok(sheets.Prizes.data[0].includes('Worth'), 'Worth header added');
const kids = [{ name: 'ZZ TEST Kid', gender: 'F', age: 6 }];
ok(call({ action: 'event_register', phone: '0123456789', check: true }).found === false, 'check: not registered');
ok(call({ action: 'event_register', phone: '0123456789', parent: 'ZZ TEST', kids, consent: true }).error === 'consultant', 'needs consultant');
ok(call({ action: 'event_register', phone: '0123456789', parent: 'ZZ TEST', consultant: '   ', kids, consent: true }).error === 'consultant', 'blank consultant rejected');
ok(call({ action: 'event_register', phone: '0123456789', parent: 'ZZ TEST', consultant: 'ZZ Sales', kids }).error === 'consent', 'needs consent');
ok(call({ action: 'event_register', phone: '0123456789', parent: 'ZZ TEST', consultant: 'ZZ Sales', kids: [{ name: '', gender: 'F', age: 6 }], consent: true }).error === 'kids', 'needs kids');
let r = call({ action: 'event_register', phone: '012-345 6789', parent: 'ZZ TEST Parent', consultant: 'ZZ Sales', kids, consent: true });
ok(r.ok && /^SW\d{6}-001$/.test(r.ref) && r.index === -1 && r.spin.status === 'Registered', 'registered ' + r.ref);
let r2 = call({ action: 'event_register', phone: '0123456789', parent: 'Other', consultant: 'ZZ Sales', kids, consent: true });
ok(r2.already && r2.ref === r.ref && r2.parent.indexOf('***') > 0, 'one per phone, masked name');
ok(call({ action: 'event_pick', phone: '0123456789', ref: r.ref, prize: 0 }).error === 'unknown', 'parents can no longer choose their own prize');
ok(call({ action: 'event_spin', phone: '0123456789', ref: 'SW000000-001' }).error === 'notfound', 'wrong ref');
let p = call({ action: 'event_spin', phone: '0123456789', ref: r.ref });
const WH = ['Brain Test Analysis', '90-Minute Trial Class', 'Brain Test Analysis', '90-Minute Trial Class', 'Mystery Gift', '90-Minute Trial Class', 'Brain Test Analysis', 'Mystery Gift'];
ok(p.ok && p.slice >= 0 && p.slice < 8 && p.spin.prize === WH[p.slice] && p.spin.code, 'spin: slice ' + p.slice + ' = ' + p.spin.prize + ' ' + p.spin.code);
const days = p.spin.expires ? Math.round((new Date(p.spin.expires) - new Date(new Date().toISOString().slice(0, 10))) / 864e5) : 0;
ok(p.spin.prize === 'Mystery Gift' ? p.spin.expires === '' : days >= 59 && days <= 60, 'valid 60 days: ' + p.spin.expires);
let p2 = call({ action: 'event_spin', phone: '0123456789', ref: r.ref });
ok(p2.already && p2.spin.prize === p.spin.prize && p2.spin.code === p.spin.code, 'only one spin per parent');
// odds: 20000 draws ~ 45 / 45 / 10, and the wheel slice always matches the prize
const cnt = { 'Brain Test Analysis': 0, '90-Minute Trial Class': 0, 'Mystery Gift': 0 }; let mism = 0;
for (let i = 0; i < 20000; i++) { const d = ctx.drawSlice_(); const n = ['Brain Test Analysis', '90-Minute Trial Class', 'Mystery Gift'][d.idx]; cnt[n]++; if (WH[d.slice] !== n) mism++; }
ok(mism === 0, 'wheel slice always shows the drawn prize');
ok(Math.abs(cnt['Mystery Gift'] / 200 - 10) < 1 && Math.abs(cnt['Brain Test Analysis'] / 200 - 45) < 1.5 && Math.abs(cnt['90-Minute Trial Class'] / 200 - 45) < 1.5,
  'odds 45/45/10 (20000 draws): ' + Object.values(cnt).map(c => (c / 200).toFixed(1) + '%').join(' '));
const pub = ctx.publicPrizes_();
ok(pub.prizes.map(p => p.pct).join() === '45,45,10', 'page gets real odds: ' + pub.prizes.map(p => p.pct).join());
// consultant name is saved with the registration
const rc = call({ action: 'event_register', phone: '0177000001', parent: 'ZZ Cons', consultant: '  Ms Lim ', consent: true, kids: [{ name: 'K', gender: 'F', age: 6 }] });
const sp = sheets.Spins.data, hs = sp[0], last = sp[sp.length - 1];
ok(rc.ok && last[hs.indexOf('Consultant')] === 'Ms Lim', 'consultant saved in Spins');
const pa = sheets.Parents.data, hp = pa[0];
ok(pa.some(r => r[hp.indexOf('Phone')] === '60177000001' && r[hp.indexOf('Consultant')] === 'Ms Lim'), 'consultant saved in Parents');

const S = 'test-staff';
let L = call({ action: 'staff_spins', pin: 'test-view' });
ok(L.ok && !L.canEdit && L.spins.some(x => x.phone === '60123456789'), 'view pin can list');
ok(call({ action: 'staff_set_prize', pin: 'test-view', ref: r.ref, prize: 2 }).error === 'auth', 'view cannot change');
let s = call({ action: 'staff_set_prize', pin: S, ref: r.ref, prize: 2 });
ok(s.ok && s.spin.prize === 'Mystery Gift' && s.spin.expires === '' && s.spin.code === p.spin.code, 'teacher corrects to Mystery Gift, same code');
ok(call({ action: 'staff_redeem', pin: S, ref: r.ref }).ok, 'given');
ok(call({ action: 'staff_set_prize', pin: S, ref: r.ref, prize: 0 }).error === 'status_Used', 'cannot change after given');
ok(call({ action: 'staff_spins', pin: S, q: '012345' }).spins.length === 1 && call({ action: 'staff_spins', pin: S, q: 'nobody' }).spins.length === 0, 'search by phone');
ok(sheets.Kids.data.some(x => x[2] === 'ZZ TEST Kid'), 'kids saved in Kids tab');
console.log(f ? f + ' FAILED' : 'ALL PASSED');

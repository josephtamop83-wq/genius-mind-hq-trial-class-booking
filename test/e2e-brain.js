const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B = 'http://localhost:8765/', OUT = '/tmp/shots/';
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 400, height: 860 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const shot = n => pg.screenshot({ path: OUT + n + '.png', fullPage: true });
  async function reg(ph, kids) {
    await pg.goto(B); await pg.evaluate(() => localStorage.clear()); await pg.goto(B); await pg.waitForSelector('#phone'); await pg.waitForTimeout(300);
    await pg.fill('#phone', ph); await pg.click('#go'); await pg.waitForSelector('#parent');
    await pg.fill('#parent', 'ZZ TEST ' + ph);
    for (let i = 0; i < kids; i++) { if (i) await pg.click('#addkid'); await pg.fill(`[data-c="${i}"][data-k=name]`, 'ZZ Kid ' + i); await pg.selectOption(`select[data-c="${i}"][data-k=gender]`, 'F'); await pg.fill(`[data-c="${i}"][data-k=age]`, '7'); }
    await pg.check('#consent'); await pg.click('#reg'); await pg.waitForSelector('[data-pick]');
    await pg.click('[data-pick="0"]'); await pg.click('[data-pick="0"]'); await pg.waitForSelector('[data-cd]');
  }
  await reg('0139990001', 1); await pg.click('[data-cd="2026-12-08"]'); await pg.click('[data-slot="2026-12-08|10:30"]'); await pg.click('#book'); await pg.waitForSelector('.bk');
  console.log('A:', (await pg.locator('.bk').innerText()).replace(/\n/g, ' | '));
  await reg('0139990002', 2); await pg.click('[data-lang=zh]'); await pg.click('[data-cd="2026-12-08"]'); await shot('b1-brain-2kids');
  const dis = await pg.$$eval('[data-slot][disabled]', a => a.map(x => x.dataset.slot.split('|')[1]));
  console.log('disabled for 2 kids:', dis.join(' '));
  await pg.click('[data-slot="2026-12-08|11:00"]'); await pg.click('#book'); await pg.waitForSelector('.bk'); await shot('b2-brain-booked');
  console.log('B:', (await pg.locator('.bk').innerText()).replace(/\n/g, ' | '));
  console.log('errors', errs.length ? errs : 'none'); await br.close();
})();

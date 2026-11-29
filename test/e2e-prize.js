const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B = 'http://localhost:8765/', OUT = process.env.OUT || '/tmp/shots/';
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 400, height: 860 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const shot = n => pg.screenshot({ path: OUT + n + '.png', fullPage: true });
  await pg.goto(B); await pg.waitForSelector('#phone'); await pg.waitForTimeout(400);
  await pg.fill('#phone', '0129990001'); await pg.click('#go'); await pg.waitForSelector('#parent');
  await pg.fill('#parent', 'ZZ TEST Parent'); await pg.fill('[data-k=name]', 'ZZ Kid'); await pg.selectOption('select[data-k=gender]', 'F'); await pg.fill('[data-k=age]', '6'); await pg.check('#consent');
  await pg.click('#reg'); await pg.waitForSelector('[data-pick]');
  await pg.click('[data-pick="1"]'); await pg.click('[data-pick="1"]'); await pg.waitForSelector('[data-cd]'); await shot('p1-cal');
  await pg.click('[data-cf="English Class"]'); console.log('english days Dec', await pg.locator('[data-cd]:not([disabled])').count()); await shot('p1b-english');
  await pg.click('[data-cf=""]'); await pg.click('[data-cd="2026-12-12"]'); await shot('p1c-day'); await pg.click('[data-slot="2026-12-12|11:00"]'); await pg.click('#book'); await pg.waitForSelector('.bk'); await shot('p2-booked');
  await pg.click('[data-lang=zh]'); await shot('p3-booked-zh');
  await pg.click('#chg'); await pg.waitForSelector('[data-cd]'); await pg.click('[data-cd="2026-12-16"]'); await pg.click('[data-slot="2026-12-16|15:00"]'); await pg.click('#book'); await pg.waitForSelector('.bk');
  console.log('after change:', (await pg.locator('.bk').innerText()).replace(/\n/g, ' | '));
  await pg.reload(); await pg.waitForSelector('.bk'); console.log('reload keeps booking');
  console.log('errors', errs.length ? errs : 'none'); await br.close();
})();

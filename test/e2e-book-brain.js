const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B = 'http://localhost:8765/', OUT = '/tmp/shots/';
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 400, height: 860 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const shot = n => pg.screenshot({ path: OUT + n + '.png', fullPage: true });
  await pg.goto(B + 'book.html?type=brain'); await pg.waitForSelector('#phone'); await shot('q1-phone');
  await pg.fill('#phone', '0149990002'); await pg.click('#go'); await pg.waitForSelector('#parent');
  await pg.fill('#parent', 'ZZ TEST Paid'); await pg.fill('[data-c="0"][data-k=name]', 'ZZ Kid A'); await pg.fill('[data-c="0"][data-k=age]', '7');
  await pg.click('#addkid'); await pg.fill('[data-c="1"][data-k=name]', 'ZZ Kid B'); await pg.fill('[data-c="1"][data-k=age]', '9');
  await pg.check('#consent'); await shot('q2-details'); await pg.click('#next');
  await pg.waitForSelector('[data-cd]'); await pg.click('#next'); console.log('no date msg:', await pg.locator('.msg').innerText());
  await pg.click('[data-cd="2026-12-12"]'); console.log('disabled', (await pg.$$eval('[data-slot][disabled]', a => a.map(x => x.dataset.slot.split('|')[1]))).join(' ')); await pg.click('[data-slot="2026-12-12|11:30"]'); await shot('q3-date'); await pg.click('#next');
  await pg.waitForSelector('#slip', { state: 'attached' }); await pg.setInputFiles('#slip', '/tmp/slip.png'); await pg.waitForSelector('.drop img'); await shot('q4-pay');
  await pg.click('#next'); await pg.waitForSelector('.when2'); await shot('q5-done');
  console.log('done:', (await pg.locator('.when2').innerText()).replace(/\n/g, ' | '), '|', await pg.locator('.done-card').innerText().then(t => t.replace(/\n/g, ' ')));
  await pg.click('[data-lang=zh]'); await shot('q6-done-zh');
  console.log('errors', errs.length ? errs : 'none'); await br.close();
})();

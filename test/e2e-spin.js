const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const B = 'http://localhost:8765/', OUT = '/home/user/gma-hq/test/shots/';
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 400, height: 860 } });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const shot = n => pg.screenshot({ path: OUT + n + '.png', fullPage: true });
  await pg.goto(B); await pg.waitForSelector('#phone'); await pg.waitForTimeout(500); await shot('e1-phone');
  await pg.fill('#phone', '0123456789'); await pg.click('#go'); await pg.waitForSelector('#parent');
  await pg.click('#reg'); await shot('e2-form-err');
  await pg.fill('#parent', 'ZZ TEST Parent'); await pg.fill('[data-k=name]', 'ZZ Kid'); await pg.selectOption('select[data-k=gender]', 'M'); await pg.fill('[data-k=age]', '7'); await pg.check('#consent');
  await pg.click('#reg'); await pg.waitForSelector('[data-pick]'); await shot('e3-pick');
  await pg.click('[data-pick="1"]'); await shot('e4-sure'); await pg.click('[data-pick="1"]'); await pg.waitForSelector('.code'); await shot('e5-done');
  await pg.reload(); await pg.waitForSelector('.code'); await pg.click('[data-lang=zh]'); await shot('e6-reload-zh');
  await pg.goto(B + 'prizes.html'); await pg.fill('#pin', 'test-staff'); await pg.click('#login'); await pg.waitForSelector('.bc'); await shot('e7-prizes');
  await pg.click('[data-give]'); await pg.waitForSelector('[data-ungive]'); await shot('e8-given');
  await pg.goto(B + 'trial.html'); await pg.waitForTimeout(800); await shot('e9-trial');
  await pg.goto(B + 'spin.html'); await pg.waitForTimeout(800); console.log('spin.html ->', pg.url());
  console.log('errors', errs.length ? errs : 'none'); await br.close();
})();

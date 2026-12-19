import { chromium, webkit } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const out = 'qa-chrome-output';
await mkdir(out, { recursive: true });
const results = [];

for (const [engineName, engine] of [['chrome', chromium], ['webkit', webkit]]) {
  const browser = await engine.launch({ headless: true });
  for (const [language, path] of [['en', 'en/'], ['bg', '']]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:8765/v2/a/${path}`, { waitUntil: 'networkidle' });
    for (const [name, selector] of [['hero', '.hero-copy'], ['maldives', '#d-maldives .frame-cap'], ['borabora', '#d-borabora .frame-cap']]) {
      const rect = await page.locator(selector).evaluate(el => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: innerWidth - r.right, width: r.width, viewport: innerWidth };
      });
      const pass = Math.abs(rect.left - rect.right) <= 1;
      results.push({ engine: engineName, language, name, ...rect, pass });
      await page.locator(selector).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${out}/mobile-${engineName}-${language}-${name}.png` });
    }
    await page.close();
  }
  await browser.close();
}
await writeFile(`${out}/mobile-results.json`, JSON.stringify(results, null, 2));
console.log(results);
if (results.some(r => !r.pass)) process.exitCode = 1;

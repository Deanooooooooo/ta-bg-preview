import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const out = 'qa-chrome-output';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const checks = [];

for (const [name, url] of [
  ['candidate-en', 'http://127.0.0.1:8765/v2/a/en/'],
  ['candidate-bg', 'http://127.0.0.1:8765/v2/a/'],
  ['current-live', 'https://ta-bg.com/'],
]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400 && new URL(r.url()).origin === new URL(url).origin) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('#d-maldives .frame-pic img').first().waitFor({ state: 'attached' });
  for (const [id, progress] of [['d-maldives', .95], ['d-borabora', .02], ['d-borabora', .28], ['d-borabora', .98], ['d-kyoto', .03]]) {
    const data = await page.evaluate(({ id, progress }) => {
      const frame = document.getElementById(id);
      const target = window.scrollY + frame.getBoundingClientRect().top - (1 - progress) * window.innerHeight;
      window.scrollTo({ top: target, behavior: 'instant' });
      return target;
    }, { id, progress });
    await page.waitForTimeout(500);
    const state = await page.evaluate(id => {
      const f = document.getElementById(id), stage = f.querySelector('.stage'), pic = f.querySelector('.frame-pic'), img = pic.querySelector('img');
      return { scrollY, top: f.getBoundingClientRect().top, stageTop: stage.getBoundingClientRect().top,
        sticky: getComputedStyle(stage).position, mask: getComputedStyle(stage).maskImage,
        opacity: getComputedStyle(pic).opacity, transform: getComputedStyle(img).transform,
        imageReady: img.complete && img.naturalWidth > 0 };
    }, id);
    checks.push({ name, id, progress, target: data, state });
    await page.screenshot({ path: `${out}/${name}-${id}-${String(progress).replace('.', '')}.png` });
  }
  checks.push({ name, errors });
  await page.close();
}
await writeFile(`${out}/results.json`, JSON.stringify(checks, null, 2));
console.log(JSON.stringify(checks.filter(c => c.state).map(c => ({ page: c.name, id: c.id, p: c.progress, ...c.state }))));
await browser.close();
if (checks.some(c => c.errors?.length)) process.exitCode = 1;

// العدسة والفيلم في متصفح حقيقي: الكود المعروض كود الصفحة فعلاً، والقصّ يتبع الماوس.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.js';

let chromium, server, browser, url;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* غير موجود */ }
const opts = { skip: !chromium && 'Playwright غير موجود', timeout: 40000 };
before(async () => { if (!chromium) return; server = await serve(); url = `http://127.0.0.1:${server.address().port}/`; browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); });
after(async () => { await browser?.close(); server?.close(); });
const open = async (options = {}) => { const page = await (await browser.newContext({ viewport: { width: 1000, height: 640 }, ...options })).newPage(); await page.goto(url); await page.waitForSelector('html.ready'); return page; };
/** ينتظر حتى تتحقق الحالة: سرعة الرسم تختلف من جهاز إلى آخر. */
const until = async (check, what) => { for (let i = 0; i < 60; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 100)); } assert.fail(what); };
const clip = (page) => page.evaluate(() => document.getElementById('film').style.clipPath);

test('كود العنصر وقواعده من الصفحة نفسها', opts, async () => {
  const page = await open();
  const got = await page.evaluate(async () => { const f = await import('./film.js'), n = document.querySelector('.btn'); return { tag: f.openingTag(n), css: f.rulesFor(n) }; });
  assert.equal(got.tag, '<a class="btn" href="#work">');
  assert.match(got.css, /\.btn \{[^}]*border-radius: 999px/);
  assert.ok(!/\.bar/.test(got.css), 'لا تظهر قواعد لا تنطبق على العنصر');
  await page.close();
});

test('العدسة تتبع الماوس، وتصغر فوق الأزرار، وتختفي خارج الصفحة', opts, async () => {
  const page = await open({ reducedMotion: 'reduce' });
  const circle = async () => { const m = /M\s*([\d.-]+) ([\d.-]+)\s*a\s*([\d.]+)/.exec(await clip(page)); return m && { x: +m[1] + +m[3], r: +m[3] }; };
  await page.mouse.move(400, 300);
  await until(async () => { const c = await circle(); return c && Math.abs(c.x - 400) < 1 && c.r > 90; }, 'العدسة عند الماوس');
  const b = await page.locator('.hero .btn').boundingBox();
  await page.mouse.move(b.x + 40, b.y + 20);
  await until(async () => (await circle()).r < 60, 'صغيرة فوق الزر');
  await page.locator('#quick-open').hover();
  await until(async () => ((await circle())?.r ?? 0) < 6 || await page.evaluate(() => document.getElementById('film').style.visibility === 'hidden'), 'مختفية خارج الصفحة');
  await page.close();
});

test('الهاتف: مقبض العدسة يُسحب، والصفحة تكتمل', opts, async () => {
  const page = await open({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true });
  const at = () => page.locator('#knob').boundingBox();
  await page.evaluate(() => { const k = document.getElementById('knob'); k.setPointerCapture = () => {}; k.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 200, clientY: 500 })); k.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 260, clientY: 560 })); k.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 })); });
  await until(async () => { const z = await at(); return Math.abs(z.x + 26 - 260) < 3 && Math.abs(z.y + 26 - 560) < 3; }, 'العدسة حيث تُركت');
  // الفيلم أعلى من الشاشة بقليل من الجهتين، فخط المسح يكتمل حين يتجاوز أسفلها
  await until(async () => { const m = /M\s*0 ([\d.]+)/.exec(await clip(page)); return !m || m[1] - 780 * .16 >= 780; }, 'خط المسح وصل إلى آخر الشاشة');
  await page.close();
});

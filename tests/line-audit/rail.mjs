// The steps at the edge of the screen, one for each chapter:
//   a press on a step goes to the first scene of its chapter — with a finger on a phone (upright and on its side) and on a tablet,
//   with a pointer on a wide screen, and with the keys;
//   the page stays on that scene after the press;
//   a step takes 24px by 24px at the least where it is pressed, and no two steps are pressed in the same place;
//   nothing else that is pressed lies where a step is pressed;
//   a step has a name for a screen reader, it shows, and the Tab key comes to it;
//   the mark of a step is as large as was set for the screen: 10px by 3px on a phone held upright (16px for the step on stage),
//   12px by 3px on a phone on its side (28px for the step on stage), 12px by 2px on a wide screen (28px);
//   a finger that starts on a step can still move the page (the step does not take the touch away from the browser);
//   on a phone held upright the steps stand at the right edge, and the browser draws no scrollbar there: a browser on a desk draws
//   it over the page and takes the press (the page then moves by one screen, and the step is not pressed);
//   where the browser does draw its scrollbar (a wide screen, a phone on its side), no mark stands in the 15px at the edge: the scrollbar is drawn there, over the mark.
// It ends with an error when one of these is not so.
// Usage: node rail.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const PROBE = readFileSync(new URL('./rail.js', import.meta.url), 'utf8');
const only = process.argv.slice(3);
// Chromium without a GPU draws WebGL in software only when it is told to. The plain start is tried first.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
].filter((e) => !only.length || only.includes(e[0]));
// width, height, language, the kind of screen, pressed with a finger
const CASES = [
  [320, 568, 'ko', 'upright', true], [367, 608, 'ko', 'upright', true], [367, 608, 'en', 'upright', true], [390, 844, 'ko', 'upright', true], [820, 1180, 'ko', 'upright', true],
  // the cover screen of a folded phone, which is low for its width: the words of a scene are set snug there, and stand beside all of the steps
  [373, 513, 'ko', 'upright', true], [373, 513, 'en', 'upright', true],
  [667, 375, 'ko', 'side', true], [740, 360, 'ko', 'side', true], [844, 390, 'en', 'side', true], [932, 430, 'ko', 'side', true],
  [964, 544, 'ko', 'wide', true], [1440, 900, 'ko', 'wide', false], [1440, 900, 'en', 'wide', false],
];
const PRESS = 24; // the least a step takes where it is pressed, each way
const BAR = 15; // the width a browser on a desk takes at the edge for its scrollbar
// the least length and thickness of a mark, and the least length of the mark of the step on stage
const MARK = { upright: [10, 3, 16], side: [12, 3, 28], wide: [12, 2, 28] };
const say = (s) => process.stdout.write(s + '\n');
const first = (e) => String((e && e.message) || e).split('\n')[0];
// A load that does not end in time tells nothing about the page: a font or a script of another host was late.
// Such a run is made once more from its start, in a new context. The second time counts.
const SLOW = -1, slow = (e) => /^page\.(goto|reload): Timeout/.test(first(e));
let bad = 0, again = 0;
const twice = async (run, ...a) => { const n = await run(...a, true); if (n !== SLOW) return n; again++; return run(...a, false); };
const laps = (a, z) => Math.min(a.r, z.r) - Math.max(a.l, z.l) > 0.5 && Math.min(a.b, z.b) - Math.max(a.t, z.t) > 0.5;

async function steps(browser, engine, [w, h, lang, kind, finger], retry) {
  const id = `${engine} ${w}x${h} ${lang} (${kind}, ${finger ? 'a finger' : 'a pointer'})`, wrong = [];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: finger ? 2 : 1, isMobile: finger, hasTouch: finger, locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
  try {
    await ctx.addInitScript({ content: PROBE });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(first(e)));
    const press = (x, y) => (finger ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
    await page.goto(`${base}?lang=${lang}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
    await page.waitForTimeout(600);
    const stage = await page.evaluate(() => !!window.__stage && !document.documentElement.classList.contains('flat'));
    if (!stage) { say(`${id}: NOT THE PAGE THAT WAS MEANT — the stage is off`); return 1; }
    // the cookie notice is answered as a visitor answers it: its settings, then what the switches say
    for (const sel of ['#consentManage', '#consentPick']) {
      if (!(await page.evaluate(() => window.__asked()))) break;
      const q = await page.locator(sel).boundingBox();
      await press(q.x + q.width / 2, q.y + q.height / 2); await page.waitForTimeout(300);
    }
    if (await page.evaluate(() => window.__asked())) wrong.push('the cookie notice is still open after its answer');
    await page.waitForTimeout(500);

    const all = await page.evaluate(() => window.__steps()), chapters = await page.evaluate(() => window.__chapters());
    const [mw, mh, mc] = MARK[kind];
    if (all.length < 2 || all.length !== chapters) wrong.push(`${all.length} steps for ${chapters} chapters`);
    if (all.filter((s) => s.current).length !== 1) wrong.push(`${all.filter((s) => s.current).length} steps say they are on stage`);
    if (new Set(all.map((s) => s.name)).size !== all.length) wrong.push('two steps have the same name');
    for (const s of all) {
      const n = `step ${s.i + 1}`;
      if (!s.name) wrong.push(`${n} has no name`);
      if (!s.to) wrong.push(`${n} leads nowhere`);
      if (!s.shown) wrong.push(`${n} does not show`);
      if (!s.hit) wrong.push(`${n}: a press at its middle does not go to it`);
      if (!s.keys) wrong.push(`${n}: the Tab key does not come to it`);
      if (s.touch === 'none') wrong.push(`${n} takes the touch away from the browser (touch-action: none)`);
      if (s.box.w < PRESS - 0.01 || s.box.h < PRESS - 0.01) wrong.push(`${n} is pressed in ${+s.box.w.toFixed(1)}px by ${+s.box.h.toFixed(1)}px, less than ${PRESS}px by ${PRESS}px`);
      if (s.box.l < -0.5 || s.box.t < -0.5 || s.box.r > w + 0.5 || s.box.b > h + 0.5) wrong.push(`${n} is not all on the screen`);
      if (!s.markShown) wrong.push(`${n}: its mark does not show`);
      if (s.mark[0] < (s.current ? mc : mw) - 0.01 || s.mark[1] < mh - 0.01) wrong.push(`${n}: its mark is ${+s.mark[0].toFixed(1)}px by ${+s.mark[1].toFixed(1)}px, less than ${s.current ? mc : mw}px by ${mh}px`);
      for (const z of all) if (z.i > s.i && laps(s.box, z.box)) wrong.push(`${n} and step ${z.i + 1} are pressed in the same place`);
    }
    if (kind === 'upright') { const sb = await page.evaluate(() => window.__scrollbar()); if (sb !== 'none') wrong.push(`the browser draws its scrollbar (${sb}) at the edge where the steps are pressed`); }
    else for (const s of all) if (s.markEnd > w - BAR + 0.5) wrong.push(`step ${s.i + 1}: its mark ends ${+(w - s.markEnd).toFixed(1)}px from the edge, in the ${BAR}px where the browser draws its scrollbar`);
    const others = async (where) => { for (const o of await page.evaluate(() => window.__others())) for (const s of all) if (laps(s.box, o.box)) wrong.push(`on ${where}, "${o.who}" lies where step ${s.i + 1} is pressed`); };
    await others('the first scene');

    // each step is pressed in turn, the first one last: every press has to move the page
    for (const s of [...all.slice(1), all[0]]) {
      if (!s.to || !s.shown) continue;
      const was = await page.evaluate(() => ({ y: Math.round(scrollY), hits: window.__hits() }));
      await press(s.x, s.y);
      const came = await page.waitForFunction((to) => window.__scene().id === to, s.to, { timeout: 4000 }).then(() => true, () => false);
      if (!came) {
        // what the press did instead: whether the page heard it on a step, and where the document went
        const is = await page.evaluate(() => ({ id: window.__scene().id, y: Math.round(scrollY), hits: window.__hits() }));
        wrong.push(`a press on step ${s.i + 1} ("${s.name}") did not go to ${s.to}: the scene is ${is.id || 'none'} (${is.hits - was.hits} press came to a step; the document went from ${was.y} to ${is.y})`);
        continue;
      }
      await page.waitForTimeout(700);
      const now = await page.evaluate(() => window.__scene());
      if (now.id !== s.to) wrong.push(`after a press on step ${s.i + 1} the page did not stay on ${s.to}: it went on to ${now.id || 'none'}`);
      if (now.cur !== s.i) wrong.push(`after a press on step ${s.i + 1}, step ${now.cur + 1} says it is on stage`);
      await others(s.to);
    }
    // the keys: the step is given the focus and Enter is pressed
    const k = all[Math.min(2, all.length - 1)];
    if (k && k.to) {
      await page.evaluate((i) => document.querySelectorAll('#rail button')[i].focus(), k.i);
      await page.keyboard.press('Enter');
      const came = await page.waitForFunction((to) => window.__scene().id === to, k.to, { timeout: 4000 }).then(() => true, () => false);
      if (!came) wrong.push(`Enter on step ${k.i + 1} did not go to ${k.to}`);
    }
    for (const e of errs) wrong.push('page error: ' + e);
    say(`${id}: ${wrong.length}${wrong.length ? '' : ` (${all.length} steps pressed)`}`);
    if (wrong.length) say([...new Set(wrong)].slice(0, 30).map((x) => '     ' + x).join('\n'));
  } catch (e) {
    if (retry && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  } finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}
// a start of the engine in which the stage runs
const staged = async (type, tries) => {
  for (const args of tries) {
    const b = await type.launch({ args });
    let ok = false;
    try {
      const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage();
      await page.goto(`${base}?lang=ko`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
      ok = await page.evaluate(() => !!window.__stage && !document.documentElement.classList.contains('flat'));
      await ctx.close();
    } catch (e) { say(`the page did not open — ${first(e)}`); }
    if (ok) return b;
    await b.close();
  }
  return null;
};

for (const [name, type, tries] of ENGINES) {
  const browser = await staged(type, tries);
  if (!browser) { say(`${name}: the stage did not start (no WebGL here). The steps were not pressed.`); bad++; continue; }
  say(`== ${name} ${browser.version()}`);
  for (const c of CASES) bad += await twice(steps, browser, name, c);
  await browser.close();
}
say(`TOTAL ${bad} thing${bad === 1 ? '' : 's'} wrong with the steps; ${again} load${again === 1 ? '' : 's'} made once more`);
process.exit(bad ? 1 : 0);

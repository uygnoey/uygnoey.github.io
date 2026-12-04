// Runs the line audit (audit.js) in WebKit and in Chromium: seven widths, two languages, and the flat page;
// and, at three widths, the page as it will be on the day the next employer is joined.
// It ends with an error when one line breaks where it must not, when the page throws, or when the page under test
// is not the one that was meant (the stage did not start, the web fonts did not come).
// Usage: node run.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const AUDIT = readFileSync(new URL('./audit.js', import.meta.url), 'utf8');
const SIZES = [[320, 568], [367, 608], [390, 844], [820, 1180], [1024, 768], [1440, 900], [1600, 1000]];
const FLAT = [[367, 608], [1440, 900]]; // the page without the stage, as shown with reduced motion
const LANGS = ['ko', 'en'];
const PARTS = ['scenes', 'sheets', 'list', 'index'];
// On this day the employer of the day changes, and with it the words of the first screen, of two scenes and of two sheets.
const LATER = '2027-01-04', LATER_SIZES = [[320, 568], [367, 608], [1440, 900]], LATER_PARTS = ['scenes', 'sheets'];
const FONTS = ['Pretendard', 'DM Mono', 'Unbounded'];
// Chromium without a GPU draws WebGL in software only when it is told to. The plain start is tried first.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
];

async function open(browser, [w, h], lang, flat, at) {
  const phone = w < 700;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: flat ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
  await ctx.addInitScript({ content: AUDIT });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(String((e && e.message) || e)));
  await page.goto(`${base}?lang=${lang}${at ? '&at=' + at : ''}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
  await page.evaluate(() => window.__settle());
  await page.waitForTimeout(1200); // the numbers of GitHub come in, the labels of the stage are drawn
  const state = await page.evaluate(() => ({
    flat: document.documentElement.classList.contains('flat'), stage: !!window.__stage, lang: document.documentElement.lang, iw: innerWidth,
    fonts: [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))],
  }));
  return { ctx, page, errs, state };
}

let total = 0, fatal = 0;
const say = (s) => process.stdout.write(s + '\n');

const only = process.argv.slice(3);
for (const [name, type, tries] of ENGINES.filter((e) => !only.length || only.includes(e[0]))) {
  let browser = null;
  for (const args of tries) {
    const b = await type.launch({ args });
    let ok = false;
    try { const t = await open(b, [1440, 900], 'ko', false); ok = t.state.stage && !t.state.flat; await t.ctx.close(); }
    catch (e) { say(`${name}: the page did not open — ${String((e && e.message) || e).split('\n')[0]}`); }
    if (ok) { browser = b; break; }
    await b.close();
  }
  if (!browser) { say(`${name}: the stage did not start (no WebGL here). The 3D page was not read.`); fatal++; continue; }
  say(`== ${name} ${browser.version()}`);
  const jobs = [...SIZES.flatMap((s) => LANGS.map((l) => [s, l, false, ''])), ...FLAT.flatMap((s) => LANGS.map((l) => [s, l, true, ''])), ...LATER_SIZES.flatMap((s) => LANGS.map((l) => [s, l, false, LATER]))];
  for (const [size, lang, flat, at] of jobs) {
    const id = `${name} ${size[0]}x${size[1]} ${lang}${flat ? ' flat' : ''}${at ? ' on ' + at : ''}`;
    let t = null;
    try {
      t = await open(browser, size, lang, flat, at);
      const s = t.state, wrong = [];
      if (s.iw !== size[0]) wrong.push(`the page is ${s.iw} wide, not ${size[0]}`);
      if (s.lang !== lang) wrong.push(`the page is in "${s.lang}", not "${lang}"`);
      if (flat ? !s.flat : s.flat || !s.stage) wrong.push(flat ? 'the flat page was meant, the stage is on' : 'the stage is off');
      for (const f of FONTS) if (!s.fonts.some((x) => x.includes(f))) wrong.push(`the font ${f} did not come`);
      if (wrong.length) { say(`${id}: NOT THE PAGE THAT WAS MEANT — ${wrong.join('; ')}`); fatal++; continue; }
      let n = 0; const lines = [];
      for (const part of at ? LATER_PARTS : PARTS) {
        for (const r of await t.page.evaluate((p) => window.__collect(p), part)) {
          if (!r.flags.length) continue;
          n += r.flags.length; lines.push(`  [${r.name}]`, ...r.flags.slice(0, 40).map((f) => '     ' + f));
          if (r.flags.length > 40) lines.push(`     … +${r.flags.length - 40}`);
        }
      }
      for (const e of t.errs) { n++; lines.push('  page error: ' + e); }
      total += n; say(`${id}: ${n}`); if (lines.length) say(lines.join('\n'));
    } catch (e) { say(`${id}: FAILED TO RUN — ${String((e && e.message) || e).split('\n')[0]}`); fatal++; }
    finally { if (t) await t.ctx.close().catch(() => {}); }
  }
  await browser.close();
}

say(`TOTAL ${total} line${total === 1 ? '' : 's'} to fix; ${fatal} run${fatal === 1 ? '' : 's'} that did not read the page`);
process.exit(total || fatal ? 1 : 0);

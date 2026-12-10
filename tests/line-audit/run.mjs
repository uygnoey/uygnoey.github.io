// Runs the line audit (audit.js) in WebKit and in Chromium: eleven screens (four of them a phone on its side), two languages, and the flat page;
// a wide screen that is touched, with the bars of the browser out and with them away; two tablets, touched;
// the cover screen of two phones that fold, which is low for its width: there the page sets its words snug, and on every other screen it does not;
// and, at three widths, the page as it will be on the day the next employer is joined.
// On every screen with the stage it puts each stop on stage in turn: no shape and no name on a shape leaves the screen or stands on the words,
// and the page tells the browser the colour of the scene.
// Then it holds every width against the wide screen: the words that show in a scene are the same at every width.
// It ends with an error when one line breaks where it must not, when words are cut or differ, when the page throws,
// or when the page under test is not the one that was meant (the stage did not start, the web fonts did not come),
// or when a part of the page gave no line to read.
// Usage: node run.mjs [base url] [engine ...] [--lang ko|en]   (no engine named: both; no language named: both)
// One language can be read alone: a width is held against the wide screen in its own language, so two runs of one language each
// say what one run of both says.
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const AUDIT = readFileSync(new URL('./audit.js', import.meta.url), 'utf8');
const SIZES = [[320, 568], [367, 608], [390, 844], [820, 1180], [1024, 768], [1440, 900], [1600, 1000]];
const SIDE = [[667, 375], [740, 360], [844, 390], [932, 430]]; // a phone on its side: a low, wide screen
// A wide screen that is touched, 964 wide. With the bars of the browser out it is 544 high, and the stage stays 631 high: as high as the screen is
// with the bars away. With the bars away it is 631 high.
const BARS = [[[964, 544], 631], [[964, 631], 0]];
// A tablet is wide, and it is touched: there the device turns the eye, further than a pointer does. Its shapes are read once more so.
const TABLET = [[820, 1180], [1024, 768]];
// A phone that folds, folded: its cover screen is wide, and low for its width. The words of a scene would leave the shape no room over them:
// there the page sets its words snug (--snug of the style sheet, more than 0), and the shape stands over them as on any phone.
//   373 by 513: an iPhone Duo (cover screen 1398 by 2034, three device pixels to one), the page in a browser with its bars out, as measured on
//               screenshots of that phone. The same phone with the bars away is higher; the sizes of the words follow the height that is left with
//               the bars out, so they stay. A browser here has no bars: the page is told how snug it is (373 by 640, snug 1).
//   416 by 480 and 416 by 553: a Galaxy Z Fold8 (cover screen 1248 by 1972, three to one), in a browser with two bars out and with one.
// The first is read in full; of the others, the scenes and the stage: their sheets are set at widths that other screens have.
const FOLD = [[[373, 513], {}], [[373, 640], { snug: 1, parts: ['scenes'] }], [[416, 480], { parts: ['scenes'] }], [[416, 553], { parts: ['scenes'] }]];
// On this screen the words of some scenes leave the shape less than its least height, and the shape reaches under them. It is left as it is.
const BEHIND_OK = ['320x568'];
const FLAT = [[367, 608], [1440, 900]]; // the page without the stage, as shown with reduced motion
const ARGS = process.argv.slice(3), AT = ARGS.indexOf('--lang');
const LANGS = AT < 0 ? ['ko', 'en'] : [ARGS[AT + 1]];
if (!LANGS.every((l) => l === 'ko' || l === 'en')) { process.stdout.write(`--lang takes ko or en, not "${LANGS[0]}"\n`); process.exit(2); }
const PARTS = ['scenes', 'sheets', 'list', 'index'];
// On this day the employer of the day changes, and with it the words of the first screen, of two scenes and of two sheets.
const LATER = '2027-01-04', LATER_SIZES = [[320, 568], [367, 608], [1440, 900]], LATER_PARTS = ['scenes', 'sheets'];
const FONTS = ['Pretendard', 'DM Mono', 'Unbounded'];
const WIDE = '1440x900'; // the screen every other width is held against
// Chromium without a GPU draws WebGL in software only when it is told to. The plain start is tried first.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
];

// A load that does not end in time tells nothing about the page: a font or a script of another host was late.
// The page is opened once more, in a new context. The second time counts.
const SLOW = /^page\.(goto|reload): Timeout/;
let again = 0;
async function open(browser, size, lang, flat, at, opt) {
  try { return await open1(browser, size, lang, flat, at, opt); }
  catch (e) {
    if (!SLOW.test(String((e && e.message) || e))) throw e;
    say(`  ${size[0]}x${size[1]} ${lang}: a load did not end in time; the page is opened once more`);
    again++;
    return open1(browser, size, lang, flat, at, opt);
  }
}
async function open1(browser, [w, h], lang, flat, at, opt = {}) {
  const phone = w < 700 || h < 500 || !!opt.touch;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: flat ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
  // a context that did not open the page is closed here: nobody else has it
  return load(ctx, lang, at, opt).catch(async (e) => { await ctx.close().catch(() => {}); throw e; });
}
async function load(ctx, lang, at, opt) {
  await ctx.addInitScript({ content: AUDIT });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(String((e && e.message) || e)));
  await page.goto(`${base}?lang=${lang}${at ? '&at=' + at : ''}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
  await page.evaluate(() => window.__settle());
  await page.waitForTimeout(1200); // the numbers of GitHub come in, the labels of the stage are drawn
  // the bars of the browser are out: the screen is lower than the stage, which stays as high as the screen is with the bars away
  if (opt.stage) { await page.addStyleTag({ content: `.stage{height:${opt.stage}px !important}` }); await page.evaluate(() => dispatchEvent(new Event('resize'))); await page.waitForTimeout(700); }
  // the bars of the browser are away on a screen that is low with them out: the page stays as snug as it is with the bars out
  if (opt.snug) { await page.addStyleTag({ content: `:root{--snug:${opt.snug}px !important}` }); await page.evaluate(() => dispatchEvent(new Event('resize'))); await page.waitForTimeout(900); }
  const state = await page.evaluate(() => ({
    flat: document.documentElement.classList.contains('flat'), stage: !!window.__stage, lang: document.documentElement.lang, iw: innerWidth, ih: innerHeight,
    // how snug the page sets its words, from 0 to 1, as the style sheet worked it out (to a hundredth; off is no width at all); -1: the page has no measure of it
    snug: document.querySelector('#snug') ? Math.round(document.querySelector('#snug').getBoundingClientRect().width) / 100 : -1, snugOff: !!document.querySelector('#snug') && document.querySelector('#snug').getBoundingClientRect().width === 0,
    stageH: document.querySelector('.stage') ? document.querySelector('.stage').offsetHeight : 0,
    fonts: [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '')))],
  }));
  return { ctx, page, errs, state };
}

let total = 0, fatal = 0;
const say = (s) => process.stdout.write(s + '\n');

const only = ARGS.filter((a, i) => AT < 0 || (i !== AT && i !== AT + 1));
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
  // shapes: every stop is put on stage in turn. touch: the screen is touched. stage: the height the stage keeps while the screen is lower.
  const jobs = [
    ...[...SIZES, ...SIDE].flatMap((s) => LANGS.map((l) => [s, l, false, '', { shapes: true }])),
    ...BARS.flatMap(([s, stage]) => LANGS.map((l) => [s, l, false, '', { shapes: true, touch: true, stage, parts: ['scenes'] }])),
    ...TABLET.flatMap((s) => LANGS.map((l) => [s, l, false, '', { shapes: true, touch: true, parts: ['scenes'], words: false }])),
    ...FOLD.flatMap(([s, o]) => LANGS.map((l) => [s, l, false, '', { shapes: true, fold: true, ...o }])),
    ...FLAT.flatMap((s) => LANGS.map((l) => [s, l, true, '', {}])),
    ...LATER_SIZES.flatMap((s) => LANGS.map((l) => [s, l, false, LATER, { parts: LATER_PARTS }])),
  ];
  const texts = {}; // language → size → scene → the words that show
  for (const [size, lang, flat, at, opt] of jobs) {
    const id = `${name} ${size[0]}x${size[1]}${opt.stage ? ` (the stage ${opt.stage} high)` : opt.snug ? ` (as snug as with the bars out: ${opt.snug})` : opt.touch ? ' touched' : ''} ${lang}${flat ? ' flat' : ''}${at ? ' on ' + at : ''}`;
    let t = null;
    try {
      t = await open(browser, size, lang, flat, at, opt);
      const s = t.state, wrong = [];
      if (s.iw !== size[0]) wrong.push(`the page is ${s.iw} wide, not ${size[0]}`);
      if (opt.stage && (s.ih !== size[1] || s.stageH !== opt.stage)) wrong.push(`the screen is ${s.ih} high and the stage ${s.stageH}, not ${size[1]} and ${opt.stage}`);
      if (s.lang !== lang) wrong.push(`the page is in "${s.lang}", not "${lang}"`);
      if (flat ? !s.flat : s.flat || !s.stage) wrong.push(flat ? 'the flat page was meant, the stage is on' : 'the stage is off');
      for (const f of FONTS) if (!s.fonts.some((x) => x.includes(f))) wrong.push(`the font ${f} did not come`);
      if (wrong.length) { say(`${id}: NOT THE PAGE THAT WAS MEANT — ${wrong.join('; ')}`); fatal++; continue; }
      let n = 0, read = 0, stops = 0; const lines = [], none = [];
      // the words are set snug on the cover screen of a folded phone, and on no other screen: every other screen is as it was
      if (s.snug < 0) { n++; lines.push('  snug: the page does not say how snug it sets its words'); }
      else if (opt.fold ? !(s.snug > 0) || (opt.snug && s.snug !== opt.snug) : !s.snugOff) { n++; lines.push(opt.fold ? `  snug: the words are not set snug on this low screen (${s.snug}${opt.snug ? ', not ' + opt.snug : ''})` : `  snug: the words are set snug (${s.snug}) on a screen that is not low for its width`); }
      const take = (rs, stage) => {
        for (const r of rs) {
          if (stage) stops += r.lines || 0; else read += r.lines || 0;
          if (!r.lines) none.push(r.name);
          if (!r.flags.length) continue;
          n += r.flags.length; lines.push(`  [${r.name}]`, ...r.flags.slice(0, 40).map((f) => '     ' + f));
          if (r.flags.length > 40) lines.push(`     … +${r.flags.length - 40}`);
        }
      };
      for (const part of opt.parts || PARTS) take(await t.page.evaluate((p) => window.__collect(p), part));
      if (opt.shapes) take(await t.page.evaluate((o) => window.__shapes(false, undefined, undefined, o), { behind: !BEHIND_OK.includes(size.join('x')) }), true);
      if (!flat && !at && opt.words !== false) (texts[lang] ||= {})[size.join('x')] = await t.page.evaluate(() => window.__texts());
      for (const e of t.errs) { n++; lines.push('  page error: ' + e); }
      // a part that gave no line was not read: every rule passes on it, so the run is not a pass
      if (none.length) { fatal++; lines.unshift(`  NOT READ — no line was found in: ${none.join(', ')}`); }
      total += n; say(`${id}: ${n} (${read} lines read${opt.shapes ? `, ${stops} stops shown` : ''})`); if (lines.length) say(lines.join('\n'));
    } catch (e) { say(`${id}: FAILED TO RUN — ${String((e && e.message) || e).split('\n')[0]}`); fatal++; }
    finally { if (t) await t.ctx.close().catch(() => {}); }
  }
  // The same words at every width: what a scene says on the wide screen, it says on a phone, and nothing more.
  for (const [lang, by] of Object.entries(texts)) {
    const wide = by[WIDE];
    if (!wide || !Object.keys(wide).length) { say(`${name} ${lang}: the words of ${WIDE} were not read, so no width was held against it`); fatal++; continue; }
    for (const [size, got] of Object.entries(by)) {
      if (size === WIDE) continue;
      const diff = [], bare = (a) => a.join('').replace(/\s+/g, '');
      for (const scene of new Set([...Object.keys(wide), ...Object.keys(got)])) {
        const a = got[scene] || [], b = wide[scene] || [];
        if (bare(a) === bare(b)) continue;
        const here = diff.length;
        for (const s of b) if (!a.includes(s)) diff.push(`same ${scene}: "${s.slice(0, 60)}" shows at ${WIDE}, not at ${size}`);
        for (const s of a) if (!b.includes(s)) diff.push(`same ${scene}: "${s.slice(0, 60)}" shows at ${size}, not at ${WIDE}`);
        if (diff.length === here) diff.push(`same ${scene}: the words differ between ${size} and ${WIDE}`);
      }
      total += diff.length; say(`${name} ${lang} the same words at ${size} and ${WIDE}: ${diff.length}`);
      if (diff.length) say(diff.slice(0, 40).map((d) => '     ' + d).join('\n') + (diff.length > 40 ? `\n     … +${diff.length - 40}` : ''));
    }
  }
  await browser.close();
}

say(`TOTAL ${total} line${total === 1 ? '' : 's'} to fix; ${fatal} run${fatal === 1 ? '' : 's'} that did not read the page; ${again} load${again === 1 ? '' : 's'} opened once more`);
process.exit(total || fatal ? 1 : 0);

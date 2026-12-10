// The edges of the screen, as Safari reads them (edges.js): what stands at an edge of the page, and which colour Safari takes from it for its own bar.
//   On a phone Safari has a bar along the bottom. The words of a scene lie along that edge, with the colour of the page as their background colour,
//   too thin to see: WebKit reads the colour of the scene there, at every scene. That is the condition every edge with a bar is held to:
//   the edge is a fixed element that WebKit takes for it, and the colour comes from its background colour and is the colour of the scene.
//   On a phone that is folded out the bar of Safari lies along the top, as on a tablet. The top edge is read there in every scene, at both heights
//   of that screen: with the bars of the browser out, and with them away.
//   The top edge has a rule of its own: where the bar lies along the top, Safari reads the edge only until the visitor first touches the page, and
//   keeps what it read. So the page is read as it starts, with the cookie notice up and nothing touched: the top edge is the strip that lies there
//   for that reading, and it gives the colour of the page. After that, in every scene, such a Safari holds the colour of the scene or holds nothing
//   (then its own bar lies over the page): never the colour of another scene. The strip goes when the colour changes after a touch, and not before.
//   The list of what lies under a point is made by hand while the notice is up; at the edges that are read it is held against the list of the browser
//   once, with the notice gone.
// It ends with an error when an edge does not meet the condition, when the page throws, or when the stage does not start.
// Usage: node edges.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const PROBE = readFileSync(new URL('./edges.js', import.meta.url), 'utf8');
const only = process.argv.slice(3);
// A phone that is folded out is 964 wide and is touched. With the bars of the browser out it is 544 high, and the stage stays 631 high: as high as
// the screen is with the bars away. A phone: Safari has its bar along the bottom there, and the status bar along the top.
// The same phone folded has a cover screen that is low for its width, 373 by 513 with the bars of a browser out: a bar lies along the top there, or
// along the bottom, so both edges are read. The words of a scene are set snug on that screen, and still lie along the bottom edge.
const CASES = [
  { size: [964, 544], stage: 631, sides: ['top'], what: 'folded out, the bars out' },
  { size: [964, 631], stage: 0, sides: ['top'], what: 'folded out, the bars away' },
  { size: [390, 844], stage: 0, sides: ['top', 'bottom'], what: 'a phone' },
  { size: [373, 513], stage: 0, sides: ['top', 'bottom'], what: 'a folded phone, the bars out' },
];
// Chromium without a GPU draws WebGL in software only when it is told to. The plain start is tried first.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
].filter((e) => !only.length || only.includes(e[0]));
const say = (s) => process.stdout.write(s + '\n');
const first = (e) => String((e && e.message) || e).split('\n')[0];
let bad = 0;

const open = async (browser, c) => {
  const [w, h] = c.size;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' });
  try {
    await ctx.addInitScript({ content: PROBE });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', (e) => errs.push(first(e)));
    await page.goto(base + '?lang=ko', { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
    // the bars of the browser are out: the screen is lower than the stage, which stays as high as the screen is with the bars away
    if (c.stage) { await page.addStyleTag({ content: '.stage{height:' + c.stage + 'px !important}' }); await page.evaluate(() => dispatchEvent(new Event('resize'))); }
    return { ctx, page, errs };
  } catch (e) { await ctx.close().catch(() => {}); throw e; }
};
const staged = (page) => page.evaluate(() => !!window.__stage && !document.documentElement.classList.contains('flat'));
const asked = (page) => page.evaluate(() => { const d = document.querySelector('#consent'); return !!(d && d.open); });
// the condition: a fixed element that WebKit takes for the edge, whose background colour gives the colour of the scene
const meets = (e, end) => e.kind === 'IsCandidate' && e.how === 'background' && e.colour === end;
const tell = (e) => (e.container || 'nothing') + ' [' + (e.kind || '-') + '] and gives ' + (e.colour || 'no colour') + ' (' + e.how + ')';

for (const [name, type, tries] of ENGINES) {
  let browser = null;
  for (const a of tries) {
    const b = await type.launch({ args: a });
    let ok = false;
    try { const { ctx, page } = await open(b, CASES[0]); ok = await staged(page); await ctx.close(); }
    catch (e) { say(name + ': the page did not open — ' + first(e)); }
    if (ok) { browser = b; break; }
    await b.close();
  }
  if (!browser) { say(name + ': the stage did not start (no WebGL here). The edges were not read.'); bad++; continue; }
  say('== ' + name + ' ' + browser.version());
  for (const c of CASES) {
    const at = c.size[0] + 'x' + c.size[1] + ' (' + c.what + ')', vh = c.stage || 0, sides = c.sides, flags = [];
    let ctx = null, note = '';
    try {
      const o = await open(browser, c), page = o.page;
      ctx = o.ctx;
      if (!(await staged(page))) throw new Error('the stage is off');
      // The page as it starts: the screen of the start is gone, the cookie notice is up, nothing is touched. What is read now is all that a Safari
      // that reads the top edge once will ever read.
      await page.waitForFunction(() => !document.querySelector('.boot'), null, { timeout: 15000 });
      await page.waitForTimeout(300);
      const start = await page.evaluate(({ vh, sides }) => {
        const d = document.querySelector('#consent');
        return { asked: !!(d && d.open), end: window.__stage.world.end, once: window.__edges({ vh, sides, as: 'once' }).edges, again: window.__edges({ vh, sides, as: 'again' }).edges };
      }, { vh, sides });
      if (!start.asked) flags.push('at the start: the cookie notice was not up, so the page was not read as a visitor first gets it');
      if (!(meets(start.once.top, start.end) && start.once.top.id === 'brim')) flags.push('at the start, with the cookie notice up: the top edge is ' + tell(start.once.top) + '; the strip of the top edge was to give ' + start.end);
      // the cookie notice is answered as a visitor answers it: its settings, then what the switches say
      for (const sel of ['#consentManage', '#consentPick']) { if (!(await asked(page))) break; await page.locator(sel).click(); await page.waitForTimeout(300); }
      if (await asked(page)) throw new Error('the cookie notice took no answer');
      await page.waitForTimeout(500);
      const order = await page.evaluate((vh) => window.__edgesOrder(vh), vh);
      for (const [side, v] of Object.entries(order)) if (sides.includes(side) && v.hand !== v.browser) flags.push('the probe: at the ' + side + ' edge the topmost element is ' + (v.hand || 'nothing') + ' by hand, and ' + (v.browser || 'nothing') + ' to the browser');
      // every stop of the stage in turn
      const rows = await page.evaluate(async ({ vh, sides }) => {
        const st = window.__stage, W = st.world, S = (ms) => new Promise((r) => setTimeout(r, ms)), frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((r) => requestAnimationFrame(r)); };
        const held = () => getComputedStyle(document.documentElement).getPropertyValue('--page').trim(), out = [];
        for (let k = 0; k < st.stops.length; k++) {
          st.goTo(k); W.snap(); await frames(2);
          for (let i = 0; i < 80 && held() !== W.end; i++) await S(50);
          await frames(2);
          out.push({ id: st.stops[k].id, end: W.end, held: held(), brim: !!document.querySelector('#brim'), again: window.__edges({ vh, sides, as: 'again' }).edges, once: window.__edges({ vh, sides, as: 'once', canTop: false }).edges });
        }
        st.goTo(0); W.snap(); await frames(2);
        return out;
      }, { vh, sides });
      let turned = false, own = 0;
      for (const r of rows) {
        if (r.held !== r.end) flags.push(r.id + ': the page holds the colour ' + (r.held || 'none') + ', the scene turns to ' + r.end);
        for (const side of sides) if (!meets(r.again[side], r.end)) flags.push(r.id + ': the ' + side + ' edge is ' + tell(r.again[side]) + '; the scene turns to ' + r.end);
        const o = r.once.top;
        if (o.container && o.colour !== r.end) flags.push(r.id + ': a Safari that reads the top edge once keeps ' + o.colour + ' of ' + o.container + ' over a scene of ' + r.end);
        if (!o.container) own++;
        if (r.end !== start.end) turned = true;
        if (turned && r.brim) flags.push(r.id + ': the strip of the top edge is still there after the colour of the scene changed');
        if (!turned && !r.brim) flags.push(r.id + ': the strip of the top edge is gone before the colour of the scene changed');
      }
      if (!rows.length) flags.push('no stop was read');
      for (const e of o.errs) flags.push('the page threw: ' + e);
      note = rows.length + ' scenes read at ' + sides.join(' and ') + '; a Safari that reads the top once holds the colour of the scene in ' + (rows.length - own) + ' and lays its own bar in ' + own;
    } catch (e) { flags.push('FAILED TO RUN — ' + first(e)); } finally { if (ctx) await ctx.close().catch(() => {}); }
    say(name + ' ' + at + ': ' + flags.length + (note ? ' (' + note + ')' : ''));
    for (const f of flags.slice(0, 40)) say('     ' + f);
    if (flags.length > 40) say('     … and ' + (flags.length - 40) + ' more');
    bad += flags.length;
  }
  await browser.close();
}
say('TOTAL ' + bad + ' edge' + (bad === 1 ? '' : 's') + ' that Safari does not read as the colour of the scene');
process.exit(bad ? 1 : 0);

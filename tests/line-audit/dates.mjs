// What the page says about the employers, on three days:
//   today;
//   3 January 2027, the day before the next employer is joined;
//   4 January 2027, the day of joining.
// On each of them the first screen names the employer of the day (and the one to come), and every employer has a scene of one size,
// with its period written with its months and with the control that opens the list of its projects, all of it on the screen.
// The list that the control opens has as many projects as the control says.
// And the day cannot be set from outside on the site itself: `?at=` is taken by a local copy, not by the site.
// The address where the preview of the site stood sends its readers on to the site, in the language that they asked for.
// It ends with an error when one of these is not so.
// Usage: node dates.mjs [base url] [engine ...]   (no engine named: both)
//        node dates.mjs --want [page file]        (prints what is expected of the page, and starts no browser)
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2), args = argv.filter((a) => a !== '--want'), asked = argv.includes('--want');
const base = ((!asked && args[0]) || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const only = args.slice(1);
const PROBE = readFileSync(new URL('./dates.js', import.meta.url), 'utf8');
const html = readFileSync(asked && args[0] ? args[0] : new URL('../../index.html', import.meta.url), 'utf8');
const say = (s) => process.stdout.write(s + '\n');
const first = (e) => String((e && e.message) || e).split('\n')[0];
// A load that does not end in time tells nothing about the page: a font or a script of another host was late.
// Such a run is made once more from its start, in a new context. The second time counts.
const SLOW = -1, slow = (e) => /^page\.(goto|reload): Timeout/.test(first(e));
let again = 0;
const twice = async (run, ...a) => { const n = await run(...a, true); if (n !== SLOW) return n; again++; return run(...a, false); };

// the data of the page, read the way scripts/build-seo.mjs reads it
const grab = (name) => {
  const start = html.indexOf(`const ${name} = {`);
  if (start < 0) throw new Error(`${name} not found in index.html`);
  let depth = 0, i = html.indexOf('{', start);
  for (; i < html.length; i++) { if (html[i] === '{') depth++; else if (html[i] === '}' && --depth === 0) break; }
  return html.slice(html.indexOf('{', start), i + 1);
};
const E = Function(`return (${grab('DATA')})`)().experience;
const L = (v, lang) => (v && typeof v === 'object' && !Array.isArray(v) && ('ko' in v || 'en' in v) ? v[lang] || v.ko || '' : v || '');
const flatten = (s) => String(s).replace(/\s+/g, ' ').trim();

// The words of the owner for these days: until 4 January 2027 the employer is Oprimed and BioNexus is to come; from that day on it is BioNexus.
const BEFORE = { now: 'Oprimed', next: 'BioNexus' }, AFTER = { now: 'BioNexus', next: null }, JOINED = '2027-01-04';
const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10); // the day in Korea, as the page takes it
const DAYS = [{ at: null, ...(today < JOINED ? BEFORE : AFTER) }, { at: '2027-01-03', ...BEFORE }, { at: JOINED, ...AFTER }];
const WORDS = { ko: { live: '재직중', soon: '예정', joining: '합류 예정' }, en: { live: 'Current', soon: 'Upcoming', joining: 'Joining' } };
const want = (lang, day) => {
  const of = (name) => {
    if (!name) return null;
    const i = E.findIndex((e) => L(e.name, 'en') === name);
    if (i < 0) throw new Error(`the data has no employer named ${name}`);
    return { id: 'exp-' + i, name: flatten(L(E[i].name, lang)), since: E[i].period.split(' —')[0] };
  };
  return {
    words: WORDS[lang], now: of(day.now), next: of(day.next),
    jobs: E.map((e, i) => ({ id: 'exp-' + i, name: flatten(L(e.name, lang)), period: e.period, projects: (Array.isArray(e.projects) ? e.projects : L(e.projects, lang) || []).map(flatten) })),
  };
};
// width, height, language, the page without the stage, the day
const CASES = [
  ...DAYS.flatMap((d) => ['ko', 'en'].map((l) => [367, 608, l, false, d])),
  ...[DAYS[0], DAYS[2]].flatMap((d) => ['ko', 'en'].map((l) => [320, 568, l, false, d])),
  [1440, 900, 'ko', false, DAYS[2]],
  [367, 608, 'ko', true, DAYS[2]],
];
if (asked) { say(JSON.stringify(CASES.map(([w, h, lang, flat, d]) => ({ w, h, lang, flat, at: d.at, want: want(lang, d) })))); process.exit(0); }

const { chromium, webkit } = await import('playwright');
// Chromium without a GPU draws WebGL in software only when it is told to. The plain start is tried first.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
].filter((e) => !only.length || only.includes(e[0]));
let bad = 0;

const context = (browser, w, h, lang, flat) => {
  const phone = w < 700;
  return browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: flat ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
};
const open = async (ctx, url) => {
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', (e) => errs.push(first(e)));
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
  await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]));
  await page.waitForTimeout(900); // the page sets its lines again when the fonts have come
  return { page, errs };
};

// 1. The page on a day.
async function day(browser, name, [w, h, lang, flat, d], again) {
  const id = `${name} ${w}x${h} ${lang}${flat ? ' flat' : ''}, ${d.at || 'today'}`, wrong = [];
  const ctx = await context(browser, w, h, lang, flat);
  try {
    await ctx.addInitScript({ content: PROBE });
    const { page, errs } = await open(ctx, `${base}?lang=${lang}${d.at ? '&at=' + d.at : ''}`);
    const is = await page.evaluate(() => ({ flat: document.documentElement.classList.contains('flat'), stage: !!window.__stage, lang: document.documentElement.lang, iw: innerWidth }));
    if (is.iw !== w) wrong.push(`the page is ${is.iw} wide, not ${w}`);
    if (is.lang !== lang) wrong.push(`the page is in "${is.lang}", not "${lang}"`);
    if (flat ? !is.flat : is.flat || !is.stage) wrong.push(flat ? 'the flat page was meant, the stage is on' : 'the stage is off');
    if (!wrong.length) wrong.push(...await page.evaluate((x) => window.__dates(x), { ...want(lang, d), stage: !flat }));
    wrong.push(...errs.map((e) => 'page error: ' + e));
    say(`${id}: ${wrong.length ? 'WRONG —\n   ' + wrong.join('\n   ') : 'ok'}`);
  } catch (e) {
    if (again && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}

// 2. Who may set the day. The local page is given under the address of the real site, as the cookie check gives it; nothing is asked of
//    the real site, and nothing is sent to the statistics.
async function setting(browser, name, again) {
  const id = `${name} the day from outside`, wrong = [], far = '2030-01-01';
  const days = (Math.floor((Date.UTC(2030, 0, 1) - Date.UTC(2016, 11, 1)) / 864e5) + 1).toLocaleString('en-US'); // what the first screen counts on that day
  const ctx = await context(browser, 367, 608, 'ko', false);
  try {
    await ctx.addInitScript({ content: PROBE });
    await ctx.route(/^https?:\/\/[^/]*(googletagmanager|google-analytics|analytics\.google|doubleclick|googleadservices|googlesyndication)\.[a-z.]+\//, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await ctx.route(/^https:\/\/yeongyu\.me\//, async (route) => {
      const u = new URL(route.request().url()), r = await fetch(base + u.pathname.slice(1) + u.search);
      return route.fulfill({ status: r.status, contentType: r.headers.get('content-type') || 'text/plain', body: Buffer.from(await r.arrayBuffer()) });
    });
    const count = async (url) => { const { page } = await open(ctx, url), n = await page.evaluate(() => window.__day()); await page.close(); return n; };
    // The page at the old address of the preview sends its reader on before it has loaded: the wait is for the site to be there.
    const sent = async (url) => {
      const page = await ctx.newPage();
      await page.goto(url, { waitUntil: 'commit', timeout: 60000 });
      let is = null;
      if (await page.waitForURL((u) => u.pathname === '/', { timeout: 45000 }).then(() => true, () => false)) {
        await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
        await page.evaluate(() => Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 5000))]));
        await page.waitForTimeout(900);
        is = await page.evaluate(() => ({ lang: document.documentElement.lang, days: window.__day() }));
      }
      await page.close();
      return is;
    };
    const local = await count(`${base}?lang=ko&at=${far}`);
    const site = await count('https://yeongyu.me/?lang=ko'), siteAt = await count(`https://yeongyu.me/?lang=ko&at=${far}`);
    const old = await sent(`https://yeongyu.me/3d-preview/?lang=en&at=${far}&v=0000000`);
    if (local !== days) wrong.push(`a local copy does not take ?at: it counts ${local} days on ${far}, not ${days}`);
    if (!site || site === days) wrong.push(`the site without ?at counts "${site}" days`);
    if (siteAt !== site) wrong.push(`the site takes ?at: it counts ${siteAt} days with it and ${site} without`);
    if (!old) wrong.push('the old address of the preview does not send its readers on to the site');
    else {
      if (old.lang !== 'en') wrong.push(`the old address of the preview loses the language: the site is in "${old.lang}" after it, not in "en"`);
      if (old.days !== site) wrong.push(`the old address of the preview sets the day: the site counts ${old.days} days after it, not ${site}`);
    }
    say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'} (the site counts ${site} days with and without ?at, and after the old address of the preview; a local copy counts ${local} on ${far})`);
  } catch (e) {
    if (again && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}

for (const [name, type, tries] of ENGINES) {
  let browser = null;
  for (const a of tries) {
    const b = await type.launch({ args: a });
    let ok = false;
    try { const ctx = await context(b, 1440, 900, 'ko', false), { page } = await open(ctx, `${base}?lang=ko`); ok = await page.evaluate(() => !!window.__stage && !document.documentElement.classList.contains('flat')); await ctx.close(); }
    catch (e) { say(`${name}: the page did not open — ${first(e)}`); }
    if (ok) { browser = b; break; }
    await b.close();
  }
  if (!browser) { say(`${name}: the stage did not start (no WebGL here). The page was not read.`); bad++; continue; }
  say(`== ${name} ${browser.version()}`);
  for (const c of CASES) bad += await twice(day, browser, name, c);
  bad += await twice(setting, browser, name);
  await browser.close();
}
say(`TOTAL ${bad} thing${bad === 1 ? '' : 's'} wrong with what the page says on a day; ${again} load${again === 1 ? '' : 's'} made once more`);
process.exit(bad ? 1 : 0);
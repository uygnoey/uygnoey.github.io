// The text that left a scene is in the sheet that the scene opens.
//   A scene holds a summary. What it held besides (a table, a list of names, a row of filters, a group of cards) went into its sheet.
//   kept.json has, for each such scene and each language, the text that those parts showed before they moved: one entry for each run
//   of text between two tags, without its spaces and its marks.
//   Every entry is said by the scene or by its sheet now, letter for letter (a capital letter and a small one are the same letter).
//   What was left out on purpose is listed in kept.json, with the reason. When the data of the page changes, the entries of that
//   scene change with it.
//   The stage goes to each scene before its sheet is opened, as a visitor does: the page is read with the stage on.
// It ends with an error when a text is gone, when a scene of the list is not on the page, or when the stage does not start.
// Usage: node kept.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const PROBE = readFileSync(new URL('./kept.js', import.meta.url), 'utf8');
const KEPT = JSON.parse(readFileSync(new URL('./kept.json', import.meta.url), 'utf8')).words;
const only = process.argv.slice(3);
// Chromium without a GPU draws WebGL in software only when it is told to. The plain start is tried first.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
].filter((e) => !only.length || only.includes(e[0]));
const say = (s) => process.stdout.write(s + '\n');
const first = (e) => String((e && e.message) || e).split('\n')[0];
let bad = 0;

const open = async (browser, lang) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
  await ctx.addInitScript({ content: PROBE });
  const page = await ctx.newPage();
  await page.goto(`${base}?lang=${lang}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
  return { ctx, page };
};
const staged = (page) => page.evaluate(() => !!window.__stage && !document.documentElement.classList.contains('flat'));

for (const [name, type, tries] of ENGINES) {
  let browser = null;
  for (const a of tries) {
    const b = await type.launch({ args: a });
    let ok = false;
    try { const { ctx, page } = await open(b, 'ko'); ok = await staged(page); await ctx.close(); }
    catch (e) { say(`${name}: the page did not open — ${first(e)}`); }
    if (ok) { browser = b; break; }
    await b.close();
  }
  if (!browser) { say(`${name}: the stage did not start (no WebGL here). The page was not read.`); bad++; continue; }
  say(`== ${name} ${browser.version()}`);
  for (const lang of Object.keys(KEPT)) {
    let wrong = 0, read = 0, ctx = null;
    try {
      const o = await open(browser, lang), page = o.page;
      ctx = o.ctx;
      if (!(await staged(page))) throw new Error('the stage is off');
      // the cookie notice is answered as a visitor answers it: its settings, then what the switches say
      for (const sel of ['#consentManage', '#consentPick']) { if (!(await page.evaluate(() => window.__asked()))) break; await page.locator(sel).click(); await page.waitForTimeout(300); }
      if (await page.evaluate(() => window.__asked())) throw new Error('the cookie notice took no answer');
      await page.waitForTimeout(800);
      const lines = [];
      for (const [id, words] of Object.entries(KEPT[lang])) {
        const said = await page.evaluate((x) => window.__said(x), id);
        if (said == null) { wrong++; lines.push(`     ${id}: the scene is not on the page, or the stage did not come to it`); continue; }
        const gone = words.filter((w) => !said.includes(w));
        read += words.length;
        if (gone.length) { wrong += gone.length; lines.push(`     ${id}: ${gone.length} of its ${words.length} texts are in neither the scene nor its sheet: ${gone.slice(0, 12).join(' | ')}`); }
      }
      say(`${name} ${lang}: ${wrong} (${read} texts of ${Object.keys(KEPT[lang]).length} scenes looked for)`);
      if (lines.length) say(lines.join('\n'));
      if (!read) { wrong++; say('     no text was looked for'); }
    } catch (e) { wrong++; say(`${name} ${lang}: FAILED TO RUN — ${first(e)}`); } finally { if (ctx) await ctx.close().catch(() => {}); }
    bad += wrong;
  }
  await browser.close();
}
say(`TOTAL ${bad} text${bad === 1 ? '' : 's'} that left a scene and came to no sheet`);
process.exit(bad ? 1 : 0);

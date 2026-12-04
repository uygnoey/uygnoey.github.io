// A first visit, with nothing stored: the cookie notice is on screen as soon as the page script starts,
// over the screen shown while the page starts, and an answer is kept and takes the notice away.
// It ends with an error when one of these is not so.
// Usage: node first-visit.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const PROBE = readFileSync(new URL('./first-visit.js', import.meta.url), 'utf8');
const only = process.argv.slice(3);
const ENGINES = [['webkit', webkit], ['chromium', chromium]].filter((e) => !only.length || only.includes(e[0]));
const CASES = [[367, 608, 'ko', false], [367, 608, 'en', false], [1440, 900, 'ko', false], [367, 608, 'ko', true]]; // the last: the page without the stage
const say = (s) => process.stdout.write(s + '\n');
let bad = 0;

for (const [name, type] of ENGINES) {
  const browser = await type.launch();
  say(`== ${name} ${browser.version()}`);
  for (const [w, h, lang, flat] of CASES) {
    const id = `${name} ${w}x${h} ${lang}${flat ? ' flat' : ''}`, phone = w < 700, wrong = [];
    // a new context has nothing stored: this is a first visit
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: flat ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
    try {
      await ctx.addInitScript({ content: PROBE });
      const page = await ctx.newPage();
      await page.goto(`${base}?lang=${lang}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => window.__notice && window.__notice.boot !== null, null, { timeout: 30000 });
      await page.waitForTimeout(400);
      const n = await page.evaluate(() => window.__notice);
      if (!n.seen) wrong.push('the notice is not shown');
      else {
        if (n.seen.frame > n.boot.frame) wrong.push(`the notice comes ${n.seen.at - n.boot.at} ms after the page script has started`);
        if (!n.seen.onTop) wrong.push('something lies over the notice');
        if (!n.seen.inView) wrong.push('the notice is not all on screen');
        if (!flat && !n.seen.startScreen) wrong.push('the notice is not there while the page starts');
        if (n.seen.words.some((x) => !x)) wrong.push('the notice has no words');
        if (phone && n.seen.edge < 5) wrong.push(`the notice is ${n.seen.edge}px from the edge of the screen: Safari would take the colour of its bar from it`);
      }
      // an answer is kept, and the notice goes
      if (n.seen) {
        await page.click('#consentOk');
        await page.waitForFunction(() => document.getElementById('consent').hidden, null, { timeout: 5000 }).catch(() => wrong.push('the notice stays after an answer'));
        const kept = await page.evaluate(() => { try { return localStorage.getItem('yy-consent'); } catch (e) { return null; } });
        if (kept !== 'granted') wrong.push(`the answer is not kept (${kept})`);
      }
      say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'}${n.seen ? ` (shown at ${n.seen.at} ms, frame ${n.seen.frame}; page script at ${n.boot.at} ms, frame ${n.boot.frame})` : ''}`);
    } catch (e) { wrong.push('x'); say(`${id}: FAILED TO RUN — ${String((e && e.message) || e).split('\n')[0]}`); }
    finally { await ctx.close().catch(() => {}); }
    bad += wrong.length;
  }
  await browser.close();
}
say(`TOTAL ${bad} thing${bad === 1 ? '' : 's'} wrong on a first visit`);
process.exit(bad ? 1 : 0);

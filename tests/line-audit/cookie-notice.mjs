// The cookie notice, on every visit:
//   it is on screen as soon as the page script starts, over the screen shown while the page starts;
//   the page behind it cannot be used until one of its two buttons is pressed (Esc, a press outside, the wheel and the keys do nothing);
//   no answer is stored, so the next visit asks again;
//   visit statistics are on from the start; the advertising signals are denied until OK is pressed, and the other button denies them again.
// It ends with an error when one of these is not so.
// Usage: node cookie-notice.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const PROBE = readFileSync(new URL('./cookie-notice.js', import.meta.url), 'utf8');
const only = process.argv.slice(3);
const ENGINES = [['webkit', webkit], ['chromium', chromium]].filter((e) => !only.length || only.includes(e[0]));
const CASES = [[320, 568, 'ko', false], [320, 568, 'en', false], [367, 608, 'ko', false], [367, 608, 'en', false], [1440, 900, 'ko', false], [367, 608, 'ko', true]]; // the last: the page without the stage
const AD = ['ad_storage', 'ad_user_data', 'ad_personalization'];
const say = (s) => process.stdout.write(s + '\n');
const first = (e) => String((e && e.message) || e).split('\n')[0];
let bad = 0;

const context = (browser, w, h, lang, flat) => {
  const phone = w < 700;
  return browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: flat ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
};
const booted = async (page) => { await page.waitForFunction(() => window.__notice && window.__notice.boot !== null, null, { timeout: 30000 }); await page.waitForTimeout(400); };
const state = (page) => page.evaluate(() => window.__state());
// whether the page behind can be reached: a scroll of the page that no finger, wheel or key makes (the scrollbar, a search), and the focus on a control of its bar
const reach = (page) => page.evaluate(async () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const b = document.querySelector('#idxBtn'); if (b) b.focus();
  const y = Math.round(scrollY); scrollTo(0, y + 300); await frames();
  const moves = Math.round(scrollY) !== y; scrollTo(0, y); await frames();
  return { moves, control: b ? document.activeElement === b : null };
});

// 1. The notice itself, at four settings.
async function notice(browser, name, [w, h, lang, flat]) {
  const id = `${name} ${w}x${h} ${lang}${flat ? ' flat' : ''}`, phone = w < 700, wrong = [];
  const ctx = await context(browser, w, h, lang, flat);
  let n = null;
  try {
    await ctx.addInitScript({ content: PROBE });
    const page = await ctx.newPage();
    await page.goto(`${base}?lang=${lang}`, { waitUntil: 'load', timeout: 60000 });
    await booted(page);
    n = await page.evaluate(() => window.__notice);
    if (!n.seen) wrong.push('the notice is not shown');
    else {
      if (n.seen.frame > n.boot.frame) wrong.push(`the notice comes ${n.seen.at - n.boot.at} ms after the page script has started`);
      if (!n.seen.modal) wrong.push('the notice is not a modal');
      if (!n.seen.onTop) wrong.push('something lies over the notice');
      if (!n.seen.veil) wrong.push('the veil of the notice does not cover the page');
      if (!n.seen.inView) wrong.push('the notice is not all on screen');
      if (!flat && !n.seen.startScreen) wrong.push('the notice is not there while the page starts');
      if (n.seen.words.some((x) => !x)) wrong.push('the notice has no words');
      if (n.seen.focus === 'button') wrong.push('the focus starts on a button: one press of Enter would answer');
      if (phone && n.seen.edge < 5) wrong.push(`the notice is ${n.seen.edge}px from the edge of the screen: Safari would take the colour of its bar from it`);
      // nothing in the card makes it wider inside than it is: its words and its two buttons stay between its paddings
      const fit = await page.evaluate(() => {
        const c = document.getElementById('consent'), box = c.getBoundingClientRect(), cs = getComputedStyle(c), left = box.left + parseFloat(cs.paddingLeft), right = box.right - parseFloat(cs.paddingRight);
        return { inner: c.scrollWidth, card: c.clientWidth, out: [...c.querySelectorAll('p, span, button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > right + 0.5 || b.left < left - 0.5); }).map((e) => e.id || e.className || e.tagName.toLowerCase()) };
      });
      if (fit.inner > fit.card) wrong.push(`the notice is ${fit.inner}px wide inside a card of ${fit.card}px`);
      if (fit.out.length) wrong.push(`out of the card of the notice: ${fit.out.join(', ')}`);

      // the page behind cannot be used before an answer
      await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 30000 }).catch(() => wrong.push('the page does not get ready behind the notice'));
      await page.waitForTimeout(1500);
      const before = await state(page);
      for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(120); }
      if (!(await state(page)).open) wrong.push('Esc closes the notice before an answer');
      for (const k of ['PageDown', 'ArrowDown', 'Space', 'End']) { await page.keyboard.press(k); await page.waitForTimeout(120); }
      if (!phone) { await page.mouse.move(w / 2, 40); await page.mouse.wheel(0, 900); await page.waitForTimeout(120); await page.mouse.wheel(0, 900); }
      await page.mouse.click(6, 6);
      await page.waitForTimeout(800);
      const held = await state(page), shut = await reach(page);
      if (!held.open) wrong.push('a key or a press outside closes the notice before an answer');
      if (held.y !== before.y) wrong.push(`the page behind the notice scrolls (${before.y} -> ${held.y})`);
      if (held.on !== before.on) wrong.push(`the scene behind the notice changes (${before.on} -> ${held.on})`);
      if (shut.moves) wrong.push('the page behind the notice can be scrolled without a finger, a wheel or a key');
      if (shut.control) wrong.push('a control behind the notice takes the focus');

      // an answer closes it, is not stored, and gives the page back
      await page.click('#consentNo');
      await page.waitForFunction(() => !document.getElementById('consent').open, null, { timeout: 5000 }).catch(() => wrong.push('the notice stays after an answer'));
      const stored = await page.evaluate(() => { try { return localStorage.getItem('yy-consent'); } catch (e) { return null; } });
      if (stored !== null) wrong.push(`the answer is stored (${stored})`);
      const free = await reach(page);
      if (!free.moves) wrong.push('the page is still held after an answer');
      if (free.control === false) wrong.push('the controls of the page cannot be reached after an answer');
      if (!flat) {
        await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
        await page.keyboard.press('PageDown'); await page.waitForTimeout(1800);
        const moved = await state(page);
        if (moved.on === before.on && moved.y === before.y) wrong.push('the page does not move to the next scene after an answer');
      }

      // the next visit asks again
      await page.reload({ waitUntil: 'load', timeout: 60000 });
      await booted(page);
      if (!(await state(page)).open) wrong.push('after an answer, the next visit does not ask again');
    }
    say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'}${n && n.seen ? ` (shown at ${n.seen.at} ms, frame ${n.seen.frame}; page script at ${n.boot.at} ms, frame ${n.boot.frame})` : ''}`);
  } catch (e) { wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`); }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}

// 2. What is said to the statistics. The page starts them only under the address of the real site, so the local page is given under that
//    address, and the tag is not fetched from the real one: the request is counted and answered here, with nothing.
async function signals(browser, name, press) {
  const id = `${name} signals, ${press === 'ok' ? 'OK' : 'the other button'} first`, wrong = [], asked = [];
  const ctx = await context(browser, 367, 608, 'ko', false);
  try {
    await ctx.addInitScript({ content: PROBE });
    await ctx.route(/^https?:\/\/[^/]*(googletagmanager|google-analytics|analytics\.google|doubleclick|googleadservices|googlesyndication)\.[a-z.]+\//, (route) => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
    await ctx.route(/^https:\/\/yeongyu\.me\//, async (route) => {
      const u = new URL(route.request().url()), r = await fetch(base + u.pathname.slice(1) + u.search);
      return route.fulfill({ status: r.status, contentType: r.headers.get('content-type') || 'text/plain', body: Buffer.from(await r.arrayBuffer()) });
    });
    const page = await ctx.newPage();
    await page.goto('https://yeongyu.me/?lang=ko', { waitUntil: 'load', timeout: 60000 });
    await booted(page);
    await page.waitForTimeout(400);
    const said = () => page.evaluate(() => window.__signals());
    const last = async () => { const u = (await said()).consent.filter((c) => c[0] === 'update'); return u.length ? u[u.length - 1][1] : null; };

    // at the start
    let s = await said();
    const tags = asked.filter((u) => /googletagmanager\.com\/gtag\/js/.test(u)).length, def = s.consent.filter((c) => c[0] === 'default');
    if (tags !== 1) wrong.push(`the tag of the statistics is asked for ${tags} times at the start, not once`);
    if (s.config !== 1) wrong.push(`the statistics are started ${s.config} times at the start, not once`);
    if (def.length !== 1 || def[0][1].analytics_storage !== 'granted') wrong.push('visit statistics are not on from the start');
    if (def.length !== 1 || AD.some((k) => def[0][1][k] !== 'denied')) wrong.push('an advertising signal is not denied at the start');
    if (s.consent.some((c) => c[0] === 'update')) wrong.push('consent changes before an answer');

    // the first answer
    await page.click(press === 'ok' ? '#consentOk' : '#consentNo'); await page.waitForTimeout(250);
    let u = await last();
    if (press === 'ok') { if (!u || AD.some((k) => u[k] !== 'granted')) wrong.push('OK does not allow the advertising signals'); }
    else if ((await said()).consent.some((c) => AD.some((k) => c[1][k] === 'granted'))) wrong.push('the other button allows an advertising signal');

    // the setting on the last scene: with an answer given, Esc closes the notice and keeps the answer; the other button changes it
    const again = async () => { await page.evaluate(() => document.querySelector('#cookieSettings').click()); await page.waitForTimeout(250); return (await state(page)).open; };
    if (!(await again())) wrong.push('the cookie setting does not open the notice again');
    else {
      const kept = JSON.stringify(await last());
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      if ((await state(page)).open) wrong.push('with an answer given, Esc does not close the notice');
      else if (JSON.stringify(await last()) !== kept) wrong.push('Esc changes the answer');
      if (!(await state(page)).open && !(await again())) wrong.push('the cookie setting does not open the notice a second time');
      const want = press === 'ok' ? 'denied' : 'granted';
      await page.click(press === 'ok' ? '#consentNo' : '#consentOk'); await page.waitForTimeout(250);
      u = await last();
      if (!u || AD.some((k) => u[k] !== want)) wrong.push(`a change of mind is not said: the advertising signals are not ${want}`);
    }

    // through all of it
    s = await said();
    if (s.config !== 1) wrong.push(`the statistics are started ${s.config} times, not once`);
    if (s.consent.some((c) => c[1].analytics_storage === 'denied')) wrong.push('visit statistics are turned off');
    say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'} (${asked.length} request${asked.length === 1 ? '' : 's'} held back; consent said ${s.consent.length} times)`);
  } catch (e) { wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`); }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}

for (const [name, type] of ENGINES) {
  const browser = await type.launch();
  say(`== ${name} ${browser.version()}`);
  for (const c of CASES) bad += await notice(browser, name, c);
  for (const press of ['ok', 'no']) bad += await signals(browser, name, press);
  await browser.close();
}
say(`TOTAL ${bad} thing${bad === 1 ? '' : 's'} wrong with the cookie notice`);
process.exit(bad ? 1 : 0);

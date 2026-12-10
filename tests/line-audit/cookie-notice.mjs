// The cookie notice, on every visit:
//   it is on screen as soon as the page script starts, over the screen shown while the page starts;
//   the page behind it cannot be used until it is answered (Esc, a press outside, the wheel and the keys do nothing);
//   it has two screens. The first says what is used and has two buttons, "allow all" and "manage settings". The second has a switch for
//   each kind of cookie and two buttons, "allow all" and "allow selected". On a narrow screen the buttons and the switches stand one
//   under the other; on a wide one, side by side. Every part stays inside the card, and the last button can be reached on a low screen;
//   the switches are switches to a screen reader and turn by key and by a press; the one of the visit statistics cannot be turned off;
//   an answer holds for the visit only: a page that the visitor loads again asks again, and so does a new visit;
//   a page that the visitor comes back to does not ask, and says the answer again as it was: back in sight from another app or tab,
//   loaded again after the browser dropped it while it was out of sight, and with the Back button;
//   the answer is kept with the tab and nowhere else;
//   visit statistics are on from the start; the advertising signals are denied until an answer allows them, and every answer says them;
//   the setting on the last scene opens the switches as they stand;
//   on a phone, the motion sensors are asked for by a button that answers, and by nothing else in the notice.
// It ends with an error when one of these is not so.
// Usage: node cookie-notice.mjs [base url] [engine ...]   (no engine named: both)
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const base = (process.argv[2] || 'http://127.0.0.1:4173/').replace(/\/?$/, '/');
const PROBE = readFileSync(new URL('./cookie-notice.js', import.meta.url), 'utf8');
const only = process.argv.slice(3);
// Chromium without a GPU draws WebGL in software only when it is told to: the second start is for the check that needs the stage.
const ENGINES = [
  ['webkit', webkit, [[]]],
  ['chromium', chromium, [[], ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']]],
].filter((e) => !only.length || only.includes(e[0]));
// width, height, language, the page without the stage. 373 by 513 is the cover screen of a folded phone, low for its width. The last two are a phone on its side: wide and low.
const CASES = [[320, 568, 'ko', false], [320, 568, 'en', false], [367, 608, 'ko', false], [367, 608, 'en', false], [1440, 900, 'ko', false], [1440, 900, 'en', false], [367, 608, 'ko', true], [373, 513, 'ko', false], [373, 513, 'en', false], [667, 375, 'ko', false], [568, 320, 'en', false]];
const WIDE = 480; // from this width on, two buttons stand side by side, and two switches
const WORDS = {
  ko: { title: '쿠키 설정', all: '모두 허용', manage: '설정 관리', pick: '선택 허용', need: '필수', ads: '광고' },
  en: { title: 'Cookie settings', all: 'Accept all', manage: 'Manage settings', pick: 'Accept selected', need: 'Necessary', ads: 'Advertising' },
};
// words that the notice does not use
const NOT_SAID = /익명|anonym|google\s*analytics/i;
// the ways to a first answer: allow all at once; the settings, then what the switches say (advertising off, or turned on); the settings, then allow all
const PATHS = ['all', 'settings', 'settings, advertising on', 'settings, all'];
const AD = ['ad_storage', 'ad_user_data', 'ad_personalization'];
const say = (s) => process.stdout.write(s + '\n');
const first = (e) => String((e && e.message) || e).split('\n')[0];
// A load that does not end in time tells nothing about the page: a font or a script of another host was late.
// Such a run is made once more from its start, in a new context. The second time counts.
const SLOW = -1, slow = (e) => /^page\.(goto|reload): Timeout/.test(first(e));
let bad = 0, again = 0;
const twice = async (run, ...a) => { const n = await run(...a, true); if (n !== SLOW) return n; again++; return run(...a, false); };

const context = (browser, w, h, lang, flat) => {
  const phone = w < 700;
  return browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: flat ? 'reduce' : 'no-preference', locale: lang === 'ko' ? 'ko-KR' : 'en-US' });
};
const booted = async (page) => { await page.waitForFunction(() => window.__notice && window.__notice.boot !== null, null, { timeout: 30000 }); await page.waitForTimeout(400); };
const state = (page) => page.evaluate(() => window.__state());
const screen = (page) => page.evaluate(() => window.__screen());
// whether the page behind can be reached: a scroll of the page that no finger, wheel or key makes (the scrollbar, a search), and the focus on a control of its bar
const reach = (page) => page.evaluate(async () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const b = document.querySelector('#idxBtn'); if (b) b.focus();
  const y = Math.round(scrollY); scrollTo(0, y + 300); await frames();
  const moves = Math.round(scrollY) !== y; scrollTo(0, y); await frames();
  return { moves, control: b ? document.activeElement === b : null };
});
// The local page under the address of the real site, where the page starts the statistics. Nothing is asked of the real site, and the tag
// of the statistics is not fetched: each request for it is noted and answered here, with nothing.
const asSite = async (ctx, asked) => {
  await ctx.route(/^https?:\/\/[^/]*(googletagmanager|google-analytics|analytics\.google|doubleclick|googleadservices|googlesyndication)\.[a-z.]+\//, (route) => { asked.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }); });
  await ctx.route(/^https:\/\/yeongyu\.me\//, async (route) => {
    const u = new URL(route.request().url()), r = await fetch(base + u.pathname.slice(1) + u.search);
    return route.fulfill({ status: r.status, contentType: r.headers.get('content-type') || 'text/plain', body: Buffer.from(await r.arrayBuffer()) });
  });
};

// What is wrong with a screen of the notice: its title, its words, its buttons and its switches, and how they stand.
const laid = (s, which, wide, W, buttons, switches) => {
  const wrong = [], is = `the ${which === 'set' ? 'settings' : 'first'} screen`;
  if (s.screen !== which) return [`${is} is not up (the notice shows "${s.screen}")`];
  if (!s.title || s.title.text !== W.title) wrong.push(`the title of ${is} is "${s.title ? s.title.text : ''}", not "${W.title}"`);
  else if (s.named !== s.title.id) wrong.push(`on ${is} the notice is named by "${s.named}", not by the title that is on screen`);
  if (s.inner > s.card) wrong.push(`${is} is ${s.inner}px wide inside a card of ${s.card}px`);
  if (s.out.length) wrong.push(`out of the card on ${is}: ${s.out.join(', ')}`);
  if (s.empty.length) wrong.push(`without words on ${is}: ${s.empty.join(', ')}`);
  if (NOT_SAID.test(s.words)) wrong.push(`${is} says "${s.words.match(NOT_SAID)[0]}"`);
  const names = (list, key) => list.map((x) => `"${x[key]}"`).join(', ') || 'none';
  const stand = (list, what) => {
    if (list.length !== 2) return;
    const [a, b] = list;
    if (wide ? Math.abs(a.t - b.t) > 1 || b.l < a.r : b.t < a.b || Math.abs(a.l - b.l) > 1) wrong.push(`the ${what} of ${is} do not stand ${wide ? 'side by side' : 'one under the other'}`);
  };
  if (s.buttons.length !== buttons.length || buttons.some(([id, text], k) => s.buttons[k].id !== id || s.buttons[k].text !== text)) wrong.push(`the buttons of ${is} are ${names(s.buttons, 'text')}, not ${buttons.map((b) => `"${b[1]}"`).join(', ')}`);
  else stand(s.buttons, 'buttons');
  if (s.switches.length !== switches.length || switches.some(([id, text], k) => s.switches[k].id !== id || s.switches[k].name !== text)) wrong.push(`the switches of ${is} are ${names(s.switches, 'name')}, not ${switches.map((b) => `"${b[1]}"`).join(', ') || 'none'}`);
  else stand(s.switches, 'switches');
  for (const x of s.switches) if (x.role !== 'switch' || !/^(true|false)$/.test(x.on || '')) wrong.push(`"${x.name}" is not a switch to a screen reader (role "${x.role}", aria-checked "${x.on}")`);
  return wrong;
};

// 1. The notice itself, at each setting.
async function notice(browser, name, [w, h, lang, flat], again) {
  const id = `${name} ${w}x${h} ${lang}${flat ? ' flat' : ''}`, phone = w < 700, wide = w >= WIDE, W = WORDS[lang], wrong = [];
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

      // the first screen: what is used, and two buttons; the one that allows all is the marked one
      const one = await screen(page);
      wrong.push(...laid(one, 'first', wide, W, [['consentAll', W.all], ['consentManage', W.manage]], []));
      if (one.buttons.length === 2 && (!one.buttons[0].marked || one.buttons[1].marked)) wrong.push('on the first screen the button that allows all is not the one that is marked');
      if (!(await page.evaluate(() => window.__reach('consentManage')))) wrong.push('the last button of the first screen cannot be reached');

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

      // "manage settings": the switches, with the focus on the title of that screen. It is not an answer.
      await page.click('#consentManage'); await page.waitForTimeout(250);
      const two = await screen(page);
      wrong.push(...laid(two, 'set', wide, W, [['consentAll2', W.all], ['consentPick', W.pick]], [['consentNeed', W.need], ['consentAds', W.ads]]));
      if (two.title && two.focus !== two.title.id) wrong.push(`after "manage settings" the focus is on "${two.focus}", not on the title of the settings`);
      if (!(await state(page)).open) wrong.push('"manage settings" closes the notice');
      if (!(await page.evaluate(() => window.__reach('consentPick')))) wrong.push('the last button of the settings cannot be reached');

      // the switches: advertising is off and turns, by key and by a press; visit statistics are on and stay on
      const sw = async () => Object.fromEntries((await screen(page)).switches.map((x) => [x.id, x]));
      const on = async (which) => ((await sw())[which] || {}).on;
      const mid = (x) => [(x.l + x.r) / 2, (x.t + x.b) / 2];
      let v = await sw();
      if (v.consentNeed && v.consentAds) {
        if (v.consentNeed.on !== 'true' || !v.consentNeed.locked) wrong.push('the switch of the visit statistics is not on and locked');
        if (v.consentAds.on !== 'false' || v.consentAds.locked) wrong.push('the advertising switch is not off and free at the start');
        await page.focus('#consentAds'); await page.keyboard.press('Space'); await page.waitForTimeout(120);
        if ((await on('consentAds')) !== 'true') wrong.push('Space does not turn the advertising switch on');
        await page.keyboard.press('Enter'); await page.waitForTimeout(120);
        if ((await on('consentAds')) !== 'false') wrong.push('Enter does not turn the advertising switch off again');
        await page.mouse.click(...mid(v.consentAds)); await page.waitForTimeout(120);
        if ((await on('consentAds')) !== 'true') wrong.push('a press does not turn the advertising switch on');
        await page.mouse.click(...mid(v.consentAds)); await page.waitForTimeout(120);
        if ((await on('consentAds')) !== 'false') wrong.push('a second press does not turn the advertising switch off');
        await page.focus('#consentNeed'); await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await page.mouse.click(...mid(v.consentNeed)); await page.waitForTimeout(120);
        if ((await on('consentNeed')) !== 'true') wrong.push('the switch of the visit statistics can be turned off');
        if (!(await state(page)).open) wrong.push('a switch closes the notice');
      }

      // an answer closes it and gives the page back; it is kept with the tab, and nowhere that lasts longer
      await page.click('#consentPick');
      await page.waitForFunction(() => !document.getElementById('consent').open, null, { timeout: 5000 }).catch(() => wrong.push('the notice stays after an answer'));
      const stored = await page.evaluate(() => { const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/consent|cookie|ads|left/i.test(k)) out.push(k); } } catch (e) { /* no storage */ } if (/consent|ads/i.test(document.cookie)) out.push('a cookie'); return out; });
      if (stored.length) wrong.push(`the answer is kept longer than the tab (${stored.join(', ')})`);
      const free = await reach(page);
      if (!free.moves) wrong.push('the page is still held after an answer');
      if (free.control === false) wrong.push('the controls of the page cannot be reached after an answer');
      if (!flat) {
        await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });
        await page.keyboard.press('PageDown'); await page.waitForTimeout(1800);
        const moved = await state(page);
        if (moved.on === before.on && moved.y === before.y) wrong.push('the page does not move to the next scene after an answer');
      }

      // the next visit asks again, from the first screen
      await page.reload({ waitUntil: 'load', timeout: 60000 });
      await booted(page);
      if (!(await state(page)).open) wrong.push('after an answer, the next visit does not ask again');
      else if ((await screen(page)).screen !== 'first') wrong.push('the next visit does not start on the first screen');
    }
    say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'}${n && n.seen ? ` (shown at ${n.seen.at} ms, frame ${n.seen.frame}; page script at ${n.boot.at} ms, frame ${n.boot.frame})` : ''}`);
  } catch (e) {
    if (again && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}

// 2. What is said to the statistics, for each way to a first answer.
async function signals(browser, name, path, again) {
  const id = `${name} signals, first answer: ${path}`, wrong = [], asked = [];
  const ctx = await context(browser, 367, 608, 'ko', false);
  try {
    await ctx.addInitScript({ content: PROBE });
    await asSite(ctx, asked);
    const page = await ctx.newPage();
    await page.goto('https://yeongyu.me/?lang=ko', { waitUntil: 'load', timeout: 60000 });
    await booted(page);
    await page.waitForTimeout(400);
    const said = () => page.evaluate(() => window.__signals());
    const updates = async () => (await said()).consent.filter((c) => c[0] === 'update');
    const last = async () => { const u = await updates(); return u.length ? u[u.length - 1][1] : null; };
    const ads = async () => ((await screen(page)).switches.find((x) => x.id === 'consentAds') || {}).on;
    const is = (u, v) => !!u && AD.every((k) => u[k] === v);

    // at the start
    let s = await said();
    const tags = asked.filter((u) => /googletagmanager\.com\/gtag\/js/.test(u)).length, def = s.consent.filter((c) => c[0] === 'default');
    if (tags !== 1) wrong.push(`the tag of the statistics is asked for ${tags} times at the start, not once`);
    if (s.config !== 1) wrong.push(`the statistics are started ${s.config} times at the start, not once`);
    if (def.length !== 1 || def[0][1].analytics_storage !== 'granted') wrong.push('visit statistics are not on from the start');
    if (def.length !== 1 || AD.some((k) => def[0][1][k] !== 'denied')) wrong.push('an advertising signal is not denied at the start');
    if ((await updates()).length) wrong.push('consent changes before an answer');

    // the first answer
    let want = 'granted';
    if (path === 'all') await page.click('#consentAll');
    else {
      await page.click('#consentManage'); await page.waitForTimeout(250);
      if ((await updates()).length) wrong.push('"manage settings" says something about consent: it is not an answer');
      if ((await screen(page)).screen !== 'set') wrong.push('"manage settings" does not show the switches');
      if (path === 'settings, advertising on') { await page.click('#consentAds'); await page.waitForTimeout(150); if ((await updates()).length) wrong.push('a switch says something about consent before the answer'); }
      if (path === 'settings') want = 'denied';
      await page.click(path === 'settings, all' ? '#consentAll2' : '#consentPick');
    }
    await page.waitForTimeout(250);
    if ((await state(page)).open) wrong.push('the notice stays after the first answer');
    // an answer is said also when it is what the page started with
    if (!is(await last(), want)) wrong.push(`the first answer does not say the advertising signals as ${want}`);
    if (want === 'denied' && (await said()).consent.some((c) => AD.some((k) => c[1][k] === 'granted'))) wrong.push('an advertising signal is allowed without consent');

    // The setting on the last scene: it opens the switches as they stand. With an answer given, Esc closes the notice and keeps the
    // answer. A switch that is turned says nothing until "allow selected" is pressed; then the other choice is said.
    const again = async () => { await page.evaluate(() => document.querySelector('#cookieSettings').click()); await page.waitForTimeout(250); return (await state(page)).open; };
    if (!(await again())) wrong.push('the cookie setting does not open the notice again');
    else {
      if ((await screen(page)).screen !== 'set') wrong.push('opened again, the notice does not show its switches');
      if ((await ads()) !== String(want === 'granted')) wrong.push(`opened again after "${want}", the advertising switch says aria-checked "${await ads()}"`);
      const kept = JSON.stringify(await last()), count = (await updates()).length;
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      if ((await state(page)).open) wrong.push('with an answer given, Esc does not close the notice');
      else if (JSON.stringify(await last()) !== kept) wrong.push('Esc changes the answer');
      if (!(await state(page)).open && !(await again())) wrong.push('the cookie setting does not open the notice a second time');
      const other = want === 'granted' ? 'denied' : 'granted';
      await page.click('#consentAds'); await page.waitForTimeout(150);
      if ((await ads()) !== String(other === 'granted')) wrong.push('opened again, the advertising switch does not turn');
      if ((await updates()).length !== count) wrong.push('a switch says something about consent before "allow selected" is pressed');
      await page.click('#consentPick'); await page.waitForTimeout(250);
      if (!is(await last(), other)) wrong.push(`a change of mind is not said: the advertising signals are not ${other}`);
      // and the switch stands as it was left
      if (await again()) { if ((await ads()) !== String(other === 'granted')) wrong.push(`after a change of mind to "${other}", the advertising switch says aria-checked "${await ads()}"`); await page.keyboard.press('Escape'); }
    }

    // through all of it
    s = await said();
    if (s.config !== 1) wrong.push(`the statistics are started ${s.config} times, not once`);
    if (s.consent.some((c) => c[1].analytics_storage === 'denied')) wrong.push('visit statistics are turned off');
    say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'} (${asked.length} request${asked.length === 1 ? '' : 's'} held back; consent said ${s.consent.length} times)`);
  } catch (e) {
    if (again && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}

// 3. The motion sensors, on a phone. A browser that guards them lets a page ask only inside a press, so the page asks at the first
//    press. In the notice that press is a button that answers: the way to the settings, a switch and a press outside the card do not ask,
//    so the question of the browser does not come in the middle of the notice.
//    The question itself is replaced here by a counter that answers with nothing, so the page keeps waiting for a press; and the page is
//    told that the pointer is a finger, which is what makes it use the sensors.
const SENSORS = `(() => {
  window.__asks = 0;
  for (const name of ['DeviceOrientationEvent', 'DeviceMotionEvent']) {
    if (!window[name]) window[name] = class extends Event {};
    window[name].requestPermission = () => { window.__asks++; return Promise.resolve(''); };
  }
  const media = window.matchMedia.bind(window);
  window.matchMedia = (q) => (/pointer:\\s*coarse/.test(q) ? { matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } } : media(q));
  // whether the browser takes the tap of this check for a press of a visitor
  addEventListener('click', () => { window.__pressed = navigator.userActivation ? navigator.userActivation.isActive : true; }, true);
})();`;
async function sensors(browser, name, again) {
  const id = `${name} sensors`, wrong = [];
  const ctx = await context(browser, 367, 608, 'ko', false);
  let note = '';
  try {
    await ctx.addInitScript({ content: PROBE });
    await ctx.addInitScript({ content: SENSORS });
    await asSite(ctx, []);
    const page = await ctx.newPage();
    await page.goto('https://yeongyu.me/?lang=ko', { waitUntil: 'load', timeout: 60000 });
    await booted(page);
    await page.waitForFunction(() => document.documentElement.classList.contains('ready'), null, { timeout: 45000 });
    await page.waitForTimeout(1500);
    const asks = () => page.evaluate(() => window.__asks);
    const tap = async (sel, where) => {
      const at = sel ? await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel) : where;
      await page.touchscreen.tap(...at); await page.waitForTimeout(350);
    };
    const start = await asks();
    if (!(await page.evaluate(() => !!window.__stage))) wrong.push('the stage is off: the page does not use the sensors here');
    else if (start < 1) wrong.push('the page does not ask for the sensors when it starts: the counter is not in use');
    else {
      await tap('#consentManage');
      if ((await screen(page)).screen !== 'set') wrong.push('a tap on "manage settings" does not show the switches');
      if ((await asks()) !== start) wrong.push('"manage settings" asks for the motion sensors');
      await tap('#consentAds'); await tap('#consentNeed');
      if ((await asks()) !== start) wrong.push('a switch asks for the motion sensors');
      // outside the card: on the strip of the top edge, which the veil leaves free, and on the veil
      await tap(null, [6, 6]); await tap(null, [6, 40]);
      if ((await asks()) !== start) wrong.push('a tap outside the card asks for the motion sensors');
      if (!(await state(page)).open) wrong.push('the notice is closed before an answer');
      await tap('#consentPick');
      const end = await asks(), pressed = await page.evaluate(() => window.__pressed);
      if ((await state(page)).open) wrong.push('the notice stays after a tap on "allow selected"');
      if (end === start) { if (pressed === false) note = '; this engine does not take the tap of the check for a press, so the answer was not counted'; else wrong.push('a button that answers does not ask for the motion sensors'); }
      note = ` (asked ${start} times at the start, ${end - start} more at the answer${note})`;
    }
    say(`${id}: ${wrong.length ? 'WRONG — ' + wrong.join('; ') : 'ok'}${note}`);
  } catch (e) {
    if (again && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}
// 3. Which loads ask. An answer holds for the visit: a page that the visitor loads again asks again, and so does a new visit.
// A page that the visitor comes back to does not ask, and it says the answer again as it was.
// A page that the browser drops while the visitor is away hears nothing of its end. The probe makes the page deaf in that way, and then
// the page is loaded again. That is as near as a test comes to a tab that a phone took out of its memory.
const WAYS = ['out of sight and back', 'dropped out of sight', 'dropped out of sight, advertising off', 'dropped before an answer', 'the Back button', 'a new visit in the same tab'];
async function visits(browser, name, way, again) {
  const id = `${name} visits, ${way}`, wrong = [], asked = [], HOME = 'https://yeongyu.me/?lang=ko';
  const ctx = await context(browser, 367, 608, 'ko', false);
  try {
    await ctx.addInitScript({ content: PROBE });
    await asSite(ctx, asked);
    const page = await ctx.newPage();
    const load = async (how) => { await how(); await booted(page); await page.waitForTimeout(300); };
    await load(() => page.goto(HOME, { waitUntil: 'load', timeout: 60000 }));
    const said = () => page.evaluate(() => window.__signals());
    const updates = async () => (await said()).consent.filter((c) => c[0] === 'update');
    const is = (u, v) => !!u && AD.every((k) => u[k] === v);
    const open = async () => (await state(page)).open;
    const off = /advertising off/.test(way), want = off ? 'denied' : 'granted';
    const again2 = () => page.reload({ waitUntil: 'load', timeout: 60000 });
    // a page that goes on with its visit: no notice, and the answer said once more, as it was
    const goesOn = async (what) => {
      if (await open()) { wrong.push(`${what}, the notice asks again`); return; }
      const u = await updates();
      if (!u.length || !is(u[u.length - 1][1], want)) wrong.push(`${what}, the answer is not said again as ${want}`);
      if (off && (await said()).consent.some((c) => AD.some((k) => c[1][k] === 'granted'))) wrong.push(`${what}, an advertising signal is allowed without consent`);
    };
    const asks = async (what) => {
      if (!(await open())) wrong.push(`${what}, the notice does not ask`);
      else if ((await screen(page)).screen !== 'first') wrong.push(`${what}, the notice does not start on its first screen`);
      if ((await updates()).length) wrong.push(`${what}, something is said about consent before an answer`);
    };
    if (!(await open())) wrong.push('the first visit does not ask');
    if (way === 'dropped before an answer') {
      await page.evaluate(() => { window.__sight(false); window.__drop(); });
      await load(again2);
      await asks('loaded again after a drop, with no answer given');
    } else {
      if (off) { await page.click('#consentManage'); await page.waitForTimeout(200); await page.click('#consentPick'); } else await page.click('#consentAll');
      await page.waitForTimeout(300);
      if (await open()) wrong.push('the notice stays after an answer');
      if (way === 'out of sight and back') {
        const n = (await updates()).length;
        await page.evaluate(() => window.__sight(false)); await page.waitForTimeout(400);
        await page.evaluate(() => window.__sight(true)); await page.waitForTimeout(400);
        if (await open()) wrong.push('back in sight, the notice asks again');
        if ((await updates()).length !== n) wrong.push('back in sight, something is said about consent though nothing changed');
      } else if (/^dropped/.test(way)) {
        await page.evaluate(() => { window.__sight(false); window.__drop(); });
        await load(again2);
        await goesOn('loaded again after a drop');
        // then the visitor loads the page again: that asks
        await load(again2);
        await asks('loaded again by the visitor');
      } else if (way === 'the Back button') {
        await page.goto('https://yeongyu.me/robots.txt', { waitUntil: 'load', timeout: 60000 });
        await load(() => page.goBack({ waitUntil: 'load', timeout: 60000 }));
        await goesOn('back with the Back button');
      } else {
        await load(() => page.goto(HOME + '&again=1', { waitUntil: 'load', timeout: 60000 }));
        await asks('on a new visit in the same tab');
      }
    }
    say(`${id}: ${wrong.length ? 'WRONG — ' + [...new Set(wrong)].join('; ') : 'ok'}`);
  } catch (e) {
    if (again && slow(e)) { say(`${id}: a load did not end in time; the run is made once more`); return SLOW; }
    wrong.push('x'); say(`${id}: FAILED TO RUN — ${first(e)}`);
  }
  finally { await ctx.close().catch(() => {}); }
  return wrong.length;
}
// a start of the engine in which the stage runs
const staged = async (type, tries) => {
  for (const args of tries) {
    const b = await type.launch({ args });
    let ok = false;
    try {
      const ctx = await context(b, 367, 608, 'ko', false), page = await ctx.newPage();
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
  const browser = await type.launch();
  say(`== ${name} ${browser.version()}`);
  for (const c of CASES) bad += await twice(notice, browser, name, c);
  for (const path of PATHS) bad += await twice(signals, browser, name, path);
  for (const way of WAYS) bad += await twice(visits, browser, name, way);
  await browser.close();
  const withStage = await staged(type, tries);
  if (!withStage) { say(`${name} sensors: the stage did not start (no WebGL here). The presses were not counted.`); bad++; continue; }
  bad += await twice(sensors, withStage, name);
  await withStage.close();
}
say(`TOTAL ${bad} thing${bad === 1 ? '' : 's'} wrong with the cookie notice; ${again} load${again === 1 ? '' : 's'} made once more`);
process.exit(bad ? 1 : 0);

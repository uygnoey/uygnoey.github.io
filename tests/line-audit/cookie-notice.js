// The cookie notice, watched from before the page starts. This is put into the page by cookie-notice.mjs.
// Frame by frame it notes
//   boot  the first frame in which the page script has started (window.__booted),
//   seen  the first frame in which the notice is open, and what the page looked like then.
// __state gives what a press must not change while the notice is up; __signals gives what was said to the statistics.
// __screen gives the screen of the notice that is up, part by part; __reach says whether one of its buttons can be brought on screen.
// __sight and __drop make the page one that the visitor has left out of sight, and one that the browser has dropped.
(() => {
  const N = { frames: 0, boot: null, seen: null };
  window.__notice = N;
  const look = () => {
    N.frames++;
    const root = document.documentElement;
    if (N.boot === null && window.__booted) N.boot = { frame: N.frames, at: Math.round(performance.now()) };
    const c = document.getElementById('consent');
    if (N.seen === null && c && c.open) {
      const cs = getComputedStyle(c), r = c.getBoundingClientRect();
      if (cs.display !== 'none' && cs.visibility === 'visible' && +cs.opacity > 0.99 && r.width > 0 && r.height > 0) {
        // The veil starts under the strip of the top edge, which it leaves free for the browser that reads that edge, and dims the strip with a
        // shadow of its own colour: to the eye it covers the page to its corner. Inside the page: a scrollbar that takes room is not part of it.
        const vs = getComputedStyle(c, '::backdrop'), strip = parseFloat(vs.top) || 0;
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), corner = document.elementFromPoint(root.clientWidth - 3, strip + 3);
        N.seen = {
          frame: N.frames, at: Math.round(performance.now()),
          modal: c.matches(':modal'),
          startScreen: !root.classList.contains('ready') && !!document.querySelector('.boot'), // the screen shown while the page starts is still up
          onTop: !!top && c.contains(top),
          veil: corner === c && strip <= 12 && (strip === 0 || vs.boxShadow === vs.backgroundColor + ' 0px -' + strip + 'px 0px 0px'), // the veil of the notice covers the page to its corner
          inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
          edge: Math.round(Math.min(r.top, r.left, innerHeight - r.bottom, innerWidth - r.right)), // the nearest edge of the screen
          words: [...c.querySelectorAll('h2,p,button')].map((e) => e.textContent.trim().length), // of both screens
          focus: document.activeElement ? document.activeElement.tagName.toLowerCase() : '',
          rect: [r.left, r.top, r.width, r.height].map(Math.round),
        };
      }
    }
    if (N.seen === null || N.boot === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);

  window.__state = () => {
    const c = document.getElementById('consent'), on = document.querySelector('.copy.on');
    return { open: !!(c && c.open), y: Math.round(scrollY), on: on ? on.dataset.st || '' : '' };
  };
  // The screen of the notice that is up: where its parts stand, what its buttons and switches say, where the focus is.
  window.__screen = () => {
    const c = document.getElementById('consent'), box = c.getBoundingClientRect(), cs = getComputedStyle(c), left = box.left + parseFloat(cs.paddingLeft), right = box.right - parseFloat(cs.paddingRight);
    const shown = (e) => e.getClientRects().length > 0, said = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
    const at = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const parts = [...c.querySelectorAll('h2, p, button, b, small')].filter(shown), title = [...c.querySelectorAll('h2')].find(shown);
    return {
      screen: c.dataset.screen || '',
      inner: c.scrollWidth, card: c.clientWidth,
      // nothing makes the card wider inside than it is, and every part stays between its paddings
      out: parts.filter((e) => { const b = e.getBoundingClientRect(); return b.right > right + 0.5 || b.left < left - 0.5; }).map((e) => e.id || e.tagName.toLowerCase()),
      empty: parts.filter((e) => !said(e)).map((e) => e.id || e.tagName.toLowerCase()),
      words: parts.filter((e) => /^(H2|P|BUTTON)$/.test(e.tagName)).map(said).join(' | '),
      title: title ? { id: title.id, text: said(title) } : null,
      named: c.getAttribute('aria-labelledby') || '',
      buttons: [...c.querySelectorAll('.consent-a button')].filter(shown).map((e) => ({ id: e.id, text: said(e), marked: e.classList.contains('ok'), ...at(e) })),
      switches: [...c.querySelectorAll('.consent-t > *')].filter(shown).map((e) => ({ id: e.id, tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', on: e.getAttribute('aria-checked'), locked: e.getAttribute('aria-disabled') === 'true', name: said(e.querySelector('b')), ...at(e) })),
      focus: document.activeElement ? document.activeElement.id || document.activeElement.tagName.toLowerCase() : '',
    };
  };
  // Whether a button of the notice can be brought on screen by the scroll of the card alone.
  window.__reach = (id) => {
    const c = document.getElementById('consent'), e = document.getElementById(id);
    if (!e || !e.getClientRects().length) return false;
    const was = c.scrollTop;
    c.scrollTop = c.scrollHeight;
    const b = e.getBoundingClientRect(), k = c.getBoundingClientRect(), ok = b.top >= k.top - 0.5 && b.bottom <= k.bottom + 0.5 && b.top >= -0.5 && b.bottom <= innerHeight + 0.5;
    c.scrollTop = was;
    return ok;
  };
  // A page that the browser drops while the visitor is away hears nothing of its end. After __drop() the page is deaf in that way:
  // it is not told that it is left. __sight(false) puts the page out of sight and tells it so, as a browser does for another app
  // or another tab; __sight(true) brings it back. __kind says how the browser came to load this page.
  let deaf = false;
  for (const [to, name] of [[window, 'pagehide'], [document, 'visibilitychange']]) to.addEventListener(name, (e) => { if (deaf) e.stopImmediatePropagation(); }, true);
  window.__drop = () => { deaf = true; };
  window.__sight = (seen) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (seen ? 'visible' : 'hidden') });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => !seen });
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
  };
  window.__kind = () => { const n = performance.getEntriesByType('navigation')[0]; return n ? n.type : ''; };
  // every word on consent that the page has said, in order, and how often it has started the statistics
  window.__signals = () => {
    const all = [...(window.dataLayer || [])].map((a) => [...a]);
    return { consent: all.filter((a) => a[0] === 'consent').map((a) => [a[1], a[2]]), config: all.filter((a) => a[0] === 'config').length };
  };
})();

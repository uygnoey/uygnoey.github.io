// The probe of the steps at the edge of the screen. The driver (rail.mjs) puts it into the page before the page starts.
// It tells what a visitor has of each step, and which scene is on stage. It presses nothing: the driver does that, as a finger or a pointer does.
(() => {
  const Q = (s) => document.querySelector(s), QA = (s) => [...document.querySelectorAll(s)];
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const seen = (e) => { const cs = getComputedStyle(e); return e.getClientRects().length > 0 && cs.visibility === 'visible' && cs.display !== 'none'; };
  // each step: where it is pressed, what is drawn of it, what a screen reader says of it, which scene it leads to
  window.__steps = () => QA('#rail button').map((b, i) => {
    const cs = getComputedStyle(b), af = getComputedStyle(b, '::after'), q = box(b), x = (q.l + q.r) / 2, y = (q.t + q.b) / 2, top = document.elementFromPoint(x, y);
    const stop = window.__stage ? window.__stage.stops[+b.dataset.go] : null;
    return {
      i, to: stop ? stop.id : '', box: q, x, y,
      name: (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim(),
      shown: seen(b),
      // the press at its middle goes to the step, and not to what lies over it or under it
      hit: !!top && (top === b || b.contains(top)),
      // what does not show is out of the order of the Tab key
      keys: seen(b) && b.tabIndex >= 0 && !b.disabled && !b.closest('[inert],[aria-hidden="true"]'),
      touch: cs.touchAction,
      mark: [parseFloat(af.width) || 0, parseFloat(af.height) || 0],
      // the mark is the last thing in the step: it ends where the padding of the step starts
      markEnd: q.r - (parseFloat(cs.paddingRight) || 0),
      markShown: af.content !== 'none' && af.display !== 'none' && af.visibility === 'visible',
      current: b.getAttribute('aria-current') === 'true',
    };
  });
  // the number of chapters the page has: one step for each
  window.__chapters = () => (window.__stage ? new Set(window.__stage.stops.map((s) => s.ch)).size : 0);
  // everything else that is pressed and that shows now
  window.__others = () => QA('button, a[href], summary, input, select, [role="button"], [role="switch"]')
    .filter((e) => !e.closest('#rail') && seen(e) && getComputedStyle(e).pointerEvents !== 'none' && !e.closest('dialog:not([open])'))
    .map((e) => ({ who: (e.id ? '#' + e.id : '') || (e.getAttribute('aria-label') || e.textContent || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 24), box: box(e) }));
  window.__scene = () => { const c = Q('.copy.on'); return { id: c ? c.dataset.id : '', y: Math.round(scrollY), cur: QA('#rail button').findIndex((b) => b.getAttribute('aria-current') === 'true'), focus: document.activeElement && document.activeElement.closest('#rail') ? QA('#rail button').indexOf(document.activeElement) : -1 }; };
  window.__asked = () => { const d = Q('#consent'); return !!(d && d.open); };
  // how many presses came to a step, as the page hears them: a press that the browser keeps for itself is not one of them
  let hits = 0;
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('#rail button')) hits++; }, true);
  window.__hits = () => hits;
  // whether the browser draws its scrollbar on the page
  window.__scrollbar = () => getComputedStyle(document.documentElement).scrollbarWidth || 'auto';
})();

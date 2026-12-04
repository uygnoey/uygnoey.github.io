// The cookie notice, watched from before the page starts. This is put into the page by cookie-notice.mjs.
// Frame by frame it notes
//   boot  the first frame in which the page script has started (window.__booted),
//   seen  the first frame in which the notice is open, and what the page looked like then.
// __state gives what a press must not change while the notice is up; __signals gives what was said to the statistics.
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
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), corner = document.elementFromPoint(root.clientWidth - 3, 3); // inside the page: a scrollbar that takes room is not part of it
        N.seen = {
          frame: N.frames, at: Math.round(performance.now()),
          modal: c.matches(':modal'),
          startScreen: !root.classList.contains('ready') && !!document.querySelector('.boot'), // the screen shown while the page starts is still up
          onTop: !!top && c.contains(top),
          veil: corner === c, // the veil of the notice covers the page to its corner
          inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
          edge: Math.round(Math.min(r.top, r.left, innerHeight - r.bottom, innerWidth - r.right)), // the nearest edge of the screen
          words: [...c.querySelectorAll('p,button')].map((e) => e.textContent.trim().length),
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
  // every word on consent that the page has said, in order, and how often it has started the statistics
  window.__signals = () => {
    const all = [...(window.dataLayer || [])].map((a) => [...a]);
    return { consent: all.filter((a) => a[0] === 'consent').map((a) => [a[1], a[2]]), config: all.filter((a) => a[0] === 'config').length };
  };
})();

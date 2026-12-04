// A first visit: nothing is stored, so the cookie notice must be there from the start.
// This is put into the page before the page starts. Frame by frame it notes
//   boot  the first frame in which the page script has started (window.__booted),
//   seen  the first frame in which the notice is shown, and what the page looked like then.
(() => {
  const N = { frames: 0, boot: null, seen: null };
  window.__notice = N;
  const look = () => {
    N.frames++;
    const root = document.documentElement;
    if (N.boot === null && window.__booted) N.boot = { frame: N.frames, at: Math.round(performance.now()) };
    const c = document.getElementById('consent');
    if (N.seen === null && c && !c.hidden) {
      const cs = getComputedStyle(c), r = c.getBoundingClientRect();
      if (cs.display !== 'none' && cs.visibility === 'visible' && +cs.opacity > 0.99 && r.width > 0 && r.height > 0) {
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        N.seen = {
          frame: N.frames, at: Math.round(performance.now()),
          startScreen: !root.classList.contains('ready') && !!document.querySelector('.boot'), // the screen shown while the page starts is still up
          onTop: !!top && c.contains(top),
          inView: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
          edge: Math.round(Math.min(r.top, r.left, innerHeight - r.bottom, innerWidth - r.right)), // the nearest edge of the screen
          words: [...c.querySelectorAll('p,button')].map((e) => e.textContent.trim().length),
          rect: [r.left, r.top, r.width, r.height].map(Math.round),
        };
      }
    }
    if (N.seen === null || N.boot === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();

// The probe of the text that left a scene for its sheet. The driver (kept.mjs) puts it into the page before the page starts.
(() => {
  const S = (ms) => new Promise((r) => setTimeout(r, ms));
  // a text without its spaces and its marks: the letters and the digits are left, in small letters
  window.__bare = (s) => String(s || '').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, '').toLowerCase();
  // the runs of text of an element: each is what stands between two tags, bare
  window.__runs = (e) => {
    const out = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) { const s = window.__bare(t.nodeValue); if (s) out.push(s); }
    return out;
  };
  // All that a scene says, and the sheet that it opens: bare, in one piece. The stage goes to the scene first, as a visitor does
  // who presses its control: a sheet can say what the shape behind it is.
  window.__said = async (id) => {
    const c = document.querySelector('.copy[data-id="' + id + '"]'), sheet = document.querySelector('#sheet'), st = window.__stage;
    if (!c) return null;
    if (st) {
      const k = st.stops.findIndex((s) => s.id === id || s.id.startsWith(id + '-'));
      if (k < 0) return null;
      st.goTo(k);
      for (let i = 0; i < 160 && !c.classList.contains('on'); i++) await S(50);
      if (!c.classList.contains('on')) return null;
    }
    let text = c.textContent;
    const b = c.querySelector('[data-open]');
    if (b && sheet) { b.click(); await S(250); text += ' ' + sheet.textContent; if (sheet.open) sheet.close(); await S(80); }
    return window.__bare(text);
  };
  window.__asked = () => { const d = document.querySelector('#consent'); return !!(d && d.open); };
})();

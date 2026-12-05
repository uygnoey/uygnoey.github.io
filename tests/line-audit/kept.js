// The probe of the text that left a scene for its sheet. The driver (kept.mjs) puts it into the page before the page starts.
(() => {
  const S = (ms) => new Promise((r) => setTimeout(r, ms));
  // a text as its words: the letters and the digits in small letters, with one space where anything else stood
  window.__words = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // The text that an element shows, with a space between two pieces of text that a tag parts: a number and the unit that a tag sets
  // beside it are two words, as they are for the eye. A text that is not drawn (a part that the screen hides, a row kept folded,
  // a text for screen readers only) is not shown, and is not read.
  window.__text = (e) => {
    const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    let out = '';
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const p = n.parentElement;
      if (!p || !p.getClientRects().length || (p.checkVisibility && !p.checkVisibility()) || p.closest('.sr-only')) continue;
      out += ' ' + n.nodeValue;
    }
    return out;
  };
  // All that a scene says, and the sheet that it opens: its words, in one piece. The stage goes to the scene first, as a visitor does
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
    let text = window.__text(c);
    const b = c.querySelector('[data-open]');
    if (b && sheet) { b.click(); await S(250); text += ' ' + window.__text(sheet); if (sheet.open) sheet.close(); await S(80); }
    return window.__words(text);
  };
  window.__asked = () => { const d = document.querySelector('#consent'); return !!(d && d.open); };
})();

// The line audit: it reads every line of text as the browser set it, and names the lines that break where they must not.
// It is put into the page before the page starts. The driver (run.mjs) then asks for one part at a time with __collect.
// A scene that is not on stage is laid out all the same, so its lines are read without moving the page.
//
// What is wrong in a line:
//   end       the line ends with a mark that belongs with the next word: · — – / → ← ( [ { + or a lone &
//   start     the line starts with a mark that belongs with the word before: · — – / ) ] } , . ; : ! ? % × →
//   hyph      a word is cut at its hyphen
//   cut       a line is cut inside a word, where there is no space
//   orphan    the last line of a block is three letters or less
//   over      a line goes past the edge of the screen;  spill: past the edge of its block
//   dotend    a dot between two items shows at the end of a line;  dotlost: it is hidden inside a line
//   rowstart, rowend   the same marks at the two ends of a line of a row that folds
// A line that the text ends on purpose (<br>) is not counted. A colon may end a line.
(() => {
  const END = /(?:[·—–\/→←(\[{+]|\s&)$/, START = /^[·—–\/)\]},.;:!?%×→]/;
  // Every line of text under root, as the browser set it: one entry for a block, with its lines.
  const read = (root) => {
    const blocks = new Map();
    const blockOf = (el) => { let e = el; while (e && e !== root) { const d = getComputedStyle(e).display; if (!d.startsWith('inline') && d !== 'contents') return e; e = e.parentElement; } return root; };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    const rg = document.createRange();
    let n, gap = true, br = false, last = null;
    while ((n = w.nextNode())) {
      if (n.nodeType === 1) { if (n.tagName === 'BR') { gap = true; br = true; } continue; }
      const p = n.parentElement; if (!p || !p.getClientRects().length) continue;
      // a dot that the page hides where its line ends is not on the line; other marks for the eye only are not read
      if (p.closest('.sr-only,script,style,noscript,svg,.sp.eol')) continue;
      const hid = p.closest('[aria-hidden="true"]'); if (hid && !hid.classList.contains('sp')) continue;
      const s = n.nodeValue, blk = blockOf(p);
      if (blk !== last) { gap = true; br = false; last = blk; }
      for (let i = 0; i < s.length; i++) {
        if (/\s/.test(s[i])) { gap = true; continue; }
        rg.setStart(n, i); rg.setEnd(n, i + 1);
        const b = rg.getBoundingClientRect(); if (!b.width && !b.height) continue;
        if (!blocks.has(blk)) blocks.set(blk, []);
        blocks.get(blk).push({ c: s[i], l: b.left, r: b.right, t: b.top, b: b.bottom, gap, br });
        gap = false; br = false;
      }
    }
    const out = [];
    for (const [el, cs] of blocks) {
      const lines = [];
      for (const ch of cs) {
        const cur = lines[lines.length - 1], mid = (ch.t + ch.b) / 2;
        if (cur && !ch.br && ((mid > cur.t && mid < cur.b) || ((cur.t + cur.b) / 2 > ch.t && (cur.t + cur.b) / 2 < ch.b)) && ch.l >= cur.lastL - 1) { cur.text += (ch.gap ? ' ' : '') + ch.c; cur.r = Math.max(cur.r, ch.r); cur.l = Math.min(cur.l, ch.l); cur.t = Math.min(cur.t, ch.t); cur.b = Math.max(cur.b, ch.b); cur.lastL = ch.l; }
        else lines.push({ text: ch.c, l: ch.l, r: ch.r, t: ch.t, b: ch.b, lastL: ch.l, cut: !!cur && !ch.gap, br: ch.br });
      }
      out.push({ el, lines });
    }
    return out;
  };
  const tag = (el) => (el.tagName || '').toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const path = (el, root) => { const a = []; let e = el; while (e && e !== root && a.length < 2) { a.unshift(tag(e)); e = e.parentElement; } return a.join('>'); };
  const scroller = (el, root) => { for (let a = el; a && a !== root.parentElement; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === 'auto' || ox === 'scroll') return a; } return null; };
  // What is wrong in the lines under root.
  window.__audit = (root, name) => {
    const flags = [], W = root.getBoundingClientRect(), rg = document.createRange();
    for (const { el, lines } of read(root)) {
      const who = path(el, root), cs = getComputedStyle(el), edge = el.getBoundingClientRect().right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth), sc = scroller(el, root);
      lines.forEach((ln, i) => {
        if (!sc && ln.r > innerWidth + 0.5) flags.push(`over ${who}: "${ln.text.slice(-14)}" +${Math.round(ln.r - innerWidth)}px`);
        else if (!sc && cs.whiteSpace !== 'nowrap' && ln.r > edge + 1.5) flags.push(`spill ${who}: "${ln.text.slice(-14)}" +${Math.round(ln.r - edge)}px`);
        if (i === lines.length - 1) return;
        const nx = lines[i + 1]; if (nx.br) return; // a line that the text ends on purpose
        const pair = `"${ln.text.slice(-18)} ⏎ ${nx.text.slice(0, 18)}"`;
        if (END.test(ln.text)) flags.push(`end ${who}: ${pair}`);
        else if (/-$/.test(ln.text) && nx.cut) flags.push(`hyph ${who}: ${pair}`);
        if (START.test(nx.text)) flags.push(`start ${who}: ${pair}`);
        if (nx.cut && !/[-\/—–·]$/.test(ln.text)) flags.push(`cut ${who}: ${pair}`);
      });
      if (lines.length > 1 && !lines[lines.length - 1].br) {
        const lastLn = lines[lines.length - 1].text, bare = lastLn.replace(/[\s.,·:;!?"'“”‘’()\[\]—–-]/g, '');
        if (bare.length > 0 && bare.length <= 3) flags.push(`orphan ${who}: "${lines[lines.length - 2].text.slice(-16)} ⏎ ${lastLn}"`);
      }
    }
    // a dot between two items: shown at the end of a line, or hidden in the middle of one, is wrong either way
    for (const dot of root.querySelectorAll('.sp')) {
      const a = dot.getBoundingClientRect(); if (!a.height) continue;
      const scope = dot.closest('p,li,dd,dt,h1,h2,h3,h4,summary,div,small') || root, w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      w.currentNode = dot; let end = false, some = false;
      for (let x = w.nextNode(); x; x = w.nextNode()) {
        if (dot.contains(x)) continue;
        const i = x.nodeValue.search(/\S/); if (i < 0) continue;
        rg.setStart(x, i); rg.setEnd(x, i + 1);
        const b = rg.getBoundingClientRect(); if (!b.height) continue;
        some = true; end = b.top > a.top + a.height * 0.6 || b.left < a.left - 2; break;
      }
      const hidden = dot.classList.contains('eol'), prev = (dot.parentElement.textContent || '').slice(0, 14);
      if (end && !hidden) flags.push(`dotend ${path(dot.parentElement, root)}: "${prev}" the dot ends its line and shows`);
      if (!end && hidden) flags.push(`dotlost ${path(dot.parentElement, root)}: "${prev}" the dot is hidden inside its line${some ? '' : ' (nothing after it)'}`);
    }
    // a row that folds (flex-wrap): its items are blocks of their own, so the marks at the two ends of each of its lines are read here
    const shown = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let s = ''; for (let x = w.nextNode(); x; x = w.nextNode()) { const p = x.parentElement; if (!p.getClientRects().length || p.closest('.sr-only,.sp.eol')) continue; const hid = p.closest('[aria-hidden="true"]'); if (hid && !hid.classList.contains('sp')) continue; s += x.nodeValue; } return s.replace(/\s+/g, ' ').trim(); };
    for (const box of [root, ...root.querySelectorAll('*')]) {
      const cs = getComputedStyle(box);
      if (!/flex/.test(cs.display) || cs.flexWrap === 'nowrap' || cs.flexDirection.startsWith('column') || !box.getClientRects().length) continue;
      const kids = [...box.children].map((k) => ({ k, r: k.getBoundingClientRect(), s: shown(k) })).filter((x) => x.r.width && x.s);
      const rows = [];
      for (const it of kids) { const row = rows[rows.length - 1]; if (row && it.r.top < row[row.length - 1].r.bottom - 2 && it.r.left >= row[row.length - 1].r.left) row.push(it); else rows.push([it]); }
      rows.forEach((row, i) => {
        const a = row[0].s, z = row[row.length - 1].s, who = path(box, root);
        if (START.test(a)) flags.push(`rowstart ${who}: "${a.slice(0, 22)}"`);
        if (i < rows.length - 1 && END.test(z)) flags.push(`rowend ${who}: "${z.slice(-22)} ⏎ ${rows[i + 1][0].s.slice(0, 14)}"`);
      });
    }
    return { name, flags: [...new Set(flags)] };
  };

  const S = (ms) => new Promise((r) => setTimeout(r, ms)), Q = (s) => document.querySelector(s), QA = (s) => [...document.querySelectorAll(s)];
  const still = () => { if (Q('#auditStill')) return; const st = document.createElement('style'); st.id = 'auditStill'; st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.append(st); };
  // The fonts a text needs are fetched when the text is first shown. Wait for them, and for the page to set its lines again.
  const settle = async () => { for (let i = 0; i < 40; i++) { await Promise.race([document.fonts.ready, S(5000)]); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); if (document.fonts.status === 'loaded') return; } };
  window.__settle = settle;
  // A card that is a dialog: nothing it holds makes it wider inside than it is, and its words and buttons stay between its paddings.
  window.__card = (c) => {
    const box = c.getBoundingClientRect(), cs = getComputedStyle(c), left = box.left + parseFloat(cs.paddingLeft), right = box.right - parseFloat(cs.paddingRight), flags = [];
    if (c.scrollWidth > c.clientWidth) flags.push(`it is ${c.scrollWidth}px wide inside a card of ${c.clientWidth}px`);
    for (const e of c.querySelectorAll('h2, p, span, b, small, button')) {
      const b = e.getBoundingClientRect();
      if (b.width && (b.right > right + 0.5 || b.left < left - 0.5)) flags.push(`out of the card: ${e.id || e.className || e.tagName.toLowerCase()} (${Math.round(b.left)} – ${Math.round(b.right)}; the card holds ${Math.round(left)} – ${Math.round(right)})`);
    }
    return flags;
  };
  // One part of the page at a time: 'scenes', 'sheets', 'list' (the sheet with every project, closed and unfolded), 'index'.
  window.__collect = async (part) => {
    still(); await settle();
    const out = [], sheet = Q('#sheet'), lab = '.copy[data-id="lab"]';
    // The cookie notice is a modal on every visit. The lines of its two screens are read first; then it is answered with its switches as
    // they stand, which allows nothing more, so that the page behind it can be read.
    const ask = Q('#consent');
    if (ask && ask.open) {
      const card = (name) => { const r = window.__audit(ask, name); r.flags.push(...window.__card(ask)); out.push(r); };
      card('notice');
      Q('#consentManage').click(); await S(60); await settle();
      card('notice, its settings');
      Q('#consentPick').click(); await S(60); await settle();
    }
    const dot = (k) => Q(`${lab} .dots button[data-lab="${k}"][aria-pressed]`), nLab = QA(`${lab} .dots button[aria-pressed]`).length;
    const open = async (sel, name, all) => {
      const b = Q(sel); if (!b) { out.push({ name, flags: ['missing ' + sel] }); return; }
      b.click(); await S(60);
      if (all) sheet.querySelectorAll('details').forEach((d) => { d.open = true; });
      await S(40); await settle();
      const r = window.__audit(sheet, name);
      // lines that are wrong only for a moment (the page sets them right a little later) are told from lines that stay wrong
      if (r.flags.length) { await S(600); await settle(); r.flags.push(`note: ${window.__audit(sheet, name).flags.length} of these are still there 600 ms later`); }
      out.push(r); sheet.close(); await S(30);
    };
    if (part === 'scenes') {
      for (const c of QA('.copy')) out.push(window.__audit(c, c.dataset.id));
      for (let k = 0; k < nLab; k++) { dot(k).click(); await S(40); await settle(); out.push(window.__audit(Q(lab), 'lab:' + k)); }
      if (nLab) dot(0).click();
    } else if (part === 'sheets') {
      for (const k of ['about', 'now', 'ai']) await open(`[data-open="${k}"]`, 'sheet:' + k);
      for (const i of [...new Set(QA('[data-open="work"][data-i]').map((b) => b.dataset.i))]) await open(`[data-open="work"][data-i="${i}"]`, 'sheet:work:' + i);
      for (let k = 0; k < nLab; k++) { dot(k).click(); await S(30); await open(`${lab} [data-open="lab"]`, 'sheet:lab:' + k); }
      if (nLab) dot(0).click();
    } else if (part === 'list') {
      await open('.copy[data-id="archive"] [data-open="arc"]', 'sheet:arc');
      await open('.copy[data-id="archive"] [data-open="arc"]', 'sheet:arc:rows-open', true);
    } else if (part === 'index') {
      const d = Q('#index'); Q('#idxBtn').click(); await S(80); await settle(); out.push(window.__audit(d, 'index')); d.close();
    }
    return out;
  };
})();

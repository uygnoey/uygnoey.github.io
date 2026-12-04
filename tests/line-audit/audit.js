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
//   unit      a line ends with a number, and the word that it counts starts the next line (32만 ⏎ 행). A date or a year counts nothing,
//             and two items of a row are not such a pair.
//   over      a line goes past the edge of the screen;  spill: past the edge of its block
//   dotend    a dot between two items shows at the end of a line;  dotlost: it is hidden inside a line
//   rowstart, rowend   the same marks at the two ends of a line of a row that folds
//   clip      a block hides what does not fit in it (a line clamp, a hidden overflow): words are lost without a sign
//   long      a text takes more lines than its place has room for (--lines, set in the style sheet where a place is tight)
//   touch     the texts of two cells of one row of a table are less than 4px apart
//   under, below   on the stage, the words of a scene start under the bar at the top, or end past the bottom of the screen
//   lap       a line of one block stands on a line of another block: their letters overlap
//   rail      a line of a scene, or a name on a shape, lies under the marks of the steps at the edge of the screen; or a control lies where a step is pressed
// What is wrong on the stage (__shapes: every stop is put on stage in turn, and the stage tells where it drew its beads and its names):
//   out       a shape, or a name on it, leaves the screen. A street is longer than the screen: its part between the left and the right edge is held against the top and the bottom
//   tag       a name on a shape stands on a line of the words of its scene
//   tint      what the page tells the browser about its colour is not the colour of the scene: the theme colour, light or dark, the colour of its bar
//   small     a shape, with the names on it, is less than 80% as wide as the largest place of its form that the scene leaves free on the side of the words
//   The rules out, tag and rail hold too while the eye is turned about the shape, at the four ends of the turn: with the device tilted,
//   on a screen that is touched; with the pointer in a corner of the screen, on any other.
//   still     at an end of that turn the eye is not turned about the shape, or at no end is it turned up or down: the shape is kept in
//             its place, and it must turn all the same
//   far       at an end of that turn the shape stands more than one and a half times as far as at rest: it is kept in its place, and it must stay large
//   held      at rest, with nobody turning the eye, the shape is held: it stands further than its pose says, or it is moved. The eye
//             sways a little by itself, and that is no turn to hold a shape for.
//   A form that goes between two shapes is kept at each of them in turn and read at both, so that the moment of reading does not decide
//   what is found; what small measures is the two together.
//             where the shape stands: the screen from the block of the words on, less the bar, the steps and the pager. A street has no place to fill.
//             A stop that is shown in the frame of another shape is not held against a place of its own: the other stop is.
// What a scene holds (__frame): a scene is a summary, and what it leaves out is in the sheet that it opens. The same holds for every scene.
//   list      a table or a list stands in a scene (table, ul, ol, dl)
//   card      a group of cards stands in a scene: more than one block with a frame (a border on three sides or more, or a ground
//             of its own) that holds two parts or more. What is pressed is not a card.
//   cap       a scene has more than 6 things that are pressed, or not one and only one of them opens a sheet, or it has more letters
//             than 200 in Korean and 340 in English (spaces are not counted). The scenes that open no sheet are listed, with the reason.
//   part      a scene is not made of the parts of the frame: kick, title, meta, figure, lede, control, in this order, each once at the
//             most, the first two always. The scenes with a make-up of their own are listed, with the reason.
//   run       a chapter is said to go through one list (one scene for each entry, all alike), and it has one scene
// A line that the text ends on purpose (<br>) is not counted. A colon may end a line.
// Each part comes back with the number of lines that were read in it. The driver fails where that number is 0.
// With it, __texts gives the words that show, scene by scene: the driver holds a phone against a wide screen with it.
(() => {
  const END = /(?:[·—–\/→←(\[{+]|\s&)$/, START = /^[·—–\/)\]},.;:!?%×→]/;
  // a number at the end of a line, as the page knows a number that counts the word after it; a date and a year count nothing
  const NUM = /(?:^|[\s(])(\d(?:[\d,.]*\d)?)[kKM+%×만천억조]?$/, DATED = /^(?:\d{4}\.\d{2}(?:\.\d{2})?|(?:19|20)\d{2})$/;
  // Every line of text under root, as the browser set it: one entry for a block, with its lines.
  const read = (root) => {
    const blocks = new Map();
    const blockOf = (el) => { let e = el; while (e && e !== root) { const d = getComputedStyle(e).display; if (!d.startsWith('inline') && d !== 'contents') return e; e = e.parentElement; } return root; };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    const rg = document.createRange();
    let n, gap = true, br = false, sep = false, last = null;
    while ((n = w.nextNode())) {
      if (n.nodeType === 1) { if (n.tagName === 'BR') { gap = true; br = true; } continue; }
      const p = n.parentElement; if (!p || !p.getClientRects().length) continue;
      // what a closed row keeps folded is not drawn; one engine still gives it a place when it is asked
      if (p.checkVisibility && !p.checkVisibility()) continue;
      // a dot that the page hides where its line ends is not on the line; other marks for the eye only are not read
      // (such a dot still parts the two items it stands between)
      const off = p.closest('.sr-only,script,style,noscript,svg,.sp.eol');
      if (off) { if (off.matches('.sp.eol')) sep = true; continue; }
      const hid = p.closest('[aria-hidden="true"]'); if (hid && !hid.classList.contains('sp')) continue;
      const s = n.nodeValue, blk = blockOf(p);
      if (blk !== last) { gap = true; br = false; sep = false; last = blk; }
      for (let i = 0; i < s.length; i++) {
        if (/\s/.test(s[i])) { gap = true; continue; }
        rg.setStart(n, i); rg.setEnd(n, i + 1);
        const b = rg.getBoundingClientRect(); if (!b.width && !b.height) continue;
        if (!blocks.has(blk)) blocks.set(blk, []);
        blocks.get(blk).push({ c: s[i], l: b.left, r: b.right, t: b.top, b: b.bottom, gap, br, sep });
        gap = false; br = false; sep = false;
      }
    }
    const out = [];
    for (const [el, cs] of blocks) {
      const lines = [];
      for (const ch of cs) {
        const cur = lines[lines.length - 1], mid = (ch.t + ch.b) / 2;
        if (cur && !ch.br && ((mid > cur.t && mid < cur.b) || ((cur.t + cur.b) / 2 > ch.t && (cur.t + cur.b) / 2 < ch.b)) && ch.l >= cur.lastL - 1) { cur.text += (ch.gap ? ' ' : '') + ch.c; cur.r = Math.max(cur.r, ch.r); cur.l = Math.min(cur.l, ch.l); cur.t = Math.min(cur.t, ch.t); cur.b = Math.max(cur.b, ch.b); cur.lastL = ch.l; }
        else lines.push({ text: ch.c, l: ch.l, r: ch.r, t: ch.t, b: ch.b, lastL: ch.l, cut: !!cur && !ch.gap, br: ch.br, sep: ch.sep });
      }
      out.push({ el, lines });
    }
    return out;
  };
  const tag = (el) => (el.tagName || '').toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  const path = (el, root) => { const a = []; let e = el; while (e && e !== root && a.length < 2) { a.unshift(tag(e)); e = e.parentElement; } return a.join('>'); };
  const scroller = (el, root) => { for (let a = el; a && a !== root.parentElement; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === 'auto' || ox === 'scroll') return a; } return null; };
  // What is wrong in the lines under root.
  // The lines a place has room for: --lines on the element itself (a value that only comes down from a parent is not its own).
  const roomOf = (el) => { const v = getComputedStyle(el).getPropertyValue('--lines').trim(), p = el.parentElement ? getComputedStyle(el.parentElement).getPropertyValue('--lines').trim() : ''; return v && v !== p ? +v || 0 : 0; };
  window.__audit = (root, name) => {
    const flags = [], W = root.getBoundingClientRect(), rg = document.createRange(), blocks = read(root);
    for (const { el, lines } of blocks) {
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
        // a number stays with the word that it counts; two items of a row are not such a pair
        const num = NUM.exec(ln.text);
        if (num && !DATED.test(num[1]) && !nx.cut && !nx.sep && /^\p{L}/u.test(nx.text)) flags.push(`unit ${who}: ${pair}`);
      });
      if (lines.length > 1 && !lines[lines.length - 1].br) {
        const lastLn = lines[lines.length - 1].text, bare = lastLn.replace(/[\s.,·:;!?"'“”‘’()\[\]—–-]/g, '');
        if (bare.length > 0 && bare.length <= 3) flags.push(`orphan ${who}: "${lines[lines.length - 2].text.slice(-16)} ⏎ ${lastLn}"`);
      }
      const room = roomOf(el);
      if (room && lines.length > room) flags.push(`long ${who}: ${lines.length} lines, the place has room for ${room} — "${lines[0].text.slice(0, 24)}"`);
    }
    // two lines of two blocks: the letters of one do not stand on the letters of the other (the middle of each line is held against the other)
    {
      const all = [];
      for (const { el, lines } of blocks) for (const ln of lines) { const h = ln.b - ln.t; all.push({ el, ln, t: ln.t + h * 0.15, b: ln.b - h * 0.15 }); }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], z = all[j]; if (a.el === z.el) continue;
        const y = Math.min(a.b, z.b) - Math.max(a.t, z.t), x = Math.min(a.ln.r, z.ln.r) - Math.max(a.ln.l, z.ln.l);
        if (y > 1 && x > 1) flags.push(`lap ${path(a.el, root)} on ${path(z.el, root)}: "${a.ln.text.slice(0, 16)}" and "${z.ln.text.slice(0, 16)}" stand on each other by ${Math.round(y)}px`);
      }
    }
    // a block that hides what does not fit in it: the words past its edge are lost without a sign
    for (const e of [root, ...root.querySelectorAll('*')]) {
      if (!e.getClientRects().length || !e.textContent.trim()) continue;
      const cs = getComputedStyle(e), clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
      if (!clamp && cs.overflowY !== 'hidden' && cs.overflowY !== 'clip') continue;
      if (cs.position === 'absolute' && parseFloat(cs.width) <= 1.5) continue; // a text for screen readers only
      const lost = e.scrollHeight - e.clientHeight;
      if (lost > 1) flags.push(`clip ${path(e, root)}: ${lost}px of "${e.textContent.trim().slice(0, 20)}" is not shown${clamp ? ' (line clamp ' + cs.webkitLineClamp + ')' : ''}`);
    }
    // two cells of one row of a table: their texts do not touch
    for (const tr of root.querySelectorAll('tr')) {
      const cells = [...tr.children].map((c) => { rg.selectNodeContents(c); return { c, b: rg.getBoundingClientRect() }; }).filter((x) => x.b.width);
      for (let i = 1; i < cells.length; i++) {
        const a = cells[i - 1], z = cells[i], gap = z.b.left - a.b.right;
        if (gap < 4 && z.b.top < a.b.bottom && a.b.top < z.b.bottom) flags.push(`touch ${path(tr, root)}: "${a.c.textContent.trim().slice(-12)}" and "${z.c.textContent.trim().slice(0, 12)}" are ${Math.round(gap)}px apart`);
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
    // with the flags, the number of lines that were read: where no line was read, no rule has said anything
    return { name, lines: blocks.reduce((n, b) => n + b.lines.length, 0), flags: [...new Set(flags)] };
  };

  const S = (ms) => new Promise((r) => setTimeout(r, ms)), Q = (s) => document.querySelector(s), QA = (s) => [...document.querySelectorAll(s)];
  // Nothing moves while the lines are read. The parts of a scene that is not on stage wait a little under their place: they are read in their place.
  const still = () => { if (Q('#auditStill')) return; const st = document.createElement('style'); st.id = 'auditStill'; st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}.copy>*{transform:none!important}'; document.head.append(st); };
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
  // The words of a scene against the bar at the top and the bottom of the screen. The stage only: the flat page scrolls.
  window.__fits = (copy) => {
    const flags = []; if (document.documentElement.classList.contains('flat')) return flags;
    const bar = Q('.bar'), top = bar ? bar.getBoundingClientRect().bottom : 0;
    let a = Infinity, b = -Infinity;
    for (const e of copy.querySelectorAll('*')) {
      if (!e.getClientRects().length || e.closest('[aria-hidden="true"]')) continue;
      if (!/^(BUTTON|A|TABLE|IMG)$/.test(e.tagName) && ![...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())) continue;
      const cs = getComputedStyle(e), r = e.getBoundingClientRect();
      if (!r.height || (cs.position === 'absolute' && parseFloat(cs.width) <= 1.5)) continue; // a text for screen readers only
      a = Math.min(a, r.top); b = Math.max(b, r.bottom);
    }
    if (a === Infinity) return flags;
    if (top - a > 1) flags.push(`under: the words start ${Math.round(top - a)}px under the bar (${innerWidth}x${innerHeight})`);
    if (b - innerHeight > 1) flags.push(`below: the words end ${Math.round(b - innerHeight)}px past the bottom of the screen (${innerWidth}x${innerHeight})`);
    return flags;
  };
  // Where the marks of the steps are drawn. Every mark is taken as long as the mark of the step on stage.
  window.__marks = () => {
    const btns = QA('.rail button').filter((b) => b.getClientRects().length); if (!btns.length) return [];
    const cur = btns.find((b) => b.getAttribute('aria-current') === 'true') || btns[0], mw = parseFloat(getComputedStyle(cur, '::after').width) || 0;
    return btns.map((b) => { const r = b.getBoundingClientRect(), mh = parseFloat(getComputedStyle(b, '::after').height) || 2, x1 = r.right - parseFloat(getComputedStyle(b).paddingRight), y = (r.top + r.bottom) / 2; return { l: x1 - mw, r: x1, t: y - mh / 2, b: y + mh / 2 }; });
  };
  // The steps at the edge of the screen against the words of a scene: no line of text lies under a mark of a step, and nothing else that is
  // pressed lies where a step is pressed. (Where a step is pressed may be wider than its mark: a line of text is not pressed.) The flat page has no steps.
  window.__rail = (copy) => {
    const flags = []; if (document.documentElement.classList.contains('flat')) return flags;
    const btns = QA('.rail button').filter((b) => b.getClientRects().length);
    if (!btns.length) return flags;
    const hit = (a, z) => Math.min(a.r, z.r) - Math.max(a.l, z.l) > 0.5 && Math.min(a.b, z.b) - Math.max(a.t, z.t) > 0.5;
    const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const press = btns.map(box), marks = window.__marks();
    for (const { lines } of read(copy)) for (const ln of lines) if (marks.some((m) => hit(m, ln))) flags.push(`rail: a line lies under the marks of the steps — "${ln.text.slice(0, 24)}"`);
    for (const e of copy.querySelectorAll('button, a[href], summary')) {
      if (!e.getClientRects().length) continue;
      if (press.some((q) => hit(q, box(e)))) flags.push(`rail: "${(e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 20)}" is pressed where a step is pressed`);
    }
    return [...new Set(flags)];
  };
  // The words that show, scene by scene. What a screen may draw another way is layout, not content, and is left out: the name by
  // the mark, the rail, the pager, the buttons of the bar. A lone dot between two items may be hidden where its line ends.
  const CONTROLS = 'script,style,template,noscript,dialog,.mark,.rail,.pager,.idx-btn,.tilt-btn,.prog';
  window.__texts = () => {
    const out = {}, w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue.replace(/\s+/g, ' ').trim(), p = n.parentElement;
      if (!t || /^[·/|—–-]$/.test(t) || p.closest(CONTROLS)) continue;
      let shows = !p.checkVisibility || p.checkVisibility(); // a text that is kept folded, or that the page skips, does not show
      for (let e = p; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || (cs.position === 'absolute' && parseFloat(cs.width) <= 1.5)) { shows = false; break; } }
      if (!shows) continue;
      const s = p.closest('.step'), scene = s ? s.id.replace(/^s-/, '') : 'page';
      (out[scene] ||= []).push(t);
    }
    return out;
  };
  // The room a scene leaves free for its shape. What takes room: the block the words on stage are set in,
  // the bar, the steps and the pager. The largest place a shape of the given width to height can take among them is looked for:
  // every pair of left and right edges, and every gap from top to bottom between what stands in that strip.
  // The place is looked for on the side of the words where the shape stands (shape: its box): beside them, under them or over them.
  // A shape that stands on the block of the words has no side: the block is then one more thing in the way.
  window.__room = (ratio, shape) => {
    const on = Q('.copy.on'), W = innerWidth, H = innerHeight, O = [];
    let X0 = 0, Y0 = 0, X1 = W, Y1 = H;
    const add = (r) => { if (r.right - r.left > 0.5 && r.bottom - r.top > 0.5 && r.bottom > 0 && r.top < H && r.right > 0 && r.left < W) O.push({ l: r.left, t: r.top, r: r.right, b: r.bottom }); };
    if (on) {
      const c = on.getBoundingClientRect();
      if (shape && shape[0] >= c.right - 1) X0 = Math.max(0, c.right); else if (shape && shape[2] <= c.left + 1) X1 = Math.min(W, c.left);
      else if (shape && shape[1] >= c.bottom - 1) Y0 = Math.max(0, c.bottom); else if (shape && shape[3] <= c.top + 1) Y1 = Math.min(H, c.top);
      else add(c);
    }
    for (const sel of ['.bar', '.rail', '.pager']) { const e = Q(sel); if (e && e.getClientRects().length && getComputedStyle(e).visibility === 'visible') add(e.getBoundingClientRect()); }
    const xs = [...new Set([X0, X1, ...O.flatMap((o) => [Math.min(X1, Math.max(X0, o.l)), Math.min(X1, Math.max(X0, o.r))])])].sort((a, b) => a - b);
    let best = { w: 0, h: 0, box: [0, 0, 0, 0] };
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
      const x0 = xs[i], x1 = xs[j]; if (x1 - x0 <= best.w) continue;
      const cut = O.filter((o) => o.r > x0 + 0.5 && o.l < x1 - 0.5).sort((a, b) => a.t - b.t);
      let y = Y0;
      for (const o of [...cut, { t: Y1, b: Y1 }]) {
        const gap = Math.min(o.t, Y1) - y;
        if (gap > 1) { const w = Math.min(x1 - x0, gap * ratio); if (w > best.w) best = { w, h: w / ratio, box: [x0, y, x1, Math.min(o.t, Y1)] }; }
        y = Math.max(y, o.b);
      }
    }
    return { best, n: O.length };
  };
  // The stage, stop by stop. A stop is put on stage; then the stage tells where it drew its beads and its names.
  // fly: the flight to the stop is waited for, as a visitor sees it. Without it the stop is shown at once as it stands at the end of its flight.
  // A little later the page has told the browser the colour of the scene.
  // TURN: how far the eye turns about a shape at the least, in radians, with the device tilted as far as it counts and with the pointer in a corner
  // RISE: how far it turns up or down at the least, at one of the ends
  // FAR: how many times as far as at rest a shape may stand at the most, to stay in its place at an end of that turn
  const SMALL = 0.8, PRESSED = 6, LETTERS = { ko: 200, en: 340 }, TURN = [0.19, 0.075], RISE = [0.08, 0.04], FAR = 1.5;
  // NONE: the scenes that open no sheet. OWN: the scenes that are not made of the parts of the frame. Each stands here with its reason.
  const NONE = { hero: 'the first scene leads to the scenes after it', contact: 'the last scene holds the ways to write', 'exp-0': 'this employer has no project to list yet' };
  const OWN = { hero: 'it holds the name, the role and the count of the days', contact: 'it holds the address and the ways to write' };
  // the parts of the frame, in their order; a scene has the first two
  const PARTS = [['kick', 'p.kick', 1], ['title', 'h2', 1], ['meta', 'p.meta'], ['figure', 'div.fig'], ['lede', 'p.lede'], ['control', 'button.more']];
  window.__frame = (c) => {
    const flags = [], drawn = (e) => e.getClientRects().length > 0, id = c.dataset.id;
    for (const e of c.querySelectorAll('table, ul, ol, dl')) if (drawn(e)) flags.push(`list: a ${e.tagName.toLowerCase()}${e.classList[0] ? '.' + e.classList[0] : ''} stands in the scene`);
    const solid = (v) => { const m = String(v).match(/[\d.]+/g) || []; return m.length < 4 || +m[3] > 0.02; };
    const cards = [...c.querySelectorAll('*')].filter((e) => {
      if (!drawn(e) || e.children.length < 2 || e.closest('button, a[href], summary')) return false;
      const cs = getComputedStyle(e), sides = ['Top', 'Right', 'Bottom', 'Left'].filter((s) => parseFloat(cs['border' + s + 'Width']) > 0 && cs['border' + s + 'Style'] !== 'none' && solid(cs['border' + s + 'Color'])).length;
      return sides >= 3 || solid(cs.backgroundColor);
    });
    if (cards.length > 1) flags.push(`card: ${cards.length} framed blocks stand in the scene (${[...new Set(cards.map((e) => e.tagName.toLowerCase() + (e.classList[0] ? '.' + e.classList[0] : '')))].join(', ')})`);
    const pressed = [...c.querySelectorAll('button, a[href], summary, input, select, [role="button"]')].filter(drawn), opens = pressed.filter((e) => e.matches('[data-open]'));
    if (pressed.length > PRESSED) flags.push(`cap: ${pressed.length} things are pressed in the scene, more than ${PRESSED}`);
    if (id in NONE) { if (opens.length) flags.push(`cap: ${opens.length} of the controls of the scene open a sheet; the audit lists it as a scene that opens none (${NONE[id]})`); }
    else if (opens.length !== 1) flags.push(opens.length ? `cap: ${opens.length} controls of the scene open a sheet, more than 1` : 'cap: no control of the scene opens a sheet');
    // the parts of a scene are the parts of the frame, in its order, each once at the most; a block that only groups parts is looked into
    if (!(id in OWN)) {
      const got = [], walk = (e) => { for (const k of e.children) { if (!drawn(k)) continue; const p = PARTS.findIndex((x) => k.matches(x[1])); if (p >= 0) got.push(p); else if (k.tagName === 'DIV' && k.children.length) walk(k); else flags.push(`part: ${tag(k)} is no part of the frame of a scene`); } };
      walk(c);
      PARTS.forEach((x, p) => { const n = got.filter((g) => g === p).length; if (n > 1) flags.push(`part: the scene has ${n} parts "${x[0]}"`); else if (!n && x[2]) flags.push(`part: the scene has no ${x[0]}`); });
      for (let i = 1; i < got.length; i++) if (got[i] < got[i - 1]) { flags.push(`part: the ${PARTS[got[i]][0]} stands after the ${PARTS[got[i - 1]][0]}`); break; }
    }
    let n = 0;
    const w = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
    for (let t = w.nextNode(); t; t = w.nextNode()) { const p = t.parentElement; if (p && drawn(p) && !p.closest('.sr-only')) n += t.nodeValue.replace(/\s+/g, '').length; }
    const max = LETTERS[document.documentElement.lang] || LETTERS.en;
    if (n > max) flags.push(`cap: the scene has ${n} letters, more than ${max}`);
    return flags;
  };
  window.__shapes = async (fly, from, to) => {
    const st = window.__stage, root = document.documentElement;
    if (!st || !st.world || !st.world.bounds || root.classList.contains('flat')) return [{ name: 'stage', lines: 0, flags: ['the stage is off'] }];
    const W = st.world, out = [], frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); });
    const nums = (c) => { const m = String(c).match(/-?[\d.]+/g) || []; return /^color\(/.test(c) ? m.slice(0, 3).map((v) => Math.round(v * 255)) : m.slice(0, 3).map(Number); };
    const ofHex = (h) => { const n = parseInt(String(h).slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
    // until a stop is read otherwise, the eye is not turned, and a form that goes between two shapes is kept at the first
    if (W.alt) W.alt(0);
    if (W.tilt) W.tilt(0, 0, false);
    if (W.pointer) W.pointer(0, 0, false, false);
    for (let k = from || 0; k < (to == null ? st.stops.length : to); k++) {
      const flags = [], iw = innerWidth, ih = innerHeight;
      st.goTo(k);
      if (!fly) W.snap();
      await frames(2);
      let b = W.bounds();
      for (let i = 0; i < (fly ? 300 : 60) && !(b.rest && W.stats().settled); i++) { await S(50); b = W.bounds(); }
      if (!(b.rest && W.stats().settled)) flags.push('the stage did not come to rest');
      if (fly) { await S(300); b = W.bounds(); }
      if (b.stop !== st.stops[k].id) flags.push(`the stage shows ${b.stop}`);
      const street = b.form === 'street', body = street ? b.mid : b.beads;
      const on = Q('.copy.on'), lines = on ? read(on).flatMap((x) => x.lines) : [], marks = window.__marks();
      // where the shape and its names stand: on the screen, off the words of the scene and off the marks of the steps
      const judge = (v, how) => {
        const bd = street ? v.mid : v.beads;
        const held = (q, what, sides) => {
          const o = [];
          if (sides && q[0] < -1) o.push(`${Math.round(-q[0])}px past the left edge`);
          if (sides && q[2] > iw + 1) o.push(`${Math.round(q[2] - iw)}px past the right edge`);
          if (q[1] < -1) o.push(`${Math.round(-q[1])}px past the top`);
          if (q[3] > ih + 1) o.push(`${Math.round(q[3] - ih)}px past the bottom`);
          if (o.length) flags.push(`out: ${how}${what} is ${o.join(', ')} of the screen (${iw}x${ih})`);
        };
        if (bd[0] > bd[2]) flags.push(`out: ${how}no bead of the shape is on the screen`); else held(bd, 'the shape', !street);
        for (const t of v.tags) {
          if (!t.on) continue;
          held(t.box, `the name ${t.id}`, true);
          const q = { l: t.box[0], t: t.box[1], r: t.box[2], b: t.box[3] }, over = (z) => Math.min(q.r, z.r) - Math.max(q.l, z.l) > 1 && Math.min(q.b, z.b) - Math.max(q.t, z.t) > 1;
          const ln = lines.find(over);
          if (ln) flags.push(`tag: ${how}the name ${t.id} stands on the line "${ln.text.slice(0, 24)}"`);
          if (marks.some(over)) flags.push(`rail: ${how}the name ${t.id} lies under the marks of the steps`);
        }
      };
      // A form that goes between two shapes is read at each of them: the one that is on stage at the moment of reading must not decide what is found.
      // An engine that cannot keep such a form at one shape is read as it comes.
      const whole = [1e9, 1e9, -1e9, -1e9], grow = (q) => { whole[0] = Math.min(whole[0], q[0]); whole[1] = Math.min(whole[1], q[1]); whole[2] = Math.max(whole[2], q[2]); whole[3] = Math.max(whole[3], q[3]); };
      const touch = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0, eased = !W.stats().turn;
      for (const ph of !fly && W.alt && b.alt ? [0, 1] : [0]) {
        const at = ph ? 'in its second shape, ' : '';
        let v = b;
        if (ph) { W.alt(ph); W.snap(); await frames(2); v = W.bounds(); }
        judge(v, at);
        // nobody turns the eye: the shape is not held, so it stands as large as its pose says, at whatever moment it is read
        { const h = W.stats().hold; if (h && (h[0] > 1.002 || Math.abs(h[1]) + Math.abs(h[2]) > 0.002)) flags.push(`held: ${at}at rest the shape stands ${h[0].toFixed(3)} times as far as its pose says, and is moved by ${(Math.abs(h[1]) + Math.abs(h[2])).toFixed(4)} of the screen`); }
        const bd = street ? v.mid : v.beads;
        if (bd[0] <= bd[2]) grow(bd);
        for (const t of v.tags) if (t.on) grow(t.box);
        // The eye turns about the shape with the device, and with the pointer: the same holds at the four ends of that turn.
        // An engine that cannot turn the eye at once is given the time to turn it.
        if (fly || !W.tilt || !W.pointer) continue;
        let rise = -1;
        for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          if (touch) W.tilt(x, y, true); else W.pointer(x, y, true, false);
          W.snap();
          if (eased) await S(900); else await frames(2);
          const how = `${at}with the ${touch ? 'device tilted' : 'pointer'} ${y < 0 ? 'up' : 'down'} and to the ${x < 0 ? 'left' : 'right'}, `, { turn, hold } = W.stats();
          judge(W.bounds(), how);
          // the shape is kept in its place, and the eye still turns about it
          if (turn && Math.abs(turn[0]) < TURN[touch ? 0 : 1]) flags.push(`still: ${how}the eye is turned ${Math.abs(turn[0]).toFixed(3)} about the shape, less than ${TURN[touch ? 0 : 1]}`);
          if (turn) rise = Math.max(rise, Math.abs(turn[1]));
          // and it is kept there by a step back that leaves it large
          if (hold && hold[0] > FAR) flags.push(`far: ${how}the shape stands ${hold[0].toFixed(2)} times as far as at rest, more than ${FAR} times`);
        }
        // up or down the eye turns at one of those ends at the least: at the other it may stand as low or as high as it can
        if (rise >= 0 && rise < RISE[touch ? 0 : 1]) flags.push(`still: ${at}with the ${touch ? 'device tilted' : 'pointer'} to an end, the eye is turned ${rise.toFixed(3)} up or down at the most, less than ${RISE[touch ? 0 : 1]}`);
        if (touch) W.tilt(0, 0, false); else W.pointer(0, 0, false, false);
        W.snap();
        if (eased) await S(900); else await frames(1);
      }
      if (W.alt && b.alt) { W.alt(0); if (!fly) { W.snap(); await frames(1); } }
      // the colour of the scene, as the page tells it to the browser
      const end = W.end, tc = Q('meta[name="theme-color"]'), sc = Q('meta[name="color-scheme"]'), bar = Q('.bar'), e3 = ofHex(end), light = (e3[0] * 299 + e3[1] * 587 + e3[2] * 114) / 255000 > 0.45;
      for (let i = 0; i < 30 && tc && tc.content !== end; i++) await S(40);
      const page = getComputedStyle(root).getPropertyValue('--page').trim(), bc = bar ? getComputedStyle(bar).backgroundColor : '';
      if (page !== end) flags.push(`tint: the page holds the colour ${page || 'none'}, the scene turns to ${end}`);
      if (!tc || tc.content !== end) flags.push(`tint: the theme colour is ${tc ? tc.content : 'not there'}, the scene turns to ${end}`);
      if (!sc || sc.content !== (light ? 'light' : 'dark')) flags.push(`tint: the page says it is "${sc ? sc.content : ''}", the scene is ${light ? 'light' : 'dark'}`);
      if (nums(bc).length < 3 || nums(bc).some((v, i) => Math.abs(v - e3[i]) > 1)) flags.push(`tint: the bar has the colour ${bc || 'none'}, the scene turns to ${end}`);
      // the steps stand at the right edge on a phone: the same holds for their strip
      const rail = Q('.rail'), rc = rail ? getComputedStyle(rail).backgroundColor : '';
      if (rail && (nums(rc).length < 3 || nums(rc).some((v, i) => Math.abs(v - e3[i]) > 1))) flags.push(`tint: the strip of the steps has the colour ${rc || 'none'}, the scene turns to ${end}`);
      // the shape with the names that show on it, held against the largest place it could take
      const sw = whole[2] - whole[0], sh = whole[3] - whole[1], room = street || sw <= 0 || sh <= 0 ? null : (() => { try { return window.__room(sw / sh, whole); } catch (e) { return null; } })();
      if (room && !b.as && sw < room.best.w * SMALL) flags.push(`small: the shape is ${Math.round(sw)}px wide, ${Math.round((sw / room.best.w) * 100)}% of the ${Math.round(room.best.w)}px that the scene leaves free for it`);
      out.push({ name: 'stage:' + st.stops[k].id, lines: 1, flags, box: body, tags: b.tags, whole, room: room ? { w: Math.round(room.best.w), h: Math.round(room.best.h), box: room.best.box.map(Math.round), fill: Math.round((sw / room.best.w) * 100) / 100 } : null });
    }
    if (to == null) { st.goTo(0); W.snap(); await frames(2); }
    if (W.alt) W.alt(null);
    return out;
  };
  // One part of the page at a time: 'scenes', 'sheets', 'list' (the sheet with every project, closed and unfolded), 'index'.
  window.__collect = async (part) => {
    still(); await settle();
    const out = [], sheet = Q('#sheet');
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
    const open = async (sel, name, all) => {
      const b = Q(sel); if (!b) { out.push({ name, lines: 0, flags: ['missing ' + sel] }); return; }
      b.click(); await S(60);
      if (all) sheet.querySelectorAll('details').forEach((d) => { d.open = true; });
      await S(40); await settle();
      const r = window.__audit(sheet, name);
      // lines that are wrong only for a moment (the page sets them right a little later) are told from lines that stay wrong
      if (r.flags.length) { await S(600); await settle(); r.flags.push(`note: ${window.__audit(sheet, name).flags.length} of these are still there 600 ms later`); }
      out.push(r); sheet.close(); await S(30);
    };
    if (part === 'scenes') {
      const scene = (c, name) => { const r = window.__audit(c, name); r.flags.push(...window.__fits(c), ...window.__rail(c), ...window.__frame(c)); out.push(r); };
      for (const c of QA('.copy')) scene(c, c.dataset.id);
      // a chapter whose scenes are the entries of one list has two scenes at the least: its style may name it (one-template.mjs)
      const st = window.__stage, per = {};
      if (st) {
        for (const s of st.stops) if (s.run) per[s.ch] = (per[s.ch] || 0) + 1;
        const one = Object.keys(per).filter((k) => per[k] < 2);
        if (one.length) out.push({ name: 'chapters', lines: 1, flags: one.map((k) => `run: the chapter "${k}" is said to go through one list, and it has one scene`) });
      }
    } else if (part === 'sheets') {
      // every sheet a scene opens, but the list of the projects (the part 'list' reads it)
      const seen = new Set();
      for (const b of QA('.copy [data-open]')) {
        const k = b.dataset.open + (b.dataset.i != null ? ':' + b.dataset.i : '');
        if (b.dataset.open === 'arc' || seen.has(k)) continue;
        seen.add(k);
        await open(`.copy [data-open="${b.dataset.open}"]${b.dataset.i != null ? `[data-i="${b.dataset.i}"]` : ''}`, 'sheet:' + k);
      }
    } else if (part === 'list') {
      await open('.copy[data-id="archive"] [data-open="arc"]', 'sheet:arc');
      await open('.copy[data-id="archive"] [data-open="arc"]', 'sheet:arc:rows-open', true);
    } else if (part === 'index') {
      const d = Q('#index'); Q('#idxBtn').click(); await S(80); await settle(); out.push(window.__audit(d, 'index')); d.close();
    }
    return out;
  };
})();

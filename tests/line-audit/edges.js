// The edges of the screen, as Safari reads them.
// Safari paints the area under its own bars in the colour that WebKit reads at the edge of the page. Where WebKit finds no element there, the bar
// is a dark or a light sheet of the system over the page. This file reads the page the way WebKit does (WebKit 625.2, the engine of Safari 27.2):
//   LocalFrameView::fixedContainerEdges for what stands at an edge and which colour it gives,
//   Page::updateFixedContainerEdges for what is kept from one reading to the next.
// At the middle of each edge, 4px inside the screen, WebKit takes the topmost element, whatever its pointer-events and also behind a modal. It goes
// up from that element to the first one that is fixed or sticky and is neither hidden nor too small. That element is the edge. Its colour is the one
// background colour found on the way up (laid over the colour of the page when it is thinner than 0.75). With no background colour, WebKit takes a
// sample of pixels, once, and keeps it for as long as the same element stands at the edge. The backdrop of a modal is a sheet that dims the page:
// it keeps the colour that was there.
// The top edge has one more rule. On a phone it is read at every reading. Where the bar of the browser lies along the top as on a tablet or a desktop,
// it is read only until the visitor first touches or scrolls the page; after that the element and the colour of the last reading are kept for as long
// as that element is drawn, and when it is gone the edge is gone. The driver asks for both: __edges({as:'again'}) and __edges({as:'once',canTop:false}).
// It is put into the page before the page starts.
(() => {
  const MARGIN = 4, THIN = 10, MIN = 0.9, MAX = 1.05, FAINT = 0.1, SOLID = 0.75;
  const NEXT = { left: 'top', top: 'right', right: 'bottom', bottom: 'left' };
  const css = (e, p) => getComputedStyle(e, p || null);
  const name = (e) => !e ? '' : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  // a colour of a computed style: rgb(), rgba(), color(srgb …)
  const rgba = (s) => {
    const m = String(s).match(/-?[\d.]+(?:e-?\d+)?%?/g) || [];
    if (/^color\(/.test(s)) { const v = m.map(parseFloat); return [v[0] * 255, v[1] * 255, v[2] * 255, v.length > 3 ? v[3] : 1]; }
    if (!/^rgb/.test(s) || m.length < 3) return [0, 0, 0, 0];
    const v = m.map(parseFloat); return [v[0], v[1], v[2], v.length > 3 ? (/%$/.test(m[3]) ? v[3] / 100 : v[3]) : 1];
  };
  const over = (under, top) => { // source over, as blendSourceOver
    if (!(under[3] > 0) || top[3] >= 1) return top;
    if (!(top[3] > 0)) return under;
    const a = top[3] + under[3] * (1 - top[3]);
    return [0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / a).concat(a);
  };
  const hex = (c) => !c ? '' : '#' + c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('') + (c[3] < 0.999 ? '/' + (Math.round(c[3] * 1000) / 1000) : '');
  // the colour of the page (pageExtendedBackgroundColor): white, the background of html over it, the background of body over that
  const pageColour = () => {
    let c = [255, 255, 255, 1];
    for (const e of [document.documentElement, document.body]) if (e) c = over(c, rgba(css(e).backgroundColor));
    return c;
  };
  const view = (vh) => { const iw = document.documentElement.clientWidth, ih = innerHeight; return { iw, ih, vh: vh || ih }; };
  const along = (side) => side === 'top' || side === 'bottom';
  const point = (side, v) => side === 'top' ? [v.iw / 2, MARGIN] : side === 'bottom' ? [v.iw / 2, v.ih - MARGIN] : side === 'left' ? [MARGIN, v.ih / 2] : [v.iw - MARGIN, v.ih / 2];
  // how long an element is along an edge, held against the screen: the screen as fixed elements are laid out in it, less the margin, or the
  // screen the viewport units stand for, whichever is shorter
  const compare = (side, e, v) => {
    const r = e.getBoundingClientRect(), len = along(side) ? r.width : r.height;
    const scr = along(side) ? Math.min(v.iw - 2 * MARGIN, v.iw) : Math.min(v.ih - 2 * MARGIN, v.vh);
    return len < scr * MIN ? 'smaller' : len < scr * MAX ? 'similar' : 'larger';
  };
  const REPLACED = /^(IMG|CANVAS|VIDEO|IFRAME|EMBED|OBJECT)$/;
  const hasBg = (e, p) => { const s = css(e, p); return rgba(s.backgroundColor)[3] > 0 || s.backgroundImage !== 'none'; };
  const shown = (s) => s.display !== 'none' && s.content !== 'none' && s.content !== 'normal';
  const hasChild = (e) => [...e.childNodes].some((n) => (n.nodeType === 1 && css(n).display !== 'none') || (n.nodeType === 3 && n.nodeValue.trim())) || shown(css(e, '::before')) || shown(css(e, '::after'));
  const isBox = (e) => { const d = css(e).display; return d !== 'contents' && d !== 'none' && (!/^inline$/.test(d) || REPLACED.test(e.tagName)); };
  const hidden = (e) => {
    const s = css(e);
    if (s.visibility !== 'visible' || +s.opacity === 0) return true;
    if (+s.opacity < FAINT) return true;
    return !hasBg(e) && s.backdropFilter === 'none' && (s.webkitBackdropFilter || 'none') === 'none' && !hasChild(e) && !REPLACED.test(e.tagName);
  };
  const filtered = (s) => (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none');
  // the background colour of an element that counts for an edge: not of a thin, a hidden or a short element
  const primary = (side, e, v) => {
    if (!isBox(e)) return null;
    if (!(e.offsetWidth > THIN) || !(e.offsetHeight > THIN)) return null;
    if (hidden(e)) return null;
    if (compare(side, e, v) === 'smaller') return null;
    return rgba(css(e).backgroundColor);
  };
  const candidate = (side, e, v) => {
    const s = css(e);
    if (s.position !== 'fixed' && s.position !== 'sticky') return 'NotFixedOrSticky';
    const L = compare(side, e, v), A = compare(NEXT[side], e, v);
    if (hidden(e)) return 'IsHiddenOrTransparent';
    const dim = L !== 'smaller' && A !== 'smaller' && hasBg(e) && !hasChild(e) && (+s.opacity < 1 || (() => { const c = primary(side, e, v); return !!c && c[3] > 0 && c[3] < 1; })());
    if (L === 'smaller') return A !== 'smaller' ? 'IsSidebar' : 'TooSmall';
    if (!dim && A === 'larger') return 'TooLarge';
    if (dim) return 'IsDimmingLayer';
    if (L === 'similar' && A === 'similar') return parseInt(s.zIndex, 10) < 0 ? 'NegativeZIndex' : 'IsViewportSizedCandidate';
    return 'IsCandidate';
  };
  // What a hit test for the edges passes over: a layer that is not fixed or sticky, has nothing fixed or sticky in it and stands in nothing fixed
  // or sticky; and a block that scrolls its own content and has no background.
  const LAYER = (e) => { const s = css(e); return e === document.documentElement || s.position !== 'static' || +s.opacity < 1 || s.transform !== 'none' || (s.translate && s.translate !== 'none') || (s.scale && s.scale !== 'none') || (s.rotate && s.rotate !== 'none') || s.filter !== 'none' || filtered(s) || s.mixBlendMode !== 'normal' || s.isolation === 'isolate' || s.overflowX !== 'visible' || s.overflowY !== 'visible' || (s.clipPath && s.clipPath !== 'none') || (s.maskImage && s.maskImage !== 'none') || /opacity|transform/.test(s.willChange || ''); };
  const held = (e) => { const p = css(e).position; return p === 'fixed' || p === 'sticky'; };
  const passed = (e) => {
    let layer = e; while (layer && !LAYER(layer)) layer = layer.parentElement;
    if (!layer) return false;
    for (let a = e; a; a = a.parentElement) { const s = css(a); if (/auto|scroll/.test(s.overflowX + s.overflowY) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1) && !hasBg(a)) return true; }
    let anc = false; for (let a = layer.parentElement; a; a = a.parentElement) if (held(a)) { anc = true; break; }
    if (held(layer) || anc) return false;
    return ![...layer.querySelectorAll('*')].some((d) => held(d) && css(d).display !== 'none');
  };
  // what lies under a point, topmost first, as the browser says it
  let force = null;
  const under = (x, y, ignore) => {
    if (ignore) { force = force || Object.assign(document.createElement('style'), { textContent: '*,*::before,*::after{pointer-events:auto!important}' }); document.head.appendChild(force); }
    const list = document.elementsFromPoint(x, y);
    if (ignore) force.remove();
    return list;
  };
  // The same list made by hand. With a modal open the rest of the page is inert, and the browser passes over it when asked what lies under a point;
  // WebKit, on its first look at an edge, does not. The order is the order of painting: by stacking context, then by z-index, then by place in the document.
  // It knows the boxes of the elements, not those of ::before and ::after: the driver holds it against the list of the browser at the edges it reads.
  const CTX = (e, s) => s.position === 'fixed' || s.position === 'sticky' || (s.position !== 'static' && s.zIndex !== 'auto') || (s.zIndex !== 'auto' && !!e.parentElement && /flex|grid/.test(css(e.parentElement).display)) || +s.opacity < 1 || s.transform !== 'none' || (s.translate && s.translate !== 'none') || (s.scale && s.scale !== 'none') || (s.rotate && s.rotate !== 'none') || s.filter !== 'none' || filtered(s) || s.mixBlendMode !== 'normal' || s.isolation === 'isolate' || (s.clipPath && s.clipPath !== 'none') || (s.maskImage && s.maskImage !== 'none') || /opacity|transform|filter/.test(s.willChange || '') || /paint|layout|strict|content/.test(s.contain || '');
  const keyOf = (e) => {
    const out = [];
    for (let a = e; a && a !== document.documentElement; a = a.parentElement) {
      const s = css(a), ctx = CTX(a, s);
      if (a === e || ctx) out.unshift([ctx || s.position !== 'static' ? (parseInt(s.zIndex, 10) || 0) : -0.5, a]);
    }
    return out;
  };
  const drawnOver = (ka, kb) => { // is a painted over b
    for (let i = 0; ; i++) {
      const x = ka[i], y = kb[i];
      if (!x && !y) return false;
      if (!x) return y[0] < 0;      // b stands inside a: over it, unless its z-index is below zero
      if (!y) return !(x[0] < 0);
      if (x[1] === y[1]) continue;
      if (x[0] !== y[0]) return x[0] > y[0];
      return !!(y[1].compareDocumentPosition(x[1]) & 4);
    }
  };
  const modals = () => { try { return [...document.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal')); } catch (x) { return []; } };
  const px = (v) => parseFloat(v) || 0;
  const backRect = (m) => { const s = css(m, '::backdrop'); if (s.display === 'none') return null; return { left: px(s.left), top: px(s.top), right: document.documentElement.clientWidth - px(s.right), bottom: innerHeight - px(s.bottom) }; };
  const byHand = (x, y, ignore) => {
    const ms = modals(), inM = (e) => ms.some((m) => m.contains(e));
    const at = (e) => {
      const s = css(e);
      if (s.display === 'none' || s.display === 'contents' || s.visibility !== 'visible') return false;
      if (!ignore && (s.pointerEvents === 'none' || (ms.length && !inM(e)) || e.closest('[inert]'))) return false;
      for (const r of e.getClientRects()) if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) return true;
      return false;
    };
    const all = [...document.body.querySelectorAll('*')].filter(at), keys = new Map(all.map((e) => [e, keyOf(e)]));
    const cmp = (a, b) => (drawnOver(keys.get(a), keys.get(b)) ? -1 : 1);
    const list = all.filter(inM).sort(cmp);
    for (const m of ms) { const r = backRect(m); if (r && x >= r.left && x < r.right && y >= r.top && y < r.bottom && !list.includes(m)) list.push({ backdropOf: m }); }
    return list.concat(all.filter((e) => !inM(e)).sort(cmp));
  };
  const top = (e) => { try { return e.matches(':modal') || e.matches(':popover-open'); } catch (x) { return false; } };
  // one edge: the element WebKit takes for it, and what it knows of its colour
  const find = (side, v, ignore) => {
    const [x, y] = point(side, v), list = modals().length ? byHand(x, y, ignore) : under(x, y, ignore), got = list.find((e) => e.backdropOf || !passed(e)), hit = got && got.backdropOf ? got.backdropOf : got;
    const res = { hit: name(hit) + (got && got.backdropOf ? '::backdrop' : ''), way: [], container: null, el: null, kind: '', filter: false, retry: false, bg: null };
    if (!hit) return res;
    // an element with a backdrop of its own (a modal dialog), hit on itself or on its backdrop: the edge is that element, as a sheet that dims the page
    if (top(hit) && css(hit, '::backdrop').display !== 'none') {
      const s = css(hit, '::backdrop'); let c = rgba(s.backgroundColor);
      if (+s.opacity < FAINT || !(c[3] > 0)) c = pageColour();
      return Object.assign(res, { container: name(hit), el: hit, kind: 'backdrop', dim: true, whole: true, bg: c });
    }
    let first = null, many = false, none = false;
    for (let e = hit; e; e = e.parentElement) {
      if (css(e).display === 'contents') continue;
      const kind = candidate(side, e, v);
      if (kind !== 'IsHiddenOrTransparent') {
        if (filtered(css(e))) res.filter = true;
        else { const c = primary(side, e, v); if (c && c[3] > 0) { if (!first) first = c; else if (hex(first) !== hex(c)) many = true; } }
      }
      res.way.push(name(e) + ':' + kind);
      if (kind === 'NegativeZIndex' || kind === 'TooLarge' || kind === 'IsHiddenOrTransparent') none = css(e).pointerEvents === 'none' || !!e.closest('[inert]');
      else if (kind === 'IsViewportSizedCandidate' || kind === 'IsDimmingLayer' || kind === 'IsSidebar' || kind === 'IsCandidate')
        return Object.assign(res, { container: name(e), el: e, kind, whole: kind === 'IsViewportSizedCandidate', dim: kind === 'IsDimmingLayer', side: kind === 'IsSidebar', bg: many ? null : first, many });
    }
    res.retry = none;
    return res;
  };
  // The state WebKit keeps: for each edge its colour ('multiple' where a backdrop filter is found, 'pixels' where it takes a sample) and its element.
  // There is one state for each way of reading that the driver asks for.
  const fresh = () => ({ colours: {}, els: {}, how: {} });
  const states = {};
  const has = (st, side) => side in st.colours;
  const read = (side, v, st) => {
    let r = find(side, v, true);
    if (r.retry) { const again = find(side, v, false); again.retried = true; again.first = r.way; r = again; }
    if (!r.el) return r;
    const page = pageColour(), lay = (c) => (c[3] >= 1 ? c : over(page, c));
    if (r.filter) return Object.assign(r, { colour: 'multiple', how: 'a backdrop filter stands at the edge' });
    if ((r.dim || r.whole || r.side) && has(st, side)) return Object.assign(r, { colour: st.colours[side], how: 'kept: a sheet over the page, a block as large as the screen, or a side bar does not change the colour that was there' });
    if (r.bg && r.bg[3] > 0) return Object.assign(r, { colour: r.dim || r.bg[3] < SOLID ? lay(r.bg) : r.bg.slice(0, 3).concat(1), how: 'background' });
    if (st.els[side] === r.el && has(st, side)) return Object.assign(r, { colour: st.colours[side], how: 'kept: the same element stood at the edge, and it has no background colour' });
    return Object.assign(r, { colour: 'pixels', how: r.many ? 'pixels: more than one background colour on the way up' : 'pixels: no background colour on the way up' });
  };
  // One reading, as WebKit makes it when a fixed element comes or goes. sides: the edges Safari has a bar at. as: the state that is read on and kept.
  // canTop: false once the visitor has touched or scrolled the page, where the top is read only before that.
  window.__edges = (opt = {}) => {
    const key = opt.as || 'again', v = view(opt.vh), sides = opt.sides || ['top', 'right', 'bottom', 'left'], st = opt.fresh ? fresh() : (states[key] || fresh()), now = fresh(), out = {};
    for (const side of sides) {
      if (side === 'top' && opt.canTop === false) { out[side] = { skipped: true }; continue; }
      const r = read(side, v, st); out[side] = r;
      if (r.el) { now.els[side] = r.el; now.colours[side] = r.colour; now.how[side] = r.how; }
    }
    // an edge that was not read, or has no element now, or has lost its colour: the element and the colour of the last reading stay while that
    // element is drawn (a header at the top and a footer at the bottom also when they are hidden)
    for (const side of sides) {
      const weak = has(now, side) && (now.colours[side] === 'multiple' || now.colours[side] === 'pixels' ? false : !(now.colours[side] && now.colours[side][3] > 0));
      const was = has(st, side) && Array.isArray(st.colours[side]) && st.colours[side][3] > 0;
      if (has(now, side) && !(weak && was)) continue;
      const last = st.els[side]; if (!last || !last.isConnected || !last.getClientRects().length) continue;
      if (css(last).visibility !== 'visible' && !(side === 'top' && last.tagName === 'HEADER') && !(side === 'bottom' && last.tagName === 'FOOTER')) continue;
      now.els[side] = last; now.colours[side] = st.colours[side]; now.how[side] = 'kept: the edge was not read this time';
      out[side] = Object.assign(out[side] || {}, { container: name(last), el: last, colour: st.colours[side], how: now.how[side], keptOnly: true });
    }
    if (!opt.fresh && !opt.peek) states[key] = now;
    const tell = {};
    for (const side of sides) { const r = out[side] || {}; tell[side] = { hit: r.hit || '', container: r.container || '', id: (now.els[side] && now.els[side].id) || '', kind: r.keptOnly ? 'kept' : r.kind || '', colour: Array.isArray(r.colour) ? hex(r.colour) : r.colour || '', how: r.how || (r.skipped ? 'not read, and nothing was kept' : 'nothing fixed stands at the edge'), bg: r.bg ? hex(r.bg) : '', way: r.way || [], retried: !!r.retried }; }
    return { view: v, page: hex(pageColour()), edges: tell };
  };
  window.__edgesReset = () => { for (const k of Object.keys(states)) delete states[k]; };
  // the list made by hand, held against the list of the browser: what is topmost at each edge, with no modal open
  window.__edgesOrder = (vh) => {
    const v = view(vh), out = {};
    for (const side of ['top', 'right', 'bottom', 'left']) { const [x, y] = point(side, v); out[side] = { hand: name(byHand(x, y, true).find((e) => !passed(e))), browser: name(under(x, y, true).find((e) => !passed(e))) }; }
    return out;
  };
})();

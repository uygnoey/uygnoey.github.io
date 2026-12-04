// What the page says about the employers on a given day. dates.mjs loads this into the page and asks it what is wrong.
(() => {
  const Q = (s, r) => (r || document).querySelector(s), QA = (s, r) => [...(r || document).querySelectorAll(s)];
  const text = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const has = (s, part) => s.toLowerCase().includes(String(part).toLowerCase());
  const S = (ms) => new Promise((r) => setTimeout(r, ms));

  // the number of days on the first screen
  window.__day = () => text(Q('.day-n'));

  // want: {
  //   words: { live, soon, joining },                  the words of the language for "employed now", "to come", "about to join"
  //   now: { id, name, since },                        the employer of the day, and the month that stay began in
  //   next: { id, name, since } | null,                the employer to come, if one is
  //   jobs: [{ id, name, period, projects: [names] }], every employer, as the data has it
  //   stage: true when the page is the one with the stage (its scenes are screens of one size)
  // }
  window.__dates = async (want) => {
    const wrong = [], W = want.words, lists = [];

    // 1. The first screen: the employer of the day, and under it the one to come, if there is one.
    const kicks = QA('#s-hero .kick').map((k) => ({ then: k.classList.contains('then'), t: text(k) }));
    const told = kicks.map((k) => `"${k.t}"`).join(' / ');
    if (kicks.length !== (want.next ? 2 : 1)) wrong.push(`the first screen has ${kicks.length} line(s) about employers, not ${want.next ? 2 : 1}: ${told}`);
    else {
      const a = kicks[0], b = kicks[1];
      if (a.then || !has(a.t, W.live) || !has(a.t, want.now.name)) wrong.push(`the first screen does not say "${W.live}" with ${want.now.name}: ${told}`);
      if (want.next && (!b.then || !has(b.t, W.joining) || !has(b.t, want.next.since) || !has(b.t, want.next.name))) wrong.push(`the first screen does not say "${W.joining}" with ${want.next.since} and ${want.next.name}: ${told}`);
      for (const j of want.jobs) if (j.id !== want.now.id && !(want.next && j.id === want.next.id) && kicks.some((k) => has(k.t, j.name))) wrong.push(`the first screen names ${j.name}, which is not the employer of the day: ${told}`);
    }

    // 2. The scene of every employer.
    const have = want.jobs.map((j) => [j, Q('#s-' + j.id), Q(`.copy[data-id="${j.id}"]`)]);
    for (const [j, s, c] of have) if (!s || !c) wrong.push(`the scene of ${j.name} is missing`);
    const all = have.filter(([, s, c]) => s && c), first = all[0];
    for (const [j, s, c] of all) {
      // one size for every employer: the scene, and the name in it
      const f = first[1];
      if (s.className !== f.className) wrong.push(`the scene of ${j.name} has the class "${s.className}"; the scene of ${first[0].name} has "${f.className}"`);
      if (getComputedStyle(s).minHeight !== getComputedStyle(f).minHeight) wrong.push(`the scene of ${j.name} is ${getComputedStyle(s).minHeight} high at least; the scene of ${first[0].name}, ${getComputedStyle(f).minHeight}`);
      if (want.stage && s.offsetHeight !== f.offsetHeight) wrong.push(`the scene of ${j.name} is ${s.offsetHeight}px high; the scene of ${first[0].name}, ${f.offsetHeight}px`);
      const h = Q('h2', c), hf = Q('h2', first[2]);
      if (!h) wrong.push(`the scene of ${j.name} has no name`);
      // (a name that the page has made smaller to keep it on one line carries that size on itself: it is not compared)
      else if (getComputedStyle(h).fontSize !== getComputedStyle(hf).fontSize && !h.style.fontSize && !hf.style.fontSize) wrong.push(`the name of ${j.name} is set at ${getComputedStyle(h).fontSize}; the name of ${first[0].name}, at ${getComputedStyle(hf).fontSize}`);

      // the period, with its months; the employer of the day and the one to come have the month they begin in, left open
      const meta = text(Q('.meta', c)), live = Q('.meta .live', c);
      if (j.id === want.now.id) {
        if (!live || live.classList.contains('soon') || !has(text(live), W.live)) wrong.push(`the scene of ${j.name} does not say "${W.live}": "${meta}"`);
        if (!meta.includes(want.now.since + ' —')) wrong.push(`the scene of ${j.name} does not show the month the stay began in (${want.now.since} —): "${meta}"`);
      } else if (want.next && j.id === want.next.id) {
        if (!live || !live.classList.contains('soon') || !has(text(live), W.soon)) wrong.push(`the scene of ${j.name} does not say "${W.soon}": "${meta}"`);
        if (!meta.includes(want.next.since + ' —')) wrong.push(`the scene of ${j.name} does not show the month the stay begins in (${want.next.since} —): "${meta}"`);
      } else {
        if (live) wrong.push(`the scene of ${j.name} is marked "${text(live)}", and it is not the employer of the day`);
        if (!meta.includes(j.period)) wrong.push(`the scene of ${j.name} does not show its period (${j.period}): "${meta}"`);
      }
      if (/(^|[^\d.])\d{4}( —|$| ·)/.test(meta)) wrong.push(`the scene of ${j.name} shows a year without its month: "${meta}"`);

      // its projects: an employer that has projects opens the list of them from its scene, whatever the length of the stay
      const more = Q('.more[data-open]', c);
      if (j.projects.length && !more) wrong.push(`the scene of ${j.name} has no control that opens the list of its projects`);
      else if (more) lists.push([j, more]);
      // nothing of the scene is under the edge of the screen, or not laid out at all
      if (want.stage) {
        for (const e of QA('h2, .meta, .lede, .more', c)) {
          const b = e.getBoundingClientRect();
          if (!b.width || !b.height) wrong.push(`in the scene of ${j.name}, "${text(e).slice(0, 30)}" is not laid out`);
          else if (b.bottom > innerHeight + 0.5 || b.right > innerWidth + 0.5 || b.left < -0.5) wrong.push(`in the scene of ${j.name}, "${text(e).slice(0, 30)}" is out of the screen (${Math.round(b.left)} – ${Math.round(b.right)} across, down to ${Math.round(b.bottom)}; the screen is ${innerWidth} × ${innerHeight})`);
        }
      }
    }

    // 3. The list that such a control opens: it has as many projects as the control says, and one at the least.
    const sheet = Q('#sheet');
    for (const [j, more] of lists) {
      more.click();
      await S(250);
      const n = sheet ? QA('.plist details', sheet).length : 0, said = +(text(more).match(/\d+/) || [1])[0];
      if (!sheet || !sheet.open) wrong.push(`the control of the scene of ${j.name} opens no list`);
      else if (!n || n !== said) wrong.push(`the list that the scene of ${j.name} opens has ${n} project(s); its control says ${said}`);
      if (sheet && sheet.open) sheet.close();
      await S(60);
    }
    return wrong;
  };
})();

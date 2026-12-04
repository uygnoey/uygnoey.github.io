// The text that no script writes at the time of reading: the head, the structured data, the résumé for readers without JavaScript,
// and llms.txt. It is read on any day, so it must be true on any day. This ends with an error when:
//   - it says what is so "now" (employed at present, about to join);
//   - a period in the data is written without its months (an employer: "2026.06 — 2026.12" or "2027.01 —"; a work: also one month, "2026.08");
//   - the titles outside the page are not the title of the first screen;
//   - the structured data does not parse, or names an employer of the day;
//   - the page of the site says noindex;
//   - the folder of the old preview holds more than the one page that sends its readers on, or that page is not marked noindex
//     or does not name the site as the address to keep.
// It needs no browser. Usage: node static-text.mjs [folder of the site]
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] || fileURLToPath(new URL('../..', import.meta.url));
const html = readFileSync(join(root, 'index.html'), 'utf8'), llms = readFileSync(join(root, 'llms.txt'), 'utf8');
const wrong = [], say = (s) => process.stdout.write(s + '\n');
const strip = (s) => String(s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const between = (a, b) => { const i = html.indexOf(a), j = html.indexOf(b, i); if (i < 0 || j < 0) { wrong.push(`the page has no ${a}`); return ''; } return html.slice(i + a.length, j); };

// the data of the page, read the way scripts/build-seo.mjs reads it
const grab = (name) => {
  const start = html.indexOf(`const ${name} = {`);
  if (start < 0) throw new Error(`${name} not found in index.html`);
  let depth = 0, i = html.indexOf('{', start);
  for (; i < html.length; i++) { if (html[i] === '{') depth++; else if (html[i] === '}' && --depth === 0) break; }
  return html.slice(html.indexOf('{', start), i + 1);
};
const DATA = Function(`return (${grab('DATA')})`)();
const ko = (v) => (v && typeof v === 'object' ? v.ko || v.en || '' : v || '');

/* ---------- 1. nothing says what is so "now" ---------- */
const head = html.slice(0, html.indexOf('</head>'));
const jsonld = between('<!-- seo:jsonld -->', '<!-- /seo:jsonld -->');
const PARTS = {
  'the head': [(head.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '', ...[...head.matchAll(/<meta\b[^>]*\bcontent="([^"]*)"/g)].map((m) => m[1])].join('\n'),
  'the structured data': jsonld,
  'the résumé without JavaScript': strip(between('<!-- seo:text -->', '<!-- /seo:text -->')),
  'llms.txt': llms,
};
// employed at present, about to join: in Korean and in English
const NOW = /재직\s*중|합류\s*예정|일할\s*예정|입사\s*예정|\bcurrent(?:ly)?\b|\bjoining\b|\bupcoming\b|\bpresent(?:ly)?\b/gi;
for (const [name, text] of Object.entries(PARTS)) {
  for (const m of text.matchAll(NOW)) wrong.push(`${name} says what is so today: "…${text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ')}…"`);
}

/* ---------- 2. every period has its months ---------- */
const STAY = /^(\d{4}\.\d{2}) —(?: (\d{4}\.\d{2}))?$/, WORK = /^(\d{4}\.\d{2})(?: — (\d{4}\.\d{2}))?$/;
const period = (what, name, p, form) => {
  const m = form.exec(p || '');
  if (!m) return wrong.push(`the period of ${what} "${name}" is not written as year.month — year.month: "${p}"`);
  if (m[2] && m[2] < m[1]) wrong.push(`the period of ${what} "${name}" ends before it begins: "${p}"`);
};
for (const e of DATA.experience) {
  period('the employer', ko(e.name), e.period, STAY);
  for (const [name, text] of [['the résumé without JavaScript', PARTS['the résumé without JavaScript']], ['llms.txt', llms]]) if (!text.includes(e.period)) wrong.push(`${name} does not carry the period of "${ko(e.name)}" as it is written: "${e.period}"`);
}
for (const [what, list] of [['the project', DATA.projects], ['the selected work', DATA.featured]]) {
  for (const p of list) period(what, ko(p.title), p.period, WORK);
}

/* ---------- 3. one title, on the first screen and outside the page ---------- */
const role = strip((html.match(/<p class="role">([\s\S]*?)<\/p>/) || [])[1] || '');
if (!role) wrong.push('the title of the first screen was not found in the page');
const titled = (what, s) => { if (role && !String(s || '').endsWith(role)) wrong.push(`${what} does not end with the title of the first screen ("${role}"): "${String(s || '').slice(0, 120)}"`); };
titled('the title of the tab', (head.match(/<title>([\s\S]*?)<\/title>/) || [])[1]);
for (const p of ['og:title', 'twitter:title']) titled(`the title ${p}`, (head.match(new RegExp(`<meta\\b[^>]*(?:property|name)="${p}"[^>]*\\bcontent="([^"]*)"`)) || [])[1]);
for (const m of between('<!-- seo:text -->', '<!-- /seo:text -->').matchAll(/<h2>([\s\S]*?)<\/h2>/g)) titled('a heading of the résumé without JavaScript', strip(m[1]));
titled('the first line of llms.txt', llms.split('\n')[0]);

/* ---------- 4. the structured data ---------- */
try {
  const graph = JSON.parse((jsonld.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1] || '');
  const person = (graph['@graph'] || []).find((x) => x['@type'] === 'Person');
  if (!person) wrong.push('the structured data has no person');
  else {
    // an employer beside a title is a pair that is true on some days only
    if ('worksFor' in person) wrong.push('the structured data names an employer of the day (worksFor)');
    if (role && person.jobTitle !== role) wrong.push(`the title in the structured data is "${person.jobTitle}", not "${role}"`);
  }
} catch (e) { wrong.push(`the structured data does not parse: ${String((e && e.message) || e).split('\n')[0]}`); }

/* ---------- 5. the page of the site is to be found; the old preview only sends on ---------- */
if (/noindex/i.test(html)) wrong.push('the page of the site says noindex');
const old = join(root, '3d-preview');
if (existsSync(old)) {
  const files = readdirSync(old, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => f.name);
  if (files.length !== 1 || files[0] !== 'index.html') wrong.push(`the folder of the old preview holds ${files.length} files (${files.slice(0, 6).join(', ')}), not the one page that sends its readers on`);
  else {
    const page = readFileSync(join(old, 'index.html'), 'utf8');
    if (!/<meta name="robots" content="noindex\b/.test(page)) wrong.push('the page at the old address of the preview is not marked noindex');
    if (!page.includes('<link rel="canonical" href="https://yeongyu.me/">')) wrong.push('the page at the old address of the preview does not name the site as the address to keep');
  }
}

for (const w of wrong) say('WRONG — ' + w);
say(`TOTAL ${wrong.length} thing${wrong.length === 1 ? '' : 's'} wrong with the text that no script writes (${DATA.experience.length} employers, ${DATA.projects.length + DATA.featured.length} dated works)`);
process.exit(wrong.length ? 1 : 0);
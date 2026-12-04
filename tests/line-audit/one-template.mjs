// Every scene is set in the same frame. No script runs the page here: index.html is read as text.
//   No rule of the style names one scene: a selector with [data-id="…"], [data-st="…"] or #s-… . A selector with [data-ch="…"] names
//   a chapter: it is let be for a chapter whose scenes are the entries of one list (one scene for each employer or project, all
//   alike), and it is wrong for any other chapter. Such a chapter has two scenes at the least: the line audit holds that (its rule run).
//   What a scene is made of is held by the line audit too, on the page as it is drawn (its rules cap and part).
//   The function that gives each shape its place (frameStage) names no scene and no chapter.
// It ends with an error when one of these is not so.
// Usage: node one-template.mjs [path to index.html]
import { readFileSync } from 'node:fs';

const file = process.argv[2] || new URL('../../index.html', import.meta.url);
const html = readFileSync(file, 'utf8');
const say = (s) => process.stdout.write(s + '\n');
const wrong = new Set();

// the scenes and the chapters of the page, by the names they have in its lists
const lists = html.slice(html.indexOf('const SECTIONS = ['), html.indexOf('const stopOf'));
const names = new Set(), runs = new Set();
for (const m of lists.matchAll(/(?:id|ch): '([a-z]+)-?'|'([a-z]+)'(?=[,\]])/g)) names.add(m[1] || m[2]);
for (const m of lists.matchAll(/ch: '([a-z]+)'[^{}]*\brun: true/g)) runs.add(m[1]);
if (names.size < 9) wrong.add(`only ${names.size} names of scenes and chapters were read`);

const style = (html.match(/<style[^>]*>([\s\S]*?)<\/style>/g) || []).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
if (!style) wrong.add('no style was read');
// each rule: its selector is what stands before the brace
for (const m of style.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
  const sel = m[1].trim().replace(/\s+/g, ' ');
  if (/\[data-(?:id|st)[~|^$*]?=|#s-[\w-]/.test(sel)) wrong.add(`a rule of the style names one scene: ${sel.slice(0, 120)}`);
  for (const c of sel.matchAll(/\[data-ch[~|^$*]?=["']?([\w-]+)["']?\]/g)) if (!runs.has(c[1])) wrong.add(`a rule of the style names the chapter "${c[1]}", whose scenes are not the entries of one list: ${sel.slice(0, 120)}`);
}

const at = html.indexOf('function frameStage()');
if (at < 0) wrong.add('frameStage was not found');
else {
  const end = html.indexOf('\n}\n', at), body = html.slice(at, end < 0 ? at + 6000 : end);
  for (const m of body.matchAll(/(['"`])([a-z]+)(?:-\d*)?\1/g)) if (names.has(m[2])) wrong.add(`frameStage names "${m[2]}"`);
}
say(`TOTAL ${wrong.size} thing${wrong.size === 1 ? '' : 's'} that give one scene a frame of its own`);
for (const w of wrong) say('     ' + w);
process.exit(wrong.size ? 1 : 0);

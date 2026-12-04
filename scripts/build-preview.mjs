// Makes the copy of the page that is served from https://yeongyu.me/3d-preview/, to try the branch on the real address.
// The copy is the page as it is, with two changes: it is not indexed, and it reads the release numbers
// from the folder of the site above it.
// Usage: node scripts/build-preview.mjs <out dir>
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.argv[2]) throw new Error('usage: node scripts/build-preview.mjs <out dir>');
const out = path.resolve(process.argv[2]);

let page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// each change is made in one place that is known; a page that has moved on stops the build instead of going out wrong
const swap = (from, to, what) => {
  if (page.split(from).length !== 2) throw new Error(`${what}: expected once in index.html`);
  page = page.split(from).join(to);
};
swap('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">', '<meta name="robots" content="noindex, nofollow">', 'the robots tag');
swap("fetch('data/github.json'", "fetch('../data/github.json'", 'the address of the release numbers');

fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), page);
fs.copyFileSync(path.join(root, 'assets', 'world.js'), path.join(out, 'assets', 'world.js'));
console.log(`ok: index.html ${Buffer.byteLength(page)} bytes, assets/world.js ${fs.statSync(path.join(out, 'assets', 'world.js')).size} bytes`);

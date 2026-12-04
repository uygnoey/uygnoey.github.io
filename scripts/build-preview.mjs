// Makes the copy of the page that is served from https://yeongyu.me/3d-preview/, to try the branch on the real address.
// The copy is the page as it is, with these changes:
//   - it is not indexed;
//   - it reads the release numbers from the folder of the site above it;
//   - when the commit is given, it asks which commit is the newest and, if it is an older one, opens the newest.
//     The site lets a browser keep a page for ten minutes; without this a push is not seen at once.
// Usage: node scripts/build-preview.mjs <out dir> [commit]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.argv[2]) throw new Error('usage: node scripts/build-preview.mjs <out dir> [commit]');
const out = path.resolve(process.argv[2]), sha = process.argv[3] || '';
if (sha && !/^[0-9a-f]{7,40}$/.test(sha)) throw new Error('the commit is not a hash');

let page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
// each change is made in one place that is known; a page that has moved on stops the build instead of going out wrong
const swap = (from, to, what) => {
  if (page.split(from).length !== 2) throw new Error(`${what}: expected once in index.html`);
  page = page.split(from).join(to);
};
swap('<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">', '<meta name="robots" content="noindex, nofollow">', 'the robots tag');
swap("fetch('data/github.json'", "fetch('../data/github.json'", 'the address of the release numbers');
if (sha) {
  swap('</head>', `<script>
/* Preview only. A copy that the browser has kept is replaced by the newest one, once. */
(function () {
  var mine = '${sha}';
  try {
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (v) {
      if (!v || !v.sha || v.sha === mine || sessionStorage.getItem('yy-preview') === v.sha) return;
      sessionStorage.setItem('yy-preview', v.sha);
      var u = new URL(location.href); u.searchParams.set('v', v.sha); location.replace(u.href);
    }).catch(function () {});
  } catch (e) {}
})();
</script>
</head>`, 'the end of the head');
}

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), page);
// everything the page reads beside itself
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
if (sha) fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ sha }) + '\n');
console.log(`ok: index.html ${Buffer.byteLength(page)} bytes, assets: ${fs.readdirSync(path.join(out, 'assets')).join(', ')}${sha ? `, commit ${sha}` : ''}`);

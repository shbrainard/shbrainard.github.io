// Checks every link in the built site that points to the site itself.
// A link passes when the file it names is in dist/ and, if the link has a
// fragment, when the target page has an element with that id.
// Usage: node scripts/check-links.mjs [dist]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'dist');
if (!existsSync(dist)) {
  console.error(`${dist} does not exist; build the site first`);
  process.exit(1);
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full);
    else yield full;
  }
}

const decode = (text) =>
  text.replaceAll('&amp;', '&').replaceAll('&#38;', '&').replaceAll('&quot;', '"').replaceAll('&#x27;', "'");

const ids = new Map();
function idsOf(file) {
  if (!ids.has(file)) {
    const html = readFileSync(file, 'utf8');
    ids.set(file, new Set([...html.matchAll(/\s(?:id|name)\s*=\s*["']([^"']+)["']/g)].map((m) => m[1])));
  }
  return ids.get(file);
}

// The file a site path is served from, the way GitHub Pages resolves it.
function resolve(sitePath) {
  const clean = decodeURIComponent(sitePath.split('?')[0]);
  for (const candidate of [clean, path.join(clean, 'index.html'), `${clean}.html`]) {
    const full = path.join(dist, candidate);
    if (existsSync(full) && statSync(full).isFile()) return full;
  }
  return undefined;
}

const problems = [];
let checked = 0;
for (const file of files(dist)) {
  const page = `/${path.relative(dist, file).split(path.sep).join('/')}`;
  let links = [];
  if (file.endsWith('.html')) {
    const html = readFileSync(file, 'utf8');
    links = [
      ...html.matchAll(/<(?:a|link|area)\b[^>]*?\shref\s*=\s*["']([^"']*)["']/gi),
      ...html.matchAll(/<(?:img|script|source|iframe|video|audio)\b[^>]*?\ssrc\s*=\s*["']([^"']*)["']/gi),
    ].map((m) => decode(m[1]));
    for (const m of html.matchAll(/\ssrcset\s*=\s*["']([^"']*)["']/gi)) {
      links.push(...decode(m[1]).split(',').map((part) => part.trim().split(/\s+/)[0]));
    }
  } else if (file.endsWith('.webmanifest') || file.endsWith('sitemap.xml')) {
    const text = readFileSync(file, 'utf8');
    links = [...text.matchAll(/"src"\s*:\s*"([^"]+)"/g), ...text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  }
  for (let link of links) {
    link = link.replace(/^https:\/\/scottbrainard\.net(?=\/|$)/, '');
    if (!link || /^[a-z][a-z0-9+.-]*:/i.test(link) || link.startsWith('//')) continue;
    checked++;
    const [target, fragment] = link.split('#');
    const sitePath = target === '' ? page : target.startsWith('/') ? target : path.posix.join(path.posix.dirname(page), target);
    const resolved = resolve(sitePath);
    if (!resolved) problems.push(`${page}: ${link} names a file that is not in the site`);
    else if (fragment && resolved.endsWith('.html') && !idsOf(resolved).has(decodeURIComponent(fragment)))
      problems.push(`${page}: ${link} names an anchor that is not on the page`);
  }
}

for (const problem of problems) console.error(problem);
console.log(`${checked} internal links checked, ${problems.length} broken`);
process.exit(problems.length ? 1 : 0);

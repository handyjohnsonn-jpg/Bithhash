const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const SKIP = new Set(['.git', 'node_modules', 'dist', 'backup']);

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function ensureDir(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
}

function injectI18n(html) {
  if (html.includes('js/i18n.js')) return html;
  const tag = '<script src="/js/i18n.js"></script>';
  const lower = html.toLowerCase();
  const head = lower.lastIndexOf('</head>');
  if (head !== -1) return html.slice(0, head) + tag + '\n' + html.slice(head);
  const body = lower.lastIndexOf('</body>');
  if (body !== -1) return html.slice(0, body) + tag + '\n' + html.slice(body);
  return tag + '\n' + html;
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file);
  const dest = path.join(DIST, rel);
  ensureDir(dest);
  let data = fs.readFileSync(file);
  if (file.toLowerCase().endsWith('.html')) {
    data = Buffer.from(injectI18n(data.toString('utf8')), 'utf8');
  }
  fs.writeFileSync(dest, data);
}

console.log(`BitHash i18n build complete: injected runtime into every HTML file and wrote ${DIST}`);

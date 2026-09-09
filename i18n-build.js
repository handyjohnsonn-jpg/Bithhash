const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const SKIP = new Set(['.git', 'node_modules', 'dist', 'backup']);
const I18N_SRC = 'js/i18n.js';
const I18N_TAG = '<script src="/js/i18n.js?v=20260910-8"></script>';
const NOTRANSLATE_TAG = '<meta name="google" content="notranslate">';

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

function ensureDir(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); }

function injectI18n(html) {
  html = html.replace(/<script\s+src=["']\/js\/i18n\.js(?:\?[^"']*)?["']\s*><\/script>/gi, '');
  html = html.replace(/<meta\s+name=["']google["']\s+content=["']notranslate["']\s*\/?>/gi, '');

  const lower = html.toLowerCase();
  const head = lower.lastIndexOf('</head>');
  if (head !== -1) {
    const beforeHeadClose = html.slice(0, head);
    return beforeHeadClose + NOTRANSLATE_TAG + '\n' + I18N_TAG + '\n' + html.slice(head);
  }

  const body = lower.lastIndexOf('</body>');
  if (body !== -1) {
    return NOTRANSLATE_TAG + '\n' + I18N_TAG + '\n' + html;
  }

  return NOTRANSLATE_TAG + '\n' + I18N_TAG + '\n' + html;
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file);
  const dest = path.join(DIST, rel);
  ensureDir(dest);
  let data = fs.readFileSync(file);
  if (file.toLowerCase().endsWith('.html')) data = Buffer.from(injectI18n(data.toString('utf8')), 'utf8');
  fs.writeFileSync(dest, data);
}

console.log(`BitHash i18n build complete: injected ${I18N_SRC} and disabled browser auto-translation for every HTML file`);

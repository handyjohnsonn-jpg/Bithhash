const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const SKIP = new Set(['.git', 'node_modules', 'dist', 'backup']);
const I18N_TAG = '<script src="/js/i18n.js?v=20260910-13"></script><script src="/js/i18n-bridge.js?v=20260910-1"></script>';
const NOTRANSLATE_TAG = '<meta name="google" content="notranslate">';
const BOOT_TAG = '<style id="bithhash-i18n-preboot">html:not(.bithhash-i18n-ready) body{visibility:hidden!important}</style>';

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

function injectI18n(html) {
  html = html.replace(/<script\s+src=["']\/js\/i18n\.js(?:\?[^"']*)?["']\s*><\/script>/gi, '');
  html = html.replace(/<script\s+src=["']\/js\/i18n-bridge\.js(?:\?[^"']*)?["']\s*><\/script>/gi, '');
  html = html.replace(/<script\s+src=["']\/js\/account-language\.js(?:\?[^"']*)?["']\s*><\/script>/gi, '');
  html = html.replace(/<meta\s+name=["']google["']\s+content=["']notranslate["']\s*\/?>/gi, '');
  html = html.replace(/<style\s+id=["']bithhash-i18n-preboot["'][\s\S]*?<\/style>/gi, '');

  const lower = html.toLowerCase();
  const head = lower.lastIndexOf('</head>');
  const body = lower.lastIndexOf('</body>');
  if (head !== -1) html = html.slice(0, head) + NOTRANSLATE_TAG + '\n' + BOOT_TAG + '\n' + html.slice(head);
  if (body !== -1) {
    const refreshed = html.toLowerCase();
    const bodyEnd = refreshed.lastIndexOf('</body>');
    html = html.slice(0, bodyEnd) + I18N_TAG + '\n' + html.slice(bodyEnd);
  } else {
    html += '\n' + I18N_TAG + '\n';
  }
  return html;
}

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

for (const file of walk(ROOT)) {
  const rel = path.relative(ROOT, file);
  const dest = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let data = fs.readFileSync(file);
  if (file.toLowerCase().endsWith('.html')) data = Buffer.from(injectI18n(data.toString('utf8')), 'utf8');
  fs.writeFileSync(dest, data);
}

console.log('BitHash i18n build complete: centralized runtime + legacy language bridge injected into every HTML page.');

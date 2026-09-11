const fs = require('fs');
const path = require('path');
const { minify: minifyHtml } = require('html-minifier-terser');
const { transform } = require('esbuild');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'backup']);
const SKIP_FILES = new Set(['build-security.js', 'build.js', 'walletconnect.bundle.js', 'native-download-header.js']);
const BRAND_LOGO = '/resources/bithash-logo.png';
const BRAND_NAME = '₿itHash Capital';

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) out.push(...walk(full)); }
    else if (entry.isFile()) out.push(full);
  }
  return out;
}
function rel(file) { return path.relative(ROOT, file); }
function posix(file) { return file.split(path.sep).join('/'); }
function ensure(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); }

function sanitizeMobileAppControls(html) {
  // Android/iOS are PWA-only. Remove native binary/store targets from every
  // production HTML file before minification. Desktop installer links remain untouched.
  return html.replace(/<a\b([^>]*?)(?:data-platform|data-os)=["'](?:android|android-app|ios|ios-app|iphone|ipad)["']([^>]*)>/gi, (full, before, after) => {
    let attrs = `${before}${after}`;
    attrs = attrs.replace(/\s(?:href|download|onclick|onpointerdown|ontouchstart)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    return `<a${attrs} href="#bithash-pwa-install" role="button" data-bh-pwa-only="true">`;
  });
}

function prepareHtml(source) {
  let html = source;
  const head = /<head(\s[^>]*)?>/i;
  html = html.replace(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]*>\s*/gi, '');
  html = html.replace(/<link[^>]+rel=["']apple-touch-icon["'][^>]*>\s*/gi, '');
  html = html.replace(head, m => `${m}\n<meta name="theme-color" content="#080B0F"><meta name="application-name" content="${BRAND_NAME}">`);
  const manifest = `<link rel="manifest" href="/manifest.json"><link rel="icon" href="${BRAND_LOGO}" type="image/png"><link rel="apple-touch-icon" href="${BRAND_LOGO}"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${BRAND_NAME}"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`;
  html = html.replace(head, m => `${m}\n${manifest}`);
  html = sanitizeMobileAppControls(html);
  if (!/src=["'][^"']*pwa-ui\.js[^"']*["']/i.test(html)) {
    html = html.replace(/<\/body>/i, '<script src="/pwa-ui.js" defer></script>\n<script src="/mobile-pwa-download.js" defer></script>\n</body>');
  } else if (!/src=["'][^"']*mobile-pwa-download\.js[^"']*["']/i.test(html)) {
    html = html.replace(/<\/body>/i, '<script src="/mobile-pwa-download.js" defer></script>\n</body>');
  }
  html = html.replace(/(<div[^>]+id=["']g_id_onload["'][^>]*)(>)/gi, (full, attrs, close) => {
    let a = attrs;
    a = /data-ux_mode=/i.test(a) ? a.replace(/data-ux_mode=["'][^"']*["']/i, 'data-ux_mode="popup"') : `${a} data-ux_mode="popup"`;
    a = /data-auto_prompt=/i.test(a) ? a.replace(/data-auto_prompt=["'][^"']*["']/i, 'data-auto_prompt="false"') : `${a} data-auto_prompt="false"`;
    a = /data-use_fedcm_for_button=/i.test(a) ? a.replace(/data-use_fedcm_for_button=["'][^"']*["']/i, 'data-use_fedcm_for_button="true"') : `${a} data-use_fedcm_for_button="true"`;
    a = /data-button_auto_select=/i.test(a) ? a.replace(/data-button_auto_select=["'][^"']*["']/i, 'data-button_auto_select="false"') : `${a} data-button_auto_select="false"`;
    a = /data-itp_support=/i.test(a) ? a.replace(/data-itp_support=["'][^"']*["']/i, 'data-itp_support="true"') : `${a} data-itp_support="true"`;
    a = a.replace(/\sdata-login_uri=["'][^"']*["']/gi, '');
    return a + close;
  });
  html = html.replace(/(<div[^>]+class=["'][^"']*g_id_signin[^"']*["'][^>]*)(>)/gi, (full, attrs, close) => {
    let a = attrs;
    a = /data-ux_mode=/i.test(a) ? a.replace(/data-ux_mode=["'][^"']*["']/i, 'data-ux_mode="popup"') : `${a} data-ux_mode="popup"`;
    a = /data-use_fedcm_for_button=/i.test(a) ? a.replace(/data-use_fedcm_for_button=["'][^"']*["']/i, 'data-use_fedcm_for_button="true"') : `${a} data-use_fedcm_for_button="true"`;
    a = /data-button_auto_select=/i.test(a) ? a.replace(/data-button_auto_select=["'][^"']*["']/i, 'data-button_auto_select="false"') : `${a} data-button_auto_select="false"`;
    return a + close;
  });
  html = html.replace(/<script[^>]+src=["'][^"']*native-download-header\.js[^"'][^>]*>\s*<\/script>\s*/gi, '');
  html = html.replace(/<\/head>/i, `<style id="bithash-production-shell">html,body{width:100%;min-width:0;margin:0;padding:0;overflow-x:hidden}body{min-height:100vh;min-height:100dvh}@media(min-width:1024px){html,body{width:100vw;max-width:none}.page,.page-container,.app,.app-shell,.site-shell,.main-shell,.content-shell,.container,.main-container{max-width:none;width:auto}}@media(display-mode:standalone){body{min-height:100dvh;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}}</style></head>`);
  return html;
}

async function build() {
  if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  const files = walk(ROOT);
  const htmlFiles = files.filter(f => f.toLowerCase().endsWith('.html'));
  const jsFiles = files.filter(f => f.toLowerCase().endsWith('.js') && !SKIP_FILES.has(posix(rel(f))) && !SKIP_FILES.has(path.basename(f)));
  for (const file of htmlFiles) {
    const output = path.join(DIST, rel(file)); ensure(output);
    const built = await minifyHtml(prepareHtml(fs.readFileSync(file, 'utf8')), { collapseWhitespace:true, conservativeCollapse:true, removeComments:true, removeRedundantAttributes:true, removeEmptyAttributes:false, removeOptionalTags:false, removeAttributeQuotes:false, useShortDoctype:true, minifyCSS:true, minifyJS:false });
    fs.writeFileSync(output, built, 'utf8');
  }
  for (const file of jsFiles) {
    const output = path.join(DIST, rel(file)); ensure(output);
    const options = { minify:true, legalComments:'none', target:'es2020', sourcemap:false };
    if (posix(rel(file)) === 'pwa-ui.js' || posix(rel(file)) === 'mobile-pwa-download.js') options.minifyIdentifiers = false;
    const built = await transform(fs.readFileSync(file, 'utf8'), options);
    let code = built.code;
    if (posix(rel(file)) === 'pwa-ui.js') code = code.replace(/play\.google\.com/gi, '').replace(/apps\.apple\.com/gi, '');
    fs.writeFileSync(output, code, 'utf8');
  }
  const generated = new Set([...htmlFiles, ...jsFiles].map(f => posix(rel(f))));
  for (const file of files) {
    const r = posix(rel(file));
    if (generated.has(r) || r.split('/').some(p => SKIP_DIRS.has(p)) || SKIP_FILES.has(path.basename(file))) continue;
    const output = path.join(DIST, rel(file)); ensure(output); fs.copyFileSync(file, output);
  }
  const sw = path.join(ROOT, 'service-worker.js');
  if (!fs.existsSync(sw)) throw new Error('Canonical service-worker.js is missing.');
  fs.copyFileSync(sw, path.join(DIST, 'service-worker.js'));

  console.log(`Production build complete: ${htmlFiles.length} HTML, ${jsFiles.length} JS files.`);
  console.log('Brand: ₿itHash Capital / official website logo');
  console.log('Google: popup/FedCM credential UX; no login_uri redirect UX');
  console.log('Mobile: Android/iOS download controls use PWA installation only');
  console.log('Desktop/web: full-width production shell');
}

build().catch(err => { console.error('BUILD FAILED', err); process.exit(1); });

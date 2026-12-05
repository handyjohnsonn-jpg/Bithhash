

const fs = require('fs');
const path = require('path');
const { minify: minifyHtml } = require('html-minifier-terser');
const { transform } = require('esbuild');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', 'backup']);
const SKIP_FILES = new Set(['build-security.js', 'build.js']);
const BRAND_LOGO = 'https://media.bithashcapital.com/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png';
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

function removeLegacyMobileInstallControls(html) {
  html = html.replace(/<(a|button|input|div|section|li)\b[^>]*(?:data-pwa-install|data-bh-pwa-only)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  html = html.replace(/<(a|button|input|div|section|li)\b[^>]*(?:data-pwa-install|data-bh-pwa-only)\b[^>]*\/?>/gi, '');
  html = html.replace(/<(a|button|input|div|section|li)\b[^>]*href=["']#bithash-pwa-install["'][^>]*>[\s\S]*?<\/\1>/gi, '');
  html = html.replace(/<(a|button|input|div|section|li)\b[^>]*href=["']#bithash-pwa-install["'][^>]*\/?>/gi, '');
  return html;
}

function prepareHtml(source) {
  let html = source;
  const head = /<head(\s[^>]*)?>/i;
  html = html.replace(/<link[^>]+rel=["'](?:shortcut )?icon["'][^>]*>\s*/gi, '');
  html = html.replace(/<link[^>]+rel=["']apple-touch-icon["'][^>]*>\s*/gi, '');
  html = html.replace(head, m => `${m}\n<meta name="theme-color" content="#080B0F"><meta name="application-name" content="${BRAND_NAME}">`);
  const manifest = `<link rel="manifest" href="/manifest.json"><link rel="icon" href="${BRAND_LOGO}" type="image/png"><link rel="apple-touch-icon" href="${BRAND_LOGO}"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${BRAND_NAME}"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`;
  html = html.replace(head, m => `${m}\n${manifest}`);
  if (!/src=["'][^"']*pwa-ui\.js[^"']*["']/i.test(html)) {
    html = html.replace(/<\/body>/i, '<script src="/pwa-ui.js" defer></script>\n</body>');
  }
  if (!/src=["'][^"']*app-controls\.js[^"']*["']/i.test(html)) {
    html = html.replace(/<\/body>/i, '<script src="/app-controls.js" defer></script>\n</body>');
  }
  if (!/src=["'][^"']*desktop-wallet-bridge\.js[^"']*["']/i.test(html)) {
    html = html.replace(/<\/body>/i, '<script src="/desktop-wallet-bridge.js" defer></script>\n</body>');
  }

  html = removeLegacyMobileInstallControls(html);

  const downloadRuntimeGuard = `<script>(function(){'use strict';var u=navigator.userAgent||'',electron=/Electron/i.test(u),standalone=!!(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;if(!electron&&!standalone)return;function hide(){document.querySelectorAll('a[href],button,[data-download-platform],[data-native-download],[data-pwa-install],[data-bh-pwa-only]').forEach(function(e){var p=(e.getAttribute('data-platform')||e.getAttribute('data-download-platform')||'').toLowerCase(),h=(e.getAttribute('href')||'').toLowerCase(),native=p==='windows'||p==='win'||p==='macos'||p==='mac'||p==='darwin'||h.indexOf('windows.exe')>=0||h.indexOf('win-x64')>=0||h.indexOf('win-arm64')>=0||h.indexOf('macos.dmg')>=0||h.indexOf('darwin')>=0||/\\.dmg(?:$|[?#])/.test(h),pwa=e.hasAttribute('data-pwa-install')||e.hasAttribute('data-bh-pwa-only')||h==='#bithash-pwa-install';if(native||pwa){e.hidden=true;e.setAttribute('aria-hidden','true');e.style.setProperty('display','none','important');}});}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',hide,{once:true});else hide();new MutationObserver(hide).observe(document.documentElement,{childList:true,subtree:true});})();</script>`;
  html = html.replace(/<\/body>/i, `${downloadRuntimeGuard}\n</body>`);

  html = html.replace(/(<div[^>]+id=["']g_id_onload["'][^>]*)(>)/gi, (full, attrs, close) => {
    let a = attrs;
    a = /data-ux_mode=/i.test(a) ? a.replace(/data-ux_mode=["'][^"']*["']/i, 'data-ux_mode="popup"') : `${a} data-ux_mode="popup"`;
    a = /data-auto_prompt=/i.test(a) ? a.replace(/data-auto_prompt=["'][^"']*["']/i, 'data-auto_prompt="false"') : `${a} data-auto_prompt="false"`;
    a = /data-use_fedcm_for_button=/i.test(a) ? a.replace(/data-use_fedcm_for_button=["'][^"']*["']/i, 'data-use_fedcm_for_button="false"') : `${a} data-use_fedcm_for_button="false"`;
    a = /data-button_auto_select=/i.test(a) ? a.replace(/data-button_auto_select=["'][^"']*["']/i, 'data-button_auto_select="false"') : `${a} data-button_auto_select="false"`;
    a = /data-itp_support=/i.test(a) ? a.replace(/data-itp_support=["'][^"']*["']/i, 'data-itp_support="true"') : `${a} data-itp_support="true"`;
    a = a.replace(/\sdata-login_uri=["'][^"']*["']/gi, '');
    return a + close;
  });
  html = html.replace(/(<div[^>]+class=["'][^"']*g_id_signin[^"']*["'][^>]*)(>)/gi, (full, attrs, close) => {
    let a = attrs;
    a = /data-ux_mode=/i.test(a) ? a.replace(/data-ux_mode=["'][^"']*["']/i, 'data-ux_mode="popup"') : `${a} data-ux_mode="popup"`;
    a = /data-use_fedcm_for_button=/i.test(a) ? a.replace(/data-use_fedcm_for_button=["'][^"']*["']/i, 'data-use_fedcm_for_button="false"') : `${a} data-use_fedcm_for_button="false"`;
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
    if (posix(rel(file)) === 'pwa-ui.js') options.minifyIdentifiers = false;
    const source = fs.readFileSync(file, 'utf8');
    const sanitizedSource = posix(rel(file)) === 'pwa-ui.js'
      ? source.replace(/Get the app-like BitHash experience/g, 'Install the BitHash app on your device')
      : source;
    const built = await transform(sanitizedSource, options);
    fs.writeFileSync(output, built.code, 'utf8');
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
  console.log('Google: popup UX; FedCM disabled for desktop compatibility; no login_uri redirect UX');
  console.log('PWA: app installation experience');
  console.log('Desktop/web: full-width production shell');
}

build().catch(err => { console.error('BUILD FAILED', err); process.exit(1); });
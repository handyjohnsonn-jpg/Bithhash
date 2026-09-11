const fs = require("fs");
const path = require("path");
const { minify: minifyHtml } = require("html-minifier-terser");
const { transform } = require("esbuild");

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");
const SKIP_DIRS = new Set([".git", "node_modules", "dist", "backup"]);
const SKIP_FILES = new Set([
  "build-security.js",
  "build.js",
  "walletconnect.bundle.js",
  "pwa.js",
  "native-download-header.js"
]);
const BRAND_LOGO = "https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png";
const BRAND_NAME = "₿itHash Capital";

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) results.push(...walk(fullPath));
    } else if (entry.isFile()) results.push(fullPath);
  }
  return results;
}

function ensureDir(filePath) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); }
function relative(filePath) { return path.relative(ROOT, filePath); }
function toPosix(filePath) { return filePath.split(path.sep).join("/"); }

function prepareHtml(source) {
  let output = source;
  const head = /<head(\s[^>]*)?>/i;

  if (!/name=["']theme-color["']/i.test(output)) {
    output = output.replace(head, match => `${match}\n<meta name="theme-color" content="#080B0F">`);
  }

  const viewport = /<meta[^>]+name=["']viewport["'][^>]*>/i;
  if (viewport.test(output)) {
    output = output.replace(viewport, tag => {
      if (/viewport-fit=cover/i.test(tag)) return tag;
      return tag.replace(/content=["']([^"']*)["']/i, (_, content) => `content="${content}, viewport-fit=cover"`);
    });
  }

  // Every production page gets the same brand identity and install metadata.
  if (!/rel=["']manifest["']/i.test(output)) {
    output = output.replace(head, match => `${match}\n<link rel="manifest" href="/manifest.json">\n<link rel="apple-touch-icon" href="${BRAND_LOGO}">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n<meta name="apple-mobile-web-app-title" content="${BRAND_NAME}">`);
  }

  if (!/src=["'][^"']*pwa-ui\.js[^"']*["']/i.test(output)) {
    output = output.replace(/<\/body>/i, `<script src="/pwa-ui.js" defer></script>\n</body>`);
  }

  // Force Google Identity Services to use its in-app popup UX rather than a top-level OAuth redirect.
  output = output.replace(/(<div[^>]+id=["']g_id_onload["'][^>]*)(>)/gi, (full, attrs, close) => {
    let next = attrs;
    next = /data-ux_mode=/i.test(next) ? next.replace(/data-ux_mode=["'][^"']*["']/i, 'data-ux_mode="popup"') : next + ' data-ux_mode="popup"';
    if (!/data-auto_prompt=/i.test(next)) next += ' data-auto_prompt="false"';
    if (!/data-use_fedcm_for_prompt=/i.test(next)) next += ' data-use_fedcm_for_prompt="true"';
    if (!/data-use_fedcm_for_button=/i.test(next)) next += ' data-use_fedcm_for_button="true"';
    if (!/data-itp_support=/i.test(next)) next += ' data-itp_support="true"';
    return next + close;
  });

  // Prevent the old native-download header from being injected into the PWA/web build.
  output = output.replace(/<script[^>]+src=["'][^"']*native-download-header\.js[^"']*["'][^>]*>\s*<\/script>\s*/gi, "");

  // Full desktop viewport shell: desktop/native app gets the same full-width website canvas.
  output = output.replace(/<\/head>/i, `<style id="bithash-production-shell">
html,body{width:100%;min-width:0;margin:0;padding:0;overflow-x:hidden}
body{min-height:100vh;min-height:100dvh}
@media (min-width:1024px){html,body{width:100vw;max-width:none}.page,.page-container,.app,.app-shell,.site-shell,.main-shell,.content-shell{width:100%;max-width:none}}
@media (display-mode:standalone){body{min-height:100dvh;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}}
</style></head>`);

  return output;
}

async function build() {
  console.log("\n==========================================");
  console.log(" BITHASH PRODUCTION SECURITY BUILD");
  console.log("==========================================\n");

  if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  const files = walk(ROOT);
  const htmlFiles = files.filter(file => file.toLowerCase().endsWith(".html"));
  const jsFiles = files.filter(file => {
    if (!file.toLowerCase().endsWith(".js")) return false;
    const rel = toPosix(relative(file));
    return !SKIP_FILES.has(rel) && !SKIP_FILES.has(path.basename(rel));
  });

  console.log(`Found ${htmlFiles.length} HTML files.`);
  console.log(`Found ${jsFiles.length} application JavaScript files.\n`);

  for (const file of htmlFiles) {
    const rel = relative(file);
    const output = path.join(DIST, rel);
    ensureDir(output);
    const result = await minifyHtml(prepareHtml(fs.readFileSync(file, "utf8")), {
      collapseWhitespace: true,
      conservativeCollapse: true,
      removeComments: true,
      removeRedundantAttributes: true,
      removeEmptyAttributes: false,
      removeOptionalTags: false,
      removeAttributeQuotes: false,
      useShortDoctype: true,
      minifyCSS: true,
      minifyJS: false
    });
    fs.writeFileSync(output, result, "utf8");
    console.log(`HTML minified: ${rel}`);
  }

  for (const file of jsFiles) {
    const rel = relative(file);
    const output = path.join(DIST, rel);
    ensureDir(output);
    const result = await transform(fs.readFileSync(file, "utf8"), { minify: true, legalComments: "none", target: "es2020", sourcemap: false });
    fs.writeFileSync(output, result.code, "utf8");
    console.log(`JS minified: ${rel}`);
  }

  const outputFiles = new Set([...htmlFiles, ...jsFiles].map(file => toPosix(relative(file))));
  for (const file of files) {
    const rel = toPosix(relative(file));
    if (outputFiles.has(rel) || rel.split("/").some(part => SKIP_DIRS.has(part))) continue;
    const basename = path.basename(file);
    if (SKIP_FILES.has(basename)) continue;
    const output = path.join(DIST, rel);
    ensureDir(output);
    fs.copyFileSync(file, output);
    console.log(`Copied: ${rel}`);
  }

  console.log("\n==========================================");
  console.log(" BUILD COMPLETE");
  console.log(" Exact BitHash website logo/name used for PWA/web install identity.");
  console.log(" Google Identity Services forced to popup/FedCM where supported.");
  console.log(" Authenticated pages and API/financial traffic remain network-backed.");
  console.log(" Desktop/web production shell uses the full viewport.");
  console.log("==========================================\n");
}

build().catch(error => {
  console.error("\nBUILD FAILED\n");
  console.error(error);
  process.exit(1);
});

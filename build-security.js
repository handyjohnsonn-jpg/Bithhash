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
  "service-worker.js",
  "manifest.json"
]);

function walk(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) results.push(...walk(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function ensureDir(filePath) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); }
function relative(filePath) { return path.relative(ROOT, filePath); }
function toPosix(filePath) { return filePath.split(path.sep).join("/"); }

function removePwaInstallationCode(output) {
  // Remove every browser/PWA installation mechanism from production HTML.
  output = output.replace(/<link[^>]+rel=["']manifest["'][^>]*>\s*/gi, "");
  output = output.replace(/<meta[^>]+name=["']apple-mobile-web-app-capable["'][^>]*>\s*/gi, "");
  output = output.replace(/<meta[^>]+name=["']apple-mobile-web-app-status-bar-style["'][^>]*>\s*/gi, "");
  output = output.replace(/<meta[^>]+name=["']apple-mobile-web-app-title["'][^>]*>\s*/gi, "");
  output = output.replace(/<script[^>]+src=["'][^"']*pwa\.js[^"']*["'][^>]*>\s*<\/script>\s*/gi, "");
  output = output.replace(/<script[^>]*>[^<]*navigator\.serviceWorker\.register\([^<]*<\/script>\s*/gi, "");
  return output;
}

function prepareHtml(source) {
  let output = removePwaInstallationCode(source);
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

  // Every HTML page gets the native download controller. It adds the OS-aware
  // Home header download button and removes any legacy dashboard install UI.
  if (!/<script[^>]+src=["'][^"']*app-downloads\.js[^"']*["']/i.test(output)) {
    output = output.replace(/<\/body>/i, '<script src="/app-downloads.js" defer></script>\n</body>');
  }
  if (!/<script[^>]+src=["'][^"']*native-download-header\.js[^"']*["']/i.test(output)) {
    output = output.replace(/<\/body>/i, '<script src="/native-download-header.js" defer></script>\n</body>');
  }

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
    console.log(`HTML minified + native downloads enabled: ${rel}`);
  }

  for (const file of jsFiles) {
    const rel = relative(file);
    const output = path.join(DIST, rel);
    ensureDir(output);
    const result = await transform(fs.readFileSync(file, "utf8"), {
      minify: true,
      legalComments: "none",
      target: "es2020",
      sourcemap: false
    });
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
  console.log(" Native app downloads enabled; browser/PWA installation UI removed.");
  console.log("==========================================\n");
}

build().catch(error => {
  console.error("\nBUILD FAILED\n");
  console.error(error);
  process.exit(1);
});

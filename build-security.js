const fs = require("fs");
const path = require("path");
const { minify: minifyHtml } = require("html-minifier-terser");
const { transform } = require("esbuild");

const ROOT = __dirname;
const DIST = path.join(ROOT, "dist");

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "backup"
]);

const SKIP_FILES = new Set([
  "build-security.js",
  "build.js",
  "walletconnect.bundle.js"
]);

function walk(dir) {
  const results = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) {
        results.push(...walk(fullPath));
      }
      continue;
    }

    if (entry.isFile()) {
      results.push(fullPath);
    }
  }

  return results;
}

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function relative(filePath) {
  return path.relative(ROOT, filePath);
}

function prepareHtml(source) {
  let output = source;

  if (!/<link[^>]+rel=["']manifest["']/i.test(output)) {
    output = output.replace(
      /<head(\s[^>]*)?>/i,
      (match) => `${match}\n    <link rel="manifest" href="/manifest.json">`
    );
  }

  if (!/<script[^>]+src=["'][^"']*pwa\.js[^"']*["']/i.test(output)) {
    output = output.replace(
      /<\/body>/i,
      '    <script src="/pwa.js" defer></script>\n</body>'
    );
  }

  return output;
}

async function build() {
  console.log("");
  console.log("==========================================");
  console.log(" BITHASH PRODUCTION SECURITY BUILD");
  console.log("==========================================");
  console.log("");

  if (fs.existsSync(DIST)) {
    console.log("Cleaning existing dist...");
    fs.rmSync(DIST, { recursive: true, force: true });
  }

  fs.mkdirSync(DIST, { recursive: true });

  const files = walk(ROOT);

  const htmlFiles = files.filter(file => file.toLowerCase().endsWith(".html"));

  const jsFiles = files.filter(file => {
    if (!file.toLowerCase().endsWith(".js")) return false;

    const rel = relative(file).replace(/\\/g, "/");

    if (SKIP_FILES.has(rel) || SKIP_FILES.has(path.basename(rel))) return false;

    return true;
  });

  console.log(`Found ${htmlFiles.length} HTML files.`);
  console.log(`Found ${jsFiles.length} application JavaScript files.`);
  console.log("");

  // ------------------------------------------------------------
  // HTML
  // ------------------------------------------------------------

  for (const file of htmlFiles) {
    const rel = relative(file);
    const output = path.join(DIST, rel);

    ensureDir(output);

    const source = fs.readFileSync(file, "utf8");
    const prepared = prepareHtml(source);

    const result = await minifyHtml(prepared, {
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

    console.log(`HTML minified + PWA enabled: ${rel}`);
  }

  // ------------------------------------------------------------
  // APPLICATION JS
  // ------------------------------------------------------------

  for (const file of jsFiles) {
    const rel = relative(file);
    const output = path.join(DIST, rel);

    ensureDir(output);

    const source = fs.readFileSync(file, "utf8");

    const result = await transform(source, {
      minify: true,
      legalComments: "none",
      target: "es2020",
      sourcemap: false
    });

    fs.writeFileSync(output, result.code, "utf8");

    console.log(`JS minified: ${rel}`);
  }

  // ------------------------------------------------------------
  // COPY EVERYTHING ELSE
  // ------------------------------------------------------------

  const outputFiles = new Set(
    [...htmlFiles, ...jsFiles].map(file =>
      path.relative(ROOT, file).replace(/\\/g, "/")
    )
  );

  for (const file of files) {
    const rel = relative(file).replace(/\\/g, "/");

    if (outputFiles.has(rel)) continue;

    const parts = rel.split("/");

    if (parts.some(part => SKIP_DIRS.has(part))) continue;

    const basename = path.basename(file);

    if (
      basename === "build-security.js" ||
      basename === "build.js"
    ) {
      continue;
    }

    const output = path.join(DIST, rel);

    ensureDir(output);

    fs.copyFileSync(file, output);

    console.log(`Copied: ${rel}`);
  }

  console.log("");
  console.log("==========================================");
  console.log(" BUILD COMPLETE");
  console.log("==========================================");
  console.log("");
  console.log(`Production files: ${DIST}`);
  console.log("");
}

build().catch(error => {
  console.error("");
  console.error("BUILD FAILED");
  console.error("");
  console.error(error);
  process.exit(1);
});

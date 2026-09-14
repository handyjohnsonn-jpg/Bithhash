const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const RESOURCE_DIR = path.join(ROOT, 'resources');
const LOGO_URL = 'https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png';
const OUTPUT = path.join(RESOURCE_DIR, 'bithash-logo.png');
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 30000;

function isValidPng(data) {
  return Buffer.isBuffer(data) && data.length >= PNG_SIGNATURE.length && data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE);
}

function download(url, redirects = 0) {
  if (redirects > MAX_REDIRECTS) {
    return Promise.reject(new Error('Too many redirects while downloading the BitHash logo.'));
  }

  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        Accept: 'image/png,image/*;q=0.9,*/*;q=0.1',
        'User-Agent': 'BitHash-Capital-build/1.0'
      }
    }, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume();
        resolve(download(new URL(response.headers.location, url).toString(), redirects + 1));
        return;
      }

      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`Logo download failed with HTTP ${response.statusCode}.`));
        return;
      }

      let total = 0;
      const chunks = [];
      response.on('data', chunk => {
        total += chunk.length;
        if (total > MAX_BYTES) {
          response.destroy(new Error(`Logo download exceeded ${MAX_BYTES} bytes.`));
          return;
        }
        chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks)));
      response.on('error', reject);
    });

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error(`Logo download timed out after ${REQUEST_TIMEOUT_MS}ms.`));
    });
    request.on('error', reject);
  });
}

async function downloadWithRetry() {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const png = await download(LOGO_URL);
      if (!isValidPng(png)) {
        throw new Error('Downloaded BitHash logo is not a valid PNG.');
      }
      return png;
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) {
        const delay = attempt * 1500;
        console.warn(`Brand asset download attempt ${attempt}/${MAX_ATTEMPTS} failed: ${error.message}. Retrying in ${delay}ms...`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  throw lastError;
}

(async () => {
  fs.mkdirSync(RESOURCE_DIR, { recursive: true });

  // Keep a previously prepared valid asset when the external media host is
  // temporarily unavailable. This makes cached/local production builds stable
  // without changing the source URL used when the official asset is refreshed.
  if (fs.existsSync(OUTPUT)) {
    const existing = fs.readFileSync(OUTPUT);
    if (isValidPng(existing)) {
      try {
        const png = await downloadWithRetry();
        fs.writeFileSync(OUTPUT, png);
        console.log(`Official BitHash brand asset refreshed: ${OUTPUT}`);
        return;
      } catch (error) {
        console.warn(`Official BitHash brand asset refresh failed: ${error.message}`);
        console.log(`Using existing valid BitHash brand asset: ${OUTPUT}`);
        return;
      }
    }
  }

  const png = await downloadWithRetry();
  fs.writeFileSync(OUTPUT, png);
  console.log(`Official BitHash brand asset prepared: ${OUTPUT}`);
})().catch(error => {
  console.error(`\nBrand asset preparation failed: ${error.message}`);
  process.exit(1);
});

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');
const RESOURCE_DIR = path.join(ROOT, 'resources');
const LOGO_URL = 'https://media.bithashcapital.live/ChatGPT%20Image%20Mar%2029%2C%202026%2C%2004_52_02%20PM.png';
const OUTPUT = path.join(RESOURCE_DIR, 'bithash-logo.png');

function download(url, redirects = 0) {
  if (redirects > 5) return Promise.reject(new Error('Too many redirects while downloading the BitHash logo.'));
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'BitHash-Capital-build/1.0' } }, response => {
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
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve(Buffer.concat(chunks)));
      response.on('error', reject);
    }).on('error', reject);
  });
}

(async () => {
  fs.mkdirSync(RESOURCE_DIR, { recursive: true });
  const png = await download(LOGO_URL);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (png.length < signature.length || !png.subarray(0, signature.length).equals(signature)) {
    throw new Error('Downloaded BitHash logo is not a valid PNG.');
  }
  fs.writeFileSync(OUTPUT, png);
  console.log(`Brand asset prepared from the production website logo: ${OUTPUT}`);
})().catch(error => {
  console.error(`\nBrand asset preparation failed: ${error.message}`);
  process.exit(1);
});

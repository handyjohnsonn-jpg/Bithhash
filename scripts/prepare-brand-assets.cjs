
const fs = require('fs');
const path = require('path');
const https = require('https');
const zlib = require('zlib');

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

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const body = Buffer.concat([name, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  return Buffer.concat([length, body, crc]);
}

function createFallbackPng(size = 256) {
  // Deterministic BitHash-branded fallback used only when the remote official
  // asset cannot be reached from an isolated build environment.
  const width = size;
  const height = size;
  const rows = [];
  const cx = Math.floor(size / 2);
  const cy = Math.floor(size / 2);
  const radius = Math.floor(size * 0.34);
  const mark = Math.floor(size * 0.19);

  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 4);
    for (let x = 0; x < width; x += 1) {
      const i = 1 + x * 4;
      const dx = x - cx;
      const dy = y - cy;
      const inCircle = dx * dx + dy * dy <= radius * radius;
      let r = 8;
      let g = 12;
      let b = 20;

      // White block "B" mark with vertical hash strokes.
      const bx = x - (cx - mark);
      const by = y - (cy - mark);
      const inB = bx >= 0 && bx < mark * 2 && by >= 0 && by < mark * 2 && (
        bx < Math.floor(mark * 0.32) ||
        by < Math.floor(mark * 0.22) ||
        by >= Math.floor(mark * 0.78) ||
        (bx >= Math.floor(mark * 1.45) && by >= Math.floor(mark * 0.22) && by < Math.floor(mark * 0.78)) ||
        (bx >= Math.floor(mark * 0.95) && bx < Math.floor(mark * 1.45) && by >= Math.floor(mark * 0.22) && by < Math.floor(mark * 0.5)) ||
        (bx >= Math.floor(mark * 0.95) && bx < Math.floor(mark * 1.45) && by >= Math.floor(mark * 0.5) && by < Math.floor(mark * 0.78))
      );

      if (inCircle) {
        r = 18;
        g = 28;
        b = 42;
      }
      if (inCircle && inB) {
        r = 245;
        g = 247;
        b = 250;
      }

      row[i] = r;
      row[i + 1] = g;
      row[i + 2] = b;
      row[i + 3] = 255;
    }
    rows.push(row);
  }

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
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

  try {
    const png = await downloadWithRetry();
    fs.writeFileSync(OUTPUT, png);
    console.log(`Official BitHash brand asset prepared: ${OUTPUT}`);
  } catch (error) {
    const fallback = createFallbackPng();
    fs.writeFileSync(OUTPUT, fallback);
    console.warn(`Official BitHash brand asset unavailable: ${error.message}`);
    console.log(`Generated deterministic BitHash fallback brand asset: ${OUTPUT}`);
  }
})().catch(error => {
  console.error(`\nBrand asset preparation failed: ${error.message}`);
  process.exit(1);
});

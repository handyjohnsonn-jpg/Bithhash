const FILES = new Set([
  'BitHash-Capital-windows.exe',
  'BitHash-Capital-macos.dmg'
]);


const DEFAULT_BACKEND = 'https://bithash-backend-hz1a.onrender.com';

function encode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function detectPlatform(req) {
  const headers = req?.headers || {};
  const userAgent = String(headers['user-agent'] || headers['User-Agent'] || '');
  const clientHints = String(headers['sec-ch-ua-platform'] || headers['Sec-CH-UA-Platform'] || '').replace(/[\"]/g, '');
  const value = `${userAgent} ${clientHints}`;
  if (/Windows NT|Windows Phone/i.test(value)) return 'windows';
  if (/iPhone|iPad|iPod/i.test(value)) return 'ios';
  if (/Android/i.test(value)) return 'android';
  if (/Macintosh|Mac OS X/i.test(value)) return 'macos';
  return 'other';
}

function requiredPlatformForFile(file) {
  if (file === 'BitHash-Capital-windows.exe') return 'windows';
  if (file === 'BitHash-Capital-macos.dmg') return 'macos';
  return null;
}

function requirements(platform) {
  if (platform === 'windows') return 'Windows 10 (64-bit) or Windows 11 (64-bit). Windows on ARM requires Windows 10 version 1903 or later.';
  if (platform === 'macos') return 'macOS 13 Ventura or later. Universal Intel + Apple silicon build.';
  return '';
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const file = typeof req.query?.file === 'string' ? req.query.file : '';
  if (!FILES.has(file)) {
    return res.status(404).json({ error: 'Download not found' });
  }

  const requiredPlatform = requiredPlatformForFile(file);
  const detectedPlatform = detectPlatform(req);
  if (requiredPlatform && detectedPlatform !== requiredPlatform) {
    return res.status(403).json({
      error: 'This native download is only available for the matching device platform.',
      requestedFile: file,
      detectedPlatform,
      requiredPlatform,
      requirements: requirements(requiredPlatform)
    });
  }

  const backend = String(process.env.BITHASH_BACKEND_URL || DEFAULT_BACKEND).replace(/\/$/, '');
  const location = `${backend}/api/app-download?file=${encode(file)}`;

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', location);
  return res.status(302).end();
};

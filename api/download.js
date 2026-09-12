// Only desktop packages are served through the R2/backend download flow.
// iOS and Android are PWA-only and must never reach this endpoint.
const DESKTOP_R2_FILES = new Set([
  'BitHash-Capital-windows.exe',
  'BitHash-Capital-macos.dmg'
]);

const DEFAULT_BACKEND = 'https://bithash-backend-hz1a.onrender.com';

function encode(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) =>
    `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const file = typeof req.query?.file === 'string' ? req.query.file : '';
  if (!DESKTOP_R2_FILES.has(file)) {
    // This deliberately returns 404 for retired iOS/Android APK/IPA requests.
    return res.status(404).json({ error: 'Download not found' });
  }

  const backend = String(process.env.BITHASH_BACKEND_URL || DEFAULT_BACKEND).replace(/\/$/, '');
  const location = `${backend}/api/app-download?file=${encode(file)}`;

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Location', location);
  return res.status(302).end();
};

const MOBILE_PLATFORMS = new Set(['android', 'ios']);

export default function handler(req, res) {
  const platform = String(req.query?.platform || '').toLowerCase();

  if (MOBILE_PLATFORMS.has(platform)) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    return res.status(410).send('Android and iOS native applications are not served. Install the BitHash PWA from the website.');
  }

  res.setHeader('Cache-Control', 'no-store');
  return res.status(404).send('Download route not found.');
}

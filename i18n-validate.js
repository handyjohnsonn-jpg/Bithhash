const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'locales');
const LANGUAGES_URL = 'https://bithash-backend-hz1a.onrender.com/api/settings/languages';

if (!fs.existsSync(DIR)) {
  console.error('i18n validation failed: locales/ directory is missing.');
  process.exit(1);
}

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.json'));
if (!files.includes('en.json')) {
  console.error('i18n validation failed: locales/en.json is required as the master catalog.');
  process.exit(1);
}

function flatten(value, prefix = '', out = {}) {
  for (const [key, item] of Object.entries(value || {})) {
    const full = prefix ? prefix + '.' + key : key;
    if (item && typeof item === 'object' && !Array.isArray(item)) flatten(item, full, out);
    else if (typeof item === 'string') out[full] = item;
  }
  return out;
}

function normalize(code) {
  const s = String(code || '').trim().toLowerCase().replace(/_/g, '-');
  if (['zh','zh-cn','zh-sg','zh-hans'].includes(s)) return 'zh-CN';
  if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(s)) return 'zh-TW';
  if (s === 'pt-br') return 'pt';
  if (s === 'fil') return 'tl';
  return s.split('-')[0] || 'en';
}

async function getBackendLanguages() {
  const response = await fetch(LANGUAGES_URL, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`language endpoint returned ${response.status}`);
  const body = await response.json();
  const list = Array.isArray(body) ? body : (body.languages || body.data || []);
  return [...new Set(list.map(item => normalize(item.code || item.languageCode || item.locale)).filter(Boolean))];
}

async function main() {
  const master = flatten(JSON.parse(fs.readFileSync(path.join(DIR, 'en.json'), 'utf8')));
  let failed = false;

  for (const file of files) {
    if (file === 'en.json') continue;
    const catalog = flatten(JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')));
    const missing = Object.keys(master).filter(key => !(key in catalog));
    const extra = Object.keys(catalog).filter(key => !(key in master));
    if (missing.length || extra.length) {
      failed = true;
      console.error(`${file}: ${missing.length} missing, ${extra.length} extra`);
      if (missing.length) console.error('  missing:', missing.slice(0, 25).join(', '));
      if (extra.length) console.error('  extra:', extra.slice(0, 25).join(', '));
    } else {
      console.log(`${file}: ${Object.keys(catalog).length}/${Object.keys(master).length} keys OK`);
    }
  }

  try {
    const backendLanguages = await getBackendLanguages();
    const missingFiles = backendLanguages.filter(code => !files.includes(`${code}.json`));
    if (missingFiles.length) {
      failed = true;
      console.error(`Backend-supported languages without locale files: ${missingFiles.length}`);
      console.error('  missing files:', missingFiles.join(', '));
    } else {
      console.log(`Backend-supported languages: ${backendLanguages.length}/${backendLanguages.length} locale files present`);
    }
  } catch (error) {
    failed = true;
    console.error('Could not validate backend language coverage:', error.message);
  }

  console.log(`Master catalog: ${Object.keys(master).length} keys`);
  if (failed) process.exit(1);
}

main().catch(error => {
  console.error('i18n validation failed:', error.message);
  process.exit(1);
});

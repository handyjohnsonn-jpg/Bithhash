const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const LOCALES_DIR = path.join(ROOT, 'locales');
const MASTER_FILE = path.join(LOCALES_DIR, 'en.json');
const API_BASE = 'https://bithash-backend-hz1a.onrender.com';
const LANGUAGES_URL = API_BASE + '/api/settings/languages';
const GOOGLE_URL = 'https://translate.googleapis.com/translate_a/single';
const MARKER = 'BITHHASH_TRANSLATION_MARKER';
const CONCURRENCY = 6;

function flatten(value, prefix = '', out = {}) {
  for (const [key, item] of Object.entries(value || {})) {
    const full = prefix ? prefix + '.' + key : key;
    if (item && typeof item === 'object' && !Array.isArray(item)) flatten(item, full, out);
    else if (typeof item === 'string') out[full] = item;
  }
  return out;
}

function setPath(target, key, value) {
  const parts = key.split('.');
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i++) {
    cursor[parts[i]] ||= {};
    cursor = cursor[parts[i]];
  }
  cursor[parts.at(-1)] = value;
}

function normalize(code) {
  const s = String(code || '').trim().toLowerCase().replace(/_/g, '-');
  if (['zh','zh-cn','zh-sg','zh-hans'].includes(s)) return 'zh-CN';
  if (['zh-tw','zh-hk','zh-mo','zh-hant'].includes(s)) return 'zh-TW';
  if (s === 'pt-br') return 'pt';
  if (s === 'fil') return 'tl';
  return s.split('-')[0] || 'en';
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

async function translateBatch(values, target) {
  if (target === 'en') return values;
  const payload = values.map((value, index) => `${MARKER}${index}${MARKER}\n${value}`).join('\n');
  const url = new URL(GOOGLE_URL);
  url.searchParams.set('client', 'gtx');
  url.searchParams.set('sl', 'en');
  url.searchParams.set('tl', target);
  url.searchParams.set('dt', 't');
  url.searchParams.set('q', payload);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`translation service returned ${response.status}`);
  const body = await response.json();
  const translated = Array.isArray(body?.[0]) ? body[0].map(item => Array.isArray(item) ? item[0] || '' : '').join('') : '';
  if (!translated) throw new Error('translation service returned no text');

  const output = new Array(values.length);
  for (let i = 0; i < values.length; i++) {
    const start = `${MARKER}${i}${MARKER}`;
    const next = i + 1 < values.length ? `${MARKER}${i + 1}${MARKER}` : null;
    const startIndex = translated.indexOf(start);
    if (startIndex < 0) throw new Error(`translation marker ${i} missing`);
    const valueStart = startIndex + start.length;
    const endIndex = next ? translated.indexOf(next, valueStart) : translated.length;
    if (endIndex < 0) throw new Error(`translation marker ${i + 1} missing`);
    output[i] = translated.slice(valueStart, endIndex).replace(/^\s+|\s+$/g, '');
  }
  return output;
}

async function main() {
  fs.mkdirSync(LOCALES_DIR, { recursive: true });
  const masterObject = JSON.parse(fs.readFileSync(MASTER_FILE, 'utf8'));
  const master = flatten(masterObject);
  const keys = Object.keys(master);
  const values = keys.map(key => master[key]);
  const data = await fetchJson(LANGUAGES_URL);
  const list = Array.isArray(data) ? data : (data.languages || data.data || []);
  const languages = [...new Map(list.map(item => {
    const code = normalize(item.code || item.languageCode || item.locale);
    return [code, item];
  })).values()];

  if (!languages.length) throw new Error('The existing language endpoint returned no languages.');

  let cursor = 0;
  const results = [];
  async function worker() {
    while (cursor < languages.length) {
      const item = languages[cursor++];
      const code = normalize(item.code || item.languageCode || item.locale);
      if (code === 'en') continue;
      try {
        const translated = await translateBatch(values, code);
        const catalog = {};
        keys.forEach((key, index) => setPath(catalog, key, translated[index] || values[index]));
        fs.writeFileSync(path.join(LOCALES_DIR, `${code}.json`), JSON.stringify(catalog, null, 2) + '\n');
        results.push(`${code}: generated`);
      } catch (error) {
        results.push(`${code}: skipped (${error.message})`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, languages.length) }, worker));
  console.log(`BitHash locale synchronization: ${results.length} locale tasks processed.`);
  for (const result of results.sort()) console.log(result);
}

main().catch(error => {
  console.error('i18n locale synchronization failed:', error.message);
  process.exit(1);
});

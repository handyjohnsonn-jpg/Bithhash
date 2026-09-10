const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'locales');
if (!fs.existsSync(DIR)) {
  console.error('i18n validation failed: locales/ directory is missing.');
  process.exit(1);
}

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.json'));
if (!files.includes('en.json')) {
  console.error('i18n validation failed: locales/en.json is required as the master catalog.');
  process.exit(1);
}

function flatten(value, prefix='', out={}) {
  for (const [key, item] of Object.entries(value || {})) {
    const full = prefix ? prefix + '.' + key : key;
    if (item && typeof item === 'object' && !Array.isArray(item)) flatten(item, full, out);
    else if (typeof item === 'string') out[full] = item;
  }
  return out;
}

const master = flatten(JSON.parse(fs.readFileSync(path.join(DIR, 'en.json'), 'utf8')));
let failed = false;
for (const file of files) {
  if (file === 'en.json') continue;
  const catalog = flatten(JSON.parse(fs.readFileSync(path.join(DIR, file), 'utf8')));
  const missing = Object.keys(master).filter(k => !(k in catalog));
  const extra = Object.keys(catalog).filter(k => !(k in master));
  if (missing.length || extra.length) {
    failed = true;
    console.error(`${file}: ${missing.length} missing, ${extra.length} extra`);
    if (missing.length) console.error('  missing:', missing.slice(0, 25).join(', '));
    if (extra.length) console.error('  extra:', extra.slice(0, 25).join(', '));
  } else {
    console.log(`${file}: ${Object.keys(catalog).length}/${Object.keys(master).length} keys OK`);
  }
}

console.log(`Master catalog: ${Object.keys(master).length} keys`);
if (failed) process.exit(1);

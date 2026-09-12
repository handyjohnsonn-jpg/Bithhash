const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const platform = process.argv[2];
const distDir = path.resolve(process.argv[3] || 'dist');
const output = path.resolve(process.argv[4] || (platform === 'mac' ? path.join(distDir, 'latest-mac.yml') : path.join(distDir, 'latest.yml')));

if (!['win', 'mac'].includes(platform)) throw new Error('Usage: node scripts/generate-update-metadata.cjs <win|mac> [distDir] [output]');
if (!fs.existsSync(distDir)) throw new Error(`Distribution directory does not exist: ${distDir}`);

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const files = fs.readdirSync(distDir)
  .filter(name => platform === 'win' ? /\.exe$/i.test(name) && /^BitHash-Capital-/i.test(name) : /\.zip$/i.test(name) && /^BitHash-Capital-/i.test(name))
  .sort();

if (!files.length) throw new Error(`No ${platform} update artifact was found in ${distDir}`);

function sha512Base64(file) {
  return crypto.createHash('sha512').update(fs.readFileSync(file)).digest('base64');
}

function yamlQuote(value) {
  return JSON.stringify(value);
}

const entries = files.map(name => {
  const full = path.join(distDir, name);
  return {
    url: name,
    sha512: sha512Base64(full),
    size: fs.statSync(full).size
  };
});

const lines = [
  `version: ${pkg.version}`,
  'files:'
];
for (const file of entries) {
  lines.push(`  - url: ${yamlQuote(file.url)}`);
  lines.push(`    sha512: ${yamlQuote(file.sha512)}`);
  lines.push(`    size: ${file.size}`);
}
lines.push(`path: ${yamlQuote(entries[0].url)}`);
lines.push(`sha512: ${yamlQuote(entries[0].sha512)}`);
lines.push(`releaseDate: ${new Date().toISOString()}`);
lines.push('');

fs.writeFileSync(output, lines.join('\n'), 'utf8');
console.log(`Generated ${output} for ${files.length} ${platform} artifact(s).`);

const { existsSync } = require('fs');
const { spawnSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npm = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(args, cwd = root) {
  const result = spawnSync(npm, args, { cwd, stdio: 'inherit', shell: false });
  if (result.status !== 0) process.exit(result.status || 1);
}

run(['cap', 'sync']);

if (!existsSync(path.join(root, 'android'))) {
  run(['cap', 'add', 'android']);
}

if (!existsSync(path.join(root, 'ios'))) {
  run(['cap', 'add', 'ios']);
}

run(['cap', 'sync']);

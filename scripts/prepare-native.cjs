const { existsSync } = require('fs');
const { spawnSync } = require('child_process');
const path = require('path');

const root = path.resolve(__dirname, '..');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function run(args, cwd = root) {
  console.log(`\n> ${npx} ${args.join(' ')}`);
  const result = spawnSync(npx, args, { cwd, stdio: 'inherit', shell: false });
  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status || 1);
}

const androidDir = path.join(root, 'android');

// This workflow builds Android only. Do not create or sync iOS here.
// iOS requires Apple signing/provisioning and is intentionally handled separately.
if (!existsSync(androidDir)) run(['cap', 'add', 'android']);

run(['cap', 'sync', 'android']);

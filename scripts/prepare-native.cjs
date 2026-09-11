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
const iosDir = path.join(root, 'ios');

// Capacitor must have the native platforms added before cap sync can run.
if (!existsSync(androidDir)) run(['cap', 'add', 'android']);
if (!existsSync(iosDir)) run(['cap', 'add', 'ios']);

run(['cap', 'sync', 'android']);
run(['cap', 'sync', 'ios']);

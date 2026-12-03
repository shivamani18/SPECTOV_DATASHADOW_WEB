import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmBin = isWin ? 'npx.cmd' : 'npx';

const api = spawn('node', ['server/index.mjs'], { stdio: 'inherit' });
const client = spawn(npmBin, ['vite'], { stdio: 'inherit', shell: isWin });

function shutdown() {
  api.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
api.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});
client.on('exit', (code) => {
  if (code && code !== 0) process.exit(code);
});

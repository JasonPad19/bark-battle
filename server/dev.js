import { spawn } from 'node:child_process';
import { createGameServer } from './index.js';

const gameServer = createGameServer({ port: 3001, serveStatic: false });

const viteProc = spawn('npx', ['vite', '--port', '5173', '--host'], {
  stdio: 'inherit',
  shell: process.platform === 'win32'
});

function shutdown() {
  viteProc.kill('SIGTERM');
  gameServer.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
viteProc.on('exit', (code) => {
  gameServer.close();
  process.exit(code ?? 0);
});

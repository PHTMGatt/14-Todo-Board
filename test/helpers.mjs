import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');

async function freePort() {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  return port;
}

// Run the built server on this computer only for one test. Returns its address.
export async function startServer(t, { mode, cwd = path.join(root, 'server') } = {}) {
  const env = { ...process.env, HOST: '127.0.0.1', PORT: String(await freePort()) };
  if (mode) env.NODE_ENV = mode; else delete env.NODE_ENV;
  const child = spawn(process.execPath, [path.join(root, 'server/dist/server.js')], { cwd, env, stdio: ['ignore', 'pipe', 'ignore'] });
  t.after(() => child.kill());
  const exited = once(child, 'exit').then(() => { throw new Error('The server stopped. Run npm run build first.'); });
  exited.catch(() => {});
  await Promise.race([once(child.stdout, 'data'), exited]);
  return `http://127.0.0.1:${env.PORT}`;
}

// Loads app modules (TS/TSX) through Vite's own transform so node:test can run
// them without a separate test framework. No dev server port is opened.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export async function startVite() {
  const server = await createServer({
    root: clientRoot,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });

  return {
    load: (file) => server.ssrLoadModule(file),
    close: () => server.close(),
  };
}

// Small in-memory stand-in for window.localStorage.
export function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  };
}

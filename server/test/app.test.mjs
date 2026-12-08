// Runs against the compiled server (npm test builds first).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp, defaultClientDistPath } from '../dist/app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtureDist = path.join(here, 'fixtures', 'client-build');

let server;
let base;

before(async () => {
  server = createApp(fixtureDist).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('home page serves the React shell', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.match(await res.text(), /<div id="root">/);
});

test('client routes such as /edit fall back to the React shell', async () => {
  const res = await fetch(`${base}/edit?id=3`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /<div id="root">/);
});

test('built assets are served as files', async () => {
  const res = await fetch(`${base}/assets/app.js`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
});

test('a missing asset is a 404, not the HTML shell', async () => {
  // After a redeploy, a cached page can ask for the previous build's hashed bundle.
  const res = await fetch(`${base}/assets/index-OLDHASH.js`);
  assert.equal(res.status, 404);
  assert.doesNotMatch(res.headers.get('content-type') ?? '', /text\/html/);
});

test('unknown API routes are a 404 (tickets live in the browser, there is no API)', async () => {
  for (const route of ['/api/tickets', '/api/nope']) {
    const res = await fetch(`${base}${route}`);
    assert.equal(res.status, 404, route);
    assert.match(res.headers.get('content-type'), /application\/json/, route);
  }
});

test('the default build folder is found from the server file, not the working directory', () => {
  const expected = path.resolve(here, '..', '..', 'client', 'dist');
  assert.equal(path.resolve(defaultClientDistPath), expected);
});

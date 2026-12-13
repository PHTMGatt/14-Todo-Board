// Checks what a visitor sees when the built server fails. Run npm run build first.
import assert from 'node:assert/strict';
import test from 'node:test';
import { root, startServer } from './helpers.mjs';

for (const mode of [undefined, 'production']) {
  test(`server errors show one fixed message and no file path (NODE_ENV ${mode || 'unset'})`, async (t) => {
    const broken = await fetch(`${await startServer(t, { mode })}/%`);
    assert.equal(broken.status, 400);
    assert.equal(await broken.text(), 'Could not open this page.');

    // From this folder the server finds no built client, so every page fails to load.
    const missing = await fetch(await startServer(t, { mode, cwd: root }));
    assert.equal(missing.status, 404);
    assert.equal(await missing.text(), 'Could not open this page.');
  });
}

test('the test server only accepts connections on its chosen loopback address', async (t) => {
  const address = new URL(await startServer(t));
  assert.equal((await fetch(address)).status, 200);
  address.hostname = '127.0.0.2';
  await assert.rejects(fetch(address), (err) => err.cause?.code === 'ECONNREFUSED');
});

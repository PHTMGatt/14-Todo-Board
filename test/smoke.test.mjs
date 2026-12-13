// Checks on the smoke check that guards a release. Run npm run build first.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import http from 'node:http';
import test from 'node:test';
import { root, startServer } from './helpers.mjs';

async function smoke(url) {
  const child = spawn('bash', ['scripts/smoke.sh', url], { cwd: root });
  let output = '';
  child.stdout.on('data', (text) => { output += text; });
  const [code] = await once(child, 'close');
  return { code, output };
}

const goodHeaders = {
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000',
};

// A stand-in for the live site. One page can lose or change a header, and the built script can be missing.
async function site(t, { page, header, value, script = true, body = 'console.log(1)' } = {}) {
  const server = http.createServer((req, res) => {
    const headers = { ...goodHeaders, 'content-type': 'text/html' };
    if (req.url === page) {
      if (value) headers[header] = value; else delete headers[header];
    }
    if (script && req.url === '/assets/index-abc123.js') headers['content-type'] = 'text/javascript';
    res.writeHead(200, headers).end(script && req.url.endsWith('.js') ? body : '<script type="module" src="/assets/index-abc123.js"></script>');
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test('smoke check passes on the built app in production mode', async (t) => {
  const { code, output } = await smoke(await startServer(t, { mode: 'production' }));
  assert.equal(code, 0, output);
  assert.doesNotMatch(output, /FAIL/);
  assert.match(output, /PASS built script/);
});

test('smoke check fails on the built app without production mode', async (t) => {
  const { code, output } = await smoke(await startServer(t));
  assert.equal(code, 1);
  assert.match(output, /FAIL home page strict-transport-security/);
  assert.match(output, /FAIL direct \/edit visit strict-transport-security/);
});

for (const [name, page] of [['home page', '/'], ['direct /edit visit', '/edit']]) {
  for (const header of Object.keys(goodHeaders)) {
    test(`smoke check fails when the ${name} has no ${header}`, async (t) => {
      const { code, output } = await smoke(await site(t, { page, header }));
      assert.equal(code, 1);
      assert.match(output, new RegExp(`^FAIL ${name} ${header}`, 'm'));
      assert.match(output, /^PASS built script/m);
    });
  }
}

test('smoke check fails when the content policy lets in any site', async (t) => {
  const { code, output } = await smoke(await site(t, { page: '/', header: 'content-security-policy', value: "default-src *; frame-ancestors 'none'" }));
  assert.equal(code, 1);
  assert.match(output, /^FAIL home page content-security-policy/m);
});

for (const [name, header, value] of [
  ['the content policy lets scripts in from anywhere', 'content-security-policy', goodHeaders['content-security-policy'] + '; script-src *'],
  ['the content policy allows framing', 'content-security-policy', goodHeaders['content-security-policy'].replace("frame-ancestors 'none'", 'frame-ancestors *')],
  ['browsers keep to the secure address for only a second', 'strict-transport-security', 'max-age=1'],
]) {
  test(`smoke check fails when ${name}`, async (t) => {
    const { code, output } = await smoke(await site(t, { page: '/', header, value }));
    assert.equal(code, 1);
    assert.match(output, new RegExp(`^FAIL home page ${header}`, 'm'));
  });
}

test('smoke check fails when the built script is empty', async (t) => {
  const { code, output } = await smoke(await site(t, { body: '' }));
  assert.equal(code, 1);
  assert.match(output, /^FAIL built script/m);
});

test('smoke check fails when the built script answers with the home page', async (t) => {
  const { code, output } = await smoke(await site(t, { script: false }));
  assert.equal(code, 1);
  assert.match(output, /^FAIL built script/m);
});

test('smoke check fails when HTML is served as JavaScript', async (t) => {
  const { code, output } = await smoke(await site(t, { body: '\n  <!doctype html><title>Home</title>' }));
  assert.equal(code, 1, 'HTML passed the built script check');
  assert.match(output, /^FAIL built script/m);
});

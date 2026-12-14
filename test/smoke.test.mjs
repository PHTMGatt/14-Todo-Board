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

const homePage = '<div id="root"></div><script type="module" src="/assets/index-abc123.js"></script><link rel="stylesheet" href="/assets/index-abc123.css">';

// A stand-in for the live site. One page can lose or change a header, and each file can be missing or have another body.
// Like the real server, it answers a missing file with the home page.
async function site(t, { page, header, value, home = homePage, edit = home, script = 'const key="kanban-demo-tickets-v1";', style = '.ticket-card{color:red}' } = {}) {
  const files = { '/edit': ['text/html', edit], '/assets/index-abc123.js': ['text/javascript', script], '/assets/index-abc123.css': ['text/css', style] };
  const server = http.createServer((req, res) => {
    const [type, body] = files[req.url]?.[1] == null ? ['text/html', home] : files[req.url];
    const headers = { ...goodHeaders, 'content-type': type };
    if (req.url === page) {
      if (value) headers[header] = value; else delete headers[header];
    }
    res.writeHead(200, headers).end(body);
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  return `http://127.0.0.1:${server.address().port}`;
}

test('smoke check passes on the stand-in site', async (t) => {
  const { code, output } = await smoke(await site(t));
  assert.equal(code, 0, output);
});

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

// Every one of these gives the visitor a blank or bare board.
for (const [name, broken, check] of [
  ['the built script is empty', { script: '' }, 'built script'],
  ['the built script holds only a comment', { script: '/* nothing here */\n// or here' }, 'built script'],
  ['the built script is missing', { script: null }, 'built script'],
  ['HTML is served as JavaScript', { script: '\n  <!doctype html><title>Home</title>' }, 'built script'],
  ['the stylesheet is missing', { style: null }, 'stylesheet'],
  ['the stylesheet is empty', { style: '' }, 'stylesheet'],
  ['the home page names no stylesheet', { home: homePage.replace(/<link.*/, '') }, 'stylesheet'],
  ['the home page has nowhere to show the board', { home: homePage.replace('id="root"', '') }, 'home page content'],
  ['a direct /edit visit is empty', { edit: '' }, 'direct /edit visit content'],
  ['a direct /edit visit has no script', { edit: '<div id="root"></div>' }, 'direct /edit visit content'],
]) {
  test(`smoke check fails when ${name}`, async (t) => {
    const { code, output } = await smoke(await site(t, broken));
    assert.equal(code, 1, output);
    assert.match(output, new RegExp(`^FAIL ${check}`, 'm'));
  });
}

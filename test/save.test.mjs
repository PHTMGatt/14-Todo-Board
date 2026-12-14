// Checks in a headless browser that a failed save keeps the form and the text. Run npm run build first.
// Skipped when there is no Chrome. CHROME_PATH picks another one.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { root, startServer } from './helpers.mjs';

const chrome = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((file) => file && existsSync(file));

// Open a page in a browser of its own: no window, own profile, no network beyond this computer.
// Returns a function that runs code in the page. The browser closes when the test ends, however it ends.
async function openPage(t, url, width) {
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', '--no-first-run', '--disable-gpu',
    `--user-data-dir=${path.join(root, 'client/node_modules/.cache/save-test-browser')}`,
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    ...(process.env.CI ? ['--no-sandbox'] : []),
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const closed = once(child, 'exit');
  const stop = () => child.kill();
  process.once('exit', stop);
  t.after(async () => {
    stop();
    await closed;
    process.off('exit', stop);
  });

  let log = '';
  const address = await new Promise((resolve, reject) => {
    child.stderr.on('data', (text) => {
      log += text;
      const found = log.match(/DevTools listening on (ws:\S+)/);
      if (found) resolve(found[1]);
    });
    closed.then(() => reject(new Error(`The browser did not start: ${log}`)));
  });
  const socket = new WebSocket(address);
  await once(socket, 'open');
  const waiting = new Map();
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    if (error) waiting.get(id)?.reject(new Error(error.message)); else waiting.get(id)?.resolve(result);
  });
  let last = 0;
  const call = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++last, { resolve, reject });
    socket.send(JSON.stringify({ id: last, method, params, sessionId }));
  });

  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  if (width) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: false }, sessionId);
  }
  await call('Page.navigate', { url }, sessionId);
  return async (code, ...args) => {
    const expression = `(${code})(...${JSON.stringify(args)})`;
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
}

// Runs in the page: type into a form, fill the browser's storage so the save fails, then free it and save again.
async function saveTwice(open, text) {
  const until = async (get) => {
    for (let i = 0; i < 100; i += 1) {
      const found = get();
      if (found) return found;
      await new Promise((resolve) => { setTimeout(resolve, 50); });
    }
    throw new Error(`Waited too long for ${get}`);
  };
  const look = () => ({
    stored: localStorage.getItem('kanban-demo-tickets-v1').includes(text),
    path: location.pathname,
    text: document.querySelector('#tDescription')?.value,
    error: document.querySelector('[role=alert]')?.textContent,
  });

  (await until(() => document.querySelector(open))).click();
  const box = await until(() => document.querySelector('#tDescription'));
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(box, text);
  box.dispatchEvent(new Event('input', { bubbles: true }));

  const fillers = [];
  for (let size = 2 ** 22; size >= 1;) {
    try {
      localStorage.setItem(`filler-${fillers.length}`, 'x'.repeat(size));
      fillers.push(`filler-${fillers.length}`);
    } catch {
      size = Math.floor(size / 2);
    }
  }
  document.querySelector('form').requestSubmit();
  await new Promise((resolve) => { setTimeout(resolve, 500); });
  const failed = look();
  if (failed.path === '/') return { failed };

  fillers.forEach((key) => localStorage.removeItem(key));
  document.querySelector('form').requestSubmit();
  await until(() => location.pathname === '/' && document.body.textContent.includes(text));
  return { failed, saved: look() };
}

for (const [name, open, form] of [['new', '#create-ticket-link', '/create'], ['edited', '.editBtn', '/edit']]) {
  test(`a failed save keeps the ${name} ticket on screen, and saving again works`, { skip: !chrome && 'no Chrome found', timeout: 60000 }, async (t) => {
    const run = await openPage(t, await startServer(t, { mode: 'production' }));
    const text = `My ${name} ticket text that must not get lost. `.repeat(5);
    const { failed, saved } = await run(saveTwice, open, text);
    assert.equal(failed.stored, false, 'the storage was not full, so this test proves nothing');
    assert.equal(failed.path, form);
    assert.equal(failed.text, text);
    assert.match(failed.error, /Couldn’t save/);
    assert.equal(saved.stored, true);
  });
}

test('a long ticket name wraps inside its card on a phone', { skip: !chrome && 'no Chrome found', timeout: 60000 }, async (t) => {
  const run = await openPage(t, await startServer(t), 390);
  const fits = await run(async () => {
    let title;
    while (!(title = document.querySelector('.ticket-card h3'))) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    title.textContent = 'W'.repeat(200);
    const range = document.createRange();
    range.selectNodeContents(title);
    const lines = [...range.getClientRects()];
    const card = title.closest('article').getBoundingClientRect();
    return lines.length > 1 && lines.every((line) => line.left >= card.left && line.right <= card.right);
  });
  assert.ok(fits, 'the ticket name is clipped');
});

// Checks on the saved tickets, without a browser. Run npm install first.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { root } from './helpers.mjs';

const ts = createRequire(path.join(root, 'client/package.json'))('typescript');
// Turns a source file into a module that runs here.
const asModule = (name, rewrite = (code) => code) => {
  const source = readFileSync(path.join(root, 'client/src/api', `${name}.tsx`), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return `data:text/javascript,${encodeURIComponent(rewrite(outputText))}`;
};
const users = asModule('userAPI');
const { createTicket, deleteTicket, retrieveTicket, retrieveTickets, UnreadableTicketsError, updateTicket } = await import(
  asModule('ticketAPI', (code) => code.replace("'./userAPI'", JSON.stringify(users)))
);

test('an old edit form cannot overwrite a ticket made after its own was deleted', async (t) => {
  // Both happen in the same millisecond, or the computer's clock was set back.
  t.mock.method(Date, 'now', () => 1765600000000);
  const saved = new Map();
  globalThis.window = { localStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } };
  const draft = { id: null, name: 'Second', description: 'Keep me', status: 'Todo', assignedUserId: 1, assignedUser: null };

  // Tab A opens the newest ticket in the edit form. Tab B deletes it and makes another one. Both a demo ticket and
  // one the visitor made can be the newest.
  for (const makeFirst of [false, true]) {
    if (makeFirst) await createTicket({ ...draft, name: 'First' });
    const newest = (await retrieveTickets()).at(-1);
    const form = await retrieveTicket(newest.id);
    await deleteTicket(newest.id);
    const second = await createTicket(draft);

    await assert.rejects(updateTicket(form.id, { ...form, name: 'Old form' }), /Ticket not found/);
    assert.deepEqual(await retrieveTicket(second.id), second);
    await updateTicket(second.id, { ...second, name: 'Edited' });
    assert.equal((await retrieveTicket(second.id)).name, 'Edited', 'its own form still saves');
  }
});

test('tickets made at the same moment get different numbers', async () => {
  const saved = new Map();
  globalThis.window = { localStorage: { getItem: (key) => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) } };
  for (let i = 0; i < 20; i += 1) await createTicket({ id: null, name: `${i}`, description: '', status: 'Todo', assignedUserId: 1, assignedUser: null });
  const ids = (await retrieveTickets()).map(({ id }) => id);
  assert.equal(new Set(ids).size, 25);
});

for (const [name, unreadable] of [
  ['cut off', '[{"id":1,"name":"My real ticket"'],
  ['not a list', '{"id":1,"name":"My real ticket"}'],
  ['a list with something else in it', '[{"id":1,"name":"My real ticket"},null]'],
  ['a list of plain text', '["My real ticket"]'],
  ['a list inside the list', '[["My real ticket"]]'],
  ['a ticket without a number', '[{"name":"My real ticket"}]'],
  ['a ticket with text for a number', '[{"id":"one","name":"My real ticket"}]'],
  ['a name that is not text', '[{"id":1,"name":{"en":"My real ticket"}}]'],
  ['a person that is not a number', '[{"id":1,"name":"My real ticket","assignedUserId":"Sam"}]'],
  ['empty text', ''],
  ['the word null', 'null'],
]) {
  test(`saved tickets that cannot be read are never replaced: ${name}`, async () => {
    const written = [];
    globalThis.window = { localStorage: { getItem: () => unreadable, setItem: (_, value) => written.push(value) } };
    const ticket = { id: 1, name: 'New', description: '', status: 'Todo', assignedUserId: 1, assignedUser: null };

    await assert.rejects(retrieveTickets(), UnreadableTicketsError);
    await assert.rejects(createTicket(ticket), UnreadableTicketsError);
    await assert.rejects(updateTicket(1, ticket), UnreadableTicketsError);
    await assert.rejects(deleteTicket(1), UnreadableTicketsError);
    assert.deepEqual(written, []);
  });
}

test('an empty board is not mistaken for damaged tickets, and a first visit gets the samples', async () => {
  for (const [first, count] of [['[]', 0], [null, 5]]) {
    let stored = first;
    globalThis.window = { localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } } };
    assert.equal((await retrieveTickets()).length, count);
    await createTicket({ id: null, name: 'New', description: null, status: 'Todo', assignedUserId: null, assignedUser: null });
    assert.equal((await retrieveTickets()).length, count + 1);
  }
});

test('a browser that refuses to read its storage shows the samples and saves nothing', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const written = [];
  globalThis.window = { localStorage: { getItem() { throw new Error('Storage is blocked'); }, setItem: (_, value) => written.push(value) } };
  assert.equal((await retrieveTickets()).length, 5);
  await assert.rejects(createTicket({ id: null, name: 'New', description: '', status: 'Todo', assignedUserId: 1, assignedUser: null }), /Storage is blocked/);
  await assert.rejects(deleteTicket(1), /Storage is blocked/);
  assert.deepEqual(written, []);
});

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
const { createTicket, deleteTicket, retrieveTicket, retrieveTickets, updateTicket } = await import(
  asModule('ticketAPI', (code) => code.replace("'./userAPI'", JSON.stringify(users)))
);

test('an old edit form cannot overwrite a ticket made after its own was deleted', async () => {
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
    await new Promise((resolve) => { setTimeout(resolve, 5); });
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

import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';

import { memoryStorage, startVite } from './vite-ssr.mjs';

let vite;
let api;

before(async () => {
  vite = await startVite();
  api = await vite.load('/src/api/ticketAPI.tsx');
});

after(() => vite.close());

beforeEach(() => {
  globalThis.window = { localStorage: memoryStorage() };
});

const draft = (overrides = {}) => ({
  id: 0,
  name: 'Write tests',
  description: 'Cover the board',
  status: 'Todo',
  assignedUserId: 2,
  assignedUser: null,
  ...overrides,
});

test('createTicket stores a new ticket with the next id and its assignee', async () => {
  const before = await api.retrieveTickets();
  const created = await api.createTicket(draft({ assignedUserId: '2' }));
  assert.equal(created.id, Math.max(...before.map((t) => t.id)) + 1);
  assert.equal(created.assignedUser?.username, 'SunnyScribe');
  assert.equal((await api.retrieveTickets()).length, before.length + 1);
});

test('createTicket refuses a blank or whitespace-only name', async () => {
  const count = (await api.retrieveTickets()).length;
  await assert.rejects(api.createTicket(draft({ name: '' })), /name/i);
  await assert.rejects(api.createTicket(draft({ name: '   \n ' })), /name/i);
  assert.equal((await api.retrieveTickets()).length, count, 'no blank ticket was saved');
});

test('createTicket trims the name it saves', async () => {
  const created = await api.createTicket(draft({ name: '  Ship it  ' }));
  assert.equal(created.name, 'Ship it');
});

test('updateTicket refuses to blank out an existing name', async () => {
  const [first] = await api.retrieveTickets();
  await assert.rejects(api.updateTicket(first.id, { ...first, name: '  ' }), /name/i);
  assert.equal((await api.retrieveTicket(first.id)).name, first.name);
});

test('updateTicket can reassign a ticket', async () => {
  const created = await api.createTicket(draft({ assignedUserId: '1' }));
  const updated = await api.updateTicket(created.id, { ...created, assignedUserId: '2' });
  assert.equal(updated.assignedUserId, 2);
  assert.equal(updated.assignedUser?.username, 'SunnyScribe');
  assert.equal((await api.retrieveTicket(created.id)).assignedUser?.username, 'SunnyScribe');
});

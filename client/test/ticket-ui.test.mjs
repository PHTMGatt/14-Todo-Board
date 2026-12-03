import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

import { startVite } from './vite-ssr.mjs';

let vite;

before(async () => {
  vite = await startVite();
});

after(() => vite.close());

const render = (element, url = '/') =>
  renderToStaticMarkup(h(MemoryRouter, { initialEntries: [url] }, element));

const ticket = {
  id: 7,
  name: 'Fix login',
  description: 'Token expires too early',
  status: 'Todo',
  assignedUserId: 1,
  assignedUser: { id: 1, username: 'JollyGuru' },
};

test('the Edit link carries the ticket id in the URL, so it also works in a new tab or after a reload', async () => {
  const { default: TicketCard } = await vite.load('/src/components/TicketCard.tsx');
  const html = render(h(TicketCard, { ticket, deleteTicket: async () => ({ message: '' }) }));
  assert.match(html, /href="\/edit\?id=7"/);
});

test('Edit and Delete controls say which ticket they act on', async () => {
  const { default: TicketCard } = await vite.load('/src/components/TicketCard.tsx');
  const html = render(h(TicketCard, { ticket, deleteTicket: async () => ({ message: '' }) }));
  assert.match(html, /aria-label="Edit ticket: Fix login"/);
  assert.match(html, /aria-label="Delete ticket: Fix login"/);
});

test('the edit page reads the ticket id from the URL, falling back to router state', async () => {
  const { ticketIdFromLocation, editTicketPath } = await vite.load('/src/utils/ticketRoute.ts');
  assert.equal(editTicketPath(12), '/edit?id=12');
  assert.equal(ticketIdFromLocation('?id=12', null), 12);
  assert.equal(ticketIdFromLocation('', { id: 4 }), 4);
  assert.equal(ticketIdFromLocation('?id=12', { id: 4 }), 12);
  assert.equal(ticketIdFromLocation('', null), null);
  assert.equal(ticketIdFromLocation('?id=abc', null), null);
  assert.equal(ticketIdFromLocation('?id=1.5', null), null);
});

test('every Create Ticket field has a label, including the assignee select', async () => {
  const { default: CreateTicket } = await vite.load('/src/pages/CreateTicket.tsx');
  const html = render(h(CreateTicket), '/create');

  const labelTargets = [...html.matchAll(/<label for="([^"]+)"/g)].map((m) => m[1]);
  const fieldIds = [...html.matchAll(/<(?:select|textarea|input)\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  const fieldCount = [...html.matchAll(/<(?:select|textarea|input)\b/g)].length;

  assert.equal(fieldIds.length, fieldCount, 'every field has an id');
  for (const id of fieldIds) assert.ok(labelTargets.includes(id), `field #${id} has a <label for>`);
  assert.match(html, /<select[^>]*name="assignedUserId"[^>]*id="tUserId"|<select[^>]*id="tUserId"[^>]*name="assignedUserId"/);
  assert.doesNotMatch(html, /<select[^>]*>(?:(?!<\/select>).)*<textarea/s, 'no textarea nested inside a select');
});

test('the ticket name is required on the create form', async () => {
  const { default: CreateTicket } = await vite.load('/src/pages/CreateTicket.tsx');
  const html = render(h(CreateTicket), '/create');
  assert.match(html, /<textarea[^>]*id="tName"[^>]*required|<textarea[^>]*required[^>]*id="tName"/);
});

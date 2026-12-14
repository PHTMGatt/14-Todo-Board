import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { root } from './helpers.mjs';

const client = createRequire(path.join(root, 'client/package.json'));
const ts = client('typescript');

function load(file, mocks) {
  const source = readFileSync(file, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const imports = (name) => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.tsx'), mocks);
    return client(name);
  };
  const exports = {};
  new Function('require', 'exports', outputText)(imports, exports);
  return exports;
}

function* elements(node) {
  if (!node?.props) return;
  if (typeof node.type === 'function') {
    yield* elements(node.type(node.props));
    return;
  }
  yield node;
  for (const child of [node.props.children].flat(Infinity)) yield* elements(child);
}

// Render the component again after an event, keeping its state between calls.
function view(file, { props = {}, location = {}, navigate = () => {} } = {}) {
  const state = [];
  let cursor = 0;
  let first = true;
  const Component = load(path.join(root, 'client/src', file + '.tsx'), {
    react: {
      useState(initial) {
        const i = cursor++;
        if (first) state[i] = initial;
        return [state[i], (next) => { state[i] = typeof next === 'function' ? next(state[i]) : next; }];
      },
      useEffect(effect) { if (first) effect(); },
    },
    'react-router-dom': { Link: client('react-router-dom').Link, useNavigate: () => navigate, useLocation: () => location },
  }).default;
  return () => {
    cursor = 0;
    const tree = [...elements(Component(props))];
    first = false;
    return tree;
  };
}

test('the assignee label names the create form select', () => {
  const form = view('pages/CreateTicket')();
  const label = form.find(({ type, props }) => type === 'label' && props.children === "User's ID");
  const select = form.find(({ type, props }) => type === 'select' && props.name === 'assignedUserId');
  assert.equal(select.props.id, label.props.htmlFor, 'the assignee label has no matching select');
});

test('saving a deleted ticket explains the deletion and keeps the draft', async (t) => {
  let stored = null;
  t.mock.method(console, 'error', () => {});
  t.after(() => { delete globalThis.window; });
  globalThis.window = { localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } } };
  const routes = [];
  const render = view('pages/EditTicket', { location: { state: { id: 1 } }, navigate: (url) => routes.push(url) });
  render();
  await Promise.resolve();
  const name = () => render().find(({ props }) => props.id === 'tName');
  name().props.onChange({ target: { name: 'name', value: 'My unsaved draft' } });
  stored = JSON.stringify(JSON.parse(stored).filter(({ id }) => id !== 1));
  await render().find(({ type }) => type === 'form').props.onSubmit({ preventDefault() {} });

  const alert = render().find(({ props }) => props.role === 'alert');
  assert.match(alert.props.children, /ticket was deleted/i);
  assert.doesNotMatch(alert.props.children, /try again/i);
  assert.equal(name().props.value, 'My unsaved draft');
  assert.deepEqual(routes, []);
  assert.ok(JSON.parse(stored).every(({ id }) => id !== 1));
});

test('a failed delete shows an alert on the ticket and allows a retry', async (t) => {
  t.mock.method(console, 'error', () => {});
  const attempts = [];
  const render = view('components/TicketCard', { props: {
    ticket: { id: 7, name: 'Keep me' },
    async deleteTicket(id) {
      attempts.push(id);
      if (attempts.length === 1) throw new Error('Storage is blocked');
      return { message: 'Ticket deleted successfully' };
    },
  } });
  const remove = () => {
    const button = render().find(({ props }) => props.className === 'deleteBtn');
    return button.props.onClick({ currentTarget: { value: button.props.value } });
  };
  const alert = () => render().find(({ props }) => props.role === 'alert');
  assert.equal(alert(), undefined);
  await remove();
  assert.ok(alert(), 'no delete alert appeared');
  assert.match(alert().props.children, /couldn’t delete/i);
  await remove();
  assert.deepEqual(attempts, [7, 7]);
  assert.equal(alert(), undefined);
});

test('deleting a ticket that another tab already deleted takes it off the board', async (t) => {
  let stored = null;
  let blocked = false;
  t.mock.method(console, 'error', () => {});
  t.after(() => { delete globalThis.window; });
  globalThis.window = { localStorage: {
    getItem: () => stored,
    setItem: (_, value) => { if (blocked) throw new Error('Storage is blocked'); stored = value; },
  } };
  const render = view('pages/Board');
  const settle = () => new Promise((resolve) => { setImmediate(resolve); });
  const cards = () => render().filter(({ props }) => props.className === 'deleteBtn').map(({ props }) => props);
  const remove = (id) => cards().find(({ value }) => value === id).onClick({ currentTarget: { value: id } });
  const alert = () => render().find(({ props }) => props.role === 'alert');
  const ids = () => cards().map(({ value }) => value).sort();
  render();
  await settle();
  assert.deepEqual(ids(), ['1', '2', '3', '4', '5']);

  // The other tab deletes ticket 1. This board still shows it.
  stored = JSON.stringify(JSON.parse(stored).filter(({ id }) => id !== 1));
  await remove('1');
  assert.equal(alert(), undefined, 'the board asked to try again');
  assert.deepEqual(ids(), ['2', '3', '4', '5']);

  // A delete that really fails still says so and keeps the ticket.
  blocked = true;
  await remove('2');
  assert.ok(alert(), 'no delete alert appeared');
  assert.deepEqual(ids(), ['2', '3', '4', '5']);
});

test('the Edit address opens the same ticket with or without navigation state', async () => {
  const { createElement } = client('react');
  const { renderToStaticMarkup } = client('react-dom/server');
  const { MemoryRouter } = client('react-router-dom');
  const ticket = { id: 2, name: 'Test the API' };
  const card = view('components/TicketCard', { props: { ticket } })();
  const link = card.find(({ props }) => props.className === 'editBtn');
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, link));
  const address = new URL(html.match(/href="([^"]+)"/)[1], 'http://localhost');
  assert.equal(address.pathname, '/edit');

  for (const location of [
    { search: address.search, state: null },
    { search: address.search, state: link.props.state },
    { search: '', state: { id: ticket.id } },
  ]) {
    const render = view('pages/EditTicket', { location });
    render();
    await Promise.resolve();
    const name = render().find(({ props }) => props.id === 'tName');
    assert.equal(name?.props.value, ticket.name, 'the edit form lost its ticket');
  }
});

test('saved tickets that cannot be read are explained on the board and both forms, and stay saved', async (t) => {
  let stored = null;
  t.mock.method(console, 'error', () => {});
  t.after(() => { delete globalThis.window; });
  globalThis.window = { localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } } };
  const settle = () => new Promise((resolve) => { setImmediate(resolve); });
  const pages = ['Board', 'CreateTicket', 'EditTicket'].map((page) => view(`pages/${page}`, { location: { state: { id: 1 } } }));
  const [board, ...forms] = pages;
  forms.forEach((render) => render());
  await settle();

  stored = '[{"id":1,"name":"My real ticket"';
  board();
  await settle();
  for (const render of forms) await render().find(({ type }) => type === 'form').props.onSubmit({ preventDefault() {} });
  for (const render of pages) {
    const alert = render().find(({ props }) => props.role === 'alert');
    assert.match(JSON.stringify(alert.props.children), /saved tickets can’t be read/);
  }
  assert.equal(stored, '[{"id":1,"name":"My real ticket"');
});

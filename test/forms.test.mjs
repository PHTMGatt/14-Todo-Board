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
  yield node;
  for (const child of [node.props.children].flat(Infinity)) yield* elements(child);
}

test('the assignee label names the create form select', () => {
  const CreateTicket = load(path.join(root, 'client/src/pages/CreateTicket.tsx'), {
    react: { useState: (value) => [value], useEffect() {} },
    'react-router-dom': { useNavigate() {} },
  }).default;
  const form = [...elements(CreateTicket())];
  const label = form.find(({ type, props }) => type === 'label' && props.children === "User's ID");
  const select = form.find(({ type, props }) => type === 'select' && props.name === 'assignedUserId');
  assert.equal(select.props.id, label.props.htmlFor, 'the assignee label has no matching select');
});

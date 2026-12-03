const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const root = join(__dirname, '..');
const id = 'dsh-session-bookmarks';

test('uses the native session menu row and icon slots, including live add/remove state', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-context-menu'));
  let plugin;
  const disk = new Map();
  const noOp = () => {};
  const window = {
    localStorage: { getItem: key => disk.get(key) ?? null, setItem: (key, value) => disk.set(key, value) },
    addEventListener: noOp, removeEventListener: noOp,
    __ModuleLoader__: { load: ({ factory }) => {
      plugin = factory(name => {
        if (name === 'react') return { createElement: (type, props) => ({ type, props }) };
        assert.equal(name, '@deepseek-ai/dsh-client-ui-primitives/client');
        return { Button: 'native-button', Tooltip: 'native-tooltip' };
      });
    } },
  };
  const document = { createElement: () => ({ remove: noOp }), head: { appendChild: noOp } };
  runInNewContext(readFileSync(join(root, 'lib/client.js'), 'utf8'), { window, document });
  assert.ok(plugin.inject.includes('contextMenus'));
  const live = new Map();
  const slots = new Map();
  const cleanups = [];
  plugin.apply({
    locale: { getLocale: () => ({ active: 'zh' }), subscribe: noOp },
    slots: {
      inject: (_name, attach) => attach(),
      register: (config, render) => slots.set(config.key ?? config.name, { ...config, render }),
    },
    contextMenus: { register: contribution => {
      live.set(contribution.id, contribution);
      return () => live.delete(contribution.id);
    } },
    effect: attach => cleanups.push(attach()),
  });
  const menu = live.get(`${id}.session`);
  assert.equal(menu.target, 'session');
  assert.equal(menu.order, 500);
  assert.equal(slots.has('sidebar.workspaces.session.menu.item'), false);
  const target = { sessionId: 'a', displayTitle: '测试对话' };
  const signal = new AbortController().signal;
  const [source] = menu.observe(target);
  let changes = 0;
  const dispose = source.subscribe(() => { changes++; });
  const [add] = menu.resolve(target, signal);
  assert.equal(add.label, '收藏对话');
  assert.equal(slots.get(add.icon.key).name, 'contextMenu.icon');
  assert.equal(slots.get(add.icon.key).render().props.size, 14);
  add.run();
  assert.equal(changes, 1);
  const [remove] = menu.resolve(target, signal);
  assert.equal(remove.label, '取消收藏');
  assert.equal(slots.get(remove.icon.key).render().props.filled, true);
  remove.run();
  assert.equal(changes, 2);
  assert.deepEqual(JSON.parse(disk.get(`${id}:v1`)), []);
  dispose();
  for (const cleanup of cleanups.reverse()) cleanup();
  assert.equal(live.size, 0);
});

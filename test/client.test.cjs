const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const code = readFileSync(join(__dirname, '../lib/client.js'), 'utf8');
const id = 'dsh-session-bookmarks';
const key = `${id}:v1`;

function fixture(disk = new Map(), controls = {}) {
  let registered;
  let state = [];
  let position = 0;
  const slots = new Map();
  const menus = new Map();
  const cleanups = [];
  const listeners = new Map();
  const calls = [];
  const styles = new Set();
  const window = {
    __ModuleLoader__: { load(descriptor) { registered = descriptor; } },
    localStorage: {
      getItem(name) { return disk.get(name) ?? null; },
      setItem(name, value) {
        if (controls.readOnly) throw new Error('quota exceeded');
        disk.set(name, value);
      },
    },
    addEventListener(name, listener) { listeners.set(name, listener); },
    removeEventListener(name, listener) { if (listeners.get(name) === listener) listeners.delete(name); },
  };
  const clicks = [];
  const document = {
    createElement(tag) {
      if (tag === 'a') {
        return {
          href: '', download: '', click() { clicks.push({ href: this.href, download: this.download }); }, remove() {},
        };
      }
      return { remove() { styles.delete(this); } };
    },
    head: { appendChild(style) { styles.add(style); } },
    body: { appendChild() {} },
  };
  const blobs = new Map();
  let blobSeq = 0;
  class TestBlob {
    constructor(parts, options) { this.parts = parts; this.type = options?.type ?? ''; }
    async text() { return this.parts.join(''); }
  }
  const TestURL = {
    createObjectURL(blob) { const url = `blob:test-${++blobSeq}`; blobs.set(url, blob); return url; },
    revokeObjectURL() {},
  };
  const react = {
    createElement: (tag, props, ...children) => ({ tag, props: props ?? {}, children }),
    useState(value) {
      // Capture the array this render uses: the setter is called after the
      // render returns, when the fixture has restored its previous bucket.
      const bucket = state;
      const index = position++;
      if (!(index in bucket)) bucket[index] = value;
      return [bucket[index], next => { bucket[index] = next; }];
    },
    useSyncExternalStore: (_sub, snapshot) => snapshot(),
  };
  // One hook-state bucket per rendered component key, so a re-render keeps its
  // own search and filter state without leaking slots into a sibling component.
  const buckets = new Map();
  const fetchCalls = [];
  const fetch = controls.fetch === undefined ? undefined : async (input, init) => {
    fetchCalls.push({ input, init });
    return controls.fetch(input, init, fetchCalls.length);
  };
  class TestDate extends Date { static now() { return controls.now ?? Date.now(); } }
  const sandbox = {
    window, document, Date: TestDate, Blob: TestBlob, URL: TestURL,
    ...(fetch === undefined ? {} : { fetch }),
  };
  vm.runInNewContext(code, sandbox);
  assert.equal(registered.id, id);
  const plugin = registered.factory(name => {
    if (name === 'react') return react;
    assert.equal(name, '@deepseek-ai/dsh-client-ui-primitives/client');
    return { Button: 'native-button', Tooltip: 'native-tooltip' };
  });
  assert.equal(plugin.name, id);
  plugin.apply({
    locale: { getLocale: () => ({ active: controls.locale ?? 'zh' }), subscribe: () => () => {} },
    layout: { toggleSidebar() { calls.push('sidebar'); } },
    uiWorkspace: { openSession(target) { calls.push(target); } },
    contextMenus: {
      notify(message) { calls.push(message); },
      register(contribution) {
        menus.set(contribution.id, contribution);
        return () => menus.delete(contribution.id);
      },
    },
    effect(register) { cleanups.push(register()); },
    slots: {
      inject(_name, register) { return register(); },
      register(meta, render) {
        slots.set(meta.name === 'contextMenu.icon' ? meta.key : meta.name, { meta, render });
      },
    },
  });

  const sessions = { phase: 'ready', byId: { a: { title: '重命名：产品计划' }, b: { title: '旅行备忘' } } };
  // WorkspaceSnapshot.archivedSessionIds is a readonly array, not an archive Set.
  const archived = [];
  // Each accessor renders one component under its own bucket: hooks start at
  // index 0 per bucket and persist across that component's renders.
  const render = (key, name, props) => {
    const previous = { state, position };
    state = buckets.get(key) ?? [];
    position = 0;
    try {
      const result = slots.get(name).render(props);
      buckets.set(key, state);
      return result;
    } finally {
      state = previous.state;
      position = previous.position;
    }
  };
  return {
    slots, menus, disk, listeners, styles, calls, sessions, archived, fetchCalls, clicks, blobs,
    settle() { return new Promise(resolve => setImmediate(resolve)); },
    menu(sessionId, displayTitle) {
      return menus.get(`${id}.session`).resolve({ sessionId, displayTitle }, new AbortController().signal)[0];
    },
    header(sessionId, blank = false, subagent = null) {
      return this.headerUtility(sessionId, blank, subagent)?.children[0] ?? null;
    },
    headerUtility(sessionId, blank = false, subagent = null) {
      return render('header', 'conversation.session.header.utilities', {
        sessionId, useSession: select => select({ blank, subagent }), useSessions: select => select(sessions),
      });
    },
    page() {
      return render('main', 'main', {
        useSessions: select => select(sessions),
        useWorkspaces: select => select({ archivedSessionIds: archived, phase: controls.workspacePhase ?? 'ready' }),
        useMobile: () => controls.mobile ?? false,
      });
    },
    settings(view = 'page') { return render('config', 'plugins.bundle.config', { view }); },
    inlineSettings() {
      const page = render('main', 'main', {
        useSessions: select => select(sessions),
        useWorkspaces: select => select({ archivedSessionIds: archived, phase: controls.workspacePhase ?? 'ready' }),
        useMobile: () => controls.mobile ?? false,
      });
      const inline = nodes(page, node => typeof node.tag === 'function' && node.tag.name === 'Settings')[0];
      if (!inline) return null;
      const previous = { state, position };
      state = buckets.get('inline') ?? [];
      position = 0;
      try {
        const result = inline.tag(inline.props);
        buckets.set('inline', state);
        return result;
      } finally {
        state = previous.state;
        position = previous.position;
      }
    },
    rowStar(sessionId) {
      return render('row', 'sidebar.session.row.leading', { sessionId, useSessions: select => select(sessions) });
    },
    stop() { for (const dispose of cleanups.reverse()) dispose(); },
  };
}

function nodes(node, fn) {
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, fn));
  if (!node || typeof node !== 'object') return [];
  return [...(fn(node) ? [node] : []), ...nodes(node.children, fn)];
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  return typeof node === 'string' ? node : node?.children ? text(node.children) : '';
}

const openButtons = page => nodes(page, node => node.props.className === 'dsb-open');

test('header bookmark uses the native compact toolbar hover and tooltip without changing the sidebar star', () => {
  const f = fixture();
  const manifest = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf8'));
  assert.ok(manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-ui-primitives'));
  const utility = f.headerUtility('a');
  assert.equal(utility.tag, 'native-tooltip');
  assert.equal(utility.props.label, '收藏对话');
  assert.equal(utility.props.side, 'bottom');
  assert.equal(utility.props.delayMs, 500);
  const button = f.header('a');
  assert.equal(button.tag, 'native-button');
  assert.equal(button.props.size, 'sm');
  assert.equal(button.props.variant, 'ghost');
  assert.equal(button.props.className, 'dsb-header-star');
  assert.equal(button.children[0].props.size, 16);
  assert.equal(f.rowStar('a').tag, 'button');
  button.props.onClick();
  assert.equal(f.header('a').props['aria-pressed'], true);
  assert.equal(f.headerUtility('a').props.label, '取消收藏');
});

test('leading sidebar star toggles only the captured row and has hover and keyboard affordances', () => {
  const controls = {};
  const f = fixture(new Map(), controls);
  assert.equal(f.slots.has('sidebar.session.row.trailing'), false);
  const [style] = f.styles;
  assert.match(style.textContent, /data-row-key\^="session:"]\:hover \.dsb-row-star/);
  assert.match(style.textContent, /aria-pressed=false\]:focus-visible/);
  const baseStarCss = style.textContent.match(/\.dsb-row-star \{([^}]+)\}/)[1];
  assert.match(baseStarCss, /width:24px; height:24px; margin:-4px;/);
  assert.match(baseStarCss, /border-radius:var\(--dsw-radius-xs\)/);
  assert.match(baseStarCss, /background:transparent/);
  assert.match(baseStarCss, /color:var\(--dsw-alias-label-tertiary\)/);
  assert.match(style.textContent, /\.dsb-row-star:hover \{ color:var\(--dsw-alias-label-primary\); \}/);
  assert.match(style.textContent, /\.dsb-row-star:focus-visible \{ outline-offset:-2px; \}/);
  assert.match(style.textContent, /data-session-schedule-mark\]\) \{ width:34px/);
  let stopped = 0;
  const press = () => f.rowStar('a').props.onClick({ stopPropagation() { stopped++; } });
  assert.equal(f.rowStar('a').tag, 'button');
  assert.equal(f.rowStar('a').props['aria-pressed'], false);
  press();
  assert.equal(f.rowStar('a').props['aria-pressed'], true);
  assert.equal(f.rowStar('b').props['aria-pressed'], false);
  assert.equal(JSON.parse(f.disk.get(key))[0].title, f.sessions.byId.a.title);
  press();
  assert.equal(f.rowStar('a').props['aria-pressed'], false);
  assert.deepEqual(JSON.parse(f.disk.get(key)), []);
  assert.deepEqual(f.calls, []);
  controls.readOnly = true;
  press();
  assert.match(f.calls[0], /无法读取或保存收藏/);
  assert.equal(f.rowStar('a').props['aria-pressed'], false);
  assert.equal(stopped, 3);
});

test('uses matching main and sidebar keys, and persists bookmarks across reloads', () => {
  const f = fixture();
  assert.equal(f.slots.get('sidebar.panellist').meta.label(), '收藏的对话');
  assert.equal(f.slots.get('sidebar.panellist').meta.id, f.slots.get('main').meta.key);
  assert.match(text(f.page()), /还没有收藏/);
  f.menu('a', '产品计划').run();
  assert.equal(f.header('a').props['aria-pressed'], true);
  f.stop();
  assert.equal(f.styles.size, 0);
  assert.equal(f.listeners.size, 0);

  const afterReload = fixture(f.disk);
  const [row] = openButtons(afterReload.page());
  assert.match(text(row), /重命名：产品计划/);
  assert.equal(row.props.disabled, false);
  row.props.onClick();
  assert.deepEqual(afterReload.calls, ['a']);
  nodes(afterReload.page(), n => n.props.title === '取消收藏')[0].props.onClick();
  assert.deepEqual(JSON.parse(f.disk.get(key)), []);
});

test('header adds/removes, search narrows results, archived and missing sessions remain removable', () => {
  const f = fixture(new Map(), { mobile: true });
  assert.equal(f.header('a', true), null);
  assert.equal(f.header('a', false, {}), null);
  f.header('a').props.onClick();
  f.header('b').props.onClick();
  f.menu('missing', '无来源').run();
  assert.equal(openButtons(f.page()).length, 3);

  const [search] = nodes(f.page(), n => n.tag === 'input');
  search.props.onChange({ currentTarget: { value: '旅行' } });
  assert.equal(openButtons(f.page()).length, 1);
  f.archived.push('b');
  const [archived] = openButtons(f.page());
  assert.equal(archived.props.disabled, true);
  assert.match(text(archived), /已归档/);
  search.props.onChange({ currentTarget: { value: '无来源' } });
  const [missing] = openButtons(f.page());
  assert.equal(missing.props.disabled, true);
  assert.match(text(missing), /不再可访问/);
  nodes(f.page(), n => n.props.title === '取消收藏')[0].props.onClick();
  assert.match(text(f.page()), /没有匹配/);
  f.header('a').props.onClick();
  assert.equal(f.header('a').props['aria-pressed'], false);
});

test('updates from another tab and reports storage failures without falsely changing state', () => {  const controls = { locale: 'en' };
  const disk = new Map();
  const f = fixture(disk, controls);
  assert.match(text(f.page()), /No bookmarks yet/);
  disk.set(key, JSON.stringify([{ id: 'a', title: 'A', savedAt: 1 }]));
  f.listeners.get('storage')({ key });
  assert.equal(f.header('a').props['aria-pressed'], true);

  controls.readOnly = true;
  const failedAction = f.menu('a', 'A');
  assert.match(failedAction.failureLabel, /could not be read or saved/);
  assert.throws(() => failedAction.run(), /could not be read or saved/);
  assert.equal(f.calls.length, 0);
  assert.equal(f.header('a').props['aria-pressed'], true);
  assert.match(text(f.page()), /could not be read or saved/);

  const imperfect = fixture(new Map([[key, '{invalid json']]));
  assert.throws(() => imperfect.menu('a', 'A').run(), /无法读取或保存收藏/);
  assert.equal(imperfect.disk.get(key), '{invalid json');
});

const prefsKey = `${id}:settings:v1`;
const field = (form, name) => nodes(form, node => node.props.name === name)[0];
const choose = (form, name, currentTarget) => field(form, name).props.onChange({ currentTarget });

test('status and time filters compose with title search, and clearing does not write preferences', () => {
  const day = 86400000;
  const now = 100 * day;
  const raw = JSON.stringify([
    { id: 'a', title: 'A', savedAt: now - 7 * day },
    { id: 'b', title: 'B', savedAt: now - 7 * day - 1 },
    { id: 'missing', title: '旧对话', savedAt: now - 30 * day },
    { id: 'older', title: '更旧对话', savedAt: now - 30 * day - 1 },
  ]);
  const settings = JSON.stringify({ showArchived: false, sort: 'oldest' });
  const f = fixture(new Map([[key, raw], [prefsKey, settings]]), { now });
  f.archived.push('b');
  const labels = () => openButtons(f.page()).map(row => text(row.children[0]));
  const filter = (name, value) => choose(f.page(), `bookmark-${name}`, { value });
  const search = value => nodes(f.page(), n => n.props.type === 'search')[0].props.onChange({ currentTarget: { value } });
  assert.deepEqual(labels(), ['更旧对话', '旧对话', '重命名：产品计划']);
  filter('status', 'archived');
  assert.deepEqual(labels(), ['旅行备忘']);
  assert.equal(openButtons(f.page())[0].props.disabled, true);
  filter('date', '7');
  assert.deepEqual(labels(), []);
  assert.match(text(f.page()), /显示 0 \/ 4 个收藏/);
  filter('status', 'openable');
  assert.deepEqual(labels(), ['重命名：产品计划']);
  search('不存在');
  assert.deepEqual(labels(), []);
  search('产品 计划');
  assert.deepEqual(labels(), ['重命名：产品计划']);
  search('');
  filter('status', 'missing');
  filter('date', '30');
  assert.deepEqual(labels(), ['旧对话']);
  search('旧');
  nodes(f.page(), node => node.props.className === 'dsb-clear')[0].props.onClick();
  assert.equal(field(f.page(), 'bookmark-status').props.value, 'default');
  assert.equal(field(f.page(), 'bookmark-date').props.value, 0);
  assert.deepEqual(labels(), ['更旧对话', '旧对话', '重命名：产品计划']);
  assert.equal(f.disk.get(key), raw);
  assert.equal(f.disk.get(prefsKey), settings);
});

test('availability waits for workspace and session snapshots and gives archive state priority', () => {
  const controls = { workspacePhase: 'pending' };
  const f = fixture(new Map(), controls);
  f.menu('a', '已知标题').run();
  f.menu('missing', '找不到').run();
  assert.ok(openButtons(f.page()).every(row => row.props.disabled));
  choose(f.page(), 'bookmark-status', { value: 'openable' });
  assert.equal(openButtons(f.page()).length, 0);
  assert.match(text(f.page()), /正在载入/);
  controls.workspacePhase = 'ready';
  f.archived.push('a');
  f.sessions.phase = 'pending';
  assert.equal(openButtons(f.page()).length, 0);
  choose(f.page(), 'bookmark-status', { value: 'missing' });
  assert.equal(openButtons(f.page()).length, 0);
  assert.match(text(f.page()), /正在载入/);
  f.sessions.phase = 'ready';
  assert.equal(openButtons(f.page()).length, 1);
  assert.match(text(openButtons(f.page())[0]), /找不到/);
  choose(f.page(), 'bookmark-status', { value: 'archived' });
  assert.equal(openButtons(f.page()).length, 1);
  assert.match(text(openButtons(f.page())[0]), /已归档/);
});

test('settings are shared between plugin details and the bookmark page, persist, and reset without touching bookmarks', () => {
  const raw = JSON.stringify([{ id: 'a', title: 'B', savedAt: 20 }, { id: 'b', title: 'A', savedAt: 10 }]);
  const f = fixture(new Map([[key, raw]]), { locale: 'en' });
  f.sessions.byId.a.title = 'Alpha';
  f.sessions.byId.b.title = 'Beta';
  assert.equal(f.slots.get('plugins.bundle.config').meta.key, id);
  assert.equal(f.settings('summary'), 'Bookmark settings');
  assert.equal(field(f.settings(), 'sort').props.value, 'newest');
  assert.match(text(openButtons(f.page())[0]), /Alpha/);
  const trigger = () => nodes(f.page(), node => node.props['aria-controls'] === 'dsb-inline-settings')[0];
  assert.equal(trigger().props['aria-expanded'], false);
  trigger().props.onClick();
  assert.equal(trigger().props['aria-expanded'], true);
  const inlineSettings = () => f.inlineSettings();
  assert.ok(inlineSettings(), 'the inline settings form opens with the gear');
  choose(inlineSettings(), 'sort', { value: 'oldest' });
  assert.equal(field(f.settings(), 'sort').props.value, 'oldest');
  assert.match(text(openButtons(f.page())[0]), /Beta/);
  choose(f.settings(), 'sort', { value: 'title' });
  assert.match(text(openButtons(f.page())[0]), /Alpha/);
  choose(f.settings(), 'showDate', { checked: false });
  assert.equal(nodes(f.page(), node => node.tag === 'time').length, 0);
  choose(f.settings(), 'headerStar', { checked: false });
  choose(f.settings(), 'rowStar', { checked: false });
  assert.equal(f.header('a'), null);
  assert.equal(f.rowStar('a'), null);
  assert.equal(f.menu('a', 'Alpha').label, 'Remove bookmark');
  const reloaded = fixture(f.disk, { locale: 'en' });
  assert.equal(reloaded.header('a'), null);
  assert.equal(field(reloaded.settings(), 'sort').props.value, 'title');
  nodes(reloaded.settings(), node => text(node) === 'Restore defaults' && node.tag === 'button')[0].props.onClick();
  assert.equal(field(reloaded.settings(), 'sort').props.value, 'newest');
  assert.ok(reloaded.rowStar('a'));
  assert.equal(f.disk.get(key), raw);
});

test('archive filter does not remove saved rows or hide archive status when dates are off', () => {
  const f = fixture();
  f.menu('a', '产品').run();
  f.archived.push('a');
  choose(f.settings(), 'showDate', { checked: false });
  assert.match(text(openButtons(f.page())[0]), /已归档/);
  choose(f.settings(), 'showArchived', { checked: false });
  assert.equal(openButtons(f.page()).length, 0);
  assert.match(text(f.page()), /显示 0 \/ 1 个收藏/);
  assert.match(text(f.page()), /可在设置中重新显示/);
  assert.equal(JSON.parse(f.disk.get(key)).length, 1);
  choose(f.settings(), 'showArchived', { checked: true });
  assert.equal(openButtons(f.page())[0].props.disabled, true);
});

test('invalid preferences fall back and changes from other tabs or storage errors are handled', () => {
  const controls = { locale: 'en' };
  const f = fixture(new Map([[prefsKey, '{broken json']]), controls);
  assert.equal(field(f.settings(), 'sort').props.value, 'newest');
  f.disk.set(prefsKey, JSON.stringify({ sort: 'unknown', showDate: false, rowStar: 'invalid' }));
  f.listeners.get('storage')({ key: prefsKey });
  assert.equal(field(f.settings(), 'sort').props.value, 'newest');
  assert.equal(field(f.settings(), 'showDate').props.checked, false);
  assert.equal(field(f.settings(), 'rowStar').props.checked, true);
  controls.readOnly = true;
  choose(f.settings(), 'showDate', { checked: true });
  assert.match(text(f.settings()), /Settings could not be read or saved/);
  assert.equal(field(f.settings(), 'showDate').props.checked, false);
});

const jsonResponse = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

test('a missing data file is seeded from local bookmarks and reports its location', async () => {
  const posted = [];
  const f = fixture(new Map([[key, JSON.stringify([{ id: 'a', title: '产品', savedAt: 7 }])]]), {
    fetch: async (input, init) => {
      if (init?.method === 'POST') { posted.push(JSON.parse(init.body)); return jsonResponse({ ok: true, path: '/home/storages/dsh-session-bookmarks/bookmarks.json' }); }
      return jsonResponse({ ok: true, exists: false, path: '/home/storages/dsh-session-bookmarks/bookmarks.json', doc: { bookmarks: [], settings: null } });
    },
  });
  await f.settle(); await f.settle();
  assert.equal(posted.length, 1, 'the empty file is seeded once');
  assert.equal(posted[0].bookmarks[0].id, 'a');
  assert.ok(posted[0].settings, 'preferences are seeded with the bookmarks');
  assert.match(text(f.settings()), /已保存到文件/);
  assert.match(text(f.settings()), /bookmarks\.json/);
});

test('records and preferences already in the file are adopted, and local extras are pushed back', async () => {
  const posted = [];
  const f = fixture(new Map([[key, JSON.stringify([{ id: 'b', title: '本地', savedAt: 9 }])]]), {
    fetch: async (input, init) => {
      if (init?.method === 'POST') { posted.push(JSON.parse(init.body)); return jsonResponse({ ok: true, path: '/p/bookmarks.json' }); }
      return jsonResponse({ ok: true, exists: true, path: '/p/bookmarks.json', doc: {
        bookmarks: [{ id: 'a', title: '文件里', savedAt: 5 }],
        settings: { sort: 'title', showArchived: false, showDate: false, headerStar: true, rowStar: false },
      } });
    },
  });
  await f.settle(); await f.settle();
  assert.deepEqual(openButtons(f.page()).map(row => text(row.children[0])), ['旅行备忘', '重命名：产品计划']);
  assert.equal(field(f.settings(), 'sort').props.value, 'title');
  assert.equal(field(f.settings(), 'showDate').props.checked, false);
  assert.equal(posted.length, 1, 'the file is completed with the local-only record');
  assert.deepEqual(posted[0].bookmarks.map(item => item.id).sort(), ['a', 'b']);
});

test('export writes the current bookmarks and preferences into a dated JSON download', () => {
  const f = fixture(new Map([[key, JSON.stringify([{ id: 'a', title: '产品', savedAt: 7 }])]]));
  const button = nodes(f.settings(), node => node.tag === 'button' && text(node) === '导出收藏')[0];
  assert.ok(button);
  button.props.onClick();
  assert.equal(f.clicks.length, 1);
  assert.match(f.clicks[0].download, /^dshm-session-bookmarks-\d{4}-\d{2}-\d{2}\.json$/);
  assert.match(f.clicks[0].href, /^blob:test-/);
  const payload = JSON.parse(f.blobs.get(f.clicks[0].href).parts.join(''));
  assert.equal(payload.bookmarks[0].id, 'a');
  assert.equal(payload.settings.sort, 'newest');
});

test('import merges a chosen JSON file into the bookmarks and writes it to the file', async () => {
  const posted = [];
  const f = fixture(new Map([[key, JSON.stringify([{ id: 'a', title: '产品', savedAt: 7 }])]]), {
    fetch: async (input, init) => {
      if (init?.method === 'POST') { posted.push(JSON.parse(init.body)); return jsonResponse({ ok: true, path: '/p/bookmarks.json' }); }
      return jsonResponse({ ok: false, error: 'missing' }, 404);
    },
  });
  const input = nodes(f.settings(), node => node.props.type === 'file')[0];
  assert.ok(input);
  await input.props.onChange({ currentTarget: { files: [{ text: async () => JSON.stringify({ bookmarks: [{ id: 'a', title: '旧', savedAt: 3 }, { id: 'z', title: '导入的', savedAt: 11 }] }) }] } });
  assert.deepEqual(openButtons(f.page()).map(row => text(row.children[0])), ['导入的', '重命名：产品计划']);
  assert.ok(posted.some(payload => payload.bookmarks.some(item => item.id === 'z')));
});

test('an import that is not this plugin JSON is refused without changing anything', async () => {
  const f = fixture(new Map([[key, JSON.stringify([{ id: 'a', title: '产品', savedAt: 7 }])]]));
  const input = nodes(f.settings(), node => node.props.type === 'file')[0];
  await input.props.onChange({ currentTarget: { files: [{ text: async () => '{"nope":true}' }] } });
  assert.deepEqual(JSON.parse(f.disk.get(key)).map(item => item.id), ['a']);
});

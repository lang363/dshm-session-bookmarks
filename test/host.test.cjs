const { mkdtemp, readFile, readdir, rm, writeFile, mkdir } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { test } = require('node:test');

async function loadHost(home) {
  process.env.DSH_HOME = home;
  // This Node build disables WebAssembly, so the real undici Response cannot
  // initialize its HTTP parser. The route only needs the JSON subset.
  globalThis.Response = class {
    constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.headers = init.headers ?? {}; }
    get ok() { return this.status >= 200 && this.status < 300; }
    async json() { return JSON.parse(this.body); }
    async text() { return this.body; }
  };
  const url = `${pathToFileURL(join(__dirname, '../lib/index.js')).href}?v=${Date.now()}${Math.random()}`;
  return import(url);
}

function routeOf(plugin) {
  let registered;
  plugin.apply({
    inject(_names, run) {
      run({
        connection: { fetch: { register(route) { registered = route; return () => { registered = undefined; }; } } },
        effect(run) { return run(); },
      });
    },
    logger: { error() {} },
  });
  assert.ok(registered, 'the data route is registered');
  assert.equal(registered.path, '/api/dsh-session-bookmarks/data');
  assert.deepEqual(registered.methods, ['GET', 'POST']);
  return registered;
}

const getJson = async route => (await (await route.fetch({ method: 'GET' })).json());

test('stores one normalized document and reads it back', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsb-host-'));
  try {
    const plugin = await loadHost(home);
    const route = routeOf(plugin);
    const first = await getJson(route);
    assert.equal(first.ok, true);
    assert.equal(first.exists, false);
    assert.equal(first.path, join(home, 'storages', 'dsh-session-bookmarks', 'bookmarks.json'));

    const posted = JSON.stringify({
      bookmarks: [
        { id: 'a', title: '甲', savedAt: 100, extra: 'dropped' },
        { id: 'a', title: '重复', savedAt: 200 },
        { id: 'b', title: '乙', savedAt: 300 },
        { id: '', title: '没有 id', savedAt: 400 },
        { id: 'c', title: '坏时间', savedAt: 'x' },
      ],
      settings: { sort: 'title', showDate: false },
    });
    const saved = await (await route.fetch({ method: 'POST', text: async () => posted })).json();
    assert.equal(saved.ok, true);
    assert.deepEqual(saved.doc.bookmarks.map(item => item.id), ['b', 'a']);
    assert.equal(saved.doc.bookmarks[1].title, '甲');
    assert.equal('extra' in saved.doc.bookmarks[1], false);
    assert.deepEqual(saved.doc.settings, { sort: 'title', showDate: false });

    const onDisk = JSON.parse(await readFile(saved.path, 'utf8'));
    assert.deepEqual(onDisk.bookmarks.map(item => item.id), ['b', 'a']);

    const read = await getJson(route);
    assert.equal(read.exists, true);
    assert.deepEqual(read.doc.bookmarks.map(item => item.id), ['b', 'a']);
  } finally { await rm(home, { recursive: true, force: true }); }
});

test('refuses an invalid body without touching the file, and quarantines a corrupt file', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsb-host-'));
  try {
    const plugin = await loadHost(home);
    const route = routeOf(plugin);
    const before = await getJson(route);

    const bad = await route.fetch({ method: 'POST', text: async () => '{not json' });
    assert.equal(bad.status, 400);
    assert.equal((await getJson(route)).exists, before.exists);

    const file = before.path;
    await mkdir(join(file, '..'), { recursive: true });
    await writeFile(file, '{broken', 'utf8');
    const afterCorrupt = await getJson(route);
    assert.equal(afterCorrupt.exists, false);
    const names = await readdir(join(home, 'storages', 'dsh-session-bookmarks'));
    assert.ok(names.some(name => name.startsWith('bookmarks.json.corrupt-')), names.join(','));
  } finally { await rm(home, { recursive: true, force: true }); }
});

test('rejects a body larger than the storage cap', async () => {
  const home = await mkdtemp(join(tmpdir(), 'dsb-host-'));
  try {
    const plugin = await loadHost(home);
    const route = routeOf(plugin);
    const huge = 'x'.repeat(2 * 1024 * 1024 + 10);
    const response = await route.fetch({ method: 'POST', text: async () => huge });
    assert.equal(response.status, 413);
  } finally { await rm(home, { recursive: true, force: true }); }
});

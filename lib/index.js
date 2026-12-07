/**
 * Host half of 「收藏的对话」: keeps the bookmark list and preferences in one
 * JSON file under the DSH home, so they survive clearing the Web interface's
 * site data and can be backed up by copying the file.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const name = 'dsh-session-bookmarks';

/** One buffered route serves both the read and the full-document write. */
export const DATA_ROUTE = '/api/dsh-session-bookmarks/data';

/** Upper bounds that keep a corrupt or hostile body from bloating the file. */
const MAX_BOOKMARKS = 4000;
const MAX_ID = 200;
const MAX_TITLE = 500;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

function text(value, limit) {
  return typeof value === 'string' ? value.slice(0, limit) : '';
}

/** Resolve the DSH home the running Host was started with. */
export function resolveDshHomeDir() {
  const envHome = typeof process.env.DSH_HOME === 'string' ? process.env.DSH_HOME.trim() : '';
  return envHome === '' ? resolve(join(homedir(), '.dsh')) : resolve(envHome);
}

/** The single data file this plugin owns. */
export function dataFile() {
  return join(resolveDshHomeDir(), 'storages', 'dsh-session-bookmarks', 'bookmarks.json');
}

/**
 * Accept only well-formed records: a non-empty unique id, a string title, and
 * a finite positive save time. Unknown fields are dropped.
 * @param input - untrusted document.
 * @returns a normalized document.
 */
export function normalizeDoc(input) {
  const source = input !== null && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const rawList = Array.isArray(source.bookmarks) ? source.bookmarks : [];
  const seen = new Set();
  const bookmarks = [];
  for (const entry of rawList) {
    if (entry === null || typeof entry !== 'object') continue;
    const id = text(entry.id, MAX_ID);
    const savedAt = Number(entry.savedAt);
    if (id === '' || seen.has(id) || !Number.isFinite(savedAt) || savedAt <= 0) continue;
    seen.add(id);
    bookmarks.push({ id, title: text(entry.title, MAX_TITLE), savedAt: Math.floor(savedAt) });
    if (bookmarks.length >= MAX_BOOKMARKS) break;
  }
  bookmarks.sort((left, right) => right.savedAt - left.savedAt);
  const settings = source.settings !== null && typeof source.settings === 'object' && !Array.isArray(source.settings)
    ? source.settings
    : null;
  return { version: 1, bookmarks, settings };
}

/** Read the document, or null when the file does not exist yet. */
async function readDoc(file) {
  let raw;
  try {
    raw = await readFile(file, 'utf8');
  } catch (error) {
    if (error !== null && typeof error === 'object' && error.code === 'ENOENT') return null;
    throw error;
  }
  try {
    return normalizeDoc(JSON.parse(raw));
  } catch {
    // A damaged file is kept aside instead of failing every later read.
    await rename(file, `${file}.corrupt-${Date.now()}`).catch(() => {});
    return null;
  }
}

/** Replace the document atomically so a crash cannot truncate it. */
async function writeDoc(file, doc) {
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
  await rename(temporary, file);
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

/**
 * Register the buffered route: GET returns the stored document, POST replaces it.
 * @param ctx - plugin context carrying the web connection.
 */
export function apply(ctx) {
  ctx.inject(['connection'], (scope) => {
    const connection = scope.connection;
    if (!connection?.fetch?.register) return;
    scope.effect(() => connection.fetch.register({
      path: DATA_ROUTE,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        const file = dataFile();
        try {
          if (request.method !== 'POST') {
            const doc = await readDoc(file);
            return jsonResponse({ ok: true, exists: doc !== null, path: file, doc: doc ?? normalizeDoc({}) });
          }
          const body = await request.text();
          if (body.length > MAX_BODY_BYTES) return jsonResponse({ ok: false, error: 'too-large' }, 413);
          let parsed;
          try { parsed = JSON.parse(body); } catch { return jsonResponse({ ok: false, error: 'invalid-json' }, 400); }
          const doc = normalizeDoc(parsed !== null && typeof parsed === 'object' && 'doc' in parsed ? parsed.doc : parsed);
          await writeDoc(file, doc);
          return jsonResponse({ ok: true, exists: true, path: file, doc });
        } catch (error) {
          ctx.logger?.error?.(`[dsh-session-bookmarks] data route failed: ${String(error)}`);
          return jsonResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
        }
      },
    }), 'dsh-session-bookmarks: data route');
  });
}

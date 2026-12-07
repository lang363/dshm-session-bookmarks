window.__ModuleLoader__.load({
  id: 'dsh-session-bookmarks',
  factory(require) {
    'use strict';

    const { createElement: h, useState, useSyncExternalStore } = require('react');
    const { Button, Tooltip } = require('@deepseek-ai/dsh-client-ui-primitives/client');
    const ID = 'dsh-session-bookmarks';
    const KEY = `${ID}:v1`;
    const SETTINGS_KEY = `${ID}:settings:v1`;
    const FILE_ROUTE = './api/dsh-session-bookmarks/data';
    const EMPTY = Object.freeze([]);
    const SORTS = ['newest', 'oldest', 'title'];
    const FILTER_STATUSES = ['default', 'openable', 'archived', 'missing'];
    const FILTER_DAYS = [0, 7, 30];
    const DAY_MS = 24 * 60 * 60 * 1000;
    const SWITCHES = ['showArchived', 'showDate', 'headerStar', 'rowStar'];
    const DEFAULTS = Object.freeze({ sort: 'newest', showArchived: true, showDate: true, headerStar: true, rowStar: true });
    const SESSION_LIST = state => state;
    const WORKSPACE_LIST = state => state;
    const BLANK = state => state.blank;
    const SUBAGENT = state => state.subagent;

    const strings = {
      zh: {
        page: '收藏的对话', add: '收藏对话', remove: '取消收藏', untitled: '未命名对话',
        description: '收藏重要对话，随时回来接着看。', search: '搜索收藏的对话', sidebar: '打开侧栏',
        empty: '还没有收藏', hint: '在对话顶部点星标，或在对话的「⋯」菜单选择「收藏对话」。',
        noMatches: '没有匹配的对话', tryAgain: '试试其他关键词或调整筛选条件。', archived: '已归档',
        filterStatus: '对话状态', filterTime: '收藏时间', clearFilters: '清除筛选',
        statusLabels: { default: '默认范围', openable: '可打开', archived: '已归档', missing: '原对话不可用' },
        timeLabels: { 0: '不限时间', 7: '最近 7 天', 30: '最近 30 天' },
        archivedHint: '请先在原工作区取消归档，再打开此对话。',
        storageError: '无法读取或保存收藏。请检查当前浏览器是否允许本地存储。',
        loading: '正在载入对话列表…', missing: '原对话已删除或不再可访问。',
        openError: '未能打开原对话。',
        count: n => `已收藏 ${n} 个对话`,
        filteredCount: (visible, total) => `显示 ${visible} / ${total} 个收藏`,
        hiddenArchived: '已归档的收藏被隐藏了。可在设置中重新显示。',
        menuHint: '在对话的「⋯」菜单选择「收藏对话」。',
        settings: '收藏设置', settingsHint: '即时生效，仅保存在当前设备的这个界面。',
        sort: '排序方式', newest: '最新收藏优先', oldest: '最早收藏优先', title: '按对话标题',
        showArchived: '显示已归档的对话', showDate: '显示收藏时间',
        headerStar: '显示对话顶部的收藏按钮', rowStar: '显示侧栏标题左侧的收藏星标',
        reset: '恢复默认设置', resetHint: '只恢复偏好，不会删除收藏。',
        settingsError: '无法读取或保存设置。请检查本地存储权限。',
        dataFile: '数据文件', dataPathLabel: '文件位置',
        fileLoading: '正在读取文件…', fileSynced: '已保存到文件', fileLocalOnly: '仅保存在本地存储',
        fileError: '写入文件失败，改动暂存在本地存储。',
        fileUnavailable: '当前环境不支持文件存储，已退回本地存储。',
        exportData: '导出收藏', importData: '导入收藏',
        exportHint: '导出为 JSON 文件，可用于备份或换设备。',
        importHint: '选择之前导出的 JSON，合并到当前收藏。',
        importDone: n => `已导入，当前共 ${n} 个收藏。`,
        importFailed: '导入失败，请确认选择了本插件导出的 JSON。',
        exported: '已生成导出文件。', exportFailed: '无法生成导出文件。',
      },
      en: {
        page: 'Bookmarks', add: 'Bookmark conversation', remove: 'Remove bookmark', untitled: 'Untitled conversation',
        description: 'Keep important conversations handy.', search: 'Search bookmarked conversations', sidebar: 'Open sidebar',
        empty: 'No bookmarks yet', hint: 'Click the star in a conversation header, or use Bookmark conversation in its More menu.',
        noMatches: 'No matching conversations', tryAgain: 'Try a different search or change the filters.', archived: 'Archived',
        filterStatus: 'Conversation status', filterTime: 'Date bookmarked', clearFilters: 'Clear filters',
        statusLabels: { default: 'Default view', openable: 'Can be opened', archived: 'Archived', missing: 'Original unavailable' },
        timeLabels: { 0: 'Any time', 7: 'Last 7 days', 30: 'Last 30 days' },
        archivedHint: 'Unarchive this conversation in its workspace before opening it.',
        storageError: 'Bookmarks could not be read or saved. Check whether local storage is enabled.',
        loading: 'Loading conversations…', missing: 'The original conversation is no longer available.',
        openError: 'The original conversation could not be opened.',
        count: n => `${n} bookmarked conversation${n === 1 ? '' : 's'}`,
        filteredCount: (visible, total) => `Showing ${visible} of ${total} bookmarks`,
        hiddenArchived: 'Archived bookmarks are hidden. You can show them again in settings.',
        menuHint: 'Use Bookmark conversation in its More menu.',
        settings: 'Bookmark settings', settingsHint: 'Changes apply immediately and are saved in this interface on this device.',
        sort: 'Sort order', newest: 'Most recently bookmarked', oldest: 'Oldest bookmarks first', title: 'Conversation title',
        showArchived: 'Show archived conversations', showDate: 'Show bookmark date and time',
        headerStar: 'Show the bookmark button in conversation headers', rowStar: 'Show bookmark stars to the left of sidebar titles',
        reset: 'Restore defaults', resetHint: 'Only resets preferences. Bookmarks are kept.',
        settingsError: 'Settings could not be read or saved. Check whether local storage is enabled.',
        dataFile: 'Data file', dataPathLabel: 'File location',
        fileLoading: 'Reading the file…', fileSynced: 'Saved to the file', fileLocalOnly: 'Saved in local storage only',
        fileError: 'Could not write the file; changes are kept in local storage for now.',
        fileUnavailable: 'File storage is unavailable here, so local storage is used.',
        exportData: 'Export bookmarks', importData: 'Import bookmarks',
        exportHint: 'Exports a JSON file you can back up or move to another device.',
        importHint: 'Choose a previously exported JSON file to merge into these bookmarks.',
        importDone: n => `Imported. ${n} bookmark${n === 1 ? '' : 's'} in total.`,
        importFailed: 'Import failed. Choose a JSON file exported by this plugin.',
        exported: 'Export file created.', exportFailed: 'Could not create the export file.',
      },
    };

    const css = `
      .dsb-page { min-height:0; flex:1; height:100%; width:100%; overflow:auto; box-sizing:border-box; color:var(--dsw-alias-text-primary,inherit); }
      .dsb-content { max-width:760px; margin:auto; padding:clamp(22px,5vw,64px) clamp(16px,5vw,44px); box-sizing:border-box; }
      .dsb-heading { display:flex; align-items:center; gap:12px; }
      .dsb-heading h1 { margin:0; font-size:clamp(22px,4vw,30px); line-height:1.25; }
      .dsb-heading > .dsb-settings-button { margin-inline-start:auto; }
      .dsb-settings { display:grid; gap:8px; margin:0 0 16px; padding:14px; border:1px solid var(--dsw-alias-border-l1,#8886); border-radius:12px; background:var(--dsw-alias-bg-layer-1,transparent); }
      .dsb-settings h2,.dsb-settings p { margin:0; }
      .dsb-settings h2 { font-size:16px; }
      .dsb-field { display:flex; align-items:center; gap:8px 12px; min-height:32px; font-size:14px; }
      .dsb-sort { justify-content:space-between; flex-wrap:wrap; }
      .dsb-field select,.dsb-settings button { padding:6px 10px; border:1px solid var(--dsw-alias-border-l1,#8886); border-radius:8px; background:var(--dsw-alias-bg-layer-1,transparent); color:inherit; font:inherit; }
      .dsb-settings button { justify-self:start; font-size:13px; cursor:pointer; }
      .dsb-field input { margin:0; accent-color:var(--dsw-alias-text-brand,auto); inline-size:16px; block-size:16px; flex:none; }
      .dsb-datafile { display:grid; gap:6px; margin-block-start:12px; padding-block-start:12px; border-block-start:1px solid var(--dsw-alias-border-l1,#8886); }
      .dsb-datafile h3 { margin:0; font-size:15px; }
      .dsb-datafile p { margin:0; }
      .dsb-path { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:12px; overflow-wrap:anywhere; }
      .dsb-file-actions { display:flex; flex-wrap:wrap; gap:8px; margin-block:4px; }
      .dsb-file-actions button,.dsb-import > span { display:inline-flex; align-items:center; min-block-size:32px; padding:4px 10px; box-sizing:border-box; border:1px solid var(--dsw-alias-border-l1,#8886); border-radius:8px; font-size:13px; }
      .dsb-file-actions button { background:var(--dsw-alias-bg-layer-1,transparent); color:inherit; font:inherit; font-size:13px; cursor:pointer; }
      .dsb-import { display:inline-flex; cursor:pointer; }
      .dsb-import input { position:absolute; inline-size:1px; block-size:1px; opacity:0; pointer-events:none; }
      .dsb-note { color:var(--dsw-alias-text-secondary,inherit); opacity:.76; font-size:13px; line-height:1.5; margin:8px 0 20px; }
      .dsb-search { width:100%; box-sizing:border-box; height:42px; padding:0 12px; border:1px solid var(--dsw-alias-border-l1,#8886); border-radius:10px; color:inherit; background:var(--dsw-alias-bg-layer-1,transparent); font:inherit; }
      .dsb-filters { display:flex; flex-wrap:wrap; align-items:flex-end; gap:8px 12px; margin-block-start:12px; }
      .dsb-filter { display:grid; gap:4px; flex:1 1 138px; min-inline-size:0; font-size:13px; }
      .dsb-filter select,.dsb-clear { box-sizing:border-box; min-block-size:38px; padding:5px 9px; border:1px solid var(--dsw-alias-border-l1,#8886); border-radius:8px; background:var(--dsw-alias-bg-layer-1,transparent); color:inherit; font:inherit; }
      .dsb-filter select { inline-size:100%; }
      .dsb-clear { font-size:13px; cursor:pointer; }
      .dsb-clear:disabled { opacity:.55; cursor:default; }
      .dsb-list { display:grid; gap:8px; list-style:none; margin:0; padding:0; }
      .dsb-row { display:flex; align-items:stretch; padding-inline-end:6px; border:1px solid var(--dsw-alias-border-l1,#8886); border-radius:12px; background:var(--dsw-alias-bg-layer-1,transparent); }
      .dsb-open { display:grid; gap:4px; min-width:0; flex:1; min-height:62px; text-align:start; padding:10px 14px; border:0; border-radius:10px; background:none; color:inherit; font:inherit; }
      .dsb-open:not(:disabled), .dsb-icon { cursor:pointer; }
      .dsb-open:hover:not(:disabled), .dsb-icon:hover { background:var(--dsw-alias-bg-layer-2,#8882); }
      .dsb-title { font-weight:550; overflow-wrap:anywhere; }
      .dsb-time { font-size:12px; opacity:.75; }
      .dsb-icon { display:inline-grid; place-items:center; flex:none; width:32px; height:32px; align-self:center; border:0; border-radius:8px; color:inherit; background:none; padding:0; }
      .dsb-row > .dsb-icon { width:40px; height:40px; }
      /* Match the native compact toolbar: let Button own the hover and active fills. */
      button.dsb-header-star { flex:none; width:28px; padding:0; color:var(--dsw-alias-label-secondary); }
      button.dsb-header-star[aria-pressed=true] { color:var(--dsw-alias-text-brand,#ae7909); }
      .dsb-icon[aria-pressed=true], .dsb-starred { color:var(--dsw-alias-text-brand,#ae7909); }
      /* Match the native Archive row button: 24px target in a 16px footprint, no hover fill. */
      .dsb-row-star { flex:none; display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; margin:-4px; border:none; border-radius:var(--dsw-radius-xs); padding:0; background:transparent; cursor:pointer; color:var(--dsw-alias-label-tertiary); }
      .dsb-row-star[aria-pressed=true] { color:var(--dsw-alias-text-brand,#ae7909); }
      .dsb-row-star[aria-pressed=false] { opacity:0; pointer-events:none; }
      .dsb-row-star[aria-pressed=false]:focus-visible { opacity:1; pointer-events:auto; }
      .dsb-row-star:focus-visible { outline-offset:-2px; }
      @media (hover:hover), (any-hover:hover) {
        [role="treeitem"][data-row-key^="session:"]:hover .dsb-row-star { opacity:1; pointer-events:auto; }
        .dsb-row-star:hover { color:var(--dsw-alias-label-primary); }
      }
      /* The native cell is 16px wide; leave both the timer and star room when they coexist. */
      [role="treeitem"][data-row-key^="session:"] > span:has(> [data-slot="sidebar.session.row.leading"] .dsb-row-star):has([data-session-schedule-mark]) { width:34px; gap:2px; }
      .dsb-empty { text-align:center; padding:36px 14px; border:1px dashed var(--dsw-alias-border-l1,#8886); border-radius:12px; }
      .dsb-empty h2 { margin:8px 0 0; font-size:16px; }
      .dsb-empty p { margin:6px 0 0; }
      .dsb-error { font-size:13px; color:var(--dsw-alias-text-danger,inherit); overflow-wrap:anywhere; }
      .dsb-open:focus-visible,.dsb-icon:focus-visible,.dsb-search:focus-visible { outline:2px solid currentColor; outline-offset:-2px; }
    `;

    function Icon({ size = 17, filled = false, menu = false } = {}) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false,
        fill: filled ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }, h('path', { d: menu ? 'M4 6h16M4 12h16M4 18h16' : 'm12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9z' }));
    }

    function readBookmarks(storage) {
      const raw = storage().getItem(KEY);
      if (raw === null) return EMPTY;
      const data = JSON.parse(raw);
      if (!Array.isArray(data)) throw new Error('Invalid bookmark list');
      const ids = new Set();
      const result = [];
      for (const record of data) {
        if (typeof record?.id !== 'string' || !record.id || ids.has(record.id) ||
            typeof record.title !== 'string' || !Number.isFinite(new Date(record.savedAt).getTime()) ||
            typeof record.savedAt !== 'number') throw new Error('Invalid bookmark record');
        ids.add(record.id);
        result.push({ id: record.id, title: record.title, savedAt: record.savedAt });
      }
      return result.sort((a, b) => b.savedAt - a.savedAt);
    }

    /** Coerce stored preferences: unknown values fall back to the defaults. */
    function normalizeSettingsValues(data) {
      const source = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
      const values = { sort: SORTS.includes(source.sort) ? source.sort : DEFAULTS.sort };
      for (const name of SWITCHES) values[name] = typeof source[name] === 'boolean' ? source[name] : DEFAULTS[name];
      return values;
    }

    function createStore(storage) {
      let snapshot = { items: EMPTY, error: false };
      const listeners = new Set();
      const emit = (items, error) => {
        snapshot = { items, error };
        for (const listener of listeners) listener();
      };
      const refresh = () => {
        try { emit(readBookmarks(storage), false); }
        catch { emit(snapshot.items, true); }
      };
      refresh();
      return {
        getSnapshot: () => snapshot,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        refresh,
        set(id, title, wanted) {
          try {
            const items = readBookmarks(storage);
            const exists = items.some(item => item.id === id);
            if (exists === wanted) { emit(items, false); return true; }
            const next = wanted
              ? [{ id, title: typeof title === 'string' ? title.trim().slice(0, 500) : '', savedAt: Date.now() }, ...items]
              : items.filter(item => item.id !== id);
            storage().setItem(KEY, JSON.stringify(next));
            emit(next, false);
            return true;
          } catch { emit(snapshot.items, true); return false; }
        },
        /** Replace the whole list, used when a file or an import supplies one. */
        setAll(items) {
          try {
            storage().setItem(KEY, JSON.stringify(items));
            emit(items, false);
            return true;
          } catch { emit(snapshot.items, true); return false; }
        },
      };
    }

    function createSettingsStore(storage) {
      let snapshot = { values: DEFAULTS, error: false };
      const listeners = new Set();
      const emit = (values, error) => {
        snapshot = { values, error };
        for (const listener of listeners) listener();
      };
      const read = backend => {
        const raw = backend.getItem(SETTINGS_KEY);
        if (raw === null) return DEFAULTS;
        try { return normalizeSettingsValues(JSON.parse(raw)); }
        catch { return DEFAULTS; }
      };
      function refresh() {
        try { emit(read(storage()), false); }
        catch { emit(snapshot.values, true); }
      }
      function write(patch) {
        try {
          const backend = storage();
          const values = patch === null ? DEFAULTS : normalizeSettingsValues({ ...read(backend), ...patch });
          backend.setItem(SETTINGS_KEY, JSON.stringify(values));
          emit(values, false);
        } catch { emit(snapshot.values, true); }
      }
      function setAll(input) {
        try {
          const values = normalizeSettingsValues(input);
          storage().setItem(SETTINGS_KEY, JSON.stringify(values));
          emit(values, false);
          return true;
        } catch { emit(snapshot.values, true); return false; }
      }
      refresh();
      return { getSnapshot: () => snapshot, subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }, refresh, write, setAll };
    }

    /** Union two bookmark lists by id, keeping the newer save time of each. */
    function mergeBookmarks(primary, secondary) {
      const byId = new Map();
      for (const item of [...primary, ...secondary]) {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string' || item.id === '') continue;
        if (typeof item.savedAt !== 'number' || !Number.isFinite(item.savedAt) || item.savedAt <= 0) continue;
        const previous = byId.get(item.id);
        if (!previous || item.savedAt > previous.savedAt) {
          byId.set(item.id, {
            id: item.id,
            title: typeof item.title === 'string' ? item.title : '',
            savedAt: Math.floor(item.savedAt),
          });
        }
      }
      return [...byId.values()].sort((left, right) => right.savedAt - left.savedAt);
    }

    /**
     * Keep the Host JSON file in step with the two local stores: read it once on
     * start (merging anything a newer file holds), then push after every change.
     */
    function createFileSync(store, settingsStore) {
      let snapshot = { status: 'loading', path: '' };
      const listeners = new Set();
      let applying = false;
      let timer = null;
      const set = (status, path = snapshot.path) => {
        snapshot = { status, path };
        for (const listener of listeners) listener();
      };
      const buildDoc = () => ({
        version: 1,
        exportedAt: new Date().toISOString(),
        bookmarks: store.getSnapshot().items,
        settings: settingsStore.getSnapshot().values,
      });
      async function pushNow() {
        if (typeof fetch !== 'function') { set('local-only'); return false; }
        try {
          const response = await fetch(FILE_ROUTE, {
            method: 'POST', credentials: 'same-origin', cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ bookmarks: store.getSnapshot().items, settings: settingsStore.getSnapshot().values }),
          });
          if (response.status === 404) { set('local-only'); return false; }
          const body = await response.json().catch(() => null);
          if (!response.ok || !body || body.ok !== true) { set('error'); return false; }
          set('synced', typeof body.path === 'string' && body.path ? body.path : snapshot.path);
          return true;
        } catch { set('error'); return false; }
      }
      function schedulePush() {
        if (applying) return;
        if (typeof setTimeout !== 'function') { void pushNow(); return; }
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => { timer = null; void pushNow(); }, 350);
      }
      async function bootstrap() {
        if (typeof fetch !== 'function') { set('local-only'); return; }
        try {
          const response = await fetch(`${FILE_ROUTE}?t=${Date.now()}`, { credentials: 'same-origin', cache: 'no-store' });
          if (!response.ok) { set(response.status === 404 ? 'local-only' : 'error'); return; }
          const body = await response.json();
          if (!body || body.ok !== true) { set('error'); return; }
          const path = typeof body.path === 'string' ? body.path : '';
          const remote = body.doc && typeof body.doc === 'object' ? body.doc : null;
          const remoteList = remote && Array.isArray(remote.bookmarks) ? remote.bookmarks : [];
          const remoteSettings = remote && remote.settings && typeof remote.settings === 'object' ? remote.settings : null;
          const local = store.getSnapshot().items;
          const merged = mergeBookmarks(remoteList, local);
          const differs = merged.length !== local.length
            || merged.some((item, index) => item.id !== local[index]?.id || item.savedAt !== local[index]?.savedAt);
          applying = true;
          try {
            if (differs) store.setAll(merged);
            if (remoteSettings !== null) settingsStore.setAll(remoteSettings);
          } finally { applying = false; }
          set('synced', path);
          // Seed a new file, or keep a file that is missing records this device has.
          if (!body.exists || remoteSettings === null || merged.length > remoteList.length) await pushNow();
        } catch { set('local-only'); }
      }
      function exportFile() {
        try {
          if (typeof Blob !== 'function' || typeof URL === 'undefined'
            || typeof URL.createObjectURL !== 'function' || typeof document === 'undefined') return { ok: false };
          const url = URL.createObjectURL(new Blob([JSON.stringify(buildDoc(), null, 2)], { type: 'application/json' }));
          const link = document.createElement('a');
          link.href = url;
          link.download = `dshm-session-bookmarks-${new Date().toISOString().slice(0, 10)}.json`;
          document.body?.appendChild?.(link);
          link.click?.();
          link.remove?.();
          if (typeof setTimeout === 'function') setTimeout(() => URL.revokeObjectURL?.(url), 0);
          return { ok: true };
        } catch { return { ok: false }; }
      }
      async function importText(raw) {
        let parsed;
        try { parsed = JSON.parse(raw); } catch { return { ok: false, count: 0 }; }
        const source = parsed && typeof parsed === 'object' && parsed.doc && typeof parsed.doc === 'object' ? parsed.doc : parsed;
        if (!source || !Array.isArray(source.bookmarks)) return { ok: false, count: 0 };
        const merged = mergeBookmarks(store.getSnapshot().items, source.bookmarks);
        if (!store.setAll(merged)) return { ok: false, count: 0 };
        await pushNow();
        return { ok: true, count: merged.length };
      }
      const disposers = [store.subscribe(schedulePush), settingsStore.subscribe(schedulePush)];
      return {
        getSnapshot: () => snapshot,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        bootstrap, pushNow, exportFile, importText,
        dispose() {
          for (const dispose of disposers) dispose();
          if (timer !== null && typeof clearTimeout === 'function') clearTimeout(timer);
          timer = null;
          listeners.clear();
        },
      };
    }

    function apply(ctx) {
      const store = createStore(() => window.localStorage);
      const settingsStore = createSettingsStore(() => window.localStorage);
      const fileSync = createFileSync(store, settingsStore);
      const getLanguage = () => /^zh/i.test(ctx.locale.getLocale().active) ? 'zh' : 'en';
      const subscribeLocale = fn => ctx.locale.subscribe(fn);
      const useText = () => strings[useSyncExternalStore(subscribeLocale, getLanguage, getLanguage)];
      const useBookmarks = () => useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
      const useSettings = () => useSyncExternalStore(settingsStore.subscribe, settingsStore.getSnapshot, settingsStore.getSnapshot);
      const useFileSync = () => useSyncExternalStore(fileSync.subscribe, fileSync.getSnapshot, fileSync.getSnapshot);
      const FILE_STATUS = { loading: 'fileLoading', synced: 'fileSynced', 'local-only': 'fileUnavailable', error: 'fileError' };

      function Settings({ view = 'page' } = {}) {
        const t = useText();
        const { values, error } = useSettings();
        const file = useFileSync();
        const [feedback, setFeedback] = useState(null);
        if (view === 'summary') return t.settings;
        return h('section', { className: 'dsb-settings', 'aria-label': t.settings },
          h('h2', null, t.settings),
          h('p', { className: 'dsb-note' }, t.settingsHint),
          h('label', { className: 'dsb-field dsb-sort' },
            h('span', null, t.sort),
            h('select', { name: 'sort', value: values.sort, onChange: ({ currentTarget }) => {
              if (SORTS.includes(currentTarget.value)) settingsStore.write({ sort: currentTarget.value });
            } }, SORTS.map(value => h('option', { key: value, value }, t[value])))),
          SWITCHES.map(name => h('label', { key: name, className: 'dsb-field' },
            h('input', { type: 'checkbox', name, checked: values[name], onChange: ({ currentTarget }) => settingsStore.write({ [name]: currentTarget.checked }) }),
            h('span', null, t[name]))),
          h('button', { type: 'button', onClick: () => settingsStore.write(null) }, t.reset),
          h('p', { className: 'dsb-note' }, t.resetHint),
          h('div', { className: 'dsb-datafile' },
            h('h3', null, t.dataFile),
            h('p', { className: 'dsb-note dsb-path' }, `${t.dataPathLabel}：${file.path || '—'}`),
            h('p', { className: 'dsb-note', role: 'status' }, t[FILE_STATUS[file.status] ?? 'fileLoading']),
            h('div', { className: 'dsb-file-actions' },
              h('button', { type: 'button', onClick: () => {
                setFeedback(fileSync.exportFile().ok ? t.exported : t.exportFailed);
              } }, t.exportData),
              h('label', { className: 'dsb-import' }, h('span', null, t.importData),
                h('input', { type: 'file', accept: 'application/json,.json', onChange: async event => {
                  const picked = event.currentTarget.files?.[0];
                  if (!picked) return;
                  try {
                    const result = await fileSync.importText(await picked.text());
                    setFeedback(result.ok ? t.importDone(result.count) : t.importFailed);
                  } catch { setFeedback(t.importFailed); }
                } }))),
            h('p', { className: 'dsb-note' }, t.exportHint),
            h('p', { className: 'dsb-note' }, t.importHint),
            feedback !== null && h('p', { className: 'dsb-note', role: 'status' }, feedback)),
          error && h('p', { className: 'dsb-error', role: 'alert' }, t.settingsError));
      }

      // The shared renderer owns the row geometry, focus, and dismissal.
      ctx.effect(() => ctx.contextMenus.register({
        id: `${ID}.session`, target: 'session', order: 500,
        observe: () => [store, ctx.locale],
        resolve({ sessionId, displayTitle }) {
          if (!sessionId) return [];
          const t = strings[getLanguage()];
          const saved = store.getSnapshot().items.some(item => item.id === sessionId);
          return [{
            id: 'toggle-bookmark', label: t[saved ? 'remove' : 'add'],
            icon: { key: `${ID}.${saved ? 'filled' : 'outline'}` },
            failureLabel: t.storageError,
            run() {
              if (!store.set(sessionId, displayTitle, !saved)) throw new Error(t.storageError);
            },
          }];
        },
      }), `${ID}: session menu`);

      function HeaderBookmark({ sessionId, useSession, useSessions }) {
        const blank = useSession(BLANK);
        const subagent = useSession(SUBAGENT);
        const title = useSessions(s => s.byId[sessionId]?.title);
        const t = useText();
        const { items, error } = useBookmarks();
        const { values } = useSettings();
        if (!values.headerStar || !sessionId || blank || subagent) return null;
        const saved = items.some(item => item.id === sessionId);
        return h(Tooltip, { label: error ? t.storageError : t[saved ? 'remove' : 'add'], side: 'bottom', delayMs: 500 },
          h(Button, {
            size: 'sm', variant: 'ghost', className: 'dsb-header-star', 'aria-label': t.add, 'aria-pressed': saved,
            onClick: () => store.set(sessionId, title, !saved),
          }, h(Icon, { size: 16, filled: saved })));
      }

      function RowBookmark({ sessionId, useSessions }) {
        const t = useText();
        const { items, error } = useBookmarks();
        const { values } = useSettings();
        const title = useSessions(s => s.byId[sessionId]?.title);
        if (!values.rowStar || !sessionId) return null;
        const saved = items.some(item => item.id === sessionId);
        return h('button', {
          type: 'button', className: 'dsb-row-star', 'aria-label': t.add, 'aria-pressed': saved,
          title: error ? t.storageError : t[saved ? 'remove' : 'add'],
          onClick(event) {
            // Native tree rows open their conversation on click. A star only toggles the bookmark.
            event.stopPropagation();
            if (!store.set(sessionId, title, !saved)) ctx.contextMenus.notify(t.storageError);
          },
        }, h(Icon, { size: 14, filled: saved }));
      }

      function BookmarkPage({ useSessions, useWorkspaces, useMobile }) {
        const t = useText();
        const { items, error } = useBookmarks();
        const { values } = useSettings();
        const { byId, phase } = useSessions(SESSION_LIST);
        const { archivedSessionIds, phase: workspacePhase } = useWorkspaces(WORKSPACE_LIST);
        const archivedIds = new Set(archivedSessionIds);
        const mobile = useMobile();
        const [query, setQuery] = useState('');
        const [openError, setOpenError] = useState(false);
        const [settingsOpen, setSettingsOpen] = useState(false);
        const [statusFilter, setStatusFilter] = useState('default');
        const [timeFilter, setTimeFilter] = useState(0);
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const filtersActive = statusFilter !== 'default' || timeFilter !== 0;
        const now = Date.now();
        const statusOf = id => {
          if (archivedIds.has(id)) return 'archived';
          if (workspacePhase !== 'ready') return 'pending';
          if (Object.hasOwn(byId, id)) return 'openable';
          return phase === 'ready' ? 'missing' : 'pending';
        };
        const rows = items.map(item => ({ ...item, status: statusOf(item.id), label: byId[item.id]?.title?.trim() || item.title || t.untitled }))
          .filter(item => (statusFilter === 'default' ? values.showArchived || item.status !== 'archived' : item.status === statusFilter) &&
            (timeFilter === 0 || (item.savedAt >= now - timeFilter * DAY_MS && item.savedAt <= now)) &&
            words.every(word => item.label.toLowerCase().includes(word)));
        const filtersLoading = statusFilter !== 'default' &&
          (workspacePhase !== 'ready' || (statusFilter !== 'archived' && phase !== 'ready'));
        const emptyHint = !items.length ? (values.headerStar ? t.hint : t.menuHint)
          : filtersLoading ? t.loading
          : !filtersActive && !values.showArchived && items.every(item => archivedIds.has(item.id)) ? t.hiddenArchived : t.tryAgain;
        if (values.sort === 'oldest') rows.sort((a, b) => a.savedAt - b.savedAt);
        if (values.sort === 'title') rows.sort((a, b) => a.label.localeCompare(b.label, getLanguage()) || b.savedAt - a.savedAt);
        const date = values.showDate ? new Intl.DateTimeFormat(getLanguage(), { dateStyle: 'medium', timeStyle: 'short' }) : null;
        function open(id) {
          setOpenError(false);
          try { ctx.uiWorkspace.openSession(id); }
          catch { setOpenError(true); }
        }
        return h('section', { className: 'dsb-page', 'aria-labelledby': 'dsb-page-title' },
          h('div', { className: 'dsb-content' },
            h('div', { className: 'dsb-heading' },
              mobile && h('button', {
                type: 'button', className: 'dsb-icon', 'aria-label': t.sidebar, title: t.sidebar,
                onClick: () => ctx.layout.toggleSidebar(),
              }, h(Icon, { menu: true })),
              h('h1', { id: 'dsb-page-title' }, t.page),
              h('button', {
                type: 'button', className: 'dsb-icon dsb-settings-button', 'aria-label': t.settings, title: t.settings,
                'aria-expanded': settingsOpen, 'aria-controls': 'dsb-inline-settings', onClick: () => setSettingsOpen(!settingsOpen),
              }, h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' },
                h('path', { d: 'M4 6h7m4 0h5M4 12h12m4 0h0M4 18h2m4 0h10M11 4v4m5 2v4M6 16v4' })))),
            h('p', { className: 'dsb-note' }, t.description),
            h('div', { id: 'dsb-inline-settings', hidden: !settingsOpen }, settingsOpen && h(Settings)),
            h('input', {
              type: 'search', className: 'dsb-search', value: query, placeholder: t.search, 'aria-label': t.search,
              onChange: event => setQuery(event.currentTarget.value),
            }),
            h('div', { className: 'dsb-filters' },
              h('label', { className: 'dsb-filter' }, h('span', null, t.filterStatus),
                h('select', { name: 'bookmark-status', value: statusFilter, onChange: event => setStatusFilter(event.currentTarget.value) },
                  FILTER_STATUSES.map(value => h('option', { key: value, value }, t.statusLabels[value])))),
              h('label', { className: 'dsb-filter' }, h('span', null, t.filterTime),
                h('select', { name: 'bookmark-date', value: timeFilter, onChange: event => setTimeFilter(Number(event.currentTarget.value)) },
                  FILTER_DAYS.map(value => h('option', { key: value, value }, t.timeLabels[value])))),
              h('button', { type: 'button', className: 'dsb-clear', disabled: !filtersActive && query === '', onClick: () => {
                setQuery(''); setStatusFilter('default'); setTimeFilter(0);
              } }, t.clearFilters)),
            h('p', { className: 'dsb-note', role: 'status' }, filtersActive || words.length || rows.length !== items.length ? t.filteredCount(rows.length, items.length) : t.count(items.length)),
            (error || openError) && h('p', { className: 'dsb-error', role: 'alert' }, error ? t.storageError : t.openError),
            rows.length === 0 ? h('div', { className: 'dsb-empty' },
              h(Icon, { size: 24 }), h('h2', null, items.length ? t.noMatches : t.empty),
              h('p', { className: 'dsb-note' }, emptyHint)) :
              h('ul', { className: 'dsb-list' }, rows.map(item => {
                const isArchived = item.status === 'archived';
                const unavailable = isArchived ? `${t.archived} · ${t.archivedHint}` :
                  item.status === 'missing' ? t.missing : item.status === 'pending' ? t.loading : null;
                const savedAt = new Date(item.savedAt);
                return h('li', { key: item.id, className: 'dsb-row' },
                  h('button', {
                    type: 'button', className: 'dsb-open', disabled: Boolean(unavailable),
                    title: unavailable || item.label, onClick: () => open(item.id),
                  }, h('span', { className: 'dsb-title' }, item.label),
                  (date || unavailable) && h('span', { className: 'dsb-time' },
                    date && h('time', { dateTime: savedAt.toISOString() }, date.format(savedAt)),
                    date && unavailable && ' · ', unavailable)),
                  h('button', {
                    type: 'button', className: 'dsb-icon dsb-starred', title: t.remove,
                    'aria-label': `${t.remove}：${item.label}`, onClick: () => store.set(item.id, '', false),
                  }, h(Icon, { filled: true })));
              }))));
      }

      ctx.effect(() => {
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
        function onStorage(event) {
          if (event.key === KEY || event.key === null) store.refresh();
          if (event.key === SETTINGS_KEY || event.key === null) settingsStore.refresh();
        }
        window.addEventListener('storage', onStorage);
        void fileSync.bootstrap();
        return () => {
          window.removeEventListener('storage', onStorage);
          style.remove();
          fileSync.dispose();
        };
      }, ID);

      const register = (name, identity, component) => ctx.slots.inject(name,
        () => ctx.slots.register({ name, ...identity }, component));
      register('main', { key: ID }, BookmarkPage);
      register('plugins.bundle.config', { key: ID }, Settings);
      register('sidebar.panellist', { id: ID, order: 22, label: () => strings[getLanguage()].page }, Icon);
      register('contextMenu.icon', { key: `${ID}.outline` }, () => h(Icon, { size: 14 }));
      register('contextMenu.icon', { key: `${ID}.filled` }, () => h(Icon, { size: 14, filled: true }));
      register('sidebar.session.row.leading', { id: ID, order: 20 }, RowBookmark);
      register('conversation.session.header.utilities', { id: ID, order: -3 }, HeaderBookmark);
    }

    return { name: ID, inject: ['slots', 'locale', 'layout', 'uiWorkspace', 'contextMenus'], apply };
  },
});

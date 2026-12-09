// P4.4: PluginApp tren du lieu v3: nut theo quyen, tab "Đã tải", tu lam moi giu nguyen loc/trang/model dang chon, offline.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
const listeners = new Set(); let current = 't1';
const T = [{ id: 't1', label: 'Untitled | 3ds Max 2022', pid: 1 }, { id: 't2', label: 'Living_room.max | 3ds Max 2022', pid: 2 }];
const targetState = () => ({ targets: T, currentId: current, focusEnabled: current !== null });
const calls = [];
let importOutcome = { ok: true };
let localModels = [];
let downloadDirectory = 'D:\\3DS Mood';
let sceneDownloadDirectory = 'D:\\Scenes';
let cancelDirectoryChoice = false;
let favoriteIds = []; let failFavorite = false;
let folders = []; let assignments = {}; let folderSeq = 0; let modelDates = {};
let refreshHold = null; let refreshFails = false; // library.refresh: held until released / answers with an error
const id_ = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false }; let applyOutcome = { ok: true };
dom.window.chrome = { webview: {
  addEventListener: (_t, f) => listeners.add(f),
  postMessage({ id, method, params }) {
    calls.push({ method, params });
    const reply = (data) => setTimeout(() => listeners.forEach((f) => f({ data })), 5);
    if (method === 'library.status') return reply({ id, ok: true, result: { machineCode: 'MAX-TESTCODE', offline: false } });
    if (method === 'host.listTargets') return reply({ id, ok: true, result: targetState() });
    if (method === 'host.selectTarget') { current = params.id; return reply({ id, ok: true, result: targetState() }); }
    if (method === 'host.focusMax') return reply({ id, ok: true, result: { focused: true } });
    if (method === 'host.getInfo') return reply({ id, ok: true, result: { hostVersion: '3ds Max 2022' } });
    if (method === 'library.refresh') {
      const answer = () => reply(refreshFails ? { id, ok: false, error: { code: 'SERVER_UNAVAILABLE', message: 'offline' } } : { id, ok: true, result: { machineCode: 'MAX-TESTCODE', offline: false } });
      return refreshHold ? refreshHold.then(answer) : answer();
    }
    if (method === 'host.checkUpdate') return reply({ id, ok: true, result: updateCheck });
    if (method === 'host.applyUpdate') {
      if (!applyOutcome.ok) return reply({ id, ok: false, error: { code: applyOutcome.code, message: applyOutcome.message } });
      setTimeout(() => listeners.forEach((f) => f({ data: { id, type: 'asset.progress', receivedBytes: 50, totalBytes: 100 } })), 3);
      return reply({ id, ok: true, result: { restartRequired: true } });
    }
    if (method === 'scene.getInfo') return reply({ id, ok: true, result: { objects: 1, renderer: 'Corona' } });
    if (method === 'library.downloads') return reply({ id, ok: true, result: { models: localModels } });
    const favState = () => ({ favorites: favoriteIds, folders, assignments });
    const favError = (message) => reply({ id, ok: false, error: { code: 'LIBRARY_INVALID', message } });
    if (method === 'library.favorites') return reply({ id, ok: true, result: favState() });
    if (method === 'library.setFavorite') {
      if (failFavorite) return reply({ id, ok: false, error: { code: 'LIBRARY_UNAVAILABLE', message: 'x' } });
      favoriteIds = [...favoriteIds.filter(f => f !== params.modelId), ...(params.favorite ? [params.modelId] : [])];
      if (!params.favorite) delete assignments[params.modelId];
      return reply({ id, ok: true, result: favState() });
    }
    if (method === 'library.setFavoriteFolder') {
      if (params.folderId !== 'default' && !folders.some(f => f.id === params.folderId)) return favError('Không tìm thấy thư mục yêu thích.');
      if (!favoriteIds.includes(params.modelId)) favoriteIds = [...favoriteIds, params.modelId];
      if (params.folderId === 'default') delete assignments[params.modelId]; else assignments[params.modelId] = params.folderId;
      return reply({ id, ok: true, result: favState() });
    }
    if (method === 'library.createFavoriteFolder') {
      if (folders.some(f => f.contentDomain === params.contentDomain && f.name.toLowerCase() === params.name.trim().toLowerCase())) return favError('Đã có thư mục tên này.');
      folders = [...folders, { id: id_(500 + folderSeq++), name: params.name.trim(), contentDomain: params.contentDomain }];
      return reply({ id, ok: true, result: favState() });
    }
    if (method === 'library.renameFavoriteFolder') {
      folders = folders.map(f => f.id === params.folderId ? { ...f, name: params.name.trim() } : f);
      return reply({ id, ok: true, result: favState() });
    }
    if (method === 'library.deleteFavoriteFolder') {
      const members = Object.keys(assignments).filter(m => assignments[m] === params.folderId);
      favoriteIds = favoriteIds.filter(m => !members.includes(m)); members.forEach(m => delete assignments[m]);
      folders = folders.filter(f => f.id !== params.folderId);
      return reply({ id, ok: true, result: favState() });
    }
    if (method === 'library.importOptions') return reply({ id, ok: true, result: { options: [{ optionId: 'a'.repeat(64), label: 'model.max', relativePath: 'model.max', format: 'max' }] } });
    if (method === 'library.settings') return reply({ id, ok: true, result: { downloadDirectory, sceneDownloadDirectory } });
    if (method === 'library.chooseDownloadDirectory') {
      if (!cancelDirectoryChoice) {
        if (params.contentDomain === '3dscenes') sceneDownloadDirectory = 'E:\\Scenes';
        else downloadDirectory = 'E:\\Models';
      }
      return reply({ id, ok: true, result: { downloadDirectory, sceneDownloadDirectory, cancelled: cancelDirectoryChoice } });
    }
    if (method === 'asset.download') {
      if (!importOutcome.ok) return reply({ id, ok: false, error: { code: 'NOT_ENTITLED', message: 'english' } });
      localModels = [...localModels.filter(m => m.modelId !== params.modelId), { modelId: params.modelId }];
      return reply({ id, ok: true, result: { modelId: params.modelId } });
    }
    if (method === 'asset.import') return reply({ id, ok: true, result: { imported: 1 } });
  },
} };
const emit = (event, data) => listeners.forEach((f) => f({ data: { event, data } }));
const { createRoot } = await import('react-dom/client');
const { default: PluginApp } = await import('./PluginApp.jsx');
const { getJobs, remove } = await import('./queue.js');

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
const flush = () => new Promise((r) => setTimeout(r, 20));
let version = 1, rights, cats;
const originalFetch = globalThis.fetch;
after(() => { globalThis.fetch = originalFetch; dom.window.close(); });

function server() {
  calls.length = 0; current = 't1'; localModels = []; favoriteIds = []; failFavorite = false; folders = []; assignments = {}; folderSeq = 0; modelDates = {};
  version = 1; rights = { allModels: true };
  cats = [{ id: id(1), parentId: null, name: 'Living', fullPath: 'Living', modelCount: 2 }, { id: id(2), parentId: null, name: 'Bedroom', fullPath: 'Bedroom', modelCount: 1 }];
  globalThis.fetch = async (url) => {
    const path = String(url);
    if (path === '/api/v1/catalog') return json({ catalogVersion: version, models: [
      { id: id(101), name: 'Sofa One', categoryId: id(1), sizeBytes: 3 * 1048576, fileType: 'rar', status: 'PUBLISHED' },
      { id: id(102), name: 'Sofa Two', categoryId: id(1), sizeBytes: 1048576, fileType: 'zip', status: 'PUBLISHED' },
      { id: id(103), name: 'Bed One', categoryId: id(2), sizeBytes: 2 * 1048576, fileType: 'rar', status: 'PUBLISHED' },
      ...(version >= 2 ? [{ id: id(104), name: 'Sofa Three', categoryId: id(1), sizeBytes: 1048576, fileType: 'rar', status: 'PUBLISHED' }] : []),
    ].map((m) => (modelDates[m.id] ? { ...m, modifiedAt: modelDates[m.id] } : m)) });
    if (path === '/api/v1/categories') return json(cats);
    if (path === '/api/v1/previews/manifest') return json({ catalogVersion: version, previews: [] });
    if (path === '/api/v1/me/entitlements') return rights ? json(rights) : json({ error: { code: 'UNAUTHENTICATED' } }, 401);
    throw new Error('unexpected ' + path);
  };
}
const text = () => document.body.textContent;
const button = (label) => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === label || b.textContent.includes(label));
const cards = () => [...document.querySelectorAll('.group')].map((c) => c.textContent);
async function mount() {
  const root = createRoot(document.getElementById('root'));
  await act(async () => { root.render(<PluginApp />); await flush(); });
  await act(flush); await act(flush);
  return root;
}
async function done(root) { await act(() => root.unmount()); getJobs().forEach((j) => remove(j.slug)); }

test('licensed device: every card shows Download and the bridge only ever sees a model id; no buy banner', async () => {
  server(); const root = await mount();
  assert.equal(document.querySelectorAll('.group').length, 3);
  for (const c of cards()) { assert.match(c, /Download/); assert.doesNotMatch(c, /Mua|khóa/); }
  assert.equal(button('Mua thư viện'), undefined);
  const download = [...document.querySelectorAll('.group')][1].querySelectorAll('button')[2];
  await act(async () => { download.click(); await flush(); });
  await act(flush); await act(flush);
  const imports = calls.filter((c) => c.method === 'asset.download');
  assert.deepEqual(imports.map((c) => c.params), [{ modelId: id(101) }]);
  assert.equal(calls.filter(c => c.method === 'asset.import').length, 0, 'Download never imports');
  assert.ok(!calls.some((c) => JSON.stringify(c).includes('ticket')));
  await done(root);
});

test('no license: every card is locked (no per-model buy button, no price) and one "Mua thư viện" CTA is offered', async () => {
  server(); rights = { allModels: false }; const root = await mount();
  for (const c of cards()) { assert.match(c, /Cần license thư viện/); assert.doesNotMatch(c, /Download|Mua|₫/); }
  const actions = [...document.querySelectorAll('.group')].map((g) => g.querySelectorAll('button')[2]);
  assert.ok(actions.every((b) => b.disabled), 'locked cards cannot be clicked');
  assert.equal([...document.querySelectorAll('button')].filter((b) => b.textContent === 'Mua thư viện').length, 1, 'exactly one CTA in the list view');
  const before = calls.filter((c) => c.method === 'asset.import').length;
  await act(async () => { actions[0].click(); await flush(); });
  assert.equal(calls.filter((c) => c.method === 'asset.import').length, before);
  await done(root);
});

test('Mua thư viện opens the order dialog; after the owner confirms, the cards turn into Download without pressing refresh', async () => {
  server(); rights = { allModels: false };
  const base = globalThis.fetch; let status = 'PENDING_PAYMENT'; const orderCalls = [];
  globalThis.fetch = async (url, init = {}) => {
    const path = String(url), method = init.method || 'GET';
    if (path.startsWith('/api/v1/orders')) {
      orderCalls.push(method + ' ' + path);
      if (method === 'POST' && path === '/api/v1/orders') return json({ orderId: 'o-1', code: '3DMK7Q2XA', amountVnd: 500000, status, expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        payment: { bankName: 'Test Bank', accountNo: '0123456789012', accountName: 'TEST', transferContent: '3DMK7Q2XA', qrPayload: '000201...' } }, 201);
      if (path.endsWith('/claim-paid')) { status = 'AWAITING_OWNER'; return json({ status }); }
      if (method === 'GET') { if (status === 'AWAITING_OWNER') { status = 'CONFIRMED'; rights = { allModels: true }; } return json({ orderId: 'o-1', status }); }
    }
    return base(url, init);
  };
  const r = createRoot(document.getElementById('root'));
  await act(async () => { r.render(<PluginApp orderPollMs={30} />); await flush(); }); await act(flush); await act(flush);
  const importsBefore = calls.filter((c) => c.method === 'asset.import').length;
  await act(async () => { button('Mua thư viện').click(); await flush(); }); await act(flush);
  assert.ok(document.querySelector('[role=dialog]'), 'the order dialog is open');
  assert.match(text(), /Test Bank/); assert.match(text(), /3DMK7Q2XA/); assert.match(text(), /500\.000/);
  await act(async () => { button('Tôi đã chuyển khoản').click(); await flush(); });
  await act(() => flush(300)); await act(flush); await act(flush);
  assert.match(text(), /Đã xác nhận thanh toán/);
  for (const c of cards()) assert.match(c, /Download/, 'the whole library is unlocked');
  assert.equal(calls.filter((c) => c.method === 'asset.import').length, importsBefore, 'buying never starts a download by itself');
  assert.deepEqual(orderCalls.filter((c) => c.startsWith('POST /api/v1/orders') && !c.endsWith('claim-paid')), ['POST /api/v1/orders']);
  globalThis.fetch = base;
  await act(() => r.unmount()); getJobs().forEach((j) => remove(j.slug));
});

test('Downloaded models come from the native index, survive remount and import separately without another download', async () => {
  server(); const root = await mount();
  await act(async () => { button('Đã tải').click(); await flush(); });
  assert.equal(document.querySelectorAll('.group').length, 0); assert.match(text(), /Chưa có model đã tải/);
  await act(async () => { button('Online').click(); await flush(); });
  await act(async () => { [...document.querySelectorAll('.group')][1].querySelectorAll('button')[2].click(); await flush(); });
  await act(flush); await act(flush);
  await act(async () => { button('Đã tải').click(); await flush(); });
  assert.deepEqual(cards().map((c) => c.match(/Sofa One|Sofa Two|Bed One/)[0]), ['Sofa One']);
  await done(root);
  rights = null; const root2 = await mount();
  await act(async () => { button('Đã tải').click(); await flush(); });
  assert.equal(document.querySelectorAll('.group').length, 1, 'native index survives UI remount and unknown network rights');
  const count = calls.filter(c => c.method === 'asset.download').length;
  await act(async () => { button('Import').click(); await flush(); });
  assert.deepEqual(calls.filter(c => c.method === 'asset.import').map(c => c.params), [{ modelId: id(101), optionId: 'a'.repeat(64) }]);
  assert.equal(calls.filter(c => c.method === 'asset.download').length, count, 'local import does not download again');
  await done(root2);
});

test('Settings reads and changes the native download directory without sending a path from JS', async () => {
  server(); const root = await mount();
  await act(async () => { button('Cài đặt').click(); await flush(); }); await act(flush);
  assert.match(document.querySelector('[role=dialog]').textContent, /D:\\3DS Mood/);
  await act(async () => { button('Chọn thư mục').click(); await flush(); }); await act(flush);
  assert.match(document.querySelector('[role=dialog]').textContent, /E:\\Models/);
  assert.deepEqual(calls.find(c => c.method === 'library.chooseDownloadDirectory').params, { contentDomain: '3dmodels' });
  await done(root);
});

test('Scenes folder can be cancelled or changed independently and is shown again after reopening Settings', async () => {
  server(); downloadDirectory = 'D:\\Models'; sceneDownloadDirectory = 'D:\\Scenes';
  const root = await mount();
  await act(async () => { button('Cài đặt').click(); await flush(); }); await act(flush);
  const chooseScene = () => document.querySelector('[aria-label="Chọn thư mục lưu scene"]');
  cancelDirectoryChoice = true;
  try {
    await act(async () => { chooseScene().click(); await flush(); }); await act(flush);
    assert.match(document.querySelector('[role=dialog]').textContent, /D:\\Scenes/);
  } finally { cancelDirectoryChoice = false; }
  await act(async () => { chooseScene().click(); await flush(); }); await act(flush);
  assert.match(document.querySelector('[role=dialog]').textContent, /E:\\Scenes/);
  assert.match(document.querySelector('[role=dialog]').textContent, /D:\\Models/);
  assert.deepEqual(calls.filter(c => c.method === 'library.chooseDownloadDirectory').at(-1).params, { contentDomain: '3dscenes' });
  await act(async () => { document.querySelector('[aria-label="Đóng cài đặt"]').click(); await flush(); });
  await act(async () => { button('Cài đặt').click(); await flush(); }); await act(flush);
  assert.match(document.querySelector('[role=dialog]').textContent, /E:\\Scenes/);
  await done(root);
});

test('Downloaded models remain visible when the catalog cannot be read and use their persisted metadata', async () => {
  server(); localModels = [{ modelId: id(888), product: { id: id(888), slug: id(888), name: 'Local Chair', category: 'Local', subcategory: '', folderPath: '', folderIds: [], info: { sizeMB: 1, renderers: [], formats: ['max'] } } }];
  globalThis.fetch = async () => { throw new Error('offline'); };
  const root = await mount();
  await act(async () => { button('Đã tải').click(); await flush(); });
  assert.equal(cards().length, 1); assert.match(cards()[0], /Local Chair/);
  assert.equal(button('Import').disabled, false);
  await done(root);
});

test('unknown rights: every card says it cannot verify instead of offering Download or Mua', async () => {
  server(); rights = null; const root = await mount();
  for (const c of cards()) { assert.match(c, /Chưa xác minh được quyền/); assert.doesNotMatch(c, /Download|Mua/); }
  const actions = [...document.querySelectorAll('.group')].map((g) => g.querySelectorAll('button')[2]);
  assert.ok(actions.every((b) => b.disabled), 'the buttons are disabled, not just relabelled');
  const before = calls.filter((c) => c.method === 'asset.import').length;
  await act(async () => { actions[0].click(); await flush(); });
  assert.equal(calls.filter((c) => c.method === 'asset.import').length, before, 'clicking an unverified card downloads nothing');
  await act(async () => { emit('library.offline', { offline: true }); await flush(); });
  assert.match(cards()[0], /Cần Internet để xác minh quyền/);
  assert.match(text(), /Đang offline/);
  await done(root);
});

test('library.updated adds the new model while keeping the search text, the selected model and the current tab', async () => {
  server(); const root = await mount();
  const input = document.querySelector('input[placeholder="Tìm model…"]');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
    setter.call(input, 'sofa'); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); await flush();
  });
  assert.equal(document.querySelectorAll('.group').length, 2);
  await act(async () => { [...document.querySelectorAll('.group')][1].querySelector('button').click(); await flush(); });
  assert.match(text(), /Sofa Two/);
  version = 2;
  await act(async () => { emit('library.updated', { catalogVersion: 2 }); await flush(); });
  await act(flush); await act(flush);
  assert.equal(document.querySelectorAll('.group').length, 3, 'the new "Sofa Three" appeared');
  assert.equal(input.value, 'sofa', 'search text kept');
  await done(root);
});

test('a download error from the host is shown in Vietnamese in the queue', async () => {
  server(); importOutcome = { ok: false }; const root = await mount();
  const download = [...document.querySelectorAll('.group')][1].querySelectorAll('button')[2];
  await act(async () => { download.click(); await flush(); });
  await act(flush); await act(flush);
  assert.match(text(), /chưa có quyền tải model này/);
  importOutcome = { ok: true };
  await done(root);
});

test('the header badge follows the host: ONLINE, then OFFLINE when the host reports it, then ONLINE again', async () => {
  server(); const root = await mount();
  assert.match(document.querySelector('header').textContent, /ONLINE/);
  await act(async () => { emit('library.offline', { offline: true }); await flush(); });
  assert.match(document.querySelector('header').textContent, /OFFLINE/);
  await act(async () => { emit('library.offline', { offline: false }); await flush(); });
  assert.match(document.querySelector('header').textContent, /ONLINE/);
  await done(root);
});

test('changing the search goes back to page 1', async () => {
  server(); const many = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url) === '/api/v1/catalog' ? json({ catalogVersion: 1, models: Array.from({ length: 150 }, (_, i) => ({ id: id(500 + i), name: 'Lamp ' + String(i).padStart(2, '0'), categoryId: id(1), sizeBytes: 1048576, fileType: 'rar', status: 'PUBLISHED' })) }) : many(url, init);
  const root = await mount();
  await act(async () => { document.querySelector('[aria-label="Trang sau"]').click(); await flush(); });
  assert.equal(document.querySelector('[aria-current=page]').textContent, '2', 'second page of 150 models (100 per page)');
  const input = document.querySelector('input[placeholder="Tìm model…"]');
  await act(async () => { const set = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set; set.call(input, 'lamp'); input.dispatchEvent(new dom.window.Event('input', { bubbles: true })); await flush(); });
  assert.equal(document.querySelector('[aria-current=page]').textContent, '1', 'after searching, the grid is not stuck on page 2'); assert.match(text(), /Lamp 00/);
  globalThis.fetch = many;
  await done(root);
});

test('header: target pill lists Max windows, selecting calls host.selectTarget, push updates the pill, Home calls host.focusMax', async () => {
  server(); const root = await mount();
  assert.match(text(), /Connected: Untitled \| 3ds Max 2022/);
  await act(async () => { document.querySelector('[aria-label="Chọn cửa sổ 3ds Max"]').click(); await flush(); });
  await act(async () => { [...document.querySelectorAll('[role=option]')].find((o) => /Living/.test(o.textContent)).click(); await flush(); });
  assert.deepEqual(calls.filter((c) => c.method === 'host.selectTarget').at(-1).params, { id: 't2' });
  assert.match(text(), /Connected: Living_room/);
  current = null;
  await act(async () => { listeners.forEach((f) => f({ data: { event: 'host.targetsChanged', data: targetState() } })); await flush(); });
  assert.match(text(), /Not connected/);
  assert.equal(document.querySelector('[aria-label="Focus 3ds Max"]').disabled, true);
  current = 't1';
  await act(async () => { listeners.forEach((f) => f({ data: { event: 'host.targetsChanged', data: targetState() } })); await flush(); });
  await act(async () => { document.querySelector('[aria-label="Focus 3ds Max"]').click(); await flush(); });
  assert.ok(calls.some((c) => c.method === 'host.focusMax'));
  await done(root);
});

test('the device popup shows the machine code from the host; category filter narrows the grid', async () => {
  server(); const root = await mount();
  await act(async () => { button('Thiết bị').click(); await flush(); });
  assert.match(text(), /MAX-TESTCODE/);
  await act(async () => { document.querySelector('aside [type=checkbox]').click(); await flush(); });
  assert.ok(document.querySelectorAll('.group').length < 3, 'selecting a category narrows the list');
  await done(root);
});


test('device popup: up-to-date plugin says it is the latest and offers no update button', async () => {
  server(); updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false };
  const root = await mount();
  await act(async () => { button('Thiết bị').click(); await flush(); });
  assert.match(document.querySelector('[data-testid=plugin-update]').textContent, /Phiên bản hiện tại là mới nhất \(1\.4\.4\)/);
  assert.equal(document.querySelectorAll('[data-testid=plugin-update] button').length, 0);
  await done(root);
});

test('device popup: a newer release shows "Cập nhật"; applying ends with the restart-Max notice (nothing closes by itself) and sends no URL or path', async () => {
  server(); updateCheck = { current: '1.4.4', latest: '1.5.0', updateAvailable: true }; applyOutcome = { ok: true };
  const root = await mount();
  await act(async () => { button('Thiết bị').click(); await flush(); });
  assert.match(document.querySelector('[data-testid=plugin-update]').textContent, /Có bản mới 1\.5\.0 \(đang dùng 1\.4\.4\)/);
  await act(async () => { button('Cập nhật').click(); await flush(); });
  assert.deepEqual(calls.find(c => c.method === 'host.applyUpdate').params, {});
  assert.match(document.querySelector('[data-testid=plugin-update]').textContent, /Đã cài bản mới\. Hãy đóng và khởi động lại 3ds Max/);
  assert.equal(document.querySelector('[data-testid=plugin-update] button'), null, 'no update button once installed');
  await done(root);
});

test('device popup: cancelling the confirmation returns to the update button; a failure shows the host message and allows retry', async () => {
  server(); updateCheck = { current: '1.4.4', latest: '1.5.0', updateAvailable: true };
  applyOutcome = { ok: false, code: 'UPDATE_CANCELLED', message: 'Đã hủy cập nhật.' };
  const root = await mount();
  await act(async () => { button('Thiết bị').click(); await flush(); });
  await act(async () => { button('Cập nhật').click(); await flush(); });
  assert.ok(button('Cập nhật'), 'back to the update button after cancel');
  assert.ok(!document.querySelector('[role=alert]'), 'cancel is not an error');
  applyOutcome = { ok: false, code: 'UPDATE_INSTALL_FAILED', message: 'Cài bản cập nhật thất bại. Bản hiện tại vẫn dùng được.' };
  await act(async () => { button('Cập nhật').click(); await flush(); });
  assert.match(document.querySelector('[data-testid=plugin-update] [role=alert]').textContent, /Cài bản cập nhật thất bại/);
  assert.ok(button('Thử cập nhật lại'));
  applyOutcome = { ok: true }; updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false };
  await done(root);
});

test('card: hovering the image shows a 550px side popup (25% larger than before); the heart appears on hover only until chosen; Scenes fill a 4:3 frame', async () => {
  const { PluginCard } = await import('./plugin-components.jsx');
  const fav = new Set(); const toggles = [];
  const ctx = () => ({ max: true, entitlements: { allModels: true }, offline: false, local: false, downloadedIds: new Set(), onBuy() {}, onDownloaded() {},
    onFavorite: (pid) => toggles.push(pid), isFavorite: (pid) => fav.has(pid) });
  const product = (over) => ({ id: id(201), name: 'Hover Me', subcategory: 'Chair', thumb: '/previews/small.webp', image: '/previews/large.webp',
    info: { sizeMB: 1, renderers: [], formats: ['max'] }, contentDomain: '3dmodels', ...over });
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  const render = async (p) => { await act(async () => { root.render(<PluginCard p={p} active={false} onOpen={() => {}} ctx={ctx()} />); await flush(); }); };
  const imageButton = () => host.querySelector('.group > button');
  const fire = (el, type) => el.dispatchEvent(new dom.window.MouseEvent(type, { bubbles: true }));

  await render(product());
  assert.equal(document.querySelector('[data-testid="hover-preview"]'), null, 'no popup before hovering');
  await act(async () => { fire(imageButton(), 'mouseover'); await flush(); });
  const popup = document.querySelector('[data-testid="hover-preview"]');
  assert.ok(popup, 'popup shows on hover');
  assert.equal(popup.querySelector('img').getAttribute('src'), '/previews/large.webp', 'the large image');
  assert.equal(popup.textContent, '', 'the popup carries no text');
  assert.ok(parseFloat(popup.style.width) <= 550, 'at most 550px wide');
  await act(async () => { fire(imageButton(), 'mouseout'); await flush(); });
  assert.equal(document.querySelector('[data-testid="hover-preview"]'), null, 'popup closes when the pointer leaves');

  const heart = () => host.querySelector('button[aria-label$="yêu thích"]');
  assert.match(heart().className, /opacity-0/); assert.match(heart().className, /group-hover:opacity-100/, 'not yet favorite: heart only on hover');
  fav.add(id(201)); await render(product());
  assert.doesNotMatch(heart().className, /opacity-0/, 'a favorite heart stays visible');
  assert.ok(heart().querySelector('svg path').getAttribute('d').startsWith('M19 14c1.49'), 'it is a heart icon');
  await act(async () => { heart().click(); await flush(); });
  assert.deepEqual(toggles, [id(201)]);

  assert.match(host.querySelector('img').className, /object-contain/, 'Models keep contain');
  await render(product({ contentDomain: '3dscenes' }));
  assert.match(host.querySelector('img').className, /object-cover/, 'Scenes fill the square');
  await act(async () => { fire(imageButton(), 'mouseover'); await flush(); });
  const scenePopup = document.querySelector('[data-testid="hover-preview"]');
  assert.equal(scenePopup.style.visibility, 'hidden', 'scene popup waits for the real image size');
  const big = scenePopup.querySelector('img');
  Object.defineProperty(big, 'naturalWidth', { value: 1000 }); Object.defineProperty(big, 'naturalHeight', { value: 1500 });
  await act(async () => { big.dispatchEvent(new dom.window.Event('load')); await flush(); });
  const w = parseFloat(scenePopup.style.width), h = parseFloat(scenePopup.style.height);
  assert.equal(scenePopup.style.visibility, '', 'shown once measured');
  assert.ok(Math.abs(w / h - 1000 / 1500) < 0.01, `popup keeps the image ratio (${w}x${h})`);
  assert.ok(Math.max(w, h) <= 720, 'at most 720px on the long side');
  await act(async () => { fire(imageButton(), 'mouseout'); await flush(); });
  await act(() => root.unmount()); host.remove();
});

test('sort offers Mới nhất and Cũ nhất next to the old orders; models without a date go last in both directions', async () => {
  server(); modelDates = { [id(101)]: '2026-03-01T00:00:00.000Z', [id(103)]: '2026-05-01T00:00:00.000Z' }; // Sofa Two has no date
  const root = await mount();
  const select = document.querySelector('select');
  assert.deepEqual([...select.options].map((o) => o.textContent), ['Tên A → Z', 'Mới nhất', 'Cũ nhất'], 'size sorts removed');
  assert.equal(select.value, 'newest', 'the default is Mới nhất');
  const order = () => [...document.querySelectorAll('.group')].map((c) => c.querySelector('.truncate').textContent);
  const choose = async (value) => { await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLSelectElement.prototype, 'value').set.call(select, value); select.dispatchEvent(new dom.window.Event('change', { bubbles: true })); await flush(); }); };
  await choose('newest'); assert.deepEqual(order(), ['Bed One', 'Sofa One', 'Sofa Two']);
  await choose('oldest'); assert.deepEqual(order(), ['Sofa One', 'Bed One', 'Sofa Two']);
  await choose('name'); assert.deepEqual(order(), ['Bed One', 'Sofa One', 'Sofa Two']);
  await done(root);
});

test('category rows have no cube icon before the name (Models and Scenes); the expand arrow stays', async () => {
  server(); cats.push({ id: id(8), parentId: id(1), name: 'Sofas', fullPath: 'Living / Sofas', modelCount: 1 });
  const root = await mount();
  const rows = [...document.querySelectorAll('aside li > div')];
  assert.ok(rows.length >= 2, 'categories are listed');
  const CUBE = 'M12 2 3 7v10';
  for (const row of rows) assert.ok(![...row.querySelectorAll('svg path')].some((p) => p.getAttribute('d').startsWith(CUBE)), 'no cube icon on a category row');
  assert.ok(rows.some((row) => row.querySelector('svg')), 'a parent category still shows its expand arrow');
  await done(root);
});

test('refresh: asks the host to check the server first, shows it is working, ignores clicks meanwhile, then reloads; an offline host still reloads', async () => {
  server(); const base = globalThis.fetch; let catalogLoads = 0;
  globalThis.fetch = async (url, init) => { if (String(url) === '/api/v1/catalog') catalogLoads++; return base(url, init); };
  let release; refreshHold = new Promise((r) => { release = r; });
  const root = await mount();
  const button_ = () => document.querySelector('button[aria-label="Làm mới"]');
  const loadsBefore = catalogLoads;
  await act(async () => { button_().click(); await flush(); });
  assert.equal(calls.filter((c) => c.method === 'library.refresh').length, 1, 'the host is told to check the server');
  assert.equal(button_().disabled, true); assert.equal(button_().getAttribute('aria-busy'), 'true'); assert.equal(button_().title, 'Đang làm mới…');
  assert.match(button_().querySelector('svg').getAttribute('class'), /animate-spin/, 'the icon spins while working');
  assert.equal(catalogLoads, loadsBefore, 'the grid is not reloaded until the host has answered');
  await act(async () => { button_().click(); await flush(); });
  assert.equal(calls.filter((c) => c.method === 'library.refresh').length, 1, 'clicks while refreshing are ignored');
  release(); refreshHold = null;
  await act(async () => { await flush(); await flush(); });
  assert.equal(button_().disabled, false); assert.equal(button_().getAttribute('aria-busy'), 'false');
  assert.doesNotMatch(button_().querySelector('svg').getAttribute('class'), /animate-spin/);
  assert.ok(catalogLoads > loadsBefore, 'the catalog is read again after the host answered');
  // Offline / server unreachable: the refresh call fails, the saved catalog is still reloaded and the button recovers.
  refreshFails = true; const again = catalogLoads;
  await act(async () => { button_().click(); await flush(); await flush(); });
  assert.ok(catalogLoads > again, 'a failed server check still reloads local data'); assert.equal(button_().disabled, false);
  refreshFails = false;
  globalThis.fetch = base;
  await done(root);
});

test('device popup: after an install the host keeps reporting "restart required" (reopening the popup does not offer the update again)', async () => {
  server(); updateCheck = { current: '1.4.4', latest: '1.5.0', updateAvailable: false, restartRequired: true };
  const root = await mount();
  await act(async () => { button('Thiết bị').click(); await flush(); });
  const section = () => document.querySelector('[data-testid=plugin-update]');
  assert.match(section().textContent, /Đã cài bản mới. Hãy đóng và khởi động lại 3ds Max/);
  assert.equal(section().querySelector('button'), null, 'no update button while a restart is pending');
  // The host can also answer an apply with the same state (e.g. a second click racing the first).
  updateCheck = { current: '1.4.4', latest: '1.5.0', updateAvailable: true }; applyOutcome = { ok: false, code: 'UPDATE_RESTART_REQUIRED', message: 'Đã cài bản mới.' };
  await act(async () => { document.querySelector('[aria-label="Đóng thiết bị"]').click(); await flush(); button('Thiết bị').click(); await flush(); });
  await act(async () => { button('Cập nhật').click(); await flush(); });
  assert.match(section().textContent, /Hãy đóng và khởi động lại 3ds Max/);
  assert.equal(document.querySelector('[role=alert]'), null, 'it is not shown as an error');
  applyOutcome = { ok: true }; updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false };
  await done(root);
});

test('folder picker: shows the model image and name on the left, the folder list on the right, on the plain dark panel', async () => {
  const { FavoriteFolderDialog } = await import('./FavoriteFolders.jsx');
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  const product = { id: id(301), name: 'Living room', image: '/previews/large.webp', thumb: '/previews/small.webp', contentDomain: '3dscenes' };
  await act(async () => { root.render(<FavoriteFolderDialog product={product} folders={[{ id: id(302), name: 'Phòng khách', contentDomain: '3dscenes' }]} onAssign={async () => {}} onCreate={async () => id(303)} onClose={() => {}} />); await flush(); });
  const left = document.querySelector('[data-testid=favorite-preview]');
  assert.equal(left.querySelector('img').getAttribute('src'), '/previews/large.webp', 'the large image of the item being favorited');
  assert.equal(left.textContent, 'Living room', 'its name sits under the image, read-only');
  assert.equal(left.querySelector('input'), null);
  const dialog = document.querySelector('[role=dialog]');
  assert.ok(!left.contains(dialog.querySelector('input[type=search]')), 'the folder search is on the other side');
  assert.deepEqual([...dialog.querySelectorAll('input[type=radio]')].map((r) => r.parentElement.textContent), ['Default', 'Phòng khách']);
  assert.equal(dialog.style.background, '', 'no gradient, plain bg-panel like Settings');
  assert.match(dialog.querySelector('h2').className, /text-white/, 'the title is white');
  assert.ok([...dialog.querySelectorAll('button')].some((b) => b.textContent.includes('Tạo thư mục mới')) && [...dialog.querySelectorAll('button')].some((b) => b.textContent === 'Thêm'));
  await act(() => root.unmount()); host.remove();
});

test('first run with the VPS down: clear message + "Thử lại" loads the catalog; preview progress shows a bar', async () => {
  server(); const base = globalThis.fetch; let down = true;
  globalThis.fetch = async (url) => {
    if (down && String(url).startsWith('/api/v1/')) return json({ error: { code: 'SERVER_UNAVAILABLE' } }, 503);
    return base(url);
  };
  const root = await mount();
  assert.match(document.querySelector('[role="alert"]').textContent, /Internet/);
  assert.equal(cards().length, 0);
  down = false;
  await act(async () => { button('Thử lại').click(); await flush(); });
  await act(flush); await act(flush);
  assert.equal(cards().length, 3); assert.equal(document.querySelector('[role="alert"]'), null);
  await act(async () => { emit('library.previewProgress', { done: 3, total: 12 }); await flush(); });
  const bar = document.querySelector('[role="progressbar"]');
  assert.equal(bar.getAttribute('aria-valuenow'), '3'); assert.equal(bar.getAttribute('aria-valuemax'), '12');
  assert.match(text(), /3\/12/);
  await act(async () => { emit('library.previewProgress', { done: 12, total: 12 }); await flush(); });
  assert.equal(document.querySelector('[role="progressbar"]'), null);
  globalThis.fetch = base; await done(root);
});

test('Scenes isolates the mixed online catalog, category tree and persisted downloads from Models', async () => {
  server();
  const baseFetch = globalThis.fetch;
  cats.push({ id: id(9), name: 'Interior', fullPath: 'Interior', contentDomain: '3dscenes', modelCount: 1 });
  globalThis.fetch = async (url, ...args) => {
    const result = await baseFetch(url, ...args);
    if (String(url) !== '/api/v1/catalog') return result;
    const catalog = await result.json();
    catalog.models.push({ id: id(109), name: 'Apartment Scene', contentDomain: '3dscenes', categoryId: id(9), status: 'PUBLISHED' });
    return json(catalog);
  };
  localModels = [{ modelId: id(101) }, { modelId: id(109), product: { id: id(109), slug: id(109), name: 'Apartment Scene', contentDomain: '3dscenes', info: { renderers: [], formats: [] } } }];
  const root = await mount();
  assert.equal(cards().length, 3);
  assert.doesNotMatch(document.querySelector('aside').textContent, /Interior/);
  await act(async () => { button('Scenes').click(); await flush(); });
  assert.equal(cards().length, 1);
  assert.match(cards()[0], /Apartment Scene/);
  assert.match(document.querySelector('aside').textContent, /Interior/);
  assert.doesNotMatch(document.querySelector('aside').textContent, /Bedroom/);
  await act(async () => { document.querySelectorAll('main > div button')[1].click(); await flush(); });
  assert.equal(cards().length, 1);
  assert.match(cards()[0], /Apartment Scene/);
  await act(async () => { button('Models').click(); await flush(); });
  assert.equal(cards().length, 1);
  assert.match(cards()[0], /Sofa One/);
  await done(root);
});

test('favorites: a heart on every card opens the folder picker; Thêm puts the model in Default; the heart then removes it at once', async () => {
  server(); const root = await mount();
  const heart = (card) => card.querySelector('button[aria-label$="yêu thích"]');
  const groups = () => [...document.querySelectorAll('.group')];
  assert.equal(groups().length, 3); assert.ok(groups().every((g) => heart(g)), 'every card has a heart');
  assert.equal(button('Yêu thích').textContent, 'Yêu thích', 'no count while empty');
  await act(async () => { heart(groups()[1]).click(); await flush(); });
  assert.ok(document.querySelector('[role=dialog]'), 'an unfavorited heart opens the folder picker');
  assert.equal(calls.filter((c) => c.method.startsWith('library.set')).length, 0, 'nothing is saved before confirming');
  await act(async () => { button('Thêm').click(); await flush(); });
  assert.deepEqual(calls.filter((c) => c.method === 'library.setFavoriteFolder').map((c) => c.params), [{ modelId: id(101), folderId: 'default' }]);
  assert.equal(document.querySelector('[role=dialog]'), null, 'the picker closes');
  assert.equal(button('Yêu thích (1)').textContent, 'Yêu thích (1)');
  assert.equal(heart(groups()[1]).getAttribute('aria-pressed'), 'true');
  await act(async () => { button('Yêu thích (1)').click(); await flush(); });
  assert.equal(groups().length, 1); assert.match(groups()[0].textContent, /Sofa One/);
  await act(async () => { heart(groups()[0]).click(); await flush(); });
  assert.equal(document.querySelector('[role=dialog]'), null, 'a favorited heart does not open the picker');
  assert.deepEqual(calls.filter((c) => c.method === 'library.setFavorite').map((c) => c.params), [{ modelId: id(101), favorite: false }]);
  assert.deepEqual(favoriteIds, []); assert.equal(groups().length, 0); assert.match(text(), /Chưa có model yêu thích/);
  await done(root);
});

test('favorite folders: create from the picker, choose it, filter by chip, rename, delete un-favorites its models; Default is fixed', async () => {
  server(); const root = await mount();
  const groups = () => [...document.querySelectorAll('.group')];
  const heart = (card) => card.querySelector('button[aria-label$="yêu thích"]');
  const type = async (el, value) => { await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); await flush(); }); };
  const dialog = () => document.querySelector('[role=dialog]');

  // Sofa One -> new folder "Phòng khách" (created inside the picker, auto-selected).
  await act(async () => { heart(groups()[1]).click(); await flush(); });
  assert.deepEqual([...dialog().querySelectorAll('input[type=radio]')].map(r => r.parentElement.textContent), ['Default'], 'Default is always offered');
  await act(async () => { [...dialog().querySelectorAll('button')].find(b => b.textContent.includes('Tạo thư mục mới')).click(); await flush(); });
  await type(dialog().querySelector('input[aria-label="Tên thư mục"]'), '  Phòng khách ');
  await act(async () => { [...dialog().querySelectorAll('button')].find(b => b.textContent === 'Tạo').click(); await flush(); });
  assert.deepEqual(calls.find(c => c.method === 'library.createFavoriteFolder').params, { name: 'Phòng khách', contentDomain: '3dmodels' });
  assert.equal(dialog().querySelector('input[type=radio]:checked').parentElement.textContent, 'Phòng khách', 'the new folder is selected');
  await act(async () => { button('Thêm').click(); await flush(); });
  assert.deepEqual(calls.filter(c => c.method === 'library.setFavoriteFolder').at(-1).params, { modelId: id(101), folderId: id_(500) });

  // Sofa Two -> Default. The Yêu thích tab filters by chip.
  await act(async () => { heart(groups()[2]).click(); await flush(); });
  await act(async () => { button('Thêm').click(); await flush(); });
  await act(async () => { button('Yêu thích (2)').click(); await flush(); });
  const chips = () => [...document.querySelectorAll('[data-testid=favorite-folders] [aria-pressed]')].map(c => c.textContent);
  assert.deepEqual(chips(), ['Tất cả (2)', 'Default (1)', 'Phòng khách (1)']);
  assert.equal(groups().length, 2);
  await act(async () => { button('Phòng khách (1)').click(); await flush(); });
  assert.equal(groups().length, 1); assert.match(groups()[0].textContent, /Sofa One/);
  await act(async () => { button('Default (1)').click(); await flush(); });
  assert.equal(groups().length, 1); assert.match(groups()[0].textContent, /Sofa Two/);
  assert.equal(button('Đổi tên'), undefined, 'Default cannot be renamed'); assert.equal(button('Xóa thư mục'), undefined, 'Default cannot be deleted');

  // Rename, then delete: the folder's model leaves the favorites, the Default one stays.
  await act(async () => { button('Phòng khách (1)').click(); await flush(); });
  await act(async () => { button('Đổi tên').click(); await flush(); });
  await type(document.querySelector('[data-testid=favorite-folders] input[aria-label="Tên thư mục"]'), 'Sảnh');
  await act(async () => { button('Lưu').click(); await flush(); });
  assert.deepEqual(calls.find(c => c.method === 'library.renameFavoriteFolder').params, { folderId: id_(500), name: 'Sảnh' });
  assert.ok(button('Sảnh (1)'));
  await act(async () => { button('Xóa thư mục').click(); await flush(); });
  assert.match(document.querySelector('[role=alertdialog]').textContent, /1 model trong đó sẽ bị bỏ yêu thích/);
  assert.equal(calls.some(c => c.method === 'library.deleteFavoriteFolder'), false, 'asks before deleting');
  await act(async () => { button('Xóa').click(); await flush(); });
  assert.deepEqual(favoriteIds, [id(102)], 'only the Default model stays a favorite');
  assert.deepEqual(chips(), ['Tất cả (1)', 'Default (1)'], 'the filter falls back to the remaining chips');
  assert.equal(groups().length, 1); assert.match(groups()[0].textContent, /Sofa Two/);
  await done(root);
});

test('favorite folders: a refused name shows the native message and keeps the picker open; the picker offers search', async () => {
  server(); const root = await mount();
  folders = [{ id: id_(600), name: 'Ghế', contentDomain: '3dmodels' }];
  const groups = () => [...document.querySelectorAll('.group')];
  const type = async (el, value) => { await act(async () => { Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set.call(el, value); el.dispatchEvent(new dom.window.Event('input', { bubbles: true })); await flush(); }); };
  // Reload so the hook reads the preset folder.
  await act(() => root.unmount()); const second = await mount();
  await act(async () => { groups()[0].querySelector('button[aria-label$="yêu thích"]').click(); await flush(); });
  const dialog = () => document.querySelector('[role=dialog]');
  assert.deepEqual([...dialog().querySelectorAll('input[type=radio]')].map(r => r.parentElement.textContent), ['Default', 'Ghế']);
  await type(dialog().querySelector('input[type=search]'), 'gh');
  assert.deepEqual([...dialog().querySelectorAll('input[type=radio]')].map(r => r.parentElement.textContent), ['Ghế'], 'search narrows the folders');
  await act(async () => { [...dialog().querySelectorAll('button')].find(b => b.textContent.includes('Tạo thư mục mới')).click(); await flush(); });
  await type(dialog().querySelector('input[aria-label="Tên thư mục"]'), 'GHẾ');
  await act(async () => { [...dialog().querySelectorAll('button')].find(b => b.textContent === 'Tạo').click(); await flush(); });
  assert.match(dialog().querySelector('[role=alert]').textContent, /Đã có thư mục tên này/);
  assert.ok(dialog(), 'the picker stays open after a refusal');
  await act(async () => { dialog().querySelector('button[aria-label="Đóng"]').click(); await flush(); });
  assert.equal(dialog(), null, 'closes without saving');
  assert.equal(calls.some(c => c.method === 'library.setFavoriteFolder'), false);
  await done(second);
});

test('favorites survive remount, are scoped to the current Models/Scenes tab, and a failed save rolls back with a message', async () => {
  server(); favoriteIds = [id(101)]; const root = await mount();
  assert.equal(button('Yêu thích (1)').textContent, 'Yêu thích (1)', 'loaded from the native index');
  await act(async () => { button('Scenes').click(); await flush(); });
  assert.equal(button('Yêu thích').textContent, 'Yêu thích', 'a Model favorite is not counted in Scenes');
  await act(async () => { button('Models').click(); await flush(); });
  failFavorite = true;
  const card = [...document.querySelectorAll('.group')][1]; // Sofa One, the favorite: un-favoriting fails and rolls back
  await act(async () => { card.querySelector('button[aria-label$="yêu thích"]').click(); await flush(); });
  await act(flush);
  assert.match(document.querySelector('[role="alert"]').textContent, /Không lưu được yêu thích/);
  assert.equal(button('Yêu thích (1)').textContent, 'Yêu thích (1)', 'failed save is rolled back');
  await done(root);
});

test('update notice: a newer release is downloaded and installed by itself (no click, no URL/path) and the notice sits above the queue', async () => {
  server(); calls.length = 0; updateCheck = { current: '1.4.4', latest: '1.5.0', updateAvailable: true }; applyOutcome = { ok: true };
  const root = await mount(); await act(async () => { await flush(); await flush(); });
  const apply = calls.filter(c => c.method === 'host.applyUpdate');
  assert.equal(apply.length, 1, 'applied once without any click');
  assert.deepEqual(apply[0].params, {});
  const notice = document.querySelector('[data-testid=update-notice]');
  assert.match(notice.textContent, /Đã cài bản mới 1\.5\.0/);
  assert.equal(notice.nextElementSibling.textContent.includes('Hàng đợi'), true, 'notice is directly above the queue');
  updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false };
  await done(root);
});

test('update notice: nothing is shown when up to date; a failed install shows the host message and does not crash', async () => {
  server(); calls.length = 0; updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false };
  let root = await mount(); await act(async () => { await flush(); });
  assert.equal(document.querySelector('[data-testid=update-notice]'), null);
  assert.equal(calls.filter(c => c.method === 'host.applyUpdate').length, 0, 'no apply when already latest');
  await done(root);
  updateCheck = { current: '1.4.4', latest: '1.5.0', updateAvailable: true };
  applyOutcome = { ok: false, code: 'UPDATE_INSTALL_FAILED', message: 'Cài bản cập nhật thất bại. Bản hiện tại vẫn dùng được.' };
  root = await mount(); await act(async () => { await flush(); await flush(); });
  assert.match(document.querySelector('[data-testid=update-notice][role=alert]').textContent, /Cài bản cập nhật thất bại/);
  applyOutcome = { ok: true }; updateCheck = { current: '1.4.4', latest: '1.4.4', updateAvailable: false };
  await done(root);
});

test('drag to Max: only a downloaded card is draggable; dragstart is cancelled and the host gets just the model id (never a path)', async () => {
  server(); calls.length = 0; localModels = [{ modelId: id(101) }];
  const root = await mount();
  const all = [...document.querySelectorAll('.group')];
  const downloaded = all.find(c => /Đã tải/.test(c.textContent));
  const notDownloaded = all.find(c => !/Đã tải/.test(c.textContent));
  assert.ok(downloaded && notDownloaded, 'one downloaded and one not downloaded card');
  assert.equal(notDownloaded.getAttribute('draggable'), null, 'a card that is not downloaded cannot be dragged');
  assert.equal(downloaded.getAttribute('draggable'), 'true');
  const event = new dom.window.Event('dragstart', { bubbles: true, cancelable: true });
  await act(async () => { downloaded.dispatchEvent(event); await flush(); });
  assert.equal(event.defaultPrevented, true, 'the browser drag is cancelled (the host starts the real file drag)');
  const drag = calls.filter(c => c.method === 'library.beginDrag');
  assert.deepEqual(drag.map(c => c.params), [{ modelId: id(101) }]);
  await done(root);
});

test('grid zoom: + removes one column, − adds one; a page is always cols × 10 (full last row); new page scrolls to top; reopening is 10 × 10', async () => {
  server(); const many = globalThis.fetch;
  globalThis.fetch = async (url, init) => String(url) === '/api/v1/catalog' ? json({ catalogVersion: 1, models: Array.from({ length: 250 }, (_, i) => ({ id: id(700 + i), name: 'Lamp ' + String(i).padStart(3, '0'), categoryId: id(1), sizeBytes: 1048576, fileType: 'rar', status: 'PUBLISHED' })) }) : many(url, init);
  let root = await mount();
  const grid = () => document.querySelector('.group').parentElement;
  const zoom = (label) => document.querySelector(`[aria-label="${label}"]`);
  const count = () => document.querySelectorAll('.group').length;
  assert.equal(grid().style.getPropertyValue('--cols'), '10'); assert.equal(count(), 100, 'default 10 × 10');
  await act(async () => { zoom('Phóng to ô').click(); });
  assert.equal(grid().style.getPropertyValue('--cols'), '9'); assert.equal(count(), 90, '9 columns × 10 rows: no half-empty last row');
  await act(async () => { zoom('Thu nhỏ ô').click(); }); await act(async () => { zoom('Thu nhỏ ô').click(); });
  assert.equal(grid().style.getPropertyValue('--cols'), '11'); assert.equal(count(), 110);
  for (let i = 0; i < 10; i++) await act(async () => { zoom('Thu nhỏ ô').click(); });
  assert.equal(grid().style.getPropertyValue('--cols'), '16'); assert.ok(zoom('Thu nhỏ ô').disabled, 'max 16 columns');
  const scroller = grid().parentElement; scroller.scrollTop = 500;
  await act(async () => { document.querySelector('[aria-label="Trang sau"]').click(); await flush(); });
  assert.equal(document.querySelector('[aria-current=page]').textContent, '2'); assert.equal(scroller.scrollTop, 0, 'next page starts at the top');
  await done(root);
  root = await mount();
  assert.equal(grid().style.getPropertyValue('--cols'), '10', 'reopening (F5) is back to 10 × 10');
  globalThis.fetch = many;
  await done(root);
});

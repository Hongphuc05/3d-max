// P4.4: giao dien plugin (UI-1: bo cuc 3 cot, loc cay, tim, sap xep, phan trang, tab Online / Đã tải) tren du lieu v3.
// Khong co tai khoan, khong co man license: thiet bi + quyen do may chu quyet dinh (xem usePluginCatalog / v3-catalog).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Filters } from './components.jsx';
import { Pagination } from './Pagination.jsx';
import { matchesCategory } from './catalog-view.js';
import { HostBar } from './HostBar.jsx';
import { Icon } from './icons.jsx';
import { applyPluginUpdate, checkPluginUpdate, getHostInfo, getLibraryStatus, isMaxHost, refreshLibrary } from './integrations/3dsmax/bridge.js';
import { BuyLibrary, DEFAULT_COLS, GRID_ROWS, GridZoom, gridClass, PluginCard, resizeGrid } from './plugin-components.jsx';
import OrderDialog from './OrderDialog.jsx';
import { Queue } from './Queue.jsx';
import { UpdateNotice } from './UpdateNotice.jsx';
import { useJobs } from './queue.js';
import { owns } from './v3-catalog.js';
import { usePluginCatalog } from './usePluginCatalog.js';
import { downloadedProducts, useDownloadedLibrary } from './useDownloadedLibrary.js';
import { DEFAULT_FOLDER, useFavorites } from './useFavorites.js';
import { FavoriteFolderBar, FavoriteFolderDialog } from './FavoriteFolders.jsx';
import PluginSettings from './PluginSettings.jsx';
import ImportOptionsDialog from './ImportOptionsDialog.jsx';

// Tab Da tai xep theo luc tai (downloadedAt); con lai theo ngay model. Chua co ngay luon xep cuoi.
const stamp = (p) => { const t = Date.parse(p.downloadedAt ?? p.modifiedAt); return Number.isFinite(t) ? t : null; };
const byDate = (direction) => (a, b) => {
  const x = stamp(a), y = stamp(b);
  if (x === null || y === null) return x === y ? a.name.localeCompare(b.name) : x === null ? 1 : -1;
  return direction * (y - x) || a.name.localeCompare(b.name);
};
export const SORTS = {
  name: ['Tên A → Z', (a, b) => a.name.localeCompare(b.name)],
  newest: ['Mới nhất', byDate(1)],
  oldest: ['Cũ nhất', byDate(-1)],
};

// phase: checking | latest | available | applying | installed (cai xong, cho nguoi dung tu khoi dong lai Max) | error | failed. Kiem tra moi lan mo popup (tru luc dang cap nhat).
function UpdateSection() {
  const [phase, setPhase] = useState('checking');
  const [info, setInfo] = useState({});
  const [pct, setPct] = useState(null);
  const [message, setMessage] = useState('');
  const check = () => {
    setPhase('checking');
    return checkPluginUpdate().then(
      (r) => { setInfo({ current: r.current, latest: r.latest }); setPhase(r.restartRequired ? 'installed' : r.updateAvailable ? 'available' : 'latest'); },
      () => setPhase('error'));
  };
  useEffect(() => { check(); }, []);
  const apply = async () => {
    setPhase('applying'); setPct(null); setMessage('');
    try {
      await applyPluginUpdate(({ receivedBytes, totalBytes }) => setPct(totalBytes ? Math.min(100, Math.round(receivedBytes * 100 / totalBytes)) : null));
      setPhase('installed');
    } catch (e) {
      if (e.code === 'UPDATE_CANCELLED') return setPhase('available');
      if (e.code === 'UPDATE_NOT_NEEDED') return check();
      if (e.code === 'UPDATE_RESTART_REQUIRED') return setPhase('installed');
      setMessage(e.message || 'Cập nhật thất bại.'); setPhase('failed');
    }
  };
  const button = 'mt-2 w-full rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:brightness-110';
  return (
    <div className="mt-3 border-t border-line pt-3" data-testid="plugin-update">
      <div className="font-mono text-[10px] tracking-wider text-mute">PHIÊN BẢN</div>
      {phase === 'checking' && <p className="mt-1 text-xs text-mute">Đang kiểm tra phiên bản…</p>}
      {phase === 'latest' && <p className="mt-1 text-xs">Phiên bản hiện tại là mới nhất{info.current ? ` (${info.current})` : ''}.</p>}
      {phase === 'available' && <>
        <p className="mt-1 text-xs">Có bản mới <b>{info.latest}</b>{info.current ? ` (đang dùng ${info.current})` : ''}.</p>
        <button onClick={apply} className={button}>Cập nhật</button>
      </>}
      {phase === 'applying' && <p className="mt-1 text-xs text-mute" role="status">{pct === null ? 'Đang chuẩn bị bản cập nhật…' : pct < 100 ? `Đang tải bản cập nhật… ${pct}%` : 'Đang cài đặt…'}</p>}
      {phase === 'installed' && <p className="mt-1 text-xs" role="status">Đã cài bản mới. Hãy đóng và khởi động lại 3ds Max để dùng bản mới.</p>}
      {phase === 'error' && <>
        <p className="mt-1 text-xs text-mute">Không kiểm tra được phiên bản.</p>
        <button onClick={check} className={button}>Thử lại</button>
      </>}
      {phase === 'failed' && <>
        <p className="mt-1 text-xs text-red-400" role="alert">{message}</p>
        <button onClick={apply} className={button}>Thử cập nhật lại</button>
      </>}
    </div>
  );
}

// Mot muc dieu huong tren header: glyph/icon + nhan nho, muc dang chon to mau thuong hieu.
// glyph: slot thay the duoc (ReactNode); khong truyen thi dung icon SVG theo ten.
export function NavButton({ icon, glyph, label, active = false, onClick }) {
  return (
    <button onClick={onClick} aria-pressed={active} title={label}
      className={'flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[10px] transition ' + (active ? 'text-brand' : 'text-mute hover:bg-raised hover:text-fg')}>
      {glyph ?? <Icon name={icon} className="size-5" />}{label}
    </button>
  );
}

// Slot icon cho tab Models/Scenes: thay bang <img src=...> khi khach gui icon rieng.
const BigGlyph = ({ children = '3D' }) => <span className="text-2xl font-black leading-none">{children}</span>;
export const DOMAIN_GLYPH = { '3dmodels': <BigGlyph />, '3dscenes': <BigGlyph /> };

// Popup thong tin thiet bi (cung kieu popup Cai dat).
function DeviceDialog({ max, onClose }) {
  const [machineCode, setMachineCode] = useState(null);
  const [version, setVersion] = useState(null);
  useEffect(() => {
    if (!max) return;
    getLibraryStatus().then((s) => setMachineCode(s?.machineCode ?? null), () => setMachineCode(null));
    getHostInfo().then((i) => setVersion(i?.pluginVersion ?? null), () => setVersion(null));
  }, [max]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-labelledby="device-title" className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-lg border border-line bg-panel p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3"><h2 id="device-title" className="text-lg font-bold">Thiết bị</h2><button onClick={onClose} aria-label="Đóng thiết bị" className="rounded border border-line px-3 py-1">Đóng</button></div>
        <div className="font-mono text-[10px] tracking-wider text-mute">MÃ MÁY</div>
        <p className="break-all rounded border border-line bg-base p-3 font-mono text-xs">{machineCode || (max ? 'Đang đọc…' : 'Chỉ có trong plugin 3ds Max')}</p>
        {max && <div><div className="font-mono text-[10px] tracking-wider text-mute">PHIÊN BẢN PLUGIN</div><p className="mt-1 font-mono text-xs">{version || 'Đang đọc…'}</p></div>}
        <p className="font-mono text-[10px] text-mute">Quyền tải gắn với thiết bị này. Không cần tài khoản.</p>
        {max && <UpdateSection />}
      </section>
    </div>
  );
}

export default function PluginApp({ orderPollMs }) {
  const [contentDomain, setContentDomain] = useState("3dmodels");
  const [subs, setSubs] = useState(() => new Set());
  const [text, setText] = useState('');
  const [sort, setSort] = useState('newest'); // mac dinh: model moi nhat len dau
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState('online');
  const [activeId, setActiveId] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [buying, setBuying] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [folderFilter, setFolderFilter] = useState('all');
  const [picking, setPicking] = useState(null);
  const [cols, setCols] = useState(DEFAULT_COLS);
  const pageSize = cols * GRID_ROWS;
  const scroller = useRef(null);
  const { products: allProducts, tree: allTree, state, error, offline, progress, entitlements } = usePluginCatalog(reloadKey);
  const products = useMemo(() => allProducts.filter(p => (p.contentDomain || "3dmodels") === contentDomain), [allProducts, contentDomain]);
  const tree = useMemo(() => allTree.filter(c => (c.contentDomain || "3dmodels") === contentDomain), [allTree, contentDomain]);
  const jobs = useJobs();
  const max = isMaxHost();
  const completed = jobs.filter(j => j.status === 'done').length;
  const downloads = useDownloadedLibrary(reloadKey, completed);
  const downloadedIds = useMemo(() => new Set(downloads.models.map(m => m.modelId)), [downloads.models]);
  const favorites = useFavorites();
  // Tim da yeu thich -> bo yeu thich ngay. Chua yeu thich -> mo bang chon thu muc (doi thu muc: bo yeu thich roi yeu thich lai).
  const onFavorite = useCallback((id) => {
    if (favorites.isFavorite(id)) favorites.remove(id);
    else setPicking(allProducts.find((p) => p.id === id) ?? null);
  }, [favorites.isFavorite, favorites.remove, allProducts]);
  const ctx = useMemo(() => ({ max, entitlements, offline, local: tab === 'done', downloadedIds,
    onBuy: () => setBuying(true), onDownloaded: () => setTab('done'),
    ...(max ? { onFavorite, isFavorite: favorites.isFavorite } : {}) }), [max, entitlements, offline, tab, downloadedIds, onFavorite, favorites.ids]);

  // Chon model theo id (khong giu doi tuong cu): khi catalog tu lam moi, panel chi tiet cap nhat theo ban moi hoac dong neu model da bi go.
  const licensed = owns(entitlements);
  const mine = useMemo(() => downloadedProducts(downloads.models, allProducts).filter(p => (p.contentDomain || "3dmodels") === contentDomain), [downloads.models, allProducts, contentDomain]);
  const liked = useMemo(() => products.filter(p => favorites.ids.has(p.id.toLowerCase())), [products, favorites.ids]);
  const domainFolders = useMemo(() => favorites.folders.filter(f => f.contentDomain === contentDomain), [favorites.folders, contentDomain]);
  // Bo loc thu muc con hieu luc: thu muc vua bi xoa hoac thuoc loai khac thi quay ve "Tat ca".
  const folder = folderFilter === 'all' || folderFilter === DEFAULT_FOLDER || domainFolders.some(f => f.id === folderFilter) ? folderFilter : 'all';
  const folderCounts = useMemo(() => {
    const counts = { all: liked.length };
    for (const p of liked) { const key = favorites.assignments[p.id.toLowerCase()] ?? DEFAULT_FOLDER; counts[key] = (counts[key] ?? 0) + 1; }
    return counts;
  }, [liked, favorites.assignments]);
  const likedShown = useMemo(() => folder === 'all' ? liked : liked.filter(p => (favorites.assignments[p.id.toLowerCase()] ?? DEFAULT_FOLDER) === folder), [liked, folder, favorites.assignments]);
  const listReady = tab === 'done' || state === 'ready';
  const rows = useMemo(() => {
    const needle = text.trim().toLowerCase();
    return (tab === 'online' ? products : tab === 'fav' ? likedShown : mine)
      .filter((p) => matchesCategory(p, subs) && (!needle || p.name.toLowerCase().includes(needle)))
      .sort(SORTS[sort][1]);
  }, [products, mine, likedShown, tab, subs, text, sort]);

  useEffect(() => setPage(1), [tab, subs, text, sort, contentDomain, folder]);
  function selectDomain(domain) { setContentDomain(domain); setSubs(new Set()); setActiveId(null); setText(""); setPage(1); }
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  useEffect(() => setPage((previous) => Math.min(previous, pages)), [pages]);
  const view = rows.slice((page - 1) * pageSize, page * pageSize);
  // Sang trang khac (hoac doi so cot) -> ve dau luoi.
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [page, cols]);
  const activeJobs = jobs.filter((j) => j.status === 'queued' || j.status === 'running').length;

  // Lam moi: trong 3ds Max hoi may chu co catalog moi khong (host moi chi tu hoi moi 5 phut), roi doc lai du lieu cuc bo.
  // Offline/loi mang: giu du lieu da luu (trang thai offline do host bao), van doc lai nhu cu.
  const refresh = async () => {
    if (max) { try { await refreshLibrary(); } catch { /* keep the saved catalog */ } }
    setReloadKey((k) => k + 1);
  };

  const tabBtn = (k, label, icon) => (
    <button onClick={() => setTab(k)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-md px-4 font-mono text-xs font-bold ${tab === k ? 'bg-accent text-accent-ink' : 'border border-line text-mute hover:text-fg'}`}>{icon && <Icon name={icon} className="size-3.5" filled />}{label}</button>
  );

  return (
    <div className="flex h-screen flex-col">
      <HostBar nav={<>
        {[["3dmodels", "Models"], ["3dscenes", "Scenes"]].map(([domain, label]) => <NavButton key={domain} glyph={DOMAIN_GLYPH[domain]} label={label} active={contentDomain === domain} onClick={() => selectDomain(domain)} />)}
        {max && <NavButton icon="settings" label="Cài đặt" onClick={() => setSettingsOpen(true)} />}
        <NavButton icon="user" label="Thiết bị" active={deviceOpen} onClick={() => setDeviceOpen(true)} />
      </>} reloadKey={reloadKey} onRefresh={refresh} apiStatus={max ? (offline ? 'down' : 'ok') : null} />
      {offline && <div role="status" className="border-b border-warn/40 bg-warn/10 px-3 py-1 font-mono text-[11px] text-warn">Đang offline — hiển thị catalog đã lưu trên máy. Cần Internet để tải model.</div>}
      {max && entitlements && !licensed && !offline && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/40 bg-accent/10 px-3 py-2 text-sm">
          <span>Thiết bị này chưa có license thư viện — các model đang bị khóa.</span><BuyLibrary ctx={ctx} className="!w-auto px-4" />
        </div>
      )}
      {progress && (
        <div role="status" className="border-b border-line px-3 py-1 font-mono text-[11px] text-mute">
          Đang tải ảnh xem trước {progress.done}/{progress.total}…
          <div role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} className="mt-1 h-1 overflow-hidden rounded bg-raised">
            <div className="h-full bg-accent" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className={`${drawer ? 'fixed inset-0 z-30 bg-black/60' : 'hidden'} lg:static lg:z-auto lg:block lg:bg-transparent`} onClick={() => setDrawer(false)}>
          <aside className="flex h-full w-72 flex-col border-r border-line bg-panel lg:w-48" onClick={(e) => e.stopPropagation()}>
            <div className="min-h-0 flex-1 overflow-auto">
              <Filters categories={tree} subs={subs} setSubs={setSubs} renderers={new Set()} setRenderers={() => {}} rendererOptions={[]} />
            </div>
            {max && <UpdateNotice />}
            {max && <Queue />}
          </aside>
        </div>

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
            {tabBtn('online', 'Online')}
            {tabBtn('done', `Đã tải${mine.length ? ` (${mine.length})` : ''}`)}
            {max && tabBtn('fav', `Yêu thích${liked.length ? ` (${liked.length})` : ''}`, 'heart')}
            <label className="flex h-8 min-w-32 flex-1 items-center gap-2 rounded-md border border-line bg-panel px-3 focus-within:border-white">
              <Icon name="search" className="size-3.5 text-mute" />
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Tìm model…" className="w-full bg-transparent text-sm outline-none placeholder:text-mute" />
            </label>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-8 rounded-md border border-line bg-panel px-2 font-mono text-xs outline-none focus:border-white">
              {Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <GridZoom cols={cols} onCols={(n) => resizeGrid(setCols, setPage, cols, n)} />
            <button onClick={() => setDrawer(true)} className="flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-xs text-mute hover:text-fg lg:hidden">
              <Icon name="filter" className="size-3.5" />Lọc{subs.size ? ` (${subs.size})` : ''}
              {max && activeJobs > 0 && <span className="text-brand">· {activeJobs} đang tải</span>}
            </button>
          </div>

          {max && tab === 'fav' && (
            <div className="pt-2">
              <FavoriteFolderBar folders={domainFolders} counts={folderCounts} active={folder} onSelect={setFolderFilter}
                onCreate={(name) => favorites.createFolder(name, contentDomain)} onRename={favorites.renameFolder} onDelete={favorites.deleteFolder} />
            </div>
          )}

          <div ref={scroller} className="min-h-0 flex-1 overflow-y-scroll pl-3 pr-[100px] pb-3">
            {tab === 'done' && downloads.error && <p role="alert" className="py-3 text-sm text-danger">{downloads.error}</p>}
            {favorites.error && <p role="alert" className="py-3 text-sm text-danger">{favorites.error}</p>}
            {tab !== 'done' && state === 'error' && (
              <div role="alert" className="mx-auto mt-16 max-w-md rounded-md border border-danger/40 bg-danger/10 p-4 text-center font-mono text-xs text-danger">
                <p>{error}</p>
                <button onClick={() => setReloadKey((k) => k + 1)} className="mt-3 rounded-md bg-accent px-4 py-1.5 font-bold text-accent-ink">Thử lại</button>
              </div>
            )}
            {listReady && rows.length === 0 && (
              <p className="py-16 text-center font-mono text-xs text-mute">
                {tab === 'fav' ? (liked.length ? (likedShown.length ? 'Không có model yêu thích nào khớp bộ lọc.' : 'Thư mục này chưa có model.') : 'Chưa có model yêu thích. Bấm trái tim trên thẻ model để thêm.')
                  : tab === 'done' ? (mine.length ? 'Không có model đã tải nào khớp bộ lọc.' : 'Chưa có model đã tải. Bấm Download ở tab Online.')
                  : products.length ? 'Không có model nào khớp bộ lọc.' : 'Catalog hiện đang trống.'}
              </p>
            )}
            {tab !== 'done' && state === 'loading' && max && <p role="status" className="py-2 text-center font-mono text-xs text-mute">Lần đầu mở: đang tải catalog từ máy chủ (cần Internet)…</p>}
            <div className={gridClass} style={{ '--cols': cols }}>
              {!listReady && state === 'loading'
                ? Array.from({ length: 18 }, (_, i) => <div key={i} className="aspect-[3/4] animate-pulse rounded-lg bg-panel" />)
                : view.map((p) => <PluginCard key={p.id} p={p} active={activeId === p.id} onOpen={(m) => setActiveId(m.id)} ctx={ctx} />)}
            </div>
          </div>

          {listReady && rows.length > pageSize && (
            <Pagination page={page} pages={pages} total={rows.length} onPage={setPage} />
          )}
        </main>

      </div>
      {/* Thanh toan xong (chu xac nhan) -> tai lai catalog + quyen: nut chuyen sang Download khong can bam Lam moi. */}
      {buying && <OrderDialog pollMs={orderPollMs} onClose={() => setBuying(false)} onConfirmed={() => setReloadKey((k) => k + 1)} />}
      {deviceOpen && <DeviceDialog max={max} onClose={() => setDeviceOpen(false)} />}
      {settingsOpen && <PluginSettings onClose={() => setSettingsOpen(false)} />}
      <ImportOptionsDialog />
      {picking && <FavoriteFolderDialog product={picking} folders={domainFolders.filter(f => f.contentDomain === (picking.contentDomain || '3dmodels'))}
        onAssign={favorites.assign} onCreate={(name) => favorites.createFolder(name, picking.contentDomain || '3dmodels')} onClose={() => setPicking(null)} />}
    </div>
  );
}

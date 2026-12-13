import { PROFILES, DEFAULT_RATES, evaluate } from './calc.js';

const KEY = 'shouldibuy.v1';
const STALE_MS = 6 * 3600e3;
const $ = (id) => document.getElementById(id);

// ---------- state ----------

const state = load();
let editing = null;      // id of the saved item loaded into the form
let taxOverride = null;  // per-form tax override (null = automatic)

function load() {
  const base = {
    settings: { profile: 'JP', gbp: 75, pct: 0.25, tax: { JP: 0.10, US: 0.083 } },
    rates: structuredClone(DEFAULT_RATES),
    items: [],
    ui: { collapsed: { todo: true, done: true, archived: true } },
  };
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) return {
      settings: { ...base.settings, ...s.settings, tax: { ...base.settings.tax, ...s.settings?.tax } },
      rates: { ...base.rates, ...s.rates },
      items: s.items ?? [],
      ui: { collapsed: { ...base.ui.collapsed, ...s.ui?.collapsed } },
    };
  } catch {}
  return base;
}
const persist = () => localStorage.setItem(KEY, JSON.stringify(state));

const profile = () => PROFILES[state.settings.profile];
const taxRule = (key = state.settings.profile) => ({ ...PROFILES[key].tax, rate: state.settings.tax[key] });
const thr = () => ({ gbp: state.settings.gbp, pct: state.settings.pct });
const rateOf = (cur) => state.rates[cur];

// ---------- formatting ----------

const fmt = (n, dp) => n.toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const gbp = (n, dp = 2) => (n < 0 ? '−£' : '£') + fmt(Math.abs(n), dp);
const loc = (n, p = profile()) => (n < 0 ? '−' : '') + p.sym + fmt(Math.abs(n), p.dp);
const pct = (x) => Math.round(x * 100) + '%';
// Tick / cross as SVG: Plex has no ✓ glyph and fallbacks vary by device.
const mark = (ok) => `<svg class="mk" viewBox="0 0 16 16" aria-label="${ok ? "yes" : "no"}"><path d="${ok ? "M2.5 8.5l3.5 3.5 7.5-8" : "M3.5 3.5l9 9M12.5 3.5l-9 9"}"/></svg>`;
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const groupDigits = (s) => {
  const [i, d] = s.replace(/[^\d.]/g, '').split('.');
  return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d !== undefined ? '.' + d.slice(0, 2) : '');
};
const num = (s) => { const v = parseFloat(String(s).replace(/[^\d.]/g, '')); return Number.isFinite(v) ? v : NaN; };
const day = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60e3);
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

// ---------- calculator ----------

function formItem() {
  return { local: num($('local').value), uk: num($('uk').value), tax: taxOverride };
}

function taxChip(t, applied, delta) {
  if (t.mode === 'none') return '';
  const label = t.mode === 'refund'
    ? (applied ? `tax-free${delta ? ' ' + loc(delta) : ''}` : 'no tax-free')
    : (applied ? `+tax${delta ? ' ' + loc(delta) : ''}` : 'no tax');
  return `<button type="button" id="taxChip" class="chip ${applied ? 'on' : ''}">${label}</button>`;
}

function renderVerdict() {
  const p = profile();
  const t = taxRule();
  const s = state.settings;
  const r = evaluate(formItem(), t, rateOf(p.cur).perGBP, thr());
  const conv = $('conv'), v = $('verdict');
  const hasLocal = r.local > 0, hasUK = r.uk > 0;
  $('save').disabled = !hasLocal && !hasUK;
  $('save').textContent = editing ? 'Update' : 'Save';
  $('clear').hidden = !hasLocal && !hasUK && !$('name').value && !editing;
  v.className = 'verdict';
  let applied = null;

  // 1 · convert: local price → £, and the UK price that would make it worth it.
  if (hasLocal) {
    applied = r.taxApplied;
    conv.innerHTML = `
      <span class="gbp">≈ ${gbp(r.gbp)}</span>
      ${taxChip(t, applied, r.taxDelta)}
      <span class="need">buy if UK ≥ <b>${gbp(r.ukNeeded)}</b></span>`;
  } else {
    conv.innerHTML = `<span class="hint">Buy if it saves ≥ ${gbp(s.gbp, 0)} or ≥ ${pct(s.pct)}</span>`;
  }

  // 2 · compare
  if (hasLocal && hasUK) {
    v.classList.add(r.buy ? 'yes' : 'no');
    v.innerHTML = `
      <div class="big"><span class="word">${r.buy ? 'Buy' : 'Skip'}</span>
        <span class="save">${gbp(r.save)}<small>${pct(r.pct)}</small></span></div>
      <div class="facts">
        <span class="${r.okGBP ? 'ok' : ''}">${mark(r.okGBP)} ≥${gbp(s.gbp, 0)}</span>
        <span class="${r.okPct ? 'ok' : ''}">${mark(r.okPct)} ≥${pct(s.pct)}</span>
        <span>buy at ≤ <b>${r.localMax > 0 ? loc(Math.floor(r.localMax)) : '—'}</b></span>
      </div>`;
  } else if (hasUK) {
    // UK price only: the target to look for abroad.
    applied = r.maxTaxApplied;
    v.classList.add('target');
    v.innerHTML = `
      <div class="big"><span class="lbl">buy at</span>
        <span class="word">${r.localMax > 0 ? '≤ ' + loc(Math.floor(r.localMax)) : '—'}</span></div>
      <div class="facts">${taxChip(t, applied)}<span>≈ <b>${gbp(r.gbpMax)}</b></span></div>`;
  } else {
    v.innerHTML = '';
  }

  $('taxChip')?.addEventListener('click', () => {
    taxOverride = !applied;
    renderVerdict();
  });
}

function clearForm() {
  editing = null;
  disarmDelete();
  taxOverride = null;
  $('calc').reset();
  $('del').hidden = true;
  renderVerdict();
  renderItems();
  $('local').focus({ preventScroll: true });
}

function saveItem(e) {
  e.preventDefault();
  const f = formItem();
  if (!(f.local > 0) && !(f.uk > 0)) return;
  const p = profile();
  const item = {
    id: editing ?? crypto.randomUUID(),
    name: $('name').value.trim(),
    local: f.local > 0 ? f.local : null,
    uk: f.uk > 0 ? f.uk : null,
    tax: taxOverride,
    profile: state.settings.profile,
    cur: p.cur,
    taxRate: state.settings.tax[state.settings.profile],
    perGBP: rateOf(p.cur).perGBP,   // snapshot: the decision was made at this rate
    at: Date.now(),
    archived: null,                 // updating an archived item restores it
  };
  const i = state.items.findIndex((x) => x.id === item.id);
  if (i >= 0) { state.items.splice(i, 1); }
  state.items.unshift(item);       // most recently touched first
  persist();
  clearForm();
}

function editItem(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it) return;
  if (it.profile !== state.settings.profile) setProfile(it.profile);
  editing = id;
  taxOverride = it.tax;
  $('name').value = it.name;
  $('uk').value = it.uk ? groupDigits(String(it.uk)) : '';
  $('local').value = it.local ? groupDigits(String(it.local)) : '';
  disarmDelete();
  $('del').hidden = false;
  renderVerdict();
  renderItems();
  scrollTo({ top: 0, behavior: 'smooth' });
  // Bookmarked item: jump straight to the missing price.
  if (!it.local) $('local').focus({ preventScroll: true });
  else if (!it.uk) $('uk').focus({ preventScroll: true });
}

// Delete needs two taps: the first arms it for a few seconds.
let deleteArmed = null;
function disarmDelete() {
  clearTimeout(deleteArmed);
  deleteArmed = null;
  const it = state.items.find((x) => x.id === editing);
  $('del').textContent = it?.archived ? 'Delete forever' : 'Archive';
  $('del').classList.toggle('danger', !!it?.archived);
}
function deleteItem() {
  const it = state.items.find((x) => x.id === editing);
  if (!it?.archived) { toggleArchive(editing); return; }
  if (!deleteArmed) {
    $('del').textContent = 'Tap again to delete';
    deleteArmed = setTimeout(disarmDelete, 3000);
    return;
  }
  state.items = state.items.filter((x) => x.id !== editing);
  persist();
  clearForm();
}

// ---------- saved list ----------

function itemRow(it) {
  const p = PROFILES[it.profile];
  const t = { ...p.tax, rate: it.taxRate };
  const decided = it.local > 0 && it.uk > 0;
  // Undecided items track today's rate; decided ones keep the rate they were decided at.
  const r = evaluate(it, t, decided ? it.perGBP : rateOf(p.cur).perGBP, thr());
  let g = '<span class="g todo"></span>', cls = '', detail, right;
  if (decided) {
    cls = r.buy ? 'yes' : 'no';
    g = `<span class="g">${mark(r.buy)}</span>`;
    detail = `${loc(it.local, p)} ≈ ${gbp(r.gbp)} · UK ${gbp(it.uk)}`;
    right = `${gbp(r.save, 0)}<small>${pct(r.pct)}</small>`;
  } else if (it.local > 0) {
    // Seen abroad, UK price not looked up yet.
    detail = `${loc(it.local, p)} ≈ ${gbp(r.gbp)}`;
    right = `UK ≥ ${gbp(r.ukNeeded, 0)}`;
  } else {
    // UK price known, not seen abroad yet.
    detail = `UK ${gbp(it.uk)}`;
    right = r.localMax > 0 ? `≤ ${loc(Math.floor(r.localMax), p)}` : '—';
  }
  if (it.archived) cls += ' archived';
  const acts = it.archived
    ? '<button type="button" class="act restore" data-act="restore" tabindex="-1">Restore</button>' +
      '<button type="button" class="act delete" data-act="delete" tabindex="-1">Delete</button>'
    : '<button type="button" class="act" data-act="archive" tabindex="-1">Archive</button>';
  // Track is the row plus its action buttons (12px gap + 88px each).
  const extra = 12 + 88 * (it.archived ? 2 : 1);
  return `<li data-id="${it.id}" class="item ${cls} ${it.id === editing ? 'editing' : ''}">
    <div class="track" style="width: calc(100% + ${extra}px)"><div class="line">${g}
      <span class="n"><span>${esc(it.name || '—')}</span><small>${detail}</small></span>
      <span class="s">${right}</span></div>${acts}</div></li>`;
}

function renderItems() {
  const ol = $('items');
  openRow = null;
  if (!state.items.length) {
    ol.innerHTML = '<li class="empty">Saved items appear here.</li>';
    return;
  }
  const decided = (x) => x.local > 0 && x.uk > 0;
  const live = state.items.filter((x) => !x.archived);
  const todo = live.filter((x) => !decided(x));
  const done = live.filter(decided);
  const archived = state.items.filter((x) => x.archived);
  const c = state.ui.collapsed;
  const section = (key, label, list, extra = '') => !list.length ? '' :
    `<li class="hdr" data-sec="${key}" aria-expanded="${!c[key]}">
       <span>${label}</span><span>${extra}${list.length}<i>${c[key] ? '+' : '−'}</i></span></li>` +
    (c[key] ? '' : list.map(itemRow).join(''));
  const buys = done.filter((x) => evaluate(x, { ...PROFILES[x.profile].tax, rate: x.taxRate }, x.perGBP, thr()).buy).length;
  ol.innerHTML = section('todo', 'To check', todo) +
    section('done', 'Checked', done, `<em class="yes">${buys} buy</em><em class="no">${done.length - buys} skip</em>`) +
    section('archived', 'Archived', archived);
}

// ---------- swipe left to delete ----------

let openRow = null;                // <li> currently swiped open
let swipe = null;                  // gesture in progress
let swallowClick = false;          // a drag shouldn't also count as a tap

function closeRow() {
  if (openRow) openRow.querySelector('.track').style.transform = '';
  openRow = null;
}

// Swipe buttons. Delete (archived rows only) needs a second tap within 3 s.
function rowAction(btn) {
  const id = btn.closest('li').dataset.id;
  if (btn.dataset.act !== 'delete') { toggleArchive(id); return; }
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Sure?';
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = 'Delete'; } }, 3000);
    return;
  }
  state.items = state.items.filter((x) => x.id !== id);
  persist();
  if (editing === id) clearForm(); else renderItems();
}

// Archive is the undoable "delete": swipe again in Archived to restore.
function toggleArchive(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it) return;
  it.archived = it.archived ? null : Date.now();
  persist();
  if (editing === id) clearForm(); else renderItems();
}

$('items').addEventListener('pointerdown', (e) => {
  const li = e.target.closest('li[data-id]');
  if (!li || e.target.closest('.act')) return;
  const btn = [...li.querySelectorAll('.act')].pop();
  // How far to slide: measured, so it always matches the CSS (gap + button).
  const w = btn.offsetLeft + btn.offsetWidth - li.clientWidth;
  swipe = { li, row: li.querySelector('.track'), x0: e.clientX, y0: e.clientY, dx: 0, w,
            base: li === openRow ? -w : 0, active: false, id: e.pointerId };
});
$('items').addEventListener('pointermove', (e) => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const dx = e.clientX - swipe.x0, dy = e.clientY - swipe.y0;
  if (!swipe.active) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }  // vertical scroll
    if (Math.abs(dx) < 10) return;
    swipe.active = true;
    if (openRow && openRow !== swipe.li) closeRow();
    swipe.row.style.transition = 'none';
    swipe.li.setPointerCapture(e.pointerId);
  }
  swipe.dx = dx;
  const x = Math.min(0, Math.max(-swipe.w * 1.4, swipe.base + dx));
  swipe.row.style.transform = `translateX(${x}px)`;
});
function endSwipe() {
  if (!swipe) return;
  const { li, row, active, base, dx, w } = swipe;
  swipe = null;
  if (!active) return;
  row.style.transition = '';
  const open = base + dx < -w / 2;
  row.style.transform = open ? `translateX(${-w}px)` : '';
  openRow = open ? li : (openRow === li ? null : openRow);
  swallowClick = true;
  setTimeout(() => { swallowClick = false; }, 0);
}
$('items').addEventListener('pointerup', endSwipe);
$('items').addEventListener('pointercancel', endSwipe);

// ---------- rates ----------

async function fetchRate(cur) {
  try {
    const r = await fetch(`https://api.frankfurter.dev/v1/latest?base=GBP&symbols=${cur}`, { cache: 'no-store' });
    const j = await r.json();
    if (j.rates?.[cur]) return { perGBP: j.rates[cur], date: j.date, src: 'ECB', fetched: Date.now() };
  } catch {}
  const r = await fetch('https://open.er-api.com/v6/latest/GBP', { cache: 'no-store' });
  const j = await r.json();
  if (!j.rates?.[cur]) throw new Error('no rate');
  const date = new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10);
  return { perGBP: j.rates[cur], date, src: 'open.er-api', fetched: Date.now() };
}

async function refreshRate(force = false) {
  const cur = profile().cur;
  const cached = rateOf(cur);
  if (!force && cached.fetched && Date.now() - cached.fetched < STALE_MS) return;
  if (!navigator.onLine) return;
  $('refresh').disabled = true;
  try {
    state.rates[cur] = await fetchRate(cur);
    persist();
  } catch {
    if (force) $('rateInfo').textContent = 'Update failed — offline?';
  } finally {
    $('refresh').disabled = false;
  }
  renderRate();
  renderVerdict();
}

function renderRate() {
  const p = profile();
  const r = rateOf(p.cur);
  const old = !r.fetched || Date.now() - r.fetched > 7 * 86400e3;
  const btn = $('rateBtn');
  btn.classList.toggle('stale', old && r.src !== 'manual');
  btn.innerHTML = `<b>£1 = ${p.sym}${fmt(r.perGBP, p.dp ? 3 : 1)}</b><br>${r.src === 'manual' ? 'manual' : day(r.date)}`;
  $('rateIn').value = +r.perGBP.toFixed(p.dp ? 4 : 2);
  $('rateSym').textContent = p.sym;
  $('rateInfo').textContent = r.src === 'manual' ? 'Set by hand'
    : `${r.src} · ${day(r.date)}${r.fetched ? ` · fetched ${ago(r.fetched)}` : ''}`;
}

// ---------- settings ----------

function setProfile(key) {
  state.settings.profile = key;
  persist();
  $('sym').textContent = profile().sym;
  renderSettings();
  renderRate();
  renderVerdict();
  refreshRate();
}

function renderSettings() {
  const s = state.settings;
  $('profiles').innerHTML = Object.entries(PROFILES).map(([k, p]) =>
    `<button type="button" data-k="${k}" aria-pressed="${k === s.profile}">${p.name} ${p.sym}</button>`).join('');
  $('thrGBP').value = s.gbp;
  $('thrPct').value = Math.round(s.pct * 100);
  const t = taxRule();
  $('taxLabel').textContent = t.mode === 'refund' ? 'Tax-free refund' : 'Sales tax';
  $('taxFields').innerHTML = `<input id="taxRate" inputmode="decimal" size="3" value="${+(t.rate * 100).toFixed(2)}">%`
    + (t.mode === 'refund' ? ` from ${loc(t.min)}` : '');
  $('taxRate').addEventListener('change', (e) => {
    const v = num(e.target.value);
    if (v >= 0 && v < 100) { s.tax[s.profile] = v / 100; persist(); renderVerdict(); }
  });
}

function bindSettings() {
  const s = state.settings;
  const open = () => { renderSettings(); renderRate(); $('settings').showModal(); };
  $('rateBtn').addEventListener('click', open);
  $('gear').addEventListener('click', open);
  $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) $('settings').close(); });
  $('profiles').addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (k) setProfile(k); });
  $('thrGBP').addEventListener('change', (e) => { const v = num(e.target.value); if (v >= 0) { s.gbp = v; persist(); renderVerdict(); renderItems(); } });
  $('thrPct').addEventListener('change', (e) => { const v = num(e.target.value); if (v > 0 && v < 100) { s.pct = v / 100; persist(); renderVerdict(); renderItems(); } });
  $('rateIn').addEventListener('change', (e) => {
    const v = num(e.target.value);
    if (v > 0) { state.rates[profile().cur] = { perGBP: v, date: new Date().toISOString().slice(0, 10), src: 'manual' }; persist(); renderRate(); renderVerdict(); }
  });
  $('refresh').addEventListener('click', () => refreshRate(true));
  $('export').addEventListener('click', exportData);
  $('import').addEventListener('change', importData);
}

// ---------- backup ----------

async function exportData() {
  const name = `should-i-buy-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(state, null, 2)], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importData(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (!Array.isArray(d.items)) throw new Error();
    const ids = new Set(state.items.map((x) => x.id));
    const added = d.items.filter((x) => !ids.has(x.id));
    state.items = [...added, ...state.items].sort((a, b) => b.at - a.at);
    persist();
    renderItems();
    alert(`Imported ${added.length} item${added.length === 1 ? '' : 's'}.`);
  } catch {
    alert('Not a Should-I-buy-it export.');
  }
}

// ---------- boot ----------

$('sym').textContent = profile().sym;
$('calc').addEventListener('input', renderVerdict);
$('calc').addEventListener('submit', saveItem);
$('clear').addEventListener('click', clearForm);
$('del').addEventListener('click', deleteItem);
$('items').addEventListener('click', (e) => {
  if (swallowClick) { swallowClick = false; return; }
  const act = e.target.closest('.act');
  if (act) { rowAction(act); return; }
  if (openRow) { closeRow(); return; }   // a tap anywhere closes an open row first
  const sec = e.target.closest('li[data-sec]')?.dataset.sec;
  if (sec) { state.ui.collapsed[sec] = !state.ui.collapsed[sec]; persist(); renderItems(); return; }
  const id = e.target.closest('li[data-id]')?.dataset.id;
  if (id) editItem(id);
});
// Thousands separators while typing (only when the caret is at the end, so
// mid-number edits don't jump). num() strips them again.
for (const id of ['local', 'uk']) {
  $(id).addEventListener('input', (e) => {
    const el = e.target;
    if (el.selectionStart !== el.value.length) return;
    const v = groupDigits(el.value);
    if (v !== el.value) el.value = v;
  });
}
// "Enter" on the name/here fields moves to the next field instead of saving.
for (const [from, to] of [['local', 'uk'], ['uk', 'name']]) {
  $(from).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $(to).focus(); } });
}
bindSettings();
renderRate();
renderVerdict();
renderItems();
refreshRate();
addEventListener('online', () => refreshRate());
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshRate(); });

// Offline cache. Skipped on localhost so edits show on reload; add ?sw to test it.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator) {
  if (!local || location.search.includes('sw')) {
    navigator.serviceWorker.register('sw.js');
    // A new version took over (sw.js skipWaiting + claim): reload once to show it.
    // Skipped on the very first install, when there was no previous version.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
  }
  else navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
}

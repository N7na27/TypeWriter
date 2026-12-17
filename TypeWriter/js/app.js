import { CONFIG } from './config.js';
import { LocalTransport } from './transport-local.js';
import * as geo from './geo.js';
import { sound } from './sound.js';
import { createScene } from './scene3d.js';

/* ───────────────────────── helpers ───────────────────────── */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const wait = ms => new Promise(r => setTimeout(r, ms));
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function animate(fn, dur, ease = t => t) {
  return new Promise(res => {
    const t0 = performance.now();
    const step = now => { const t = Math.min(1, (now - t0) / dur); fn(ease(t)); t < 1 ? requestAnimationFrame(step) : res(); };
    requestAnimationFrame(step);
  });
}
const roomInView = () => !document.hidden && !document.querySelector('.overlay.open');
const waitForRoom = () => new Promise(r => { const f = () => (roomInView() ? r() : setTimeout(f, 400)); f(); });
const waitVisible = () => document.hidden ? new Promise(r => document.addEventListener('visibilitychange', function f() { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } })) : Promise.resolve();

const PAPERS = {
  note: { tab: 'Notes', cols: 30, max: 600 },
  sticky: { tab: 'Sticky', cols: 18, max: 140 },
  journal: { tab: 'Journal', cols: 46, max: 2400 },
  letter: { tab: 'Letters', cols: 48, max: 4000 },
};
const TABS = [
  { k: 'all', label: 'All', c: '#8e8984', fg: '#f5f1ea', sheet: '#e9e3d8' },
  { k: 'note', label: 'Notes', c: '#ede6d9', sheet: '#ede6d9' },
  { k: 'sticky', label: 'Sticky', c: '#e7d9a4', sheet: '#efe6c6' },
  { k: 'journal', label: 'Journal', c: '#d8d1c6', sheet: '#e2ddd4' },
  { k: 'letter', label: 'Letters', c: '#b59e80', sheet: '#ddd0bd' },
  { k: 'photo', label: 'Photos', c: '#5d5955', fg: '#f5f1ea', sheet: '#d9d4cc' },
];
const LIGHT_PRESETS = { morning: 8, day: 13, golden: 17.6, dusk: 20, night: 23 };

/* ───────────────────────── state ───────────────────────── */
const S = {
  me: null, room: null, items: [], presence: {}, loc: null, scale: 1,
  settings: { locMode: 'auto', city: '', useGeo: true, freeze: false, lighting: 'live', sound: true, desk: 'auto', twColor: 'blue' },
  outlet: [], printQueue: [], printing: null,
  coll: { tab: 'all', who: 'both', q: '', order: 'new' },
};
let T;
const C = { kind: 'note', buf: [], ribbon: 'black', honest: true, // always: nothing is ever erased
  lastTypingSent: 0, sending: false };

const partner = () => S.room?.members?.find(m => m.id !== S.me?.id) || null;
const partnerPresence = () => { const p = partner(); return p ? S.presence[p.id] : null; };
const partnerOnline = () => { const pp = partnerPresence(); return !!(pp && pp.online && Date.now() - pp.ts < 20000); };
const myTz = () => S.loc?.tz || geo.deviceTz();
const locSnap = l => l ? { name: l.name, country: l.country, tz: l.tz, lat: l.lat, lng: l.lng } : null;
const isMine = it => it.from === S.me.id;
const byTime = (a, b) => a.createdAt - b.createdAt;
const boxItems = () => S.items.filter(i => isMine(i) || i.collectedBy?.[S.me.id]).sort(byTime);
const nextNo = () => S.items.reduce((m, i) => Math.max(m, i.no || 0), 0) + 1;
function daysUntil(fromMs) {
  if (!S.room?.meetDate) return null;
  const d = Math.ceil((Date.parse(S.room.meetDate + 'T00:00:00') - fromMs) / 86400000);
  return d >= 0 ? d : null;
}

/* ───────────────────────── boot ───────────────────────── */

async function boot() {
  if (CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY) {
    const { SupabaseTransport } = await import('./transport-supabase.js');
    T = new SupabaseTransport(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
  } else T = new LocalTransport();

  await initScene();
  wireUI();

  const params = new URLSearchParams(location.search);
  if (params.get('new')) {
    sessionStorage.removeItem('tw:me');
    params.delete('new');
    history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : ''));
  }
  const me = JSON.parse(sessionStorage.getItem('tw:me') || 'null');
  if (me?.room) {
    try { await enterRoom(me); return; }
    catch (e) { sessionStorage.removeItem('tw:me'); showPairing(e.message, me.room); return; }
  }
  showPairing('', params.get('room'));
}

let SC = null; // the 3D desk
async function initScene() {
  $('#set-city').innerHTML = geo.CITIES.map(c => `<option value="${esc(c.name)}">${esc(c.name)} — ${esc(c.tz.replace(/_/g, ' '))}</option>`).join('');
  SC = await createScene($('#gl'), {
    info: paperInfo,
    hangingItems: () => S.outlet.map(id => S.items.find(i => i.id === id)).filter(Boolean),
    clockInfo,
    onPick,
    onTear: id => tear(id),
    onTearStart: () => sound.tear(),
    onGrab: () => sound.ac(),
    onPaperTap: () => { SC.nudgePaper(); showHint('pull the paper down to tear it off'); },
    onAway: away => {
      setTimeout(() => $('#nav-hint').classList.add('gone'), 9000); $('#home-btn').classList.toggle('show', away); if (away) $('#nav-hint').classList.add('gone'); },
  });
}
async function onPick(name) {
  if (!S.me) return;
  hideHint(true);
  if (name === 'plate') { await SC.flyTo('plate'); if (!S.outlet.length) showHint('nothing printing yet'); return; }
  if (name === 'clocks') { SC.flyTo('clocks'); return; }
  await SC.flyTo(name, 750);
  if (name === 'typewriter') openComposer();
  else if (name === 'camera') openBooth();
  else if (name === 'box') openCollection();
}

/* ───────────────────────── pairing ───────────────────────── */
function showPairing(err = '', code = '') {
  openOverlay('ov-pair');
  $('#pair-err').textContent = err;
  if (code) { $('#pair-code').value = code; $('#pair-join').classList.add('ghost'); }
  setTimeout(() => $('#pair-name').focus(), 50);
}
function normCode(v) {
  v = v.trim().toUpperCase().replace(/\s+/g, '');
  if (/^\d{4}$/.test(v)) v = 'TW-' + v;
  if (/^TW\d{4}$/.test(v)) v = 'TW-' + v.slice(2);
  return v;
}
async function pairNew() {
  const name = $('#pair-name').value.trim();
  if (!name) return ($('#pair-err').textContent = 'Write your name first.');
  try {
    let code;
    do code = 'TW-' + Math.floor(1000 + Math.random() * 9000); while (await T.roomExists(code));
    await T.createRoom(code);
    await enterRoom({ id: uid(), name, room: code });
    openSettings(true);
  } catch (e) { $('#pair-err').textContent = e.message; }
}
async function pairJoin() {
  const name = $('#pair-name').value.trim();
  const code = normCode($('#pair-code').value);
  if (!name) return ($('#pair-err').textContent = 'Write your name first.');
  if (!code) return ($('#pair-err').textContent = 'Type the desk code your person sent you.');
  try { await enterRoom({ id: uid(), name, room: code }); }
  catch (e) { $('#pair-err').textContent = e.message; }
}

// typewriter colour: picked during onboarding, changeable in settings
const TW_HEX = { blue: ['#a4cde0', '#d3e8f1'], white: ['#dcdad3', '#f7f6f2'], yellow: ['#d9b44c', '#f3dc92'], red: ['#b23f34', '#e2867b'], black: ['#26262a', '#5a5a60'] };
let pairTw = 'blue';
function applyTwColor(name) {
  name = TW_HEX[name] ? name : 'blue';
  SC?.setTypewriterColor(name);
  document.documentElement.style.setProperty('--tw', TW_HEX[name][0]);
  document.documentElement.style.setProperty('--tw-hi', TW_HEX[name][1]);
  document.querySelectorAll('.tw-swatches button').forEach(b => b.classList.toggle('on', b.dataset.c === name));
}
let bound = false;
async function enterRoom(me) {
  const room = await T.join(me.room, me);
  S.me = me; sessionStorage.setItem('tw:me', JSON.stringify(me));
  S.room = room; S.items = room.items || []; S.presence = room.presence || {};
  Object.assign(S.settings, JSON.parse(localStorage.getItem('tw:settings:' + me.id) || '{}'));
  if (!localStorage.getItem('tw:settings:' + me.id)) { S.settings.twColor = pairTw; localStorage.setItem('tw:settings:' + me.id, JSON.stringify(S.settings)); }
  applyTwColor(S.settings.twColor);
  sound.on = S.settings.sound;
  if (!bound) { bindTransport(); startLoops(); bound = true; }
  closeOverlay('ov-pair');

  // notes you've already watched print stay hanging; anything new prints out of the slot now
  const waiting = S.items.filter(i => !isMine(i) && !i.collectedBy?.[me.id]).sort(byTime);
  S.outlet = waiting.filter(i => wasPrinted(i.id)).map(i => i.id);
  S.printQueue = []; S.printing = null;
  renderOutlet(); renderBox(); renderPresence(); renderLighting(); tickClocks();
  await refreshLocation(true);
  // anything that arrived while this desk was closed gets its arrival stamp now
  S.items.filter(i => !isMine(i) && !i.receiver).forEach(stampReceiver);
  waiting.filter(i => !wasPrinted(i.id)).forEach(enqueuePrint);
  if (!localStorage.getItem('tw:hinted')) showHint('click the typewriter to write · the camera for a photobooth strip · the box to look back');
}
const saveSettings = () => localStorage.setItem('tw:settings:' + S.me.id, JSON.stringify(S.settings));

/* ───────────────────────── transport events ───────────────────────── */
function bindTransport() {
  T.on('item', it => {
    if (S.items.some(x => x.id === it.id)) return;
    S.items.push(it);
    if (!isMine(it)) enqueuePrint(it); else renderBox();
  });
  T.on('itemUpdate', it => {
    const i = S.items.findIndex(x => x.id === it.id);
    if (i >= 0) S.items[i] = it; else S.items.push(it);
    renderBox();
    if ($('#ov-collection').classList.contains('open')) renderCollection();
  });
  T.on('presence', p => { S.presence[p.id] = p; renderPresence(); tickClocks(); });
  T.on('members', m => { S.room.members = m; renderPresence(); });
  T.on('room', ({ k, v }) => { S.room[k] = v; });
  T.on('typing', ({ id }) => { if (id !== S.me?.id) partnerTyping(); });
}

let lastTzSeen = geo.deviceTz();
function startLoops() {
  setInterval(tickClocks, 1000);
  setInterval(() => { pushPresence(); renderPresence(); }, 5000);
  setInterval(() => { // travelling: device time zone changed
    const tz = geo.deviceTz();
    if (tz !== lastTzSeen) { lastTzSeen = tz; if (S.settings.locMode === 'auto') refreshLocation(true); }
  }, 30000);
  setInterval(() => refreshLocation(), 15 * 60 * 1000);
  addEventListener('focus', () => refreshLocation());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pushPresence(); });
  addEventListener('pagehide', () => pushPresence(false));
}

async function refreshLocation(force = false) {
  if (!S.me) return;
  if (S.settings.freeze && (S.loc || S.settings.lastLoc)) {
    S.loc = S.loc || S.settings.lastLoc; // frozen: keep the last known place
  } else {
    const loc = await geo.resolveLocation(S.settings);
    S.loc = { ...loc, updatedAt: Date.now() };
    S.settings.lastLoc = S.loc; saveSettings();
  }
  pushPresence(); renderPresence(); renderLighting(); tickClocks(); renderSettingsLoc();
}
function pushPresence(online = true) {
  if (!S.me) return;
  const p = { id: S.me.id, name: S.me.name, online, ts: Date.now(), loc: locSnap(S.loc) };
  S.presence[S.me.id] = p;
  T.setPresence(p);
}

/* ───────────────────────── scene state ───────────────────────── */
function renderPresence() {
  if (!S.me || !SC) return;
  const p = partner(), pp = partnerPresence(), on = partnerOnline();
  updateLamp();
  SC.setDeskStyle(deskStyle());
  if (!peekDesk) $('#peek-btn').textContent = deskStyle() === 'studio' ? 'See the classic desk ⇄' : "See Justin's desk ⇄";
  updateLed();
  SC.setPlate(p ? `from ${p.name}${pp?.loc?.name ? ' · ' + pp.loc.name : ''}` : 'waiting for your person',
    (S.room.members || []).map(m => m.name[0]).filter(Boolean).join(' & '));
  $('#status').innerHTML = p
    ? `<span class="dot ${on ? 'on' : ''}"></span>${esc(p.name)} ${on ? 'is at their desk' : 'is away'}`
    : `<span class="dot"></span>waiting for your person · desk ${esc(S.room.code)}`;
}
// each person gets their own desk; Justin's defaults to his studio setup
let peekDesk = null; // test-only: preview the other desk without changing settings
function deskStyle() {
  if (peekDesk) return peekDesk;
  const d = S.settings.desk;
  if (d === 'classic' || d === 'studio') return d;
  return /^justin\b/i.test(S.me?.name || '') ? 'studio' : 'classic';
}
function updateLed() {
  SC?.setLed(S.printing ? 'incoming' : S.outlet.length ? 'mail' : partnerOnline() ? 'online' : 'idle');
}
function phaseFor(h) {
  if (h < 5.5 || h >= 21.5) return 'night';
  if (h < 10) return 'morning';
  if (h < 16.5) return 'day';
  if (h < 19.2) return 'golden';
  return 'dusk';
}
function renderLighting() {
  let h;
  if (S.settings.lighting !== 'live') h = LIGHT_PRESETS[S.settings.lighting];
  else { const p = geo.localParts(Date.now(), myTz()); h = p.h + p.m / 60; }
  S.phase = phaseFor(h);
  SC?.setPhase(S.phase);
  updateLamp();
}
// the lamp comes on when your person is at their desk, and by itself once it gets dark
function updateLamp() {
  const dark = S.phase === 'night' || S.phase === 'dusk';
  SC?.setLamp(dark || (!!S.me && partnerOnline()));
}
let lastMinute = -1;
function tickClocks() {
  const m = new Date().getMinutes();
  if (m !== lastMinute) { lastMinute = m; renderLighting(); }
}
function clockInfo() {
  if (!S.me) return {};
  const p = partner(), pl = partnerPresence()?.loc;
  let overlap = '';
  if (pl?.tz) {
    const awake = tz => { const { h, m } = geo.localParts(Date.now(), tz); const x = h + m / 60; return x >= 7.5 && x < 23.5; };
    const t = geo.fmtTime(Date.now(), pl.tz);
    overlap = awake(myTz()) && awake(pl.tz) ? `you're both awake right now`
      : !awake(pl.tz) ? `it's ${t} for ${p.name}: probably asleep` : `it's ${t} for ${p.name}`;
  }
  return {
    me: { tz: myTz(), city: S.loc?.name, label: 'you' },
    them: { tz: pl?.tz, city: pl?.name, label: p ? p.name : 'them' },
    overlap,
  };
}
function partnerTyping() {
  SC?.typing();
  if (!document.hidden && S.settings.sound && !$('#ov-compose').classList.contains('open'))
    for (let i = 0; i < 3; i++) setTimeout(() => sound.key(0.14), i * 130 + Math.random() * 90);
}
// strings printed on a paper (used by the 3D hanging paper)
function paperInfo(item) {
  const snd = item.sender || {}, rcv = item.receiver || item.toGuess || {};
  const arrivedAt = item.arrivedAt || item.createdAt;
  return {
    from: snd.name || '—', to: rcv.name || '—',
    fromName: item.fromName || '—',
    toName: S.room?.members?.find(m => m.id !== item.from)?.name || 'you',
    sentT: `${geo.fmtTime(item.createdAt, snd.tz)} ${geo.tzAbbr(item.createdAt, snd.tz)}`,
    date: geo.fmtDate(item.createdAt, snd.tz),
    arrT: rcv.tz ? `${geo.fmtTime(arrivedAt, rcv.tz)} ${geo.tzAbbr(arrivedAt, rcv.tz)}` : '—',
    dist: item.distanceKm != null ? `${Math.round(item.distanceKm).toLocaleString('en-US')} km · ` : '',
    no: String(item.no || 0).padStart(5, '0'),
    days: item.daysUntil,
    longDate: geo.fmtLong(item.createdAt, snd.tz),
  };
}

/* ───────────────────────── paper rendering ───────────────────────── */
function runsHtml(runs = []) {
  return runs.map(([t, s, r]) => { let h = esc(t); if (r) h = `<span class="red">${h}</span>`; if (s) h = `<s>${h}</s>`; return h; }).join('');
}
const plainText = it => (it.runs || []).filter(r => !r[1]).map(r => r[0]).join('') + ' ' + (it.caption || '');

function renderPaper(item, mode = 'full') {
  const el = document.createElement('div');
  const snd = item.sender || {}, rcv = item.receiver || item.toGuess || {};
  const fromName = item.fromName || '—';
  const toName = S.room?.members?.find(m => m.id !== item.from)?.name || 'you';
  const sentT = `${geo.fmtTime(item.createdAt, snd.tz)} ${geo.tzAbbr(item.createdAt, snd.tz)}`;
  const date = geo.fmtDate(item.createdAt, snd.tz);
  const arrivedAt = item.arrivedAt || item.createdAt;
  const arrT = rcv.tz ? `${geo.fmtTime(arrivedAt, rcv.tz)} ${geo.tzAbbr(arrivedAt, rcv.tz)}` : '—';
  const dist = item.distanceKm != null ? `${Math.round(item.distanceKm).toLocaleString('en-US')} KM · ` : '';
  const no = String(item.no || 0).padStart(5, '0');
  const from = esc(snd.name || '—'), to = esc(rcv.name || '—');
  const body = `<div class="body">${runsHtml(item.runs)}</div>`;

  if (item.kind === 'letter' && mode === 'envelope') {
    el.className = 'paper envelope';
    el.innerHTML = `<div class="flap"></div><div class="post">${from} · ${date}</div><div class="seal">${esc(fromName[0] || '·')}</div>
      <div class="addr">for ${esc(toName)}<span>${to}</span></div>`;
    return el;
  }
  el.className = `paper ${item.kind}`;
  switch (item.kind) {
    case 'note':
      el.innerHTML = `<div class="meta"><div>FROM: ${from} → TO: ${to}</div><div>${dist}NO. ${no}</div><div>SENT ${sentT} · ${date}</div><div>ARRIVED ${arrT}</div></div>
        <div class="rule"></div>${body}<div class="rule"></div>
        ${item.daysUntil != null ? `<div class="meta" style="text-align:center">DAYS UNTIL NEXT MEET: ${item.daysUntil}</div>` : ''}<div class="sig">--${esc(fromName)}</div>`;
      break;
    case 'sticky':
      el.innerHTML = `${body}<div class="foot">${esc(fromName)} · ${sentT} · ${from}</div>`;
      break;
    case 'journal':
      el.innerHTML = `<div class="jhead"><span>${esc(geo.fmtLong(item.createdAt, snd.tz))}</span><span>${from}</span></div>${body}`;
      break;
    case 'letter':
      el.innerHTML = `<div class="lhead">${from}<br>${esc(geo.fmtLong(item.createdAt, snd.tz))}<br>${sentT}</div>${body}<div class="lsign">with love,<br>${esc(fromName)}</div>`;
      break;
    case 'photo':
      el.innerHTML = `<div class="meta"><div>PHOTOBOOTH · NO. ${no}</div></div><img src="${item.image}" alt="photo strip">
        ${item.caption ? `<div class="caption">${esc(item.caption)}</div>` : ''}
        <div class="meta"><div>${from} → ${to}</div><div>${sentT} · ${date}</div></div>`;
      break;
  }
  return el;
}

/* ───────────────────────── slot: printing & tearing ───────────────────────── */
function renderOutlet() {
  if (!SC) return;
  SC.setHanging(S.outlet.map(id => S.items.find(i => i.id === id)).filter(Boolean), S.printing);
  updateLed();
  document.title = S.outlet.length ? `(${S.outlet.length}) TypeWriter` : 'TypeWriter';
}
// which incoming notes this desk has already shown printing out (per person, on this device)
const printedKey = () => 'tw:printed:' + S.me.id;
const printedSet = () => new Set(JSON.parse(localStorage.getItem(printedKey()) || '[]'));
const wasPrinted = id => printedSet().has(id);
function markPrinted(id) { const s = printedSet(); s.add(id); localStorage.setItem(printedKey(), JSON.stringify([...s].slice(-500))); }
function enqueuePrint(item) {
  if (S.printQueue.some(i => i.id === item.id) || S.printing === item.id || S.outlet.includes(item.id)) return;
  S.printQueue.push(item); if (!S.printing) printNext();
}
async function printNext() {
  const item = S.printQueue.shift();
  if (!item) { S.printing = null; renderOutlet(); return; }
  S.printing = item.id;
  await waitForRoom(); // only print while you can actually see the slot
  updateLed(); sound.blip();
  await wait(1100);
  S.outlet.push(item.id);
  const dur = item.kind === 'sticky' || item.kind === 'letter' ? 2200 : 3400;
  sound.printer(dur / 1000);
  await SC.print(item, dur);
  markPrinted(item.id);
  stampReceiver(item);
  const what = { photo: 'a photobooth strip', letter: 'a letter', journal: 'a journal page', sticky: 'a sticky note' }[item.kind] || 'a note';
  toast(`${item.fromName} sent you ${what}. Pull it down to tear it off.`);
  S.printing = null;
  renderOutlet();
  if (S.printQueue.length) { await wait(600); printNext(); }
}
function stampReceiver(item) {
  const it = S.items.find(i => i.id === item.id) || item;
  if (it.receiver) return;
  it.receiver = locSnap(S.loc);
  it.arrivedAt = Date.now();
  if (it.distanceKm == null) it.distanceKm = geo.haversine(it.sender, it.receiver);
  T.updateItem(it);
}
function tear(id) {
  const it = S.items.find(i => i.id === id);
  if (!it) return;
  it.collectedBy = { ...(it.collectedBy || {}), [S.me.id]: Date.now() };
  T.updateItem(it);
  S.outlet = S.outlet.filter(x => x !== id);
  setTimeout(renderOutlet, 480);
  hideHint();
  setTimeout(() => openReader(it, true), 250);
}

/* ───────────────────────── box ───────────────────────── */
function renderBox() { if (S.me && SC) SC.setBox(boxItems()); }
function bumpBox() { SC?.bump(); sound.tap(); }

/* ───────────────────────── reader ───────────────────────── */
let readerItem = null, readerFresh = false;
function openReader(item, fresh = false) {
  readerItem = item; readerFresh = fresh;
  const wrap = $('#reader-paper'); wrap.innerHTML = '';
  const showLetter = () => { wrap.innerHTML = ''; wrap.appendChild(renderPaper(item)); };
  if (item.kind === 'letter' && fresh) {
    const env = renderPaper(item, 'envelope');
    env.title = 'open';
    env.onclick = () => { sound.tear(); showLetter(); };
    wrap.appendChild(env);
  } else {
    const p = renderPaper(item);
    if (['note', 'photo'].includes(item.kind)) p.classList.add('torn');
    wrap.appendChild(p);
  }
  const snd = item.sender || {};
  const who = isMine(item) ? 'you' : esc(item.fromName);
  $('#reader-info').innerHTML =
    `from ${who}${snd.name ? ' in ' + esc(snd.name) : ''} · sent ${geo.fmtTime(item.createdAt, snd.tz)} their time, ${geo.fmtTime(item.createdAt, myTz())} yours · ${esc(geo.fmtLong(item.createdAt, myTz()))}` +
    (item.kind === 'letter' && fresh ? '<br><b>tap the envelope to open it</b>' : '');
  $('#reader-keep').textContent = fresh ? 'put it in the box' : 'close';
  openOverlay('ov-reader');
}
function closeReader() {
  closeOverlay('ov-reader');
  if (readerFresh) { renderBox(); bumpBox(); }
  readerFresh = false;
}

/* ───────────────────────── composer ───────────────────────── */
function openComposer() {
  if (!S.me) return;
  hideHint(true);
  openOverlay('ov-compose');
  renderComposer();
  focusTyping();
}
const focusTyping = () => setTimeout(() => $('#tw-input').focus({ preventScroll: true }), 30);
function draftItem() {
  const pl = partnerPresence()?.loc;
  return {
    id: 'draft', kind: C.kind, runs: toRuns(C.buf), from: S.me.id, fromName: S.me.name, createdAt: Date.now(),
    sender: locSnap(S.loc), toGuess: pl || null, distanceKm: geo.haversine(S.loc, pl), no: nextNo(), daysUntil: daysUntil(Date.now()),
  };
}
function renderComposer() {
  $$('.pp').forEach(b => b.classList.toggle('on', b.dataset.kind === C.kind));
  const wrap = $('#compose-paper-wrap'); wrap.innerHTML = '';
  wrap.appendChild(renderPaper(draftItem()));
  renderTyped();
}
function toRuns(buf) {
  const runs = [];
  for (const ch of buf) {
    const last = runs[runs.length - 1], s = ch.s ? 1 : 0, r = ch.r === 'red' ? 1 : 0;
    if (last && last[1] === s && last[2] === r) last[0] += ch.c; else runs.push([ch.c, s, r]);
  }
  return runs;
}
function renderTyped() {
  const body = $('#compose-paper-wrap .body');
  if (body) body.innerHTML = runsHtml(toRuns(C.buf)) + '<span class="caret"></span>';
  const max = PAPERS[C.kind].max, n = C.buf.length;
  $('#compose-count').textContent = `${n} / ${max}`;
}
function lineLen() { let n = 0; for (let i = C.buf.length - 1; i >= 0 && C.buf[i].c !== '\n'; i--) n++; return n; }
function insertStr(str, quiet = false) {
  const max = PAPERS[C.kind].max;
  for (const c of str.replace(/\r/g, '')) {
    if (C.buf.length >= max) { sound.bell(); break; }
    C.buf.push({ c, s: false, r: 'black' }); // black ribbon only
    if (!quiet) {
      if (c === '\n') sound.carriage(); else if (c === ' ') sound.space(); else sound.key();
      if (lineLen() === PAPERS[C.kind].cols - 5) sound.bell();
    }
  }
  if (quiet) sound.key();
  renderTyped(); sendTyping();
}
function backspace() {
  if (!C.buf.length) return;
  if (C.honest) {
    for (let i = C.buf.length - 1; i >= 0; i--) {
      if (C.buf[i].c === '\n') return; // can't un-feed the paper
      if (!C.buf[i].s) { C.buf[i].s = true; sound.key(0.8); renderTyped(); return; }
    }
  } else { C.buf.pop(); sound.key(0.5); renderTyped(); }
}
function sendTyping() {
  const now = Date.now();
  if (now - C.lastTypingSent > 1200) { C.lastTypingSent = now; T.typing(S.me.id); }
}
async function sendComposed() {
  if (C.sending) return;
  if (!C.buf.some(ch => !ch.s && ch.c.trim())) { showHint('type something first'); return; }
  C.sending = true;
  const item = { ...draftItem(), id: uid(), honest: C.honest, collectedBy: { [S.me.id]: Date.now() } };
  delete item.distanceKm; item.distanceKm = geo.haversine(item.sender, item.toGuess);
  const lever = $('#lever'); lever.classList.add('pull'); sound.carriage();
  await wait(380); lever.classList.remove('pull');
  const paper = $('#compose-paper-wrap .paper'); paper.classList.add('sending');
  await wait(950);
  S.items.push(item);
  try { await T.sendItem(item); } catch (e) { toast('Could not send: ' + e.message); }
  C.buf = []; C.sending = false;
  closeOverlay('ov-compose');
  renderBox(); bumpBox();
  const p = partner(), pl = partnerPresence()?.loc;
  toast(p ? `Sent to ${p.name}${pl?.name ? ' in ' + pl.name : ''}. A copy is in your box.` : 'Sent. It will print as soon as your person joins this desk.');
}

/* ───────────────────────── photobooth ───────────────────────── */
const B = { stream: null, frames: [], image: null, busy: false };
async function openBooth() {
  if (!S.me) return;
  hideHint(true);
  resetBooth();
  openOverlay('ov-booth');
  const panel = $('.booth');
  panel.classList.toggle('bw', $('#booth-bw').checked);
  try {
    B.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
    $('#booth-video').srcObject = B.stream;
    panel.classList.remove('nocam'); $('#booth-shoot').disabled = false;
  } catch {
    panel.classList.add('nocam'); $('#booth-shoot').disabled = true;
  }
}
function closeBooth() {
  B.stream?.getTracks().forEach(t => t.stop()); B.stream = null;
  closeOverlay('ov-booth');
}
function resetBooth() {
  B.frames = []; B.image = null;
  $('#booth-strip').innerHTML = '<div class="strip-empty">4 frames will appear here</div>';
  $('#booth-send').disabled = true; $('#booth-caption').value = '';
}
function coverDraw(src, sw, sh, mirror) {
  const c = document.createElement('canvas'); c.width = 480; c.height = 360;
  const ctx = c.getContext('2d'), r = 4 / 3;
  let w = sw, h = sw / r; if (h > sh) { h = sh; w = sh * r; }
  if (mirror) { ctx.translate(480, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, 480, 360);
  return c;
}
function addFrame(canvas) {
  if (B.frames.length === 0) $('#booth-strip').innerHTML = '';
  B.frames.push(canvas);
  const thumb = document.createElement('canvas'); thumb.width = 240; thumb.height = 180;
  const tctx = thumb.getContext('2d'); if ($('#booth-bw').checked) tctx.filter = 'grayscale(1) contrast(1.1)';
  tctx.drawImage(canvas, 0, 0, 240, 180);
  $('#booth-strip').appendChild(thumb);
  if (B.frames.length === 4) composeStrip();
}
async function shootStrip() {
  if (B.busy || !B.stream) return;
  B.busy = true; resetBooth();
  const v = $('#booth-video'), cnt = $('#booth-count'), fl = $('#booth-flash');
  for (let i = 0; i < 4; i++) {
    for (let n = 3; n > 0; n--) { cnt.textContent = n; sound.tick(); await wait(650); }
    cnt.textContent = '';
    fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); sound.shutter();
    addFrame(coverDraw(v, v.videoWidth, v.videoHeight, true));
    await wait(500);
  }
  B.busy = false;
}
async function filesToStrip(files) {
  const list = [...files].filter(f => f.type.startsWith('image/')).slice(0, 4);
  if (!list.length) return;
  resetBooth();
  const imgs = await Promise.all(list.map(f => createImageBitmap(f)));
  for (let i = 0; i < 4; i++) { const im = imgs[i % imgs.length]; addFrame(coverDraw(im, im.width, im.height, false)); }
}
function composeStrip() {
  const W = 260, fw = 240, fh = 180, pad = 10, gap = 8, foot = 46;
  const H = pad + 4 * fh + 3 * gap + foot;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f7f5f0'; ctx.fillRect(0, 0, W, H);
  if ($('#booth-bw').checked) ctx.filter = 'grayscale(1) contrast(1.1)';
  B.frames.forEach((f, i) => ctx.drawImage(f, pad, pad + i * (fh + gap), fw, fh));
  ctx.filter = 'none'; ctx.fillStyle = '#2c2b29';
  ctx.font = '500 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
  ctx.fillText(`${(S.loc?.name || '').toUpperCase()} · ${geo.fmtDate(Date.now(), myTz())} · ${geo.fmtTime(Date.now(), myTz())}`, W / 2, H - 20);
  B.image = c.toDataURL('image/jpeg', 0.72);
  $('#booth-strip').innerHTML = `<img src="${B.image}" alt="strip preview">`;
  $('#booth-send').disabled = false;
}
async function sendStrip() {
  if (!B.image) return;
  const pl = partnerPresence()?.loc;
  const item = {
    id: uid(), kind: 'photo', format: 'strip', image: B.image, caption: $('#booth-caption').value.trim(), runs: [],
    from: S.me.id, fromName: S.me.name, createdAt: Date.now(), sender: locSnap(S.loc), toGuess: pl || null,
    distanceKm: geo.haversine(S.loc, pl), no: nextNo(), daysUntil: daysUntil(Date.now()), collectedBy: { [S.me.id]: Date.now() },
  };
  S.items.push(item);
  try { await T.sendItem(item); } catch (e) { toast('Could not send: ' + e.message); }
  closeBooth(); renderBox(); bumpBox();
  toast(partner() ? `Strip sent to ${partner().name}.` : 'Strip sent. It will print when your person joins.');
}

/* ───────────────────────── collection ───────────────────────── */
function openCollection() { if (!S.me) return; hideHint(true); renderCollection(); openOverlay('ov-collection'); }
function renderCollection() {
  const all = boxItems(), f = S.coll;
  const tabs = $('#coll-tabs');
  tabs.innerHTML = TABS.map(t => {
    const n = t.k === 'all' ? all.length : all.filter(i => i.kind === t.k).length;
    return `<button class="ctab ${f.tab === t.k ? 'on' : ''}" data-k="${t.k}" style="--c:${t.c};${t.fg ? '--fg:' + t.fg : ''}">${t.label}<small>${n}</small></button>`;
  }).join('');
  const tab = TABS.find(t => t.k === f.tab);
  $('.coll-sheet').style.setProperty('--sheet', tab.sheet);
  $$('#coll-who button').forEach(b => b.classList.toggle('on', b.dataset.v === f.who));
  $('#coll-order').textContent = f.order === 'new' ? 'newest first' : 'oldest first';

  const q = f.q.trim().toLowerCase();
  let list = all.filter(i => (f.tab === 'all' || i.kind === f.tab)
    && (f.who === 'both' || (f.who === 'me') === isMine(i))
    && (!q || (plainText(i) + ' ' + i.fromName + ' ' + (i.sender?.name || '')).toLowerCase().includes(q)));
  if (f.order === 'new') list = list.reverse();

  const el = $('#coll-list'); el.innerHTML = '';
  if (!list.length) { el.innerHTML = `<div class="empty-coll">${all.length ? 'nothing here with these filters' : 'nothing yet. Everything you send and tear off lands here.'}</div>`; return; }
  const groups = new Map();
  list.forEach(i => { const k = geo.monthKey(i.createdAt, myTz()); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
  for (const [, items] of groups) {
    const sec = document.createElement('div'); sec.className = 'month';
    sec.innerHTML = `<h4>${esc(geo.fmtMonth(items[0].createdAt, myTz()))}<small>${items.length} piece${items.length === 1 ? '' : 's'}</small></h4><div class="cards"></div>`;
    const cards = $('.cards', sec);
    items.forEach(it => {
      const b = document.createElement('button'); b.className = 'card';
      b.innerHTML = `<div class="clip"></div><div class="cap"><span>${isMine(it) ? 'from you' : 'from ' + esc(it.fromName)}</span><span>${geo.fmtDate(it.createdAt, myTz())}</span></div>`;
      const clip = $('.clip', b); clip.appendChild(renderPaper(it));
      b.onclick = () => openReader(it, false);
      cards.appendChild(b);
      requestAnimationFrame(() => { if (clip.scrollHeight > clip.clientHeight + 2) clip.classList.add('long'); });
    });
    el.appendChild(sec);
  }
}

/* ───────────────────────── settings ───────────────────────── */
function openSettings(invite = false) {
  if (!S.me) return;
  $('.settings').classList.toggle('invite', invite);
  $('#set-code').textContent = S.room.code;
  $$('input[name=locmode]').forEach(r => (r.checked = r.value === S.settings.locMode));
  $('#set-geo').checked = S.settings.useGeo;
  $('#set-city').value = S.settings.city || (S.loc && geo.CITIES.find(c => c.name === S.loc.name)?.name) || 'London';
  $('#set-freeze').checked = S.settings.freeze;
  $('#set-meet').value = S.room.meetDate || '';
  $('#set-light').value = S.settings.lighting;
  $('#set-desk').value = S.settings.desk || 'auto';
  $('#set-sound').checked = S.settings.sound;
  renderSettingsLoc();
  openOverlay('ov-settings');
}
function renderSettingsLoc() {
  const l = S.loc; if (!l) return;
  const src = { device: 'from this device, rounded to city level', timezone: 'from this device’s time zone', manual: 'set by hand' }[l.source] || '';
  $('#set-loc-now').innerHTML = `${esc(l.name)}${l.country ? ', ' + esc(l.country) : ''}<small>${esc(l.tz)} · ${src}${S.settings.freeze ? ' · frozen' : ''}</small>`;
}
async function applyLocSettings() {
  S.settings.locMode = $('input[name=locmode]:checked')?.value || 'auto';
  S.settings.useGeo = $('#set-geo').checked;
  S.settings.city = $('#set-city').value;
  S.settings.freeze = $('#set-freeze').checked;
  saveSettings();
  if (!S.settings.freeze) S.loc = null;
  await refreshLocation(!S.settings.freeze);
}

/* ───────────────────────── chrome ───────────────────────── */
function openOverlay(id) { $('#' + id).classList.add('open'); }
function closeOverlay(id) {
  const el = $('#' + id), was = el.classList.contains('open');
  el.classList.remove('open');
  if (was && ['ov-compose', 'ov-booth', 'ov-collection'].includes(id)) SC?.home();
}
let toastT;
function toast(msg, ms = 3800) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
let hintT;
function showHint(msg) { const h = $('#hint'); h.textContent = msg; h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 6000); }
function hideHint(done) { $('#hint').classList.remove('show'); if (done) localStorage.setItem('tw:hinted', '1'); }

function wireUI() {
  // pairing
  $('#pair-new').onclick = pairNew;
  $('#pair-join').onclick = pairJoin;
  document.querySelectorAll('#pair-tw button').forEach(b => b.onclick = () => { pairTw = b.dataset.c; applyTwColor(pairTw); sound.key(); });
  document.querySelectorAll('#set-tw button').forEach(b => b.onclick = () => { S.settings.twColor = b.dataset.c; saveSettings(); applyTwColor(b.dataset.c); sound.key(); });
  applyTwColor(pairTw);
  $('#pair-code').onkeydown = e => { if (e.key === 'Enter') pairJoin(); };

  // scene objects
  $('#menu-btn').onclick = () => openSettings();
  $('#home-btn').onclick = () => SC?.home();

  // overlays: click backdrop or [data-close] to close
  $$('.overlay').forEach(ov => {
    ov.addEventListener('click', e => {
      if (ov.classList.contains('locked')) return;
      if (e.target === ov || e.target.closest('[data-close]')) {
        if (ov.id === 'ov-booth') closeBooth();
        else if (ov.id === 'ov-reader') closeReader();
        else closeOverlay(ov.id);
      }
    });
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if ($('#ov-booth').classList.contains('open')) closeBooth();
    else if ($('#ov-reader').classList.contains('open')) closeReader();
    else if ($$('.overlay.open').length) ['ov-compose', 'ov-collection', 'ov-settings'].forEach(closeOverlay);
    else SC?.home();
  });

  // composer
  $$('.pp').forEach(b => b.onclick = () => { C.kind = b.dataset.kind; if (C.buf.length > PAPERS[C.kind].max) C.buf.length = PAPERS[C.kind].max; renderComposer(); focusTyping(); });
  $('#compose-paper-wrap').onclick = focusTyping;
  $('#lever').onclick = sendComposed;
  const ta = $('#tw-input');
  ta.addEventListener('beforeinput', e => {
    e.preventDefault();
    switch (e.inputType) {
      case 'insertText': case 'insertReplacementText': case 'insertCompositionText': if (e.data) insertStr(e.data); break;
      case 'insertLineBreak': case 'insertParagraph': insertStr('\n'); break;
      case 'insertFromPaste': case 'insertFromDrop': insertStr(e.data ?? e.dataTransfer?.getData('text/plain') ?? '', true); break;
      case 'deleteContentBackward': backspace(); break;
    }
  });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendComposed(); }
  });

  // photobooth
  $('#booth-shoot').onclick = shootStrip;
  $('#booth-file').onchange = e => { filesToStrip(e.target.files); e.target.value = ''; };
  $('#booth-bw').onchange = e => { $('.booth').classList.toggle('bw', e.target.checked); if (B.frames.length === 4) composeStrip(); };
  $('#booth-retake').onclick = resetBooth;
  $('#booth-send').onclick = sendStrip;

  // collection
  $('#coll-tabs').onclick = e => { const b = e.target.closest('.ctab'); if (b) { S.coll.tab = b.dataset.k; renderCollection(); } };
  $$('#coll-who button').forEach(b => b.onclick = () => { S.coll.who = b.dataset.v; renderCollection(); });
  $('#coll-q').oninput = e => { S.coll.q = e.target.value; renderCollection(); };
  $('#coll-order').onclick = () => { S.coll.order = S.coll.order === 'new' ? 'old' : 'new'; renderCollection(); };

  // reader
  $('#reader-keep').onclick = closeReader;

  // settings
  $('#set-copy').onclick = () => { navigator.clipboard?.writeText(S.room.code); toast('Desk code copied.'); };
  $('#set-open-partner').onclick = () => window.open(`${location.pathname}?room=${encodeURIComponent(S.room.code)}&new=1`, '_blank');
  $$('input[name=locmode]').forEach(r => r.onchange = applyLocSettings);
  $('#set-geo').onchange = applyLocSettings;
  $('#set-city').onchange = () => { $('input[name=locmode][value=manual]').checked = true; applyLocSettings(); };
  $('#set-freeze').onchange = applyLocSettings;
  $('#set-meet').onchange = e => { S.room.meetDate = e.target.value || null; T.setRoomField('meetDate', S.room.meetDate); };
  $('#set-light').onchange = e => { S.settings.lighting = e.target.value; saveSettings(); renderLighting(); };
  // test-only switch, shown when running locally (or with ?test in the URL)
  { // peek at the other person's desk without changing settings
    const pb = $('#peek-btn'); pb.hidden = false;
    pb.onclick = () => {
      peekDesk = null;
      const mine = deskStyle();
      peekDesk = mine === 'studio' ? 'classic' : 'studio';
      if (pb.dataset.on) { peekDesk = null; delete pb.dataset.on; } else pb.dataset.on = '1';
      const now = deskStyle();
      pb.textContent = pb.dataset.on ? `Back to my desk ⇄` : (now === 'studio' ? 'See the classic desk ⇄' : "See Justin's desk ⇄");
      SC?.setDeskStyle(now);
      renderPresence();
    };
  }
  $('#set-desk').onchange = e => { S.settings.desk = e.target.value; saveSettings(); renderPresence(); };
  $('#set-sound').onchange = e => { S.settings.sound = sound.on = e.target.checked; saveSettings(); };
  $('#set-leave').onclick = () => { pushPresence(false); sessionStorage.removeItem('tw:me'); location.href = location.pathname; };
}

boot();

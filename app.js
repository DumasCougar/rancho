// Rancho · menús sin pensar
'use strict';
const APP_VERSION = '1.21.1';
const SUPA = 'https://gnhwgcsafiugqzkexblj.supabase.co';
const SUPA_KEY = 'sb_publishable_YuSfwgApmlm0xcBwTAvN_Q_8KMisif4';
const DEMO = /[?&]demo\b/.test(location.search);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('rancho.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('rancho.' + k) : localStorage.setItem('rancho.' + k, JSON.stringify(v)); } catch {} },
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const SECTIONS = ['Fruta y verdura', 'Carne', 'Pescado', 'Lácteos y huevos', 'Panadería', 'Despensa', 'Congelados', 'Platos cocinados congelados', 'Comida preparada en bote', 'Snacks', 'Especias y salsas', 'Bebidas', 'Otros'];
const DAYN = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MEALS = [['desayuno', 'Desayuno'], ['comida', 'Comida'], ['cena', 'Cena']];
const WORLD = ['Mediterránea', 'Casera española', 'Italiana', 'Asiática', 'Mexicana', 'India', 'Griega', 'Árabe', 'Peruana', 'Francesa'];
const STYLES = ['De cuchara', 'Rápida', 'Ligera', 'Proteica', 'Vegetariana', 'Para niños', 'Low cost'];
const VARIETY = [['siempre', 'Lo de siempre'], ['variado', 'Variado'], ['sorpresa', 'Sorpréndeme']];
const VARHINT = { siempre: 'Platos conocidos y de casa.', variado: 'Mezcla platos conocidos con otros distintos, sin parecerse entre ellos.', sorpresa: 'Platos poco habituales y de otros países, aunque no sean de las cocinas marcadas.' };
const APPLIANCES = ['Horno', 'Microondas', 'Freidora de aire', 'Robot de cocina (tipo Thermomix)', 'Olla exprés', 'Olla lenta', 'Plancha o grill', 'Batidora', 'Wok', 'Barbacoa', 'Panificadora', 'Sandwichera'];
const AVANZADA_URL = 'https://dumascougar.github.io/senda-web/';
const INSTRUCCION_URL = 'https://dumascougar.github.io/instruccion/';
const DIETS = ['Omnívora', 'Pescetariana', 'Vegetariana', 'Vegana', 'Sin gluten', 'Sin lactosa'];
const isoDay = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const todayIso = () => isoDay(new Date());

// ------------------------------------------------------------------ conexión con Supabase
let session = store.get('session', null);
let me = store.get('me', null);  // {ok, admin, name, email}

async function authFetch(path, body) {
  const r = await fetch(SUPA + path, { method: 'POST', headers: { apikey: SUPA_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || j.msg || j.message || 'Error ' + r.status); e.status = r.status; throw e; }
  return j;
}
function saveSession(j) {
  session = { access_token: j.access_token, refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: { id: j.user.id, email: j.user.email } };
  store.set('session', session);
}
async function ensureFresh() {
  if (!session) throw new Error('Sin sesión');
  if (session.expires_at - 60 > Date.now() / 1000) return;
  saveSession(await authFetch('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }));
}
async function api(path, { method = 'GET', body, prefer } = {}) {
  await ensureFresh();
  const h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' };
  if (prefer) h.Prefer = prefer;
  const r = await fetch(SUPA + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) throw new Error((j && (j.message || j.msg || j.error_description || j.error)) || 'Error ' + r.status);
  return j;
}
const q = f => Object.entries(f || {}).map(([k, v]) => `${k}=${v === null ? 'is.null' : 'eq.' + encodeURIComponent(v)}`).join('&');
let db = {
  select: (t, f, extra = '') => api(`/rest/v1/${t}?select=*${f && Object.keys(f).length ? '&' + q(f) : ''}${extra}`),
  insert: (t, rows) => api(`/rest/v1/${t}`, { method: 'POST', body: rows, prefer: 'return=representation' }),
  upsert: (t, rows) => api(`/rest/v1/${t}`, { method: 'POST', body: rows, prefer: 'resolution=merge-duplicates,return=minimal' }),
  update: (t, f, patch) => api(`/rest/v1/${t}?${q(f)}`, { method: 'PATCH', body: patch, prefer: 'return=representation' }),
  del: (t, f) => api(`/rest/v1/${t}?${q(f)}`, { method: 'DELETE' }),
  rpc: (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} }),
  async ai(payload) {
    await ensureFresh();
    const r = await fetch(SUPA + '/functions/v1/rancho-ai', { method: 'POST',
      headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || (r.status === 404 ? 'La IA de Rancho todavía no está activada.' : 'Error ' + r.status));
    return j.result;
  },
  login: (email, password) => authFetch('/auth/v1/token?grant_type=password', { email, password }),
  requestAccess: async args => {
    const r = await fetch(SUPA + '/rest/v1/rpc/rancho_request_access', { method: 'POST', headers: { apikey: SUPA_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.message || 'Error ' + r.status); }
  },
};
if (DEMO && window.RanchoDemo) db = window.RanchoDemo(db);

// ------------------------------------------------------------------ estado
let households = [], hh = null, members = [], menu = null, items = [], recipes = [], proposals = [], purchases = [];
let curList = store.get('list', '');
let tab = store.get('tab', 'menu');
const cacheKey = () => 'cache.' + (session?.user?.id || '') + '.' + (hh?.id || '');
function saveCache() { if (hh) store.set(cacheKey(), { hh, members, menu, items, recipes, proposals, purchases, at: Date.now() }); }
function loadCache() {
  const c = store.get(cacheKey(), null);
  if (c) ({ members, menu, items, recipes, proposals } = c), purchases = c.purchases || [];
}
const settings = () => Object.assign({ people: 2, meals: ['comida', 'cena'], cuisines: ['Mediterránea', 'Casera española'], diet: 'Omnívora', allergies: '', dislikes: '', appliances: ['Horno', 'Microondas'] }, hh?.settings || {});
const myName = () => me?.name || (session?.user?.email || '').split('@')[0];
const initials = s => (String(s || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '?').toUpperCase();

// ------------------------------------------------------------------ utilidades de interfaz
let toastT;
function toast(msg, ms = 2600, action) {
  const t = $('toast'); clearTimeout(toastT);
  t.innerHTML = esc(msg) + (action ? ` <button type="button">${esc(action.label)}</button>` : '');
  if (action) t.querySelector('button').onclick = () => { t.hidden = true; action.fn(); };
  t.hidden = false; toastT = setTimeout(() => (t.hidden = true), ms);
}
let sheetClose = null;
function openSheet(html, onClose) {
  $('sheetBody').innerHTML = html; $('sheet').hidden = false; sheetClose = onClose || null;
  setTimeout(() => voiceify($('sheetBody')), 0);
  $('sheet').querySelector('.sheet-card').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  return $('sheetBody');
}
function closeSheet() {
  if ($('sheet').hidden) return;
  $('sheet').hidden = true; document.body.style.overflow = '';
  const f = sheetClose; sheetClose = null; if (f) f();
}
$('sheetX').onclick = closeSheet;
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('cook').hidden) closeCook(); else closeSheet(); } });
function confirmSheet(title, text, okLabel, fn, danger = true) {
  const b = openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="btn ${danger ? 'accent' : 'primary'}" id="cOk">${esc(okLabel)}</button><button class="btn ghost" id="cNo">Cancelar</button></div>`);
  b.querySelector('#cOk').onclick = () => { closeSheet(); fn(); };
  b.querySelector('#cNo').onclick = closeSheet;
}
const BUSY = ['Pelando patatas…', 'Mirando qué hay de temporada…', 'Buscando recetas de confianza…', 'Cuadrando la semana…', 'Echando un ojo a la despensa…', 'Afilando cuchillos…', 'Probando de sal…', 'Haciendo la lista de la compra…'];
let busyT;
function busy(on, sub = '') {
  $('busy').hidden = !on; clearInterval(busyT);
  if (!on) return;
  let i = 0; $('busyMsg').textContent = BUSY[0]; $('busySub').textContent = sub;
  busyT = setInterval(() => { i = (i + 1) % BUSY.length; $('busyMsg').textContent = BUSY[i]; }, 3200);
}
function errMsg(err) {
  if (!navigator.onLine || err instanceof TypeError) return 'Sin conexión. Inténtalo cuando tengas internet.';
  return err.message || 'Algo ha fallado';
}
async function share(title, text, url) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const full = text + (url ? '\n' + url : '');
  try { await navigator.clipboard.writeText(full); toast('Copiado. Pégalo donde quieras', 2500, { label: 'WhatsApp', fn: () => open('https://wa.me/?text=' + encodeURIComponent(full)) }); }
  catch { open('https://wa.me/?text=' + encodeURIComponent(full)); }
}
function fmtQty(qty, unit, factor = 1) {
  if (qty == null || qty === '' || isNaN(qty)) return unit ? String(unit) : 'al gusto';
  let v = Number(qty) * factor;
  if (['g', 'ml'].includes(unit) && v >= 1000) { v = v / 1000; unit = unit === 'g' ? 'kg' : 'l'; }
  const r = v >= 100 ? Math.round(v / 5) * 5 : v >= 10 ? Math.round(v) : Math.round(v * 4) / 4;
  const s = String(r).replace('.', ',').replace(',25', ' ¼').replace(',5', ' ½').replace(',75', ' ¾').replace(/^0 /, '');
  return (s + ' ' + (unit || '')).trim();
}
function dayLabel(iso) {
  const d = new Date(iso + 'T12:00:00');
  return `${DAYN[d.getDay()]} ${d.getDate()}`;
}

// ------------------------------------------------------------------ voz (dictado)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const NUMS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, quinientos: 500, quinientas: 500, mil: 1000, medio: 0.5, media: 0.5, cuarto: 0.25 };
const UNIT_WORDS = [[/^(kilos?|kilogramos?|kg)$/, 'kg'], [/^(gramos?|gr|g)$/, 'g'], [/^(litros?|l)$/, 'l'], [/^(mililitros?|ml)$/, 'ml'], [/^(paquetes?)$/, 'paquete'], [/^(latas?)$/, 'lata'], [/^(botes?)$/, 'bote'], [/^(docenas?)$/, 'docena'], [/^(bolsas?)$/, 'bolsa'], [/^(manojos?)$/, 'manojo'], [/^(unidades?|piezas?)$/, 'ud']];
/** «dos kilos de patatas, una docena de huevos y leche» → [{name, qty}] */
function parseSpoken(text) {
  let t = ' ' + String(text).toLocaleLowerCase('es-ES').replace(/\s+/g, ' ').replace(/[.;]/g, ',') + ' ';
  t = t.replace(/ (\S+) (kilos?|litros?|docenas?) y medio /g, (m, n, u) => ` ${(NUMS[n] ?? parseFloat(n)) + 0.5} ${u} `)
       .replace(/ kilo y medio /g, ' 1.5 kilos ').replace(/ litro y medio /g, ' 1.5 litros ').replace(/ medio kilo /g, ' 0.5 kilos ').replace(/ medio litro /g, ' 0.5 litros ').replace(/ cuarto (de )?kilo /g, ' 0.25 kilos ');
  return t.split(/,| y | e | además | ademas | también | tambien /).map(x => x.trim()).filter(Boolean).map(part => {
    const w = part.split(' '); let n = null, u = ''; const k = i => norm(w[i] || '');
    if (w[0] && (NUMS[k(0)] !== undefined || /^\d+([.,]\d+)?$/.test(w[0]))) { n = NUMS[k(0)] ?? parseFloat(w[0].replace(',', '.')); w.shift(); }
    if (w[0] && NUMS[k(0)] !== undefined && n >= 100) { n += NUMS[k(0)]; w.shift(); }  // «doscientos cincuenta»
    const uw = UNIT_WORDS.find(([re]) => re.test(k(0))); if (uw) { u = uw[1]; w.shift(); }
    if (w[0] === 'de' || w[0] === 'del') w.shift();
    const name = w.join(' ').trim();
    return name ? { name, qty: n != null ? `${String(n).replace('.', ',')} ${u || 'ud'}`.trim() : (u ? `1 ${u}` : '') } : null;
  }).filter(Boolean);
}
let listening = null;
function voiceify(root) {
  if (!SR || !root) return;
  root.querySelectorAll('[data-voice]').forEach(el => {
    if (el.dataset.vdone) return; el.dataset.vdone = '1';
    const wrap = document.createElement('span'); wrap.className = 'vwrap' + (el.tagName === 'TEXTAREA' ? ' ta' : '');
    el.parentNode.insertBefore(wrap, el); wrap.appendChild(el);
    const mic = document.createElement('button'); mic.type = 'button'; mic.className = 'mic'; mic.setAttribute('aria-label', 'Dictar por voz'); mic.textContent = '🎤';
    wrap.appendChild(mic);
    mic.onclick = () => listen(el, mic);
  });
}
function listen(el, mic) {
  if (listening) { listening.stop(); return; }
  const rec = new SR(); rec.lang = 'es-ES'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  const mode = el.dataset.voice, before = mode ? '' : el.value.trim();
  let final = '';
  rec.onstart = () => { listening = rec; mic.classList.add('on'); toast('Te escucho… di lo que quieras añadir', 4000); };
  rec.onresult = ev => {
    let interim = ''; final = '';
    for (const r of ev.results) (r.isFinal ? (final += r[0].transcript) : (interim += r[0].transcript));
    el.value = (before ? before + ' ' : '') + (final || interim);
  };
  rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('Permite el micrófono para dictar (en el candado de la barra de direcciones)', 6000); else if (ev.error === 'no-speech') toast('No te he oído. Pulsa 🎤 y habla'); };
  rec.onend = async () => {
    listening = null; mic.classList.remove('on');
    const said = final.trim(); if (!said || !mode || !hh) return;
    if (mode === 'pantry' || mode === 'shop') {
      const list = parseSpoken(said); if (!list.length) return;
      el.value = '';
      await saveItems(list.map(x => ({ id: uid(), kind: mode, name: x.name, qty: x.qty, section: guessSection(x.name), done: false, deleted: false, source: 'voz', list: mode === 'shop' ? curList : '' })));
      render(); toast(`Añadido: ${list.map(x => nice(x.name) + (x.qty ? ' (' + x.qty + ')' : '')).join(', ')}`, 5000);
    }
  };
  try { rec.start(); } catch { toast('No se pudo usar el micrófono'); }
}

// ------------------------------------------------------------------ entrada / salida
$('lVer').textContent = 'Versión ' + APP_VERSION + (DEMO ? ' · DEMO' : '');
function showLogin(msg) {
  closeSheet(); $('app').hidden = true; $('login').hidden = false; askMode(false);
  $('lMsg').textContent = msg || '';
  setTimeout(() => { if (!$('loginForm').hidden) $('lEmail').focus(); }, 50);
  window.TrincheraCuenta?.welcome('rancho', () => askMode(true));
}
function logout(msg) {
  const s = session; session = null; me = null; hh = null; households = []; menu = null; items = []; recipes = []; proposals = []; members = [];
  store.set('session', null); store.set('me', null);
  if (s && !DEMO) fetch(SUPA + '/auth/v1/logout', { method: 'POST', headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + s.access_token } }).catch(() => {});
  showLogin(msg);
}
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('lBtn'); btn.disabled = true; btn.textContent = 'Entrando…'; $('lMsg').textContent = '';
  try {
    saveSession(await db.login($('lEmail').value.trim(), $('lPass').value));
    me = await db.rpc('rancho_me'); store.set('me', me);
    if (!me || !me.ok) {
      const st = await db.rpc('apps_status').catch(() => null);
      if (st && st.prueba_terminada) logout(TRIAL_OVER);
      else if (st && st.avanzada && !st.rancho_suspendido) { $('lPass').value = ''; offerRancho(); }
      else logout(st && st.rancho_suspendido ? 'Tu acceso a Rancho está suspendido. Habla con el administrador.' : 'Tu cuenta no tiene acceso a Rancho. Pídelo abajo.');
    }
    else { $('lPass').value = ''; await start(); toast(`Hola${me.name ? ', ' + me.name : ''} 👋`); }
  } catch (err) {
    $('lMsg').textContent = !navigator.onLine ? 'Sin conexión. La primera vez necesitas internet para entrar.'
      : /invalid/i.test(err.message) ? 'Correo o contraseña incorrectos.' : err.message;
  }
  btn.disabled = false; btn.textContent = 'Entrar';
});
const TRIAL_OVER = 'Tu prueba de 30 días ha terminado. Ya hemos avisado al administrador para que te dé más tiempo.';
let appsSt = null;
// Pruebas de 30 días
async function trialChecks() {
  try { appsSt = await db.rpc('apps_status'); } catch { return; }
  if (appsSt?.dias_prueba != null && appsSt.dias_prueba <= 7 && store.get('trialWarn', '') !== todayIso()) {
    store.set('trialWarn', todayIso()); toast(`Te ${appsSt.dias_prueba === 1 ? 'queda 1 día' : `quedan ${appsSt.dias_prueba} días`} de prueba`, 6000);
  }
  if (!me?.admin) return;
  let list = []; try { list = await db.rpc('admin_trials') || []; } catch { return; }
  trials = list; render();
  const pend = list.filter(t => t.expired && !t.reviewed);
  const key = pend.map(t => t.id).sort().join(',') + '|' + todayIso();
  if (pend.length && $('sheet').hidden && store.get('trialSeen', '') !== key) { store.set('trialSeen', key); adminSheet(); }
}
let trials = [];
const appNames = a => (a || []).map(x => ({ avanzada: 'Avanzada', rancho: 'Rancho', instruccion: 'Instrucción' })[x] || x).join(', ') || 'ninguna app';
function trialsSheet() {
  const pend = trials.filter(t => t.expired && !t.reviewed), act = trials.filter(t => !t.expired), blk = trials.filter(t => t.expired && t.reviewed);
  const row = t => `<div class="person" data-t="${t.id}"><span class="avatar">${esc(initials(t.name || t.email))}</span><span class="grow"><b>${esc(t.name || t.email.split('@')[0])}</b><br><small class="soft">${esc(t.email)} · ${t.expired ? appNames(t.apps) : `quedan ${t.dias} días`}</small></span></div>
    <div class="row wrap" style="margin:0 0 10px 48px"><button class="btn sm ghost" data-x="30" data-id="${t.id}">＋30 días</button><button class="btn sm primary" data-x="inf" data-id="${t.id}">Para siempre</button>${t.expired && !t.reviewed ? `<button class="btn sm link" data-x="no" data-id="${t.id}">Dejar bloqueado</button>` : ''}</div>`;
  const b = openSheet(`<h2>Pruebas de 30 días</h2><p class="soft">Las cuentas nuevas tienen 30 días en Avanzada, Rancho e Instrucción. Al acabar se bloquean hasta que decidas.</p>
    ${pend.length ? `<label>Han terminado (${pend.length})</label><div class="box">${pend.map(row).join('')}</div>` : ''}
    ${act.length ? `<label>De prueba (${act.length})</label><div class="box">${act.map(row).join('')}</div>` : ''}
    ${blk.length ? `<label>Bloqueados (${blk.length})</label><div class="box">${blk.map(row).join('')}</div>` : ''}
    ${trials.length ? '' : '<p class="empty">Nadie está de prueba ahora mismo.</p>'}`);
  b.querySelectorAll('[data-x]').forEach(x => x.onclick = async () => {
    const id = x.dataset.id, t = trials.find(y => y.id === id);
    try {
      if (x.dataset.x === 'no') { await db.rpc('admin_trial_dismiss', { uid: id }); toast(`${t.name || t.email} se queda bloqueado`); }
      else { await db.rpc('admin_extend', { uid: id, p_days: x.dataset.x === 'inf' ? null : 30 }); toast(x.dataset.x === 'inf' ? 'Desbloqueado para siempre ✓' : 'Desbloqueado 30 días más ✓'); }
      trials = await db.rpc('admin_trials') || []; render(); trialsSheet();
    } catch (err) { toast(errMsg(err)); }
  });
}

// Quien ya usa Avanzada puede activarse Rancho con un botón
function offerRancho() {
  const b = openSheet(`<h2>¡Ya tienes Avanzada!</h2><p>Con tu misma cuenta puedes usar también <b>Rancho</b>: menús de la semana, recetas y lista de la compra sin pensar.</p>
    <div class="actions"><button class="btn accent" id="oYes">Activar Rancho</button><button class="btn ghost" id="oNo">Ahora no</button></div>`, () => { if (!me?.ok) logout(); });
  b.querySelector('#oNo').onclick = closeSheet;
  b.querySelector('#oYes').onclick = async () => {
    try { await db.rpc('rancho_self_join'); me = await db.rpc('rancho_me'); store.set('me', me); sheetClose = null; closeSheet(); await start(); toast('¡Bienvenido a Rancho! 🍽'); }
    catch (err) { toast(errMsg(err), 6000); }
  };
}
// Apps nuevas de la familia: aviso a quien aún no las tiene (familia/apps.json)
function novedades() {
  if (!window.TrincheraNovedades || !session) return;
  TrincheraNovedades.check({ current: 'rancho', user: session.user.id,
    has: async () => {
      const st = await db.rpc('apps_status');
      if (!instrMeta) { const u = await api('/auth/v1/user'); instrMeta = u?.user_metadata?.instruccion || {}; }
      return { avanzada: !!st.avanzada, rancho: true, instruccion: !!instrMeta.profile };
    },
    open: app => app.id === 'avanzada' ? openAvanzada() : open(app.url, '_blank', 'noopener') });
}
async function openAvanzada() {
  try {
    const st = await db.rpc('apps_status');
    if (!st.avanzada) await db.rpc('avanzada_self_join');
    open(AVANZADA_URL, '_blank', 'noopener');
  } catch (err) { toast(errMsg(err), 6000); }
}
function askMode(on) {
  $('loginForm').hidden = on; $('askForm').hidden = !on; $('askDone').hidden = true; $('aMsg').textContent = '';
  if (on) { if (!$('aEmail').value) $('aEmail').value = $('lEmail').value.trim(); setTimeout(() => $('aName').focus(), 50); }
}
$('askBtn').onclick = () => askMode(true);
$('aBack').onclick = () => askMode(false);
$('aDoneBack').onclick = () => askMode(false);
$('askForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $('aBtn'); btn.disabled = true; btn.textContent = 'Enviando…'; $('aMsg').textContent = '';
  try {
    await db.requestAccess({ p_name: $('aName').value, p_email: $('aEmail').value, p_message: $('aText').value });
    $('aDoneMail').textContent = $('aEmail').value.trim();
    $('askForm').reset(); $('askForm').hidden = true; $('askDone').hidden = false;
  } catch (err) { $('aMsg').textContent = errMsg(err); }
  btn.disabled = false; btn.textContent = 'Enviar solicitud';
});

// ------------------------------------------------------------------ arranque y carga de datos
async function start() {
  $('login').hidden = true; $('app').hidden = false;
  $('meBtn').textContent = initials(myName());
  const pendingJoin = new URLSearchParams(location.search).get('unirse');
  if (pendingJoin) store.set('join', pendingJoin.toUpperCase());
  households = store.get('households.' + session.user.id, []);
  hh = households.find(h => h.id === store.get('hh', '')) || households[0] || null;
  if (hh) { loadCache(); render(); }
  try { await loadHouseholds(); } catch (err) { if (!households.length) { render(); toast(errMsg(err)); } return; }
  const join = store.get('join', null);
  if (join) { store.set('join', null); history.replaceState(null, '', location.pathname + (DEMO ? '?demo' : '')); return joinSheet(join); }
  trialChecks();
  novedades();
  if (!hh) return render();
  await refresh();
}
async function loadHouseholds() {
  households = await db.select('rancho_households', {}, '&order=created_at.asc');
  store.set('households.' + session.user.id, households);
  hh = households.find(h => h.id === (hh?.id || store.get('hh', ''))) || households[0] || null;
  if (hh) store.set('hh', hh.id);
}
let refreshing = false;
async function refresh(quiet = true) {
  if (!hh || refreshing || !session) return;
  refreshing = true;
  try {
    await flushQueue();
    const [m, mn, it, rc, pr, hrow, pu] = await Promise.all([
      db.select('rancho_hh_members', { household_id: hh.id }, '&order=joined_at.asc'),
      db.select('rancho_menus', { household_id: hh.id, archived: false }, '&order=created_at.desc&limit=1'),
      db.select('rancho_items', { household_id: hh.id, deleted: false }, '&order=updated_at.asc'),
      db.select('rancho_recipes', { household_id: hh.id }, '&order=updated_at.desc&limit=300'),
      db.select('rancho_proposals', { household_id: hh.id, status: 'open' }, '&order=created_at.asc'),
      db.select('rancho_households', { id: hh.id }),
      db.select('rancho_purchases', { household_id: hh.id }, '&order=day.desc&limit=1000').catch(() => purchases),
    ]);
    purchases = pu || [];
    members = m || []; menu = (mn && mn[0]) || null; items = mergeQueued(it || []); recipes = rc || []; proposals = pr || [];
    if (hrow && hrow[0]) { hh = hrow[0]; households = households.map(h => h.id === hh.id ? hh : h); }
    saveCache(); render();
    purgeOldMenus();
    instruccionCheck();
  } catch (err) {
    if (/JWT|refresh|expired|invalid/i.test(err.message)) logout('Tu sesión ha caducado. Vuelve a entrar.');
    else if (!quiet) toast(errMsg(err));
  } finally { refreshing = false; }
}
// Comprobar cambios de los demás cada poco mientras la app está a la vista
setInterval(() => { const a = document.activeElement; if (document.visibilityState === 'visible' && navigator.onLine && $('sheet').hidden && $('cook').hidden && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.value)) refresh(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
addEventListener('online', () => refresh());

// Cola de cambios de la lista/despensa hechos sin conexión
let queue = store.get('queue', []);
function queueItem(row) { queue = queue.filter(r => !(r.id === row.id && r.household_id === row.household_id)); queue.push(row); store.set('queue', queue); }
function mergeQueued(rows) {
  if (!queue.length) return rows;
  const map = new Map(rows.map(r => [r.id, r]));
  for (const r of queue) if (r.household_id === hh.id) { if (r.deleted) map.delete(r.id); else map.set(r.id, r); }
  return [...map.values()];
}
let flushing = null;
async function flushQueue() {
  if (flushing) { await flushing.catch(() => {}); }
  if (!queue.length || !navigator.onLine) return;
  const sent = queue.slice();
  const KEYS = { household_id: '', id: '', kind: 'shop', name: '', qty: '', section: 'Otros', done: false, deleted: false, source: '', updated_by: '', list: '', note: '' };
  flushing = db.upsert('rancho_items', sent.map(r => Object.fromEntries(Object.entries(KEYS).map(([k, d]) => [k, r[k] ?? d]))));
  try { await flushing; } finally { flushing = null; }
  queue = queue.filter(r => !sent.includes(r)); store.set('queue', queue);
}
const nice = t => { const x = String(t || '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es-ES'); return x ? x[0].toLocaleUpperCase('es-ES') + x.slice(1) : x; };
const UNITS = ['ud', 'g', 'kg', 'ml', 'l', 'paquete', 'lata', 'bote', 'docena', 'bolsa', 'manojo'];
function splitQty(q) { const t = String(q || '').trim().replace(/\s*\([^)]*\)\s*$/, ''); const m = t.match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/); return m ? [m[1], m[2]] : ['', t]; }
// Cantidad × peso por unidad = total. Se guarda como «1,5 kg (3 × 500 g)» para que el resto de Rancho lea el total.
const WUNITS = ['g', 'kg', 'ml', 'l'];
const fmtN = n => String(Math.round(n * 100) / 100).replace('.', ',');
function totalQty(cant, peso, pu) {
  const c = num(cant), p = num(peso);
  if (c && p) { let v = c * p, u = pu; if (u === 'g' && v >= 1000) { v /= 1000; u = 'kg'; } if (u === 'ml' && v >= 1000) { v /= 1000; u = 'l'; }
    return `${fmtN(v)} ${u} (${fmtN(c)} × ${fmtN(p)} ${pu})`; }
  if (p) return `${fmtN(p)} ${pu}`;
  if (c) return `${fmtN(c)} ud`;
  return '';
}
function qtyParts(q) {
  const t = String(q || '').trim(); const m = t.match(/\((\d+(?:[.,]\d+)?)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(g|kg|ml|l)\)\s*$/i);
  if (m) return { cant: m[1], peso: m[2], pu: m[3].toLowerCase() };
  const [n, u] = splitQty(t); const ul = (u || '').toLowerCase();
  if (WUNITS.includes(ul)) return { cant: '', peso: n, pu: ul };
  if (!ul || ul === 'ud' || ul === 'uds' || ul === 'unidades') return { cant: n, peso: '', pu: 'g' };
  return { cant: n, peso: '', pu: 'g', other: u };
}
// Unidades que hay de un producto, para la columna «Uds» de la despensa
function unitsOf(q) { const p = qtyParts(q); if (p.other) { const n = num(p.cant); if (!n) return null; if (/^docenas?$/i.test(p.other)) return fmtN(n * 12); return /^(latas?|botes?|paquetes?|bolsas?|manojos?|botellas?|cajas?|tarros?|bandejas?|bricks?)$/i.test(p.other) ? fmtN(n) : null; } const c = num(p.cant); return c ? fmtN(c) : null; }
function productFields(pre, v = {}) {
  return `<label for="${pre}N">Descripción</label><input id="${pre}N" data-voice${pre === 'pan' ? '="pantry"' : ''} value="${esc(v.name || '')}" placeholder="Ej.: yogur natural" maxlength="120" autocomplete="off">
    <div class="addrow" style="margin:8px 0 0;align-items:flex-end">
      <div style="flex:1"><label for="${pre}C">Cantidad (ud)</label><input id="${pre}C" inputmode="decimal" value="${esc(v.cant || '')}" placeholder="Opcional"></div>
      <div style="flex:1.4"><label for="${pre}P">Peso por ud</label><div class="addrow" style="margin:0"><input id="${pre}P" inputmode="decimal" value="${esc(v.peso || '')}" placeholder="Opcional" style="flex:1;min-width:0"><select id="${pre}U" style="flex:0 0 64px" aria-label="Unidad de peso">${WUNITS.map(u => `<option ${u === (v.pu || 'g') ? 'selected' : ''}>${u}</option>`).join('')}</select></div></div></div>
    <div class="addrow" style="margin:8px 0 0;align-items:flex-end">
      <div style="flex:1"><label for="${pre}T">Total</label><input id="${pre}T" readonly tabindex="-1" placeholder="—" style="background:#f4efe4;font-weight:600"></div>
      <div style="flex:1.4"><label for="${pre}S">Sección</label><select id="${pre}S"><option value="">Automática</option>${SECTIONS.map(x => `<option ${x === v.section ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>`;
}
function wireProductFields(root, pre) {
  const g = id => root.querySelector('#' + pre + id);
  const upd = () => { g('T').value = totalQty(g('C').value, g('P').value, g('U').value).replace(/\s*\(.*\)$/, ''); const so = g('S').options[0]; so.textContent = g('N').value.trim() ? 'Automática · ' + guessSection(g('N').value) : 'Automática'; };
  ['N', 'C', 'P'].forEach(k => g(k).addEventListener('input', upd)); g('U').addEventListener('change', upd); upd();
  return { name: () => g('N').value.trim(), qty: () => totalQty(g('C').value, g('P').value, g('U').value), section: n => g('S').value || guessSection(n),
    reset: () => { ['N', 'C', 'P'].forEach(k => (g(k).value = '')); g('S').value = ''; upd(); g('N').focus(); } };
}
async function saveItems(rows) {
  rows.forEach(r => { r.household_id = hh.id; r.updated_by = myName(); if (r.name && !r.deleted) r.name = nice(r.name); });
  const byId = new Map(items.map(i => [i.id, i]));
  rows.forEach(r => { if (r.deleted) byId.delete(r.id); else byId.set(r.id, { ...byId.get(r.id), ...r }); });
  items = [...byId.values()]; saveCache();
  rows.forEach(queueItem);
  try { await flushQueue(); } catch { /* se queda en cola */ }
}

// ------------------------------------------------------------------ navegación
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { if (!$('cook').hidden) closeCook(); sheetClose = null; closeSheet(); tab = b.dataset.tab; store.set('tab', tab); render(); scrollTo(0, 0); });
$('meBtn').onclick = accountSheet;
$('hhBtn').onclick = () => hh ? householdSheet() : null;

function render() {
  // Conserva lo que se está escribiendo: las actualizaciones automáticas no deben borrar las casillas
  const keep = [...$('view').querySelectorAll('input[id], textarea[id], select[id]')].map(el => ({ id: el.id, v: el.value, f: document.activeElement === el, s: el.selectionStart, e: el.selectionEnd }));
  draw();
  for (const k of keep) {
    const el = document.getElementById(k.id); if (!el || !$('view').contains(el)) continue;
    if (k.v && !el.value) el.value = k.v;
    if (k.f) { el.focus({ preventScroll: true }); try { el.setSelectionRange(k.s, k.e); } catch {} }
  }
}
function draw() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  requestAnimationFrame(() => { const t = document.querySelector('.tabs'); const h = t && !t.hidden && getComputedStyle(t).display !== 'none' ? Math.round(t.getBoundingClientRect().height) : 0; document.documentElement.style.setProperty('--navh', h + 'px'); });
  $('hhName').textContent = hh ? hh.name + (members.length > 1 ? ` · ${members.length} personas` : '') : '';
  const pending = items.filter(i => i.kind === 'shop' && !i.done).length;
  $('listBadge').hidden = !pending; $('listBadge').textContent = pending;
  if (!hh) return renderNoHousehold();
  ({ menu: renderMenu, list: renderList, pantry: renderPantry, recipes: renderRecipes, spend: renderSpend }[tab] || renderMenu)();
  voiceify($('view'));
}

function renderNoHousehold() {
  $('view').innerHTML = `
    <div class="hero"><span class="kicker" style="color:var(--gold)">Bienvenido a Rancho</span>
      <h2>Primero, tu hogar</h2>
      <p>El hogar es donde se guardan el menú, la lista de la compra y la despensa. Puedes compartirlo con tu familia o con quien viva contigo.</p>
      <button class="btn wide" id="newHH">Crear mi hogar</button></div>
    <div class="empty" style="margin-top:14px"><b>¿Te han invitado?</b>Escribe el código que te han pasado.
      <div class="addrow"><input id="joinCode" placeholder="Código, p. ej. 7F3K9Q" maxlength="6" autocapitalize="characters"><button class="btn primary" id="joinBtn">Unirme</button></div></div>`;
  $('newHH').onclick = () => {
    const b = openSheet(`<h2>Crear hogar</h2><label for="hhN">Nombre</label><input id="hhN" placeholder="Casa Villar" maxlength="60" value="Mi casa">
      <div class="actions"><button class="btn primary" id="hhOk">Crear</button></div>`);
    b.querySelector('#hhOk').onclick = async () => {
      try { const id = await db.rpc('rancho_create_household', { p_name: b.querySelector('#hhN').value }); store.set('hh', id); closeSheet(); await loadHouseholds(); await refresh(false); prefsSheet(true); }
      catch (err) { toast(errMsg(err)); }
    };
  };
  $('joinBtn').onclick = () => doJoin($('joinCode').value);
}
async function doJoin(code) {
  if (!code || code.trim().length < 4) return toast('Escribe el código');
  try { const id = await db.rpc('rancho_join', { p_code: code.trim() }); store.set('hh', id); closeSheet(); await loadHouseholds(); await refresh(false); toast('¡Ya estás dentro! 🍽'); }
  catch (err) { toast(errMsg(err)); }
}
function joinSheet(code) {
  const b = openSheet(`<h2>Unirte a un hogar</h2><p>Te han invitado con el código:</p><div class="code">${esc(code)}</div>
    <p class="soft">Verás y podrás cambiar su menú, su lista de la compra y su despensa.</p>
    <div class="actions"><button class="btn primary" id="jOk">Unirme</button><button class="btn ghost" id="jNo">Ahora no</button></div>`, () => { if (!hh) render(); });
  b.querySelector('#jOk').onclick = () => doJoin(code);
  b.querySelector('#jNo').onclick = closeSheet;
}

// ------------------------------------------------------------------ MENÚ
function menuSlots() {
  const out = [];
  (menu?.data?.days || []).forEach((d, di) => (d.meals || []).forEach((m, mi) => out.push({ key: di + '-' + mi, di, mi, day: d, meal: m })));
  return out;
}
const mealName = m => (MEALS.find(x => x[0] === m) || [m, m])[1];
// Otros platos en una comida: si alguien quiere otra cosa, se apunta cuántas raciones van de cada plato
// (p. ej. lunes, comida: 2 raciones de pisto y 1 de lentejas). «plus» = además del plato del menú, no en su lugar.
const extrasOf = m => (m && m.extras) || [];
const mainPortions = (m, people) => Math.max(0, (people || 0) - extrasOf(m).filter(e => !e.plus).reduce((a, e) => a + (Number(e.servings) || 1), 0));
const menuPeople = () => menu?.data?.params?.people || 2;
const rac = n => `${n} ${n === 1 ? 'ración' : 'raciones'}`;
const handRecipe = (what, n) => fixRecipe({ name: nice(what), servings: n, ingredients: [], steps: [], cuisine: 'A mano' });
// Platos que se han descartado: se recuerdan 60 días en este dispositivo para que no vuelvan a salir
const rejected = () => (store.get('rejected', {})[hh?.id] || []).filter(x => Date.now() - x.t < 60 * 864e5);
function reject(names) {
  const add = names.filter(Boolean), keep = rejected().filter(x => !add.some(n => norm(n) === norm(x.n)));
  store.set('rejected', { ...store.get('rejected', {}), [hh.id]: [...add.map(n => ({ n, t: Date.now() })), ...keep].slice(0, 60) });
}
const uniqNames = l => { const seen = new Set(); return l.filter(n => n && !seen.has(norm(n)) && seen.add(norm(n))); };
const recentNames = n => uniqNames(recipes.map(r => r.data?.name)).slice(0, n);
const variety = () => menu?.data?.params?.variety || store.get('wizard', {}).variety || 'variado';
// exact = quieren justo ese plato (no hay que evitar nada); free = han dicho con sus palabras lo que quieren y eso manda
function slotAI(day, meal, people, reason, { current = '', exact = false, free = false, options = 1 } = {}) {
  const s = settings(), p = menu?.data?.params || {};
  return db.ai({ action: 'swap', meal: mealName(meal).toLowerCase(), label: day.label || dayLabel(day.date), current, reason, people, exact, free, options, variety: variety(),
    time: p.days?.find(x => x.date === day.date)?.time || 'normal', cuisines: exact || free ? [] : p.cuisines,
    avoid: exact ? [] : uniqNames([...menuSlots().map(x => x.meal.recipe?.name), ...rejected().map(x => x.n), ...recentNames(40)]), rejected: exact ? [] : rejected().map(x => x.n), pantry: exact ? [] : pantryNames(),
    diet: s.diet !== 'Omnívora' ? s.diet : '', allergies: s.allergies, dislikes: s.dislikes, appliances: s.appliances || [], month: MONTHS[new Date().getMonth()] });
}
// Busca varias opciones, enseña la lista y llama a done(receta) con la elegida. again() vuelve a la pantalla anterior.
const hasSource = r => /^https?:\/\//.test(r?.source?.url || '');
const isAI = r => r && r.cuisine !== 'A mano' && !!r.steps?.length;
async function findOptions({ title, sub, day, meal, people, reason, free, current, done, change }) {
  const run = async () => {
    closeSheet(); busy(true, 'Buscando 3 platos distintos. Puede tardar un minuto.');
    try {
      const res = await slotAI(day, meal, people, reason, { current, free, options: 3 });
      const list = (res.options?.length ? res.options : [res.recipe]).filter(r => r?.name).map(r => fixRecipe(r, people));
      const no = [current, ...rejected().map(x => x.n)].map(norm), fresh = list.filter(r => !no.includes(norm(r.name)));
      busy(false); show(fresh.length ? fresh : list);
    } catch (err) { busy(false); toast(errMsg(err), 10000); }
  };
  const show = list => {
    const b = openSheet(`<span class="kicker">${esc(sub)}</span><h2>${esc(title)}</h2>
      <div id="opL" style="margin-top:12px">${list.map((r, i) => `<button class="dish" data-o="${i}"><span class="body"><h4>${esc(r.name)}</h4><span class="meta">${r.cuisine ? `<span class="chip">${esc(r.cuisine)}</span>` : ''}${r.time_min ? `<span class="chip">⏱ ${r.time_min} min</span>` : ''}${r.kcal ? `<span class="chip">${r.kcal} kcal</span>` : ''}${hasSource(r) ? '' : '<span class="chip buy">sin fuente</span>'}</span><span class="alt">${r.ingredients.slice(0, 5).map(i => esc(i.name)).join(', ')}</span></span><span class="go">›</span></button>`).join('')}</div>
      <div class="actions"><button class="btn accent" id="opMore">🎲 Ninguno, busca otros</button>${change ? '<button class="btn ghost" id="opChange">✏️ Pedir otra cosa</button>' : ''}</div>`);
    const drop = () => reject(list.map(r => r.name));
    b.querySelectorAll('[data-o]').forEach(x => x.onclick = () => done(list[Number(x.dataset.o)], () => show(list)));
    b.querySelector('#opMore').onclick = () => { drop(); run(); };
    if (change) b.querySelector('#opChange').onclick = () => { drop(); change(); };
  };
  await run();
}
function splitSheet(slot) {
  const people = menuPeople(), main = slot.meal.recipe?.name || 'el plato del menú';
  const free = mainPortions(slot.meal, people);
  let n = 1, plus = free <= 1;
  const b = openSheet(`<h2>Otro plato para algunos</h2><p class="soft">${esc(slot.day.label || dayLabel(slot.day.date))} · ${esc(mealName(slot.meal.meal))}. Ahora: <b>${esc(rac(free))} de ${esc(main)}</b>${extrasOf(slot.meal).map(e => ` · ${esc(rac(e.servings))} de ${esc(e.recipe?.name || e.want)}`).join('')}</p>
    <label for="spWhat">¿Qué quieren comer?</label><input id="spWhat" data-voice placeholder="Pisto, algo sin gluten, pescado a la plancha…" maxlength="120">
    <label>¿Para cuántas personas?</label><div class="stepper"><button id="spMinus" aria-label="Menos">−</button><b id="spN"></b><button id="spPlus" aria-label="Más">+</button></div>
    <label>¿Cómo?</label><div class="chips" id="spMode"><button class="pick" data-p="0" ${free <= 1 ? 'disabled' : ''}>En lugar de ${esc(main)}</button><button class="pick" data-p="1">Además de lo del menú</button></div>
    <p class="soft" id="spSum" style="font-size:13px"></p>
    <div class="actions"><button class="btn accent" id="spAI">✨ Que lo proponga Rancho</button><button class="btn ghost" id="spPick">📖 De mis recetas</button><button class="btn ghost" id="spHand">✍️ Apuntarlo tal cual</button></div>`);
  const max = () => plus ? 20 : Math.max(1, free - 1);
  const paint = () => {
    n = Math.min(n, max());
    b.querySelector('#spN').textContent = rac(n);
    b.querySelectorAll('#spMode .pick').forEach(x => x.classList.toggle('on', (x.dataset.p === '1') === plus));
    b.querySelector('#spSum').textContent = plus ? `Se queda ${rac(free)} de ${main} y se añade(n) ${rac(n)} de lo nuevo.` : `Quedará: ${rac(free - n)} de ${main} y ${rac(n)} de lo nuevo.`;
  };
  b.querySelector('#spMinus').onclick = () => { n = Math.max(1, n - 1); paint(); };
  b.querySelector('#spPlus').onclick = () => { n = Math.min(max(), n + 1); paint(); };
  b.querySelectorAll('#spMode .pick').forEach(x => x.onclick = () => { if (!x.disabled) { plus = x.dataset.p === '1'; paint(); } });
  const put = (rec, want) => editMenu(d => { const m = d.days[slot.di].meals[slot.mi]; (m.extras = m.extras || []).push({ id: uid(), servings: n, plus, want, recipe: rec }); },
    `${rac(n)} de ${rec.name} añadida${n > 1 ? 's' : ''}`);
  const what = () => { const t = b.querySelector('#spWhat').value.trim(); if (!t) toast('Dime qué quieren comer'); return t; };
  b.querySelector('#spAI').onclick = async () => {
    const t = what(); if (!t) return;
    closeSheet(); busy(true, 'Buscando el plato…');
    let rec; try { rec = fixRecipe((await slotAI(slot.day, slot.meal.meal, n, `Es un plato más para ${rac(n)} que no van a comer ${main}. Lo que quieren: ${t}`, { current: main, free: true })).recipe, n); } catch (err) { rec = handRecipe(t, n); toast('No he podido buscar la receta; lo he apuntado tal cual', 6000); }
    busy(false); put(rec, t);
  };
  b.querySelector('#spHand').onclick = () => { const t = what(); if (t) put(handRecipe(t, n), t); };
  b.querySelector('#spPick').onclick = () => pickRecipe(rec => put(rec, rec.name), 'Elige el plato');
  paint();
}
// Descripción del próximo menú: se conserva aunque se cambie de pestaña, hasta que el menú esté hecho
const menuDesc = () => store.get('menudesc', {})[hh?.id] || '';
const setMenuDesc = t => store.set('menudesc', { ...store.get('menudesc', {}), [hh.id]: t.trim() ? t : '' });
function renderMenu() {
  const v = $('view');
  if (!menu) {
    const tp0 = trials.filter(t => t.expired && !t.reviewed).length;
    v.innerHTML = `${tp0 ? `<button class="banner" id="trialB"><span class="dot">⏳</span><span><b>${tp0 === 1 ? 'Una prueba de 30 días ha terminado' : `${tp0} pruebas de 30 días han terminado`}</b><small>Toca para decidir</small></span></button>` : ''}<div class="hero"><span class="kicker" style="color:var(--gold)">Sin pensar qué cocinar</span>
      <h2>¿Qué te apetece esta semana?</h2>
      <p>Descríbelo con tus palabras o dicta. Luego eliges los días y Rancho te prepara el menú, usando primero lo que tienes en la despensa.</p>
      <textarea id="mDesc" data-voice rows="4" maxlength="250" aria-label="Describe el menú que quieres" placeholder="Cenas ligeras, pescado dos días, algo de cuchara y el sábado pizza casera…">${esc(menuDesc())}</textarea>
      <button class="btn wide" id="gen">Preparar menú</button></div>
      <button class="btn link wide" id="oldM" style="margin-top:8px">🗂 Mis menús (guardados y anteriores)</button>
      ${pantryCount() ? `<p class="soft" style="text-align:center;margin-top:14px">Tienes ${pantryCount()} cosas en la despensa: el menú las usará primero.</p>` : ''}`;
    $('mDesc').oninput = () => setMenuDesc($('mDesc').value);
    $('gen').onclick = () => { setMenuDesc($('mDesc').value); wizard(); }; $('oldM').onclick = oldMenus;
    if ($('trialB')) $('trialB').onclick = adminSheet; return;
  }
  const d = menu.data, today = todayIso();
  const open = proposals.length;
  const tp = trials.filter(t => t.expired && !t.reviewed).length;
  let html = `${tp ? `<button class="banner" id="trialB"><span class="dot">⏳</span><span><b>${tp === 1 ? 'Una prueba de 30 días ha terminado' : `${tp} pruebas de 30 días han terminado`}</b><small>Toca para desbloquear o dejar bloqueado</small></span></button>` : ''}${open ? `<button class="banner" id="props"><span class="dot">${open}</span><span><b>${open === 1 ? 'Hay una propuesta de cambio' : `Hay ${open} propuestas de cambio`}</b><small>Toca para ver y votar</small></span></button>` : ''}
    <div class="head"><div><span class="kicker">${esc(menuRange())}</span><h2>${esc(d.title || 'Menú')}</h2>${d.note ? `<p>${esc(d.note)}</p>` : ''}${d.noweb ? '<p class="tip">⚠️ Esta vez la IA no ha podido buscar en internet: las recetas son de su cosecha y pueden ser más repetidas.</p>' : ''}</div></div>
    ${d.accepted === false ? (() => { const need = menuSlots().filter(sl => missingFor(sl).length).length; return `<div class="propose"><b>Propuesta de menú</b><span>${need ? `${need} ${need === 1 ? 'plato necesita' : 'platos necesitan'} compra (🛒). Al aceptarlo, lo que falta pasa a la lista de la compra.` : 'Tienes en casa todo lo que hace falta.'} Puedes cambiar platos antes de aceptarlo.</span><button class="btn primary" id="accept">✅ Aceptar menú</button></div>`; })() : ''}
    <div class="toolbar"><button class="btn sm primary" id="gen">Nuevo</button><button class="btn sm ghost" id="clearMenu">🗑 Borrar</button><button class="btn sm ${d.saved ? 'ok' : 'accent'}" id="saveMenu">${d.saved ? '✓ Guardado' : '💾 Guardar'}</button><button class="btn sm ghost" id="shareMenu">Compartir</button><button class="btn sm ghost" id="menuOpts" aria-label="Más opciones del menú">⋯</button></div>`;
  (d.days || []).forEach((day, di) => {
    const kcal = (day.meals || []).reduce((s, m) => s + (Number(m.recipe?.kcal) || 0), 0);
    html += `<div class="dayhead ${day.date === today ? 'today' : ''}"><h3>${esc(day.label || dayLabel(day.date))}</h3><span>${kcal ? `≈ ${kcal} kcal/persona` : ''}<button class="addday" data-add="${di}" aria-label="Añadir plato a ${esc(day.label || dayLabel(day.date))}">＋</button></span></div>`;
    if (!(day.meals || []).length) html += `<p class="soft" style="font-size:14px;margin:0 2px 8px">Sin platos este día.</p>`;
    (day.meals || []).forEach((m, mi) => {
      const r = m.recipe || {}, key = di + '-' + mi, hasProp = proposals.some(p => p.slot === key);
      html += `<button class="dish" data-slot="${key}"><span class="meal">${esc(mealName(m.meal))}</span><span class="body">
        <h4>${esc(r.name || 'Plato')}</h4><span class="meta">
        ${r.time_min ? `<span class="chip">⏱ ${r.time_min} min</span>` : ''}${r.kcal ? `<span class="chip">${r.kcal} kcal</span>` : ''}
        ${r.leftovers ? `<span class="chip ok">♻ aprovecha</span>` : ''}${hasProp ? `<span class="chip warn">cambio propuesto</span>` : ''}${m.cooked ? '<span class="chip ok">✓ cocinado</span>' : (() => { const mi = missingFor({ meal: m }).length; return mi ? `<span class="chip buy">🛒 necesita compra (${mi})</span>` : (r.ingredients || []).length ? '<span class="chip ok">🏠 todo en casa</span>' : ''; })()}</span>
        ${extrasOf(m).length ? `<span class="alt"><b>${esc(rac(mainPortions(m, menuPeople())))}</b> de ${esc(r.name || 'este plato')}</span>` + extrasOf(m).map(e => `<span class="alt">＋ ${e.for ? `<b>Para ${esc(e.for)}</b> 💪` : `<b>${esc(rac(e.servings))}</b> de`} ${esc(e.recipe?.name || e.want)}</span>`).join('') : ''}</span><span class="go">›</span></button>`;
    });
  });
  const nDishes = (d.days || []).reduce((a, x) => a + (x.meals || []).length, 0);
  if (!nDishes) html += `<div class="empty" style="margin-top:16px"><b>Este menú se ha quedado sin platos</b>Añade platos con el ＋ de cada día o bórralo y prepara uno nuevo.<div class="row" style="justify-content:center;margin-top:12px"><button class="btn sm accent" id="delEmpty">Borrar este menú</button></div></div>`;
  else if (d.prep?.length) html += `<div class="prep"><div class="row" style="justify-content:space-between"><h3>Para dejar preparado</h3><button class="btn sm link" id="prepAll">Quitar</button></div>
    <ol>${d.prep.map((p, i) => `<li><span>${esc(p)}</span> <button class="prepx" data-prep="${i}" aria-label="Quitar este paso">×</button></li>`).join('')}</ol></div>`;
  v.innerHTML = html;
  $('gen').onclick = () => wizard();
  $('clearMenu').onclick = clearMenu;
  $('shareMenu').onclick = shareMenu;
  $('menuOpts').onclick = menuOptions;
  if ($('accept')) $('accept').onclick = acceptMenu;
  $('saveMenu').onclick = saveMenuSheet;
  if ($('delEmpty')) $('delEmpty').onclick = () => confirmSheet('¿Borrar este menú?', 'No le quedan platos. Las recetas siguen guardadas.', 'Borrar menú', () => deleteMenu(menu));
  if ($('prepAll')) $('prepAll').onclick = () => editMenu(x => { x.prep = []; }, 'Preparación quitada');
  v.querySelectorAll('[data-prep]').forEach(b => b.onclick = () => editMenu(x => { x.prep.splice(Number(b.dataset.prep), 1); }, 'Paso quitado'));
  v.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addDishSheet(Number(b.dataset.add)));
  if ($('props')) $('props').onclick = proposalsSheet;
  if ($('trialB')) $('trialB').onclick = adminSheet;
  v.querySelectorAll('.dish').forEach(b => b.onclick = () => { const s = menuSlots().find(x => x.key === b.dataset.slot); if (s) recipeSheet(s.meal.recipe, s); });
}
function menuRange() {
  const days = menu?.data?.days || []; if (!days.length) return '';
  const a = new Date(days[0].date + 'T12:00:00'), b = new Date(days[days.length - 1].date + 'T12:00:00');
  return days.length === 1 ? `${DAYN[a.getDay()]} ${a.getDate()} de ${MONTHS[a.getMonth()]}` : `Del ${a.getDate()} ${a.getMonth() !== b.getMonth() ? 'de ' + MONTHS[a.getMonth()] + ' ' : ''}al ${b.getDate()} de ${MONTHS[b.getMonth()]}`;
}
function shareMenu() {
  const d = menu.data;
  const txt = `🍽 ${d.title || 'Menú'} (${menuRange()})\n\n` + (d.days || []).map(day => `*${day.label || dayLabel(day.date)}*\n` +
    (day.meals || []).map(m => `· ${mealName(m.meal)}: ` + (extrasOf(m).length ? [`${rac(mainPortions(m, menuPeople()))} de ${m.recipe?.name || ''}`, ...extrasOf(m).map(e => e.for ? `para ${e.for}: ${e.recipe?.name || e.want}` : `${rac(e.servings)} de ${e.recipe?.name || e.want}`)].join(' y ') : (m.recipe?.name || ''))).join('\n')).join('\n\n') + '\n\nHecho con Rancho';
  share('Menú de Rancho', txt);
}

// ---------- Instrucción: menús acordes al entrenamiento
// Quien está en Instrucción elige si quiere su menú de Instrucción o el normal. Rancho pone un plato aparte para cada uno.
let instrMeta = null, instrAsked = false;
const myMember = () => members.find(m => m.user_id === session?.user?.id);
const athletes = () => members.filter(m => m.diet_mode === 'instruccion' && m.targets && m.targets.kcal);
const GOALN = { grasa: 'perder grasa', fuerza: 'ganar fuerza', resistencia: 'más resistencia', forma: 'ponerse en forma' };
async function instruccionCheck() {
  if (DEMO || !hh) return;
  const mine = myMember(); if (!mine || !('diet_mode' in mine)) return; // la base de datos aún no tiene esta parte
  if (!instrMeta) { try { const u = await api('/auth/v1/user'); instrMeta = u?.user_metadata?.instruccion || {}; } catch { return; } }
  const t = instrMeta.rancho; if (!t || !t.kcal) return;
  if (mine.diet_mode === 'instruccion' && JSON.stringify(mine.targets || {}) !== JSON.stringify(t)) await setMyDietMode('instruccion', true);
  if (!mine.diet_mode && !instrAsked && $('sheet').hidden) { instrAsked = true; instruccionAsk(); }
}
async function setMyDietMode(mode, quiet) {
  try {
    await db.rpc('rancho_set_my_mode', { h: hh.id, p_mode: mode, p_targets: mode === 'instruccion' ? (instrMeta?.rancho || null) : null });
    const mine = myMember(); if (mine) { mine.diet_mode = mode; mine.targets = mode === 'instruccion' ? instrMeta?.rancho : null; }
    if (!quiet) { toast(mode === 'instruccion' ? 'Tus platos irán acordes a Instrucción 💪' : 'Tendrás el menú normal'); render(); }
  } catch (err) { if (!quiet) toast(errMsg(err)); }
}
function instruccionAsk() {
  const t = instrMeta?.rancho || {};
  const b = openSheet(`<h2>Oye, estás en Instrucción</h2>
    <p>¿Quieres que tus platos vayan acordes a tu entrenamiento o prefieres el menú normal de la casa?</p>
    <p class="tip">Objetivo: ${esc(GOALN[t.goal] || 'entrenar')} · unas ${Number(t.kcal).toLocaleString('es-ES')} kcal y ${t.protein} g de proteína al día.</p>
    <p class="soft">Si eliges Instrucción, en cada comida Rancho pondrá un plato para ti y otro para los demás.</p>
    <div class="actions"><button class="btn primary" id="iYes">Menú de Instrucción</button><button class="btn ghost" id="iNo">Menú normal</button></div>`);
  b.querySelector('#iYes').onclick = () => { closeSheet(); setMyDietMode('instruccion'); };
  b.querySelector('#iNo').onclick = () => { closeSheet(); setMyDietMode('normal'); };
}

// ---------- asistente para preparar el menú
function wizard() {
  const s = settings();
  const start = new Date(); start.setHours(12, 0, 0, 0);
  const next = [...Array(14)].map((_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const isWeekend = d => d.getDay() === 0 || d.getDay() === 6;
  const st = store.get('wizard', {});
  const w = {
    days: new Set(), meals: new Set(st.meals || s.meals), people: st.people || s.people, cuisines: new Set(st.cuisines || s.cuisines),
    time: {}, budget: st.budget || 'normal', goal: st.goal || 'equilibrado', usePantry: st.usePantry ?? true, buy: st.buy ?? true, leftovers: st.leftovers ?? true,
    batch: st.batch ?? false, variety: st.variety || 'variado', notes: menu ? '' : menuDesc().trim().slice(0, 250),
  };
  // por defecto: de hoy (o mañana si es tarde) hasta el domingo
  const first = new Date().getHours() >= 16 ? 1 : 0;
  for (let i = first; i < first + 7; i++) w.days.add(isoDay(next[i]));
  next.forEach(d => w.time[isoDay(d)] = isWeekend(d) ? 'sin prisa' : 'normal');
  Object.assign(w.time, st.time || {});

  const notesBox = label => `<label for="wNotes">${label}</label>
    <textarea id="wNotes" data-voice rows="${w.notes ? 3 : 2}" maxlength="250" placeholder="El jueves cenamos fuera, el sábado viene mi madre, quiero algo de horno…">${esc(w.notes)}</textarea>`;
  const described = !!w.notes;
  const b = openSheet(`<h2>Preparar menú</h2>
    ${w.notes ? notesBox('El menú que quieres') : ''}
    <label>Días</label>
    <div class="chips" style="margin-bottom:8px"><button class="pick" data-q="seven">7 días</button><button class="pick" data-q="rest">Hasta el domingo</button><button class="pick" data-q="next">Semana que viene</button><button class="pick" data-q="wk">Finde</button><button class="pick" data-q="none">Ninguno</button></div>
    <div class="chips days" id="wDays">${next.map((d, i) => `<button class="pick" data-d="${isoDay(d)}">${i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : DAYN[d.getDay()].slice(0, 3)}<small>${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}</small></button>`).join('')}</div>
    <label>Comidas de cada día</label>
    <div class="chips" id="wMeals">${MEALS.map(([k, n]) => `<button class="pick" data-m="${k}">${n}</button>`).join('')}</div>
    <label>Personas</label>
    <div class="stepper"><button id="pMinus" aria-label="Menos">−</button><b id="pN"></b><button id="pPlus" aria-label="Más">+</button></div>
    <label>Qué te apetece</label>
    <div id="wCuis"><div class="chips">${WORLD.map(c => `<button class="pick" data-c="${c}">${c}</button>`).join('')}</div>
    <label>Estilo</label><div class="chips">${STYLES.map(c => `<button class="pick" data-c="${c}">${c}</button>`).join('')}</div></div>
    <label>Variedad</label>
    <div class="chips" id="wVar">${VARIETY.map(([k, n]) => `<button class="pick" data-v="${k}">${n}</button>`).join('')}</div>
    <p class="soft" id="wVarH" style="font-size:13px;margin:6px 0 0"></p>
    <label>Tiempo para cocinar cada día</label>
    <div class="box" id="wTimes"></div>
    <label>Presupuesto</label>
    <div class="chips" id="wBudget">${['ajustado', 'normal', 'sin mirar'].map(x => `<button class="pick" data-b="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
    <label>Objetivo</label>
    <div class="chips" id="wGoal">${['equilibrado', 'ligero', 'alto en proteína', 'darse un capricho'].map(x => `<button class="pick" data-g="${x}">${x[0].toUpperCase() + x.slice(1)}</button>`).join('')}</div>
    <div class="box" style="margin-top:16px">
      <label class="switch" style="border-top:0"><span>Gastar lo de la despensa<small id="pantryHint"></small></span><input type="checkbox" id="wPantry"></label>
      <label class="switch"><span>Recetas aunque haya que comprar<small>Se marcan con 🛒 y, al aceptar el menú, lo que falta va a la lista</small></span><input type="checkbox" id="wBuy"></label>
      <label class="switch"><span>Aprovechar sobras<small>Lo que sobra de un plato vuelve en otro</small></span><input type="checkbox" id="wLeft"></label>
      <label class="switch"><span>Cocinar por adelantado<small>Dejar cosas listas el domingo para entre semana</small></span><input type="checkbox" id="wBatch"></label>
    </div>
    ${athletes().length ? `<p class="tip">💪 ${esc(athletes().map(a => a.name || 'Alguien').join(' y '))} ${athletes().length === 1 ? 'está' : 'están'} en Instrucción: en cada comida habrá un plato aparte para ${athletes().length === 1 ? 'él o ella' : 'cada uno'}.</p>` : ''}
    ${w.notes ? '' : notesBox('Algo más (opcional)')}
    <p class="soft" style="font-size:13px">Se tendrá en cuenta: ${esc([s.diet !== 'Omnívora' ? s.diet : '', s.allergies ? 'alergias: ' + s.allergies : '', s.dislikes ? 'sin ' + s.dislikes : '', (s.appliances || []).length ? 'aparatos: ' + s.appliances.join(', ') : 'solo placa o fuegos'].filter(Boolean).join(' · '))}. <button class="btn link" id="wPrefs" style="padding:0;min-height:0">Alergias y gustos del hogar</button></p>
    <div class="actions"><button class="btn accent" id="wGo">Preparar menú</button></div>`);

  const paint = () => {
    b.querySelectorAll('#wDays .pick').forEach(x => x.classList.toggle('on', w.days.has(x.dataset.d)));
    b.querySelectorAll('#wMeals .pick').forEach(x => x.classList.toggle('on', w.meals.has(x.dataset.m)));
    b.querySelectorAll('#wCuis .pick').forEach(x => x.classList.toggle('on', w.cuisines.has(x.dataset.c)));
    b.querySelectorAll('#wBudget .pick').forEach(x => x.classList.toggle('on', x.dataset.b === w.budget));
    b.querySelectorAll('#wVar .pick').forEach(x => x.classList.toggle('on', x.dataset.v === w.variety)); b.querySelector('#wVarH').textContent = VARHINT[w.variety];
    b.querySelectorAll('#wGoal .pick').forEach(x => x.classList.toggle('on', x.dataset.g === w.goal));
    b.querySelector('#pN').textContent = w.people;
    const sel = [...w.days].sort();
    b.querySelector('#wTimes').innerHTML = sel.length ? sel.map(d => `<div class="daytime" style="${d === sel[0] ? 'border-top:0' : ''}"><span>${dayLabel(d)}</span>
      <select data-t="${d}">${['rápido', 'normal', 'sin prisa'].map(o => `<option ${w.time[d] === o ? 'selected' : ''} value="${o}">${o === 'rápido' ? 'Rápido · 20 min' : o === 'normal' ? 'Normal · 40 min' : 'Sin prisa'}</option>`).join('')}</select></div>`).join('')
      : '<p class="soft">Elige al menos un día.</p>';
    b.querySelectorAll('#wTimes select').forEach(x => x.onchange = () => (w.time[x.dataset.t] = x.value));
    b.querySelector('#wGo').textContent = sel.length ? `Preparar menú · ${sel.length} ${sel.length === 1 ? 'día' : 'días'}` : 'Preparar menú';
  };
  b.querySelector('#wPantry').checked = w.usePantry; b.querySelector('#wBuy').checked = w.buy; b.querySelector('#wLeft').checked = w.leftovers; b.querySelector('#wBatch').checked = w.batch;
  b.querySelector('#pantryHint').textContent = pantryCount() ? `Tienes ${pantryCount()} cosas guardadas` : 'Ahora mismo está vacía';
  b.querySelectorAll('#wDays .pick').forEach(x => x.onclick = () => { w.days.has(x.dataset.d) ? w.days.delete(x.dataset.d) : w.days.add(x.dataset.d); paint(); });
  b.querySelectorAll('[data-q]').forEach(x => x.onclick = () => {
    w.days.clear();
    if (x.dataset.q === 'seven') next.slice(first, first + 7).forEach(d => w.days.add(isoDay(d)));
    if (x.dataset.q === 'rest') { for (const d of next) { w.days.add(isoDay(d)); if (d.getDay() === 0) break; } }
    if (x.dataset.q === 'next') { const i = next.findIndex((d, k) => k > 0 && d.getDay() === 1); next.slice(i, i + 7).forEach(d => w.days.add(isoDay(d))); }
    if (x.dataset.q === 'wk') { const i = next.findIndex(d => d.getDay() === 6); if (i >= 0) next.slice(i, i + 2).forEach(d => w.days.add(isoDay(d))); else w.days.add(isoDay(next[0])); }
    paint();
  });
  b.querySelectorAll('#wMeals .pick').forEach(x => x.onclick = () => { w.meals.has(x.dataset.m) ? w.meals.delete(x.dataset.m) : w.meals.add(x.dataset.m); paint(); });
  b.querySelectorAll('#wCuis .pick').forEach(x => x.onclick = () => { w.cuisines.has(x.dataset.c) ? w.cuisines.delete(x.dataset.c) : w.cuisines.add(x.dataset.c); paint(); });
  b.querySelectorAll('#wBudget .pick').forEach(x => x.onclick = () => { w.budget = x.dataset.b; paint(); });
  b.querySelectorAll('#wVar .pick').forEach(x => x.onclick = () => { w.variety = x.dataset.v; paint(); });
  b.querySelectorAll('#wGoal .pick').forEach(x => x.onclick = () => { w.goal = x.dataset.g; paint(); });
  b.querySelector('#pMinus').onclick = () => { w.people = Math.max(1, w.people - 1); paint(); };
  b.querySelector('#pPlus').onclick = () => { w.people = Math.min(12, w.people + 1); paint(); };
  b.querySelector('#wPrefs').onclick = () => prefsSheet();

  b.querySelector('#wGo').onclick = async () => {
    const days = [...w.days].sort();
    if (!days.length) return toast('Elige al menos un día');
    if (!w.meals.size) return toast('Elige al menos una comida');
    w.usePantry = b.querySelector('#wPantry').checked; w.buy = b.querySelector('#wBuy').checked; w.leftovers = b.querySelector('#wLeft').checked; w.batch = b.querySelector('#wBatch').checked;
    w.notes = b.querySelector('#wNotes').value.trim().slice(0, 250);
    if (described) setMenuDesc(w.notes);
    store.set('wizard', { meals: [...w.meals], people: w.people, cuisines: [...w.cuisines], budget: w.budget, goal: w.goal, usePantry: w.usePantry, buy: w.buy, leftovers: w.leftovers, batch: w.batch, variety: w.variety, time: w.time });
    const mealOrder = MEALS.map(m => m[0]).filter(m => w.meals.has(m));
    const payload = {
      action: 'menu', people: w.people, meals: mealOrder, cuisines: [...w.cuisines], budget: w.budget, goal: w.goal, variety: w.variety, onlyPantry: !w.buy,
      days: days.map(d => ({ date: d, label: dayLabel(d), time: w.time[d] })), leftovers: w.leftovers, batch: w.batch,
      pantry: (w.usePantry || !w.buy) ? pantryNames() : [], notes: [w.buy ? '' : 'NO quieren comprar nada: usa SOLO la despensa y básicos (sal, aceite, agua, especias)', w.notes && described ? `Piden esto, manda sobre cocina, objetivo y presupuesto: ${w.notes}` : w.notes].filter(Boolean).join('. '), month: MONTHS[new Date().getMonth()],
      diet: s.diet !== 'Omnívora' ? s.diet : '', allergies: s.allergies, dislikes: s.dislikes, appliances: s.appliances || [],
      avoid: uniqNames([...rejected().map(x => x.n), ...recentNames(60)]), rejected: rejected().map(x => x.n),
      athletes: athletes().slice(0, Math.max(0, w.people)).map(a => ({ name: a.name || 'Instrucción', goal: GOALN[a.targets.goal] || 'entrenar', kcal: a.targets.kcal, protein: a.targets.protein })),
    };
    closeSheet(); busy(true, `${days.length} ${days.length === 1 ? 'día' : 'días'} · ${mealOrder.length * days.length} platos. Puede tardar uno o dos minutos.`);
    try {
      const res = await db.ai(payload);
      await saveNewMenu(res, payload); setMenuDesc('');
      setTimeout(lowStockSheet, 1200);
      busy(false); tab = 'menu'; store.set('tab', tab); render(); scrollTo(0, 0);
      toast('¡Menú propuesto! Revísalo y pulsa «Aceptar menú» para pasar lo que falta a la lista', 7000);
    } catch (err) { busy(false); toast(errMsg(err), 10000); }
  };
  paint();
}
const NOSRC = '<p class="tip" style="margin-top:12px">⚠️ Sin fuente de internet: la ha redactado la IA por su cuenta. Repasa cantidades y tiempos antes de cocinar.</p>';
function fixRecipe(r, people) {
  r = r || {};
  r.id = r.id || uid(); r.servings = Number(r.servings) || people || 2;
  r.ingredients = (r.ingredients || []).map(i => ({ name: String(i.name || ''), qty: i.qty == null || i.qty === '' ? null : Number(i.qty), unit: i.unit || '', section: SECTIONS.includes(i.section) ? i.section : 'Otros' }));
  r.steps = (r.steps || []).map(s => typeof s === 'string' ? { text: s, timer_min: 0 } : { text: String(s.text || ''), timer_min: Number(s.timer_min) || 0 });
  return r;
}
async function saveNewMenu(res, payload) {
  const days = (res.days || []).map((d, i) => ({ date: d.date || payload.days[i]?.date, label: d.label || payload.days[i]?.label,
    meals: (d.meals || []).map(m => {
      const ath = (payload.athletes || []).length ? (m.athletes || []).filter(a => a && a.recipe && a.recipe.name) : [];
      const out = { meal: m.meal, recipe: fixRecipe(m.recipe, Math.max(1, payload.people - ath.length)) };
      if (ath.length) out.extras = ath.map(a => ({ id: uid(), servings: 1, plus: false, for: String(a.name || ''), want: 'Instrucción · ' + (a.name || ''), recipe: fixRecipe(a.recipe, 1) }));
      return out;
    }) }));
  const data = { title: res.title || 'Menú', note: res.note || '', prep: res.prep || [], days, params: payload, accepted: false, ...(res.web === false ? { noweb: true } : {}) };
  if (menu) await db.update('rancho_menus', { id: menu.id }, { archived: true }).catch(() => {});
  // cerrar propuestas del menú anterior
  for (const p of proposals) await db.update('rancho_proposals', { id: p.id }, { status: 'rejected' }).catch(() => {});
  proposals = [];
  const rows = await db.insert('rancho_menus', [{ household_id: hh.id, title: data.title, data }]);
  menu = rows[0];
  // historial de recetas
  const recs = days.flatMap(d => d.meals.flatMap(m => [m.recipe, ...extrasOf(m).map(e => e.recipe)].filter(Boolean).map(r => ({ household_id: hh.id, id: r.id, data: r }))));
  if (recs.length) { await db.upsert('rancho_recipes', recs).catch(() => {}); recipes = [...recs.map(r => ({ ...r, fav: false })), ...recipes]; }
  saveCache();
}

// ---------- lista de la compra a partir del menú
function pantryNames() { return items.filter(i => i.kind === 'pantry').map(i => i.name + (i.qty ? ` (${i.qty})` : '')); }
const pantryCount = () => items.filter(i => i.kind === 'pantry').length;
const BASICS0 = ['sal', 'agua', 'pimienta', 'aceite de oliva', 'aceite', 'aceite de oliva virgen extra', 'agua caliente', 'hielo'];
const BASICS = { includes: n => BASICS0.includes(n) || /^(sal|aceite|agua|pimienta|hielo)\b/.test(n) };
function inPantry(name) {
  const n = norm(name);
  return items.some(i => i.kind === 'pantry' && (norm(i.name) === n || n.includes(norm(i.name)) || norm(i.name).includes(n)));
}

// ------------------------------------------------------------------ RECETA
function recipeSheet(r, slot, fill, ctx) {
  r = fixRecipe(r);
  const empty = !r.ingredients.length && !r.steps.length;
  if (slot && !fill) fill = rec => editMenu(d => { const m = d.days[slot.di]?.meals[slot.mi]; if (m) m.recipe = rec; }, 'Receta añadida');
  const saved = recipes.find(x => x.id === r.id);
  let people = menu?.data?.params?.people && slot ? Math.max(1, mainPortions(slot.meal, menu.data.params.people)) : r.servings;
  const xs = slot ? extrasOf(slot.meal) : [];
  const b = openSheet(`<div class="rc"><div class="rc-top"><span class="kicker">${slot ? esc(`${slot.day.label || dayLabel(slot.day.date)} · ${mealName(slot.meal.meal)}`) : esc(r.cuisine || 'Receta')}</span>
    <h2>${esc(r.name)}</h2><div class="meta">${r.time_min ? `<span class="chip">⏱ ${r.time_min} min</span>` : ''}${r.difficulty ? `<span class="chip">${esc(r.difficulty)}</span>` : ''}${r.cuisine && slot ? `<span class="chip">${esc(r.cuisine)}</span>` : ''}${(r.appliances || []).map(a => `<span class="chip ok">${esc(a)}</span>`).join('')}</div></div>
    ${r.leftovers ? `<p class="tip" style="margin-top:14px">♻ ${esc(r.leftovers)}</p>` : ''}
    ${xs.length ? `<h3>En esta comida</h3><div class="items"><div class="item"><span class="name"><b>${esc(rac(mainPortions(slot.meal, menuPeople())))}</b> de ${esc(r.name)}</span></div>${xs.map((e, i) => `<div class="item"><span class="name"><b>${esc(rac(e.servings))}</b> de ${esc(e.recipe?.name || e.want)}${e.plus ? '<br><small class="soft">además del plato del menú</small>' : ''}</span><button class="btn sm ghost" data-xv="${i}">${e.recipe?.steps?.length || e.recipe?.ingredients?.length ? 'Ver' : 'Ver receta'}</button><button class="del" data-xd="${i}" aria-label="Quitar este plato">×</button></div>`).join('')}</div>` : ''}
    ${slot?.meal?.cooked ? '<p class="tip" style="margin-top:12px">✅ Ya está cocinado</p>' : ''}
    <div class="nutri"><div><b>${r.kcal || '–'}</b><span>kcal</span></div><div><b>${r.protein ?? '–'}g</b><span>proteína</span></div><div><b>${r.carbs ?? '–'}g</b><span>hidratos</span></div><div><b>${r.fat ?? '–'}g</b><span>grasas</span></div></div>
    <p class="soft" style="font-size:12px;margin:2px 0 0;text-align:center">Por ración, aproximado</p>
    <div class="row" style="justify-content:space-between;margin-top:16px"><h3 style="margin:0">Ingredientes</h3>
      <div class="stepper"><button id="sMinus" aria-label="Menos raciones">−</button><b id="sN"></b><button id="sPlus" aria-label="Más raciones">+</button></div></div>
    <ul class="ing" id="ingList"></ul>
    <h3>Cómo se hace</h3><ol class="steps">${r.steps.map(s => `<li>${esc(s.text)}${s.timer_min ? ` <span class="chip">⏱ ${s.timer_min} min</span>` : ''}</li>`).join('')}</ol>
    ${r.tips ? `<p class="tip">💡 ${esc(r.tips)}</p>` : ''}
    ${r.source?.title || r.source?.url ? `<p class="src">Inspirada en: ${r.source.url && /^https?:\/\//.test(r.source.url) ? `<a href="${esc(r.source.url)}" target="_blank" rel="noopener">${esc(r.source.title || r.source.url)}</a>` : esc(r.source.title)}</p>` : ''}
    ${isAI(r) && !hasSource(r) ? NOSRC : ''}
    ${empty && fill ? '<p class="tip" style="margin-top:12px">Este plato está apuntado solo con el nombre. Rancho puede buscarte la receta con sus ingredientes y pasos.</p><button class="btn accent wide" id="rFill" style="margin-top:8px">✨ Buscar la receta</button>' : ''}
    <div class="actions">
      <button class="btn accent" id="rCook">👨‍🍳 Modo cocina</button>
      ${slot ? `<div class="row"><button class="btn ghost grow" id="rAgain">🎲 Dame otras opciones</button><button class="btn ghost grow" id="rSwap">🔄 Cambiar con indicaciones</button></div>
      <button class="btn ghost" id="rAlt">🍽 Otro plato para algunos</button>
      ${slot.meal.cooked ? '' : '<button class="btn primary" id="rDone">✅ Ya lo he cocinado</button>'}
      ${!slot.meal.cooked && missingFor(slot).length ? `<button class="btn ghost" id="rBuy">🛒 Añadir a la lista lo que falta (${missingFor(slot).length})</button>` : ''}
      <div class="row"><button class="btn ghost grow" id="rPick">📖 Otra de mis recetas</button><button class="btn ghost grow" id="rMove">↕ Mover de día</button></div>
      <button class="btn link" id="rDel">Quitar este plato del menú</button>` : ''}
      <div class="row"><button class="btn ghost grow" id="rFav">${saved?.fav ? '♥ En favoritas' : '♡ Guardar en favoritas'}</button><button class="btn ghost grow" id="rShare">Compartir</button></div>
    </div></div>`);
  const paintIng = () => {
    b.querySelector('#sN').textContent = people + (people === 1 ? ' ración' : ' raciones');
    const f = people / (r.servings || 1);
    b.querySelector('#ingList').innerHTML = r.ingredients.map(i => `<li><b>${esc(fmtQty(i.qty, i.unit, f))}</b><span>${esc(i.name)}${inPantry(i.name) ? ' <span class="chip ok">en casa</span>' : BASICS.includes(norm(i.name)) ? '' : ' <span class="chip buy">comprar</span>'}</span></li>`).join('');
  };
  b.querySelector('#sMinus').onclick = () => { people = Math.max(1, people - 1); paintIng(); };
  b.querySelector('#sPlus').onclick = () => { people = Math.min(20, people + 1); paintIng(); };
  b.querySelector('#rCook').onclick = () => { closeSheet(); cookMode(r, people, slot); };
  if (b.querySelector('#rFill')) b.querySelector('#rFill').onclick = async () => {
    const c = ctx || (slot ? { day: slot.day, meal: slot.meal.meal, n: people } : { day: { date: todayIso() }, meal: 'comida', n: r.servings || 2 });
    sheetClose = null; closeSheet(); busy(true, `Buscando la receta de ${r.name}…`);
    try {
      const res = await slotAI(c.day, c.meal, c.n, `Quieren exactamente este plato: «${r.name}». Da su receta completa con ese mismo plato, no propongas otro distinto.`, { exact: true });
      const rec = fixRecipe(res.recipe, c.n); busy(false);
      await fill(rec);
      recipeSheet(rec, slot ? menuSlots().find(z => z.key === slot.key) : null);
    } catch (err) { busy(false); toast(errMsg(err), 8000); }
  };
  b.querySelector('#rShare').onclick = () => {
    const f = people / (r.servings || 1);
    share(r.name, `🍽 ${r.name} (${people} raciones${r.time_min ? ', ' + r.time_min + ' min' : ''})\n\nINGREDIENTES\n${r.ingredients.map(i => `· ${fmtQty(i.qty, i.unit, f)} ${i.name}`).join('\n')}\n\nPREPARACIÓN\n${r.steps.map((s, k) => `${k + 1}. ${s.text}`).join('\n')}\n\nHecho con Rancho`);
  };
  b.querySelector('#rFav').onclick = async () => {
    const fav = !(recipes.find(x => x.id === r.id)?.fav);
    try {
      await db.upsert('rancho_recipes', [{ household_id: hh.id, id: r.id, data: r, fav }]);
      const ex = recipes.find(x => x.id === r.id); if (ex) ex.fav = fav; else recipes.unshift({ id: r.id, data: r, fav });
      b.querySelector('#rFav').textContent = fav ? '♥ En favoritas' : '♡ Guardar en favoritas'; saveCache();
      toast(fav ? 'Guardada en favoritas' : 'Quitada de favoritas');
    } catch (err) { toast(errMsg(err)); }
  };
  if (slot) {
    b.querySelector('#rSwap').onclick = () => swapSheet(slot);
    b.querySelector('#rPick').onclick = () => pickRecipe(rec => editMenu(d => { d.days[slot.di].meals[slot.mi].recipe = rec; }, 'Plato cambiado'));
    b.querySelector('#rMove').onclick = () => moveDish(slot);
    b.querySelector('#rAlt').onclick = () => splitSheet(slot);
    b.querySelector('#rAgain').onclick = () => swapOptions(slot, '');
    if (b.querySelector('#rBuy')) b.querySelector('#rBuy').onclick = async () => { closeSheet(); const n = await addMissing([slot]); render(); toast(n ? `${n} a la lista de la compra 🛒` : 'Ya estaba todo en la lista'); };
    if (b.querySelector('#rDone')) b.querySelector('#rDone').onclick = () => cookedSheet(r, people, slot);
    b.querySelectorAll('[data-xv]').forEach(x => x.onclick = () => { const e = xs[Number(x.dataset.xv)]; recipeSheet({ ...(e.recipe || handRecipe(e.want, e.servings)), servings: e.recipe?.servings || e.servings }, null, rec => editMenu(d => { const m = d.days[slot.di]?.meals[slot.mi]; const z = extrasOf(m).find(q => q.id === e.id); if (z) z.recipe = rec; }, 'Receta añadida'), { day: slot.day, meal: slot.meal.meal, n: e.servings }); sheetClose = () => recipeSheet(r, menuSlots().find(z => z.key === slot.key) || slot); });
    b.querySelectorAll('[data-xd]').forEach(x => x.onclick = () => { const e = xs[Number(x.dataset.xd)];
      confirmSheet(`¿Quitar ${e.recipe?.name || e.want}?`, e.plus ? 'Se quita de esta comida.' : `Esas ${rac(e.servings)} vuelven al plato del menú.`, 'Quitar', () => editMenu(d => { const m = d.days[slot.di].meals[slot.mi]; m.extras = extrasOf(m).filter(z => z.id !== e.id); }, 'Plato quitado'), false); });
    b.querySelector('#rDel').onclick = () => confirmSheet('¿Quitar este plato?', `${r.name} sale del menú del ${slot.day.label || dayLabel(slot.day.date)}${xs.length ? ', junto con los otros platos de esa comida' : ''}.`, 'Quitar',
      () => editMenu(d => { d.days[slot.di].meals.splice(slot.mi, 1); }, 'Plato quitado', true));
  }
  paintIng();
}

// ---------- modo cocina
let wake = null, cookTimer = null;
function closeCook() {
  $('cook').hidden = true; document.body.style.overflow = '';
  clearInterval(cookTimer); cookTimer = null;
  if (wake) { wake.release().catch(() => {}); wake = null; }
}
async function cookMode(r, people, slot) {
  try { if ('wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); } catch {}
  const f = people / (r.servings || 1);
  const steps = [{ ing: true }, ...r.steps];
  let i = 0, left = 0, ringing = false;
  const c = $('cook'); c.hidden = false; document.body.style.overflow = 'hidden';
  const beep = () => {
    try { const a = new (window.AudioContext || window.webkitAudioContext)(); [0, .35, .7].forEach(t => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.setValueAtTime(.25, a.currentTime + t); o.start(a.currentTime + t); o.stop(a.currentTime + t + .2); }); } catch {}
    navigator.vibrate?.([300, 150, 300, 150, 300]);
  };
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const draw = () => {
    const s = steps[i];
    c.innerHTML = `<div class="bar"><b>${esc(r.name)}</b><button class="btn sm ghost" id="cX">Salir</button></div>
      <div class="prog"><i style="width:${(i / (steps.length - 1)) * 100}%"></i></div>
      <div class="stage">${s.ing ? `<span class="num">Antes de empezar · ${people} raciones</span><div class="txt">Prepara esto:</div>
        <ul class="ings">${r.ingredients.map(x => `<li>${esc(fmtQty(x.qty, x.unit, f))} ${esc(x.name)}</li>`).join('')}</ul>`
        : `<span class="num">Paso ${i} de ${steps.length - 1}</span><div class="txt">${esc(s.text)}</div>
        ${s.timer_min ? `<div class="timer ${ringing ? 'ring' : ''}" id="tBox"><b id="tLeft">${fmt(left || s.timer_min * 60)}</b><span class="grow">${cookTimer ? 'En marcha' : ringing ? '¡Listo!' : 'Temporizador'}</span><button class="btn sm ${cookTimer ? 'ghost' : 'primary'}" id="tBtn">${cookTimer ? 'Parar' : ringing ? 'Vale' : 'Empezar'}</button></div>` : ''}`}</div>
      <div class="nav"><button class="btn ghost" id="cPrev" ${i === 0 ? 'disabled' : ''}>Atrás</button><button class="btn ${i === steps.length - 1 ? 'accent' : 'primary'}" id="cNext">${i === 0 ? 'Empezar' : i === steps.length - 1 ? '¡Hecho! 🎉' : 'Siguiente'}</button></div>`;
    c.querySelector('#cX').onclick = closeCook;
    c.querySelector('#cPrev').onclick = () => { if (i > 0) { stop(); i--; draw(); } };
    c.querySelector('#cNext').onclick = async () => {
      if (i < steps.length - 1) { stop(); i++; draw(); return; }
      closeCook(); cookedSheet(r, people, slot && menuSlots().find(z => z.key === slot.key));
    };
    const tb = c.querySelector('#tBtn');
    if (tb) tb.onclick = () => {
      if (ringing) { ringing = false; left = 0; draw(); return; }
      if (cookTimer) { stop(); draw(); return; }
      left = left || s.timer_min * 60;
      cookTimer = setInterval(() => {
        left--; const el = $('tLeft'); if (el) el.textContent = fmt(Math.max(0, left));
        if (left <= 0) { clearInterval(cookTimer); cookTimer = null; ringing = true; beep(); draw(); }
      }, 1000);
      draw();
    };
  };
  const stop = () => { clearInterval(cookTimer); cookTimer = null; left = 0; ringing = false; };
  draw();
}

// Al confirmar que un plato está cocinado: lo usado sale de la despensa y lo gastado pasa a la lista de la compra.
// (Al hacer el menú la lista no se toca: solo se llena al cocinar.)
function cookedSheet(r, people, slot) {
  if (!hh) return;
  const parts = slot ? [[r, mainPortions(slot.meal, menuPeople()) || (extrasOf(slot.meal).length ? 0 : people)], ...extrasOf(slot.meal).map(e => [e.recipe, Number(e.servings) || 1])] : [[r, people]];
  const agg = new Map();
  for (const [rc, n] of parts) {
    if (!rc || !n) continue; const f = n / (rc.servings || 1);
    for (const i of rc.ingredients || []) {
      const k = norm(i.name); if (!k || BASICS.includes(k)) continue;
      const cur = agg.get(k + '|' + (i.unit || '')) || { name: i.name, unit: i.unit || '', qty: null, section: i.section };
      if (i.qty != null && !isNaN(i.qty)) cur.qty = (cur.qty || 0) + i.qty * f;
      agg.set(k + '|' + (i.unit || ''), cur);
    }
  }
  const pan = items.filter(i => i.kind === 'pantry');
  const rows = [...agg.values()].map(a => {
    const n = norm(a.name), hit = pan.find(p => { const m = norm(p.name); return m === n || m.includes(n) || n.includes(m); });
    let left = null, leftTxt = '';
    if (hit && a.qty != null) {
      const [hq, hu] = splitQty(hit.qty), hn = num(hq);
      if (hn) { const [hv, hb] = toBase(hn, hu || 'ud'), [nv, nb] = toBase(a.qty, a.unit || 'ud'); if (hb === nb && hv - nv > hv * 0.05) { left = hv - nv; leftTxt = fmtQty(left, hb === 'ud' ? '' : hb); } }
    }
    const onList = items.some(i => i.kind === 'shop' && !i.done && norm(i.name) === n);
    return { ...a, hit, left, leftTxt, usePan: !!hit, toList: !onList, onList };
  });
  const b = openSheet(`<h2>¿Has cocinado ${esc(slot && extrasOf(slot.meal).length ? 'esta comida' : r.name)}?</h2>
    <p class="soft">Al confirmarlo, lo que había en la despensa se descuenta y lo gastado pasa a la lista de la compra. Toca para cambiar lo que quieras.</p>
    ${rows.length ? `<div class="items" id="ckL">${rows.map((x, k) => `<div class="item" data-k="${k}"><span class="name">${esc(nice(x.name))} <small class="soft">${esc(x.qty != null ? fmtQty(x.qty, x.unit) : '')}</small><small class="note" data-pt></small></span>
      <button class="btn sm" data-sh>🛒</button></div>`).join('')}</div>` : '<p class="empty">Esta receta no tiene ingredientes apuntados.</p>'}
    <div class="actions"><button class="btn accent" id="ckOk">✅ Sí, lo he cocinado</button><button class="btn ghost" id="ckNo">Todavía no</button></div>`);
  const paint = () => b.querySelectorAll('#ckL .item').forEach(el => {
    const x = rows[el.dataset.k];
    el.querySelector('[data-pt]').innerHTML = x.hit ? `<button class="btn link" data-pan style="min-height:0;padding:0;font-size:12.5px">${x.usePan ? (x.left != null ? `🏠 Despensa: quedan ${esc(x.leftTxt)}` : '🏠 Sale de la despensa') : '🏠 No tocar la despensa'}</button>` : '<span>No estaba en la despensa</span>';
    const sh = el.querySelector('[data-sh]'); sh.className = 'btn sm ' + (x.toList ? 'primary' : 'ghost'); sh.textContent = x.toList ? '🛒 A la lista' : x.onList ? '🛒 Ya está' : '🛒 No';
    const pb = el.querySelector('[data-pan]'); if (pb) pb.onclick = () => { x.usePan = !x.usePan; paint(); };
  });
  b.querySelectorAll('#ckL .item').forEach(el => el.querySelector('[data-sh]').onclick = () => { const x = rows[el.dataset.k]; x.toList = !x.toList; paint(); });
  b.querySelector('#ckNo').onclick = closeSheet;
  b.querySelector('#ckOk').onclick = async () => {
    const out = [], seen = new Set();
    for (const x of rows) {
      if (x.usePan && x.hit && !seen.has(x.hit.id)) { seen.add(x.hit.id); out.push(x.left != null ? { ...x.hit, qty: x.leftTxt } : { ...x.hit, deleted: true }); }
      if (x.toList) out.push({ id: uid(), kind: 'shop', name: nice(x.name), qty: x.qty != null ? fmtQty(x.qty, x.unit) : (x.unit || ''), section: SECTIONS.includes(x.section) ? x.section : guessSection(x.name), done: false, deleted: false, source: 'cocinado', list: '' });
    }
    closeSheet();
    if (out.length) await saveItems(out);
    const ex = recipes.find(x => x.id === r.id);
    if (ex) db.update('rancho_recipes', { household_id: hh.id, id: r.id }, { cooked: (ex.cooked || 0) + 1 }).then(() => { ex.cooked = (ex.cooked || 0) + 1; }).catch(() => {});
    if (slot && menu) await editMenu(d => { const m = d.days[slot.di]?.meals[slot.mi]; if (m) m.cooked = true; });
    render();
    const p = rows.filter(x => x.usePan && x.hit).length, l = rows.filter(x => x.toList).length;
    toast(['¡Que aproveche! 🍽', p ? `${p} descontado${p > 1 ? 's' : ''} de la despensa` : '', l ? `${l} a la lista de la compra` : ''].filter(Boolean).join(' · '), 5000);
  };
  paint();
}
// Al terminar un plato: quitar de la despensa lo gastado y, si se quiere, volver a apuntarlo en la compra
function pantryMatches(r) {
  const pan = items.filter(i => i.kind === 'pantry');
  const out = [];
  for (const ing of r.ingredients || []) {
    const n = norm(ing.name); if (!n || BASICS.includes(n)) continue;
    const hit = pan.find(p => { const m = norm(p.name); return m === n || m.includes(n) || n.includes(m); });
    if (hit && !out.some(o => o.item.id === hit.id)) out.push({ item: hit, ing });
  }
  return out;
}
function usedFromPantry(r) {
  const list = pantryMatches(r).map(x => ({ ...x, used: true, rebuy: false }));
  if (!list.length || !hh) return;
  const b = openSheet(`<h2>¿Qué has gastado?</h2><p class="soft">Esto tenías en la despensa para <b>${esc(r.name)}</b>. Marca lo que se ha acabado y si quieres volver a comprarlo.</p>
    <div class="items" id="usedList">${list.map((x, k) => `<div class="item" data-k="${k}"><button class="tick" data-used aria-label="Gastado"></button>
      <span class="name">${esc(x.item.name)}<br><small class="soft">${esc(x.item.qty || '')}${x.item.qty ? ' · ' : ''}la receta usa ${esc(fmtQty(x.ing.qty, x.ing.unit))}</small></span>
      <button class="btn sm ghost" data-rebuy>🛒 Comprar</button></div>`).join('')}</div>
    <div class="actions"><button class="btn accent" id="uOk">Actualizar despensa</button><button class="btn ghost" id="uNo">No ha cambiado nada</button></div>`);
  const paint = () => b.querySelectorAll('#usedList .item').forEach(el => {
    const x = list[el.dataset.k];
    el.classList.toggle('done', x.used);
    el.querySelector('.name').style.textDecoration = 'none';
    const rb = el.querySelector('[data-rebuy]'); rb.className = 'btn sm ' + (x.rebuy ? 'primary' : 'ghost'); rb.textContent = x.rebuy ? '🛒 A la lista' : '🛒 Comprar';
  });
  b.querySelectorAll('#usedList .item').forEach(el => {
    el.querySelector('[data-used]').onclick = () => { list[el.dataset.k].used = !list[el.dataset.k].used; paint(); };
    el.querySelector('[data-rebuy]').onclick = () => { list[el.dataset.k].rebuy = !list[el.dataset.k].rebuy; paint(); };
  });
  b.querySelector('#uNo').onclick = closeSheet;
  b.querySelector('#uOk').onclick = async () => {
    const rows = [];
    for (const x of list) {
      if (x.used) rows.push({ ...x.item, deleted: true });
      if (x.rebuy && !items.some(i => i.kind === 'shop' && !i.done && norm(i.name) === norm(x.item.name)))
        rows.push({ id: uid(), kind: 'shop', name: x.item.name, qty: '', section: x.item.section || guessSection(x.item.name), done: false, deleted: false, source: 'mano', list: '' });
    }
    closeSheet(); if (!rows.length) return;
    await saveItems(rows); render();
    const g = list.filter(x => x.used).length, c = list.filter(x => x.rebuy).length;
    toast([g ? `${g} quitado${g > 1 ? 's' : ''} de la despensa` : '', c ? `${c} a la lista de la compra` : ''].filter(Boolean).join(' · '));
  };
  paint();
}

// ---------- lo que se va a gastar de la despensa con el menú
const toBase = (n, u) => { u = (u || '').toLowerCase(); if (u === 'kg') return [n * 1000, 'g']; if (u === 'l') return [n * 1000, 'ml']; if (u === 'docena') return [n * 12, 'ud']; if (!u || u === 'ud' || u === 'unidad' || u === 'unidades') return [n, 'ud']; return [n, u]; };
function lowStockSheet() {
  if (!menu || !hh) return;
  const pan = items.filter(i => i.kind === 'pantry'), out = [];
  const people = menu.data.params?.people;
  for (const p of pan) {
    const pn = norm(p.name); let need = 0, needU = null, uses = 0, comparable = true;
    for (const s of menuSlots()) {
      const r = s.meal.recipe, f = (people || r.servings) / (r.servings || 1);
      for (const i of r.ingredients || []) {
        const n = norm(i.name); if (!n || BASICS.includes(n) || !(n === pn || n.includes(pn) || pn.includes(n))) continue;
        uses++;
        if (i.qty == null || isNaN(i.qty)) { comparable = false; continue; }
        const [v, u] = toBase(i.qty * f, i.unit);
        if (needU && needU !== u) comparable = false; needU = u; need += v;
      }
    }
    if (!uses) continue;
    const [hv, hu] = (() => { const [a, b] = splitQty(p.qty); const n = num(a); return n ? toBase(n, b || 'ud') : [0, null]; })();
    let st, left = null;
    if (comparable && hv && needU === hu) { left = hv - need; st = left <= hv * 0.15 ? 'acaba' : left <= hv * 0.35 ? 'poco' : null; }
    else st = 'usa';
    if (st) out.push({ p, st, uses, left, unit: hu, on: st !== 'usa' && !items.some(i => i.kind === 'shop' && !i.done && norm(i.name) === pn) });
  }
  if (!out.length) return;
  const label = x => x.st === 'acaba' ? '<span class="chip warn">se acaba</span>' : x.st === 'poco' ? `<span class="chip">quedará poco${x.left != null ? ' · ' + esc(fmtQty(x.left, x.unit === 'ud' ? '' : x.unit)) : ''}</span>` : `<span class="chip">se usa en ${x.uses} ${x.uses === 1 ? 'plato' : 'platos'}</span>`;
  const b = openSheet(`<h2>Lo que gasta el menú</h2><p class="soft">Esto de tu despensa se va a acabar o quedará poco con el menú. Marca lo que quieras apuntar en la lista de la compra.</p>
    <div class="items" id="lsList">${out.map((x, k) => `<div class="item ${x.on ? 'done' : ''}" data-k="${k}"><button class="tick" data-t></button><span class="name">${esc(nice(x.p.name))}<br><small class="soft">${esc(x.p.qty || 'sin cantidad')}</small></span>${label(x)}</div>`).join('')}</div>
    <div class="actions"><button class="btn accent" id="lsOk">Apuntar en la lista</button><button class="btn ghost" id="lsNo">Ahora no</button></div>`);
  b.querySelectorAll('#lsList .item').forEach(el => el.querySelector('[data-t]').onclick = () => { const x = out[el.dataset.k]; x.on = !x.on; el.classList.toggle('done', x.on); });
  b.querySelector('#lsNo').onclick = closeSheet;
  b.querySelector('#lsOk').onclick = async () => {
    const rows = out.filter(x => x.on).map(x => ({ id: uid(), kind: 'shop', name: x.p.name, qty: '', section: x.p.section || guessSection(x.p.name), done: false, deleted: false, source: 'mano', list: '' }));
    closeSheet(); if (!rows.length) return;
    await saveItems(rows); render(); toast(`${rows.length} ${rows.length === 1 ? 'cosa apuntada' : 'cosas apuntadas'} en la lista`);
  };
}

// ---------- propuesta para una dieta equilibrada (pautas generales, según lo que hay en casa)
function balancedSheet() {
  const s = settings(), ppl = s.people || 2, diet = norm(s.diet), alg = norm(s.allergies + ' ' + s.dislikes);
  const have = [...items.filter(i => i.kind === 'pantry' || (i.kind === 'shop' && !i.done)).map(i => norm(i.name)),
    ...menuSlots().flatMap(x => (x.meal.recipe.ingredients || []).map(i => norm(i.name)))];
  const veg = /vegetarian|vegana/.test(diet), vegan = /vegana/.test(diet), noLact = /lactosa|leche/.test(alg) || /sin lactosa/.test(diet);
  const G = [
    { k: 'Fruta', re: /manzan|platan|naranj|mandarin|pera|kiwi|fresa|uva|melon|sandia|pina|fruta|melocoton|cereza|mango|arandano|granada/, min: 3, tip: '2-3 piezas al día, mejor variadas', sug: [['Manzanas', `${Math.ceil(ppl * 3.5)} ud`], ['Plátanos', `${Math.ceil(ppl * 3.5)} ud`], ['Mandarinas o naranjas', `${ppl} kg`]] },
    { k: 'Verdura y hortaliza', re: /lechug|tomat|zanahor|calabac|espinac|brocol|judia verde|pimient|berenj|coliflor|acelga|pepino|verdura|ensalada|alcachofa|puerro|col |cebolla|champi/, min: 3, tip: 'al menos 2 raciones al día, una en crudo', sug: [['Brócoli', '2 ud'], ['Espinacas frescas', '1 bolsa'], ['Tomates', '1 kg'], ['Zanahorias', '1 kg']] },
    { k: 'Legumbres', re: /lenteja|garbanzo|alubia|judia blanca|judias blancas|frijol|soja|guisante|habas|hummus/, min: 1, tip: '3-4 veces por semana', sug: [['Lentejas', '1 kg'], ['Garbanzos cocidos en bote', '2 bote']] },
    !veg && { k: 'Pescado', re: /merluza|salmon|atun|bacalao|sardin|caballa|boqueron|dorada|lubina|pescado|gamba|mejillon|calamar/, min: 1, skip: /pescado|marisco/.test(alg), tip: '3-4 veces por semana, alguna de pescado azul', sug: [['Salmón o caballa', `${ppl * 150} g`], ['Merluza', `${ppl * 200} g`]] },
    !vegan && { k: 'Huevos', re: /huevo/, min: 1, skip: /huevo/.test(alg), tip: '3-4 a la semana', sug: [['Huevos', '1 docena']] },
    !vegan && { k: 'Lácteos', re: /leche|yogur|queso|kefir/, min: 1, tip: '2-3 raciones al día', sug: noLact ? [['Leche sin lactosa', `${ppl * 2} l`], ['Yogures sin lactosa', `${ppl * 4} ud`]] : [['Yogures naturales', `${ppl * 4} ud`], ['Leche', `${ppl * 2} l`]] },
    vegan && { k: 'Bebida vegetal y tofu', re: /bebida de soja|bebida vegetal|tofu|tempeh|seitan|yogur de soja/, min: 1, tip: 'para el calcio y la proteína', sug: [['Bebida de soja enriquecida en calcio', '2 l'], ['Tofu', '1 paquete']] },
    { k: 'Cereales integrales', re: /integral|avena|quinoa|centeno|espelta/, min: 1, tip: 'mejor integrales: pan, arroz, pasta, avena', sug: [['Pan integral', '1 ud'], ['Copos de avena', '1 paquete'], ['Arroz integral', '1 kg']] },
    { k: 'Frutos secos', re: /almendra|nuez|nueces|avellana|pistacho|anacardo|frutos secos/, min: 1, skip: /frutos secos|nuez|nueces|almendra/.test(alg), tip: 'un puñado 3-7 veces por semana, naturales', sug: [['Nueces o almendras naturales', '200 g']] },
    { k: 'Aceite de oliva', re: /aceite de oliva|aove/, min: 1, tip: 'para cocinar y aliñar', sug: [['Aceite de oliva virgen extra', '1 l']] },
  ].filter(g => g && !g.skip);
  const rows = [], ok = [];
  for (const g of G) {
    const n = new Set(have.filter(h => g.re.test(' ' + h + ' '))).size;
    if (n >= g.min) { ok.push(g.k); continue; }
    for (const [name, qty] of g.sug) if (!(s.dislikes && norm(s.dislikes).includes(norm(name).split(' ')[0]))) rows.push({ g: g.k, tip: g.tip, name, qty, on: true });
  }
  if (!rows.length) return openSheet(`<h2>Dieta equilibrada</h2><p>👍 Con lo que hay en la despensa, en la lista y en el menú, tenéis todos los grupos cubiertos: ${esc(ok.join(', ').toLowerCase())}.</p><div class="actions"><button class="btn primary" onclick="closeSheet()">Genial</button></div>`);
  const groups = [...new Set(rows.map(r => r.g))];
  const b = openSheet(`<h2>Dieta equilibrada</h2><p class="soft">Según lo que ya tenéis en la despensa, la lista y el menú, para ${ppl} ${ppl === 1 ? 'persona' : 'personas'} y una semana, falta:</p>
    ${groups.map(g => { const t = rows.find(r => r.g === g).tip; return `<div class="group"><span>${esc(g)}</span></div><p class="soft" style="font-size:13px;margin:-2px 2px 6px">${esc(t)}</p>
      <div class="items bal">${rows.map((r, k) => r.g === g ? `<div class="item done" data-k="${k}"><button class="tick" data-t></button><span class="name">${esc(r.name)}</span><span class="qty">${esc(r.qty)}</span></div>` : '').join('')}</div>`; }).join('')}
    ${ok.length ? `<p class="soft" style="font-size:13px;margin-top:12px">✓ Ya cubierto: ${esc(ok.join(', ').toLowerCase())}.</p>` : ''}
    <p class="soft" style="font-size:12px">Son pautas generales de alimentación saludable${s.allergies ? ', sin lo que tenéis apuntado como alergia' : ''}. No sustituyen el consejo de un profesional.</p>
    <div class="actions"><button class="btn accent" id="bOk">Añadir a ${esc(listLabel(curList))}</button></div>`);
  b.querySelectorAll('.item[data-k]').forEach(el => el.querySelector('[data-t]').onclick = () => { const r = rows[el.dataset.k]; r.on = !r.on; el.classList.toggle('done', r.on); });
  b.querySelector('#bOk').onclick = async () => {
    const add = rows.filter(r => r.on).map(r => ({ id: uid(), kind: 'shop', name: r.name, qty: r.qty, section: guessSection(r.name), done: false, deleted: false, source: 'mano', list: curList }));
    closeSheet(); if (!add.length) return;
    await saveItems(add); render(); toast(`${add.length} ${add.length === 1 ? 'producto añadido' : 'productos añadidos'} a la lista`);
  };
}

// ------------------------------------------------------------------ CAMBIAR UN PLATO (colaborativo)
function swapSheet(slot) {
  const r = slot.meal.recipe;
  let reason = '';
  const b = openSheet(`<h2>Cambiar plato</h2><p class="soft">${esc(slot.day.label || dayLabel(slot.day.date))} · ${esc(mealName(slot.meal.meal))}: <b>${esc(r.name)}</b></p>
    <label>¿Qué prefieres?</label>
    <div class="chips" id="why">${['Algo distinto', 'Más rápido', 'Más ligero', 'Sin carne', 'Con pescado', 'De cuchara', 'Más barato', 'Que guste a los niños'].map(x => `<button class="pick" data-w="${x}">${x}</button>`).join('')}</div>
    <label for="whyTxt">O dilo con tus palabras</label><input id="whyTxt" data-voice placeholder="Me apetece pasta, algo al horno…">
    <div class="actions"><button class="btn accent" id="sGo">Buscar otro plato</button></div>`);
  b.querySelectorAll('#why .pick').forEach(x => x.onclick = () => { reason = reason === x.dataset.w ? '' : x.dataset.w; b.querySelectorAll('#why .pick').forEach(y => y.classList.toggle('on', y.dataset.w === reason)); });
  b.querySelector('#sGo').onclick = () => swapOptions(slot, [reason === 'Algo distinto' ? '' : reason, b.querySelector('#whyTxt').value.trim()].filter(Boolean).join('. '));
}
// Con petición escrita o marcada, eso manda sobre la cocina del menú y la despensa
function swapOptions(slot, txt) {
  const people = menu.data.params?.people || slot.meal.recipe.servings;
  return findOptions({ title: 'Elige el plato nuevo', sub: `${slot.day.label || dayLabel(slot.day.date)} · ${mealName(slot.meal.meal)}`, day: slot.day, meal: slot.meal.meal, people,
    reason: txt, free: !!txt, current: slot.meal.recipe.name, change: () => swapSheet(slot), done: (nr, back) => swapPreview(slot, nr, txt, back) });
}
function swapPreview(slot, nr, why, back) {
  const alone = members.length <= 1;
  const b = openSheet(`<span class="kicker">Propuesta</span><h2>${esc(nr.name)}</h2>
    <div class="meta">${nr.time_min ? `<span class="chip">⏱ ${nr.time_min} min</span>` : ''}${nr.kcal ? `<span class="chip">${nr.kcal} kcal</span>` : ''}${nr.difficulty ? `<span class="chip">${esc(nr.difficulty)}</span>` : ''}</div>
    <p class="soft">En lugar de <s>${esc(slot.meal.recipe.name)}</s></p>
    <p>${nr.ingredients.slice(0, 8).map(i => esc(i.name)).join(', ')}${nr.ingredients.length > 8 ? '…' : ''}</p>${isAI(nr) && !hasSource(nr) ? NOSRC : ''}
    ${alone ? '' : `<label for="pNote">Mensaje para el resto (opcional)</label><input id="pNote" placeholder="¿Os parece mejor esto?" maxlength="140">`}
    <div class="actions">
      <button class="btn accent" id="pOk">${alone ? 'Poner este plato' : 'Proponer al hogar'}</button>
      ${alone ? '' : '<button class="btn ghost" id="pNow">Cambiarlo ya, sin votar</button>'}
      <button class="btn ghost" id="pView">Ver la receta entera</button>
      <button class="btn link" id="pOther">${back ? '‹ Ver las otras opciones' : 'Prefiero otro'}</button>
    </div>`);
  b.querySelector('#pView').onclick = () => { const again = () => swapPreview(slot, nr, why, back); recipeSheet(nr); sheetClose = again; };
  b.querySelector('#pOther').onclick = () => back ? back() : swapSheet(slot);
  const apply = async () => { closeSheet(); try { await applySwap(slot.key, nr); reject([slot.meal.recipe.name]); toast('Plato cambiado'); } catch (err) { toast(errMsg(err)); } };
  b.querySelector('#pOk').onclick = alone ? apply : async () => {
    try {
      await db.insert('rancho_proposals', [{ household_id: hh.id, menu_id: menu.id, slot: slot.key, old_name: slot.meal.recipe.name, recipe: nr,
        note: b.querySelector('#pNote').value.trim() || why || '', created_by_name: myName(), votes: { [session.user.id]: { v: 'si', n: myName() } } }]);
      closeSheet(); await refresh(false); toast('Propuesta enviada. Se cambia cuando la apoye la mayoría');
    } catch (err) { toast(errMsg(err)); }
  };
  if (!alone) b.querySelector('#pNow').onclick = () => confirmSheet('¿Cambiar sin votar?', 'El plato se cambiará para todo el hogar ahora mismo.', 'Cambiar ya', apply, false);
}
// ---------- editar el menú a mano
async function editMenu(fn, msg, structural = false) {
  try {
    const fresh = await db.select('rancho_menus', { id: menu.id });
    if (fresh && fresh[0]) menu = fresh[0];
    const data = structuredClone(menu.data); fn(data);
    const rows = await db.update('rancho_menus', { id: menu.id }, { data, title: data.title || menu.title });
    menu = rows?.[0] || { ...menu, data };
    for (const d of data.days) for (const m of d.meals) for (const rc of [m.recipe, ...extrasOf(m).map(e => e.recipe)]) if (rc?.id && (rc.steps?.length || rc.ingredients?.length) && !recipes.some(x => x.id === rc.id)) {
      await db.upsert('rancho_recipes', [{ household_id: hh.id, id: rc.id, data: rc }]).catch(() => {}); recipes.unshift({ id: rc.id, data: rc, fav: false });
    }
    // al quitar o mover platos, las propuestas abiertas ya no apuntan al hueco correcto
    if (structural && proposals.length) { for (const p of proposals) await db.update('rancho_proposals', { id: p.id }, { status: 'rejected' }).catch(() => {}); proposals = []; }
    closeSheet(); saveCache(); render(); if (msg) toast(msg);
  } catch (err) { toast(errMsg(err)); }
}
function pickRecipe(done, title = 'Elige una receta') {
  let q = '', fav = false;
  const b = openSheet(`<h2>${esc(title)}</h2><input id="prQ" type="search" placeholder="Buscar plato o ingrediente" style="margin-top:8px">
    <div class="seg" style="margin-top:10px"><button data-f="all" class="on">Todas</button><button data-f="fav">♥ Favoritas</button></div><div id="prL"></div>`);
  const paint = () => {
    const list = recipes.filter(r => r.data?.name && (!fav || r.fav) && (!q || norm(r.data.name + ' ' + (r.data.ingredients || []).map(i => i.name).join(' ')).includes(norm(q))));
    b.querySelector('#prL').innerHTML = list.slice(0, 80).map(r => `<button class="dish" data-id="${esc(r.id)}"><span class="body"><h4>${r.fav ? '♥ ' : ''}${esc(r.data.name)}</h4><span class="meta">${r.data.time_min ? `<span class="chip">⏱ ${r.data.time_min} min</span>` : ''}${r.data.kcal ? `<span class="chip">${r.data.kcal} kcal</span>` : ''}</span></span></button>`).join('')
      || '<p class="empty">No hay recetas guardadas con eso.</p>';
    b.querySelectorAll('#prL .dish').forEach(x => x.onclick = () => done(structuredClone(recipes.find(r => r.id === x.dataset.id).data)));
  };
  b.querySelector('#prQ').oninput = e => { q = e.target.value; paint(); };
  b.querySelectorAll('.seg button').forEach(x => x.onclick = () => { fav = x.dataset.f === 'fav'; b.querySelectorAll('.seg button').forEach(y => y.classList.toggle('on', y === x)); paint(); });
  paint();
}
function moveDish(slot) {
  const days = menu.data.days;
  const b = openSheet(`<h2>Mover «${esc(slot.meal.recipe.name)}»</h2><p class="soft">Elige el día y la comida. Si ya hay un plato ahí, se intercambian.</p>
    <label>Día</label><div class="chips" id="mvD">${days.map((d, i) => `<button class="pick ${i === slot.di ? 'on' : ''}" data-d="${i}">${esc(d.label || dayLabel(d.date))}</button>`).join('')}</div>
    <label>Comida</label><div class="chips" id="mvM">${MEALS.map(([k, n]) => `<button class="pick ${k === slot.meal.meal ? 'on' : ''}" data-m="${k}">${n}</button>`).join('')}</div>
    <div class="actions"><button class="btn primary" id="mvOk">Mover</button></div>`);
  let di = slot.di, meal = slot.meal.meal;
  b.querySelectorAll('#mvD .pick').forEach(x => x.onclick = () => { di = Number(x.dataset.d); b.querySelectorAll('#mvD .pick').forEach(y => y.classList.toggle('on', y === x)); });
  b.querySelectorAll('#mvM .pick').forEach(x => x.onclick = () => { meal = x.dataset.m; b.querySelectorAll('#mvM .pick').forEach(y => y.classList.toggle('on', y === x)); });
  b.querySelector('#mvOk').onclick = () => {
    if (di === slot.di && meal === slot.meal.meal) return closeSheet();
    editMenu(d => {
      const src = d.days[slot.di].meals[slot.mi], dst = d.days[di].meals.findIndex(m => m.meal === meal);
      if (dst >= 0) { const other = d.days[di].meals[dst].recipe; d.days[di].meals[dst].recipe = src.recipe; src.recipe = other; }
      else { d.days[slot.di].meals.splice(slot.mi, 1); d.days[di].meals.push({ meal, recipe: src.recipe, ...(src.extras?.length ? { extras: src.extras } : {}) }); }
      d.days.forEach(x => x.meals.sort((a, b) => MEALS.findIndex(m => m[0] === a.meal) - MEALS.findIndex(m => m[0] === b.meal)));
    }, 'Plato movido', true);
  };
}
function addDishSheet(di) {
  const day = menu.data.days[di], used = new Set((day.meals || []).map(m => m.meal));
  let meal = MEALS.map(m => m[0]).find(m => !used.has(m)) || 'cena';
  const b = openSheet(`<h2>Añadir plato · ${esc(day.label || dayLabel(day.date))}</h2>
    <label>Comida</label><div class="chips" id="adM">${MEALS.map(([k, n]) => `<button class="pick ${k === meal ? 'on' : ''}" data-m="${k}">${n}${used.has(k) ? '<small>ya hay plato</small>' : ''}</button>`).join('')}</div>
    <div class="actions"><button class="btn accent" id="adAI">✨ Que lo proponga Rancho</button><button class="btn ghost" id="adPick">📖 De mis recetas</button>
      <label for="adTxt" style="margin-top:8px">O escríbelo tú</label><div class="addrow" style="margin:0"><input id="adTxt" data-voice placeholder="Pizza casera, sobras del cocido…" maxlength="80"><button class="btn primary" id="adOk">Añadir</button></div></div>`);
  b.querySelectorAll('#adM .pick').forEach(x => x.onclick = () => { meal = x.dataset.m; b.querySelectorAll('#adM .pick').forEach(y => y.classList.toggle('on', y === x)); });
  const put = rec => editMenu(d => {
    const ms = d.days[di].meals, i = ms.findIndex(m => m.meal === meal);
    if (i >= 0) ms[i].recipe = rec; else ms.push({ meal, recipe: rec });
    ms.sort((a, b) => MEALS.findIndex(m => m[0] === a.meal) - MEALS.findIndex(m => m[0] === b.meal));
  }, 'Plato añadido', true);
  b.querySelector('#adPick').onclick = () => pickRecipe(put);
  b.querySelector('#adOk').onclick = () => { const t = b.querySelector('#adTxt').value.trim(); if (!t) return toast('Escribe el plato'); put(fixRecipe({ name: nice(t), servings: menu.data.params?.people || 2, ingredients: [], steps: [], cuisine: 'A mano' })); };
  b.querySelector('#adAI').onclick = () => {
    const what = b.querySelector('#adTxt').value.trim();
    findOptions({ title: 'Elige un plato', sub: `${day.label || dayLabel(day.date)} · ${mealName(meal)}`, day, meal, people: menu.data.params?.people || 2, reason: what, free: !!what, current: '', change: () => addDishSheet(di),
      done: (nr, back) => {
        const v = openSheet(`<span class="kicker">Propuesta</span><h2>${esc(nr.name)}</h2><p>${nr.ingredients.map(i => esc(i.name)).join(', ')}</p>${hasSource(nr) ? '' : NOSRC}
          <div class="actions"><button class="btn accent" id="aoOk">Poner este plato</button><button class="btn ghost" id="aoBack">‹ Ver las otras</button></div>`);
        v.querySelector('#aoOk').onclick = () => put(nr); v.querySelector('#aoBack').onclick = back;
      } });
  };
}
function menuOptions() {
  const b = openSheet(`<h2>${esc(menu.data.title || 'Menú')}</h2><div class="actions">
    <button class="btn ghost" id="moRen">✏️ Renombrar</button>
    <button class="btn ghost" id="moOld">🗂 Mis menús (guardados y anteriores)</button>
    <button class="btn accent" id="moDel">🗑 Borrar este menú</button></div>`);
  b.querySelector('#moRen').onclick = () => {
    const s = openSheet(`<h2>Renombrar menú</h2><input id="mrN" value="${esc(menu.data.title || '')}" maxlength="80"><div class="actions"><button class="btn primary" id="mrOk">Guardar</button></div>`);
    s.querySelector('#mrOk').onclick = () => { const t = s.querySelector('#mrN').value.trim(); if (t) editMenu(d => { d.title = t; }, 'Menú renombrado'); };
  };
  b.querySelector('#moOld').onclick = oldMenus;
  b.querySelector('#moDel').onclick = () => confirmSheet('¿Borrar este menú?', 'Se borra el menú para todo el hogar. Lo que quede por comprar de este menú sale de la lista; las recetas siguen guardadas en Recetas.', 'Borrar menú', () => deleteMenu(menu));
}
// «Borrar» en la pantalla del menú: lo quita y deja Rancho a la espera de una descripción nueva
function clearMenu() {
  const m = menu, saved = !!m.data?.saved;
  confirmSheet('¿Borrar este menú?', `${saved ? 'Lo tienes guardado: se quita de aquí, pero sigue en «Mis menús».' : 'Se borra para todo el hogar.'} Lo que quede por comprar de este menú sale de la lista; las recetas siguen en Recetas. Después podrás describir uno nuevo.`, saved ? 'Quitar menú' : 'Borrar menú', () => deleteMenu(m, saved));
}
async function deleteMenu(m, keep = false) {
  try {
    if (keep) {
      for (const p of proposals) await db.update('rancho_proposals', { id: p.id }, { status: 'rejected' }).catch(() => {});
      await db.update('rancho_menus', { id: m.id }, { archived: true, data: { ...m.data, accepted: false } });
    } else await db.del('rancho_menus', { id: m.id });
    if (menu && m.id === menu.id) {
      const tag = 'menu:' + m.id;
      await saveItems(items.filter(i => i.kind === 'shop' && i.source === tag && !i.done).map(i => ({ ...i, deleted: true })));
      menu = null; proposals = [];
    }
    saveCache(); closeSheet(); render();
    if (!menu && tab === 'menu') scrollTo(0, 0);
    toast(keep ? 'Menú quitado · sigue en «Mis menús»' : 'Menú borrado');
  } catch (err) { toast(errMsg(err)); }
}
// Los menús anteriores se guardan por periodo hasta un mes atrás; los más antiguos se borran solos para liberar espacio
const KEEP_DAYS = 31;
const menuEnd = m => { const d = m.data?.days || []; return d.length ? d[d.length - 1].date : String(m.created_at || '').slice(0, 10); };
const keepFrom = () => { const x = new Date(); x.setDate(x.getDate() - KEEP_DAYS); return isoDay(x); };
async function purgeOldMenus() {
  if (!hh) return;
  const k = 'purge.' + hh.id; if (store.get(k) === todayIso()) return;
  try {
    const list = await db.select('rancho_menus', { household_id: hh.id, archived: true }, '&order=created_at.asc&limit=300');
    const lim = keepFrom();
    for (const m of (list || []).filter(m => { const e = menuEnd(m); return !m.data?.saved && e && e < lim; })) await db.del('rancho_menus', { id: m.id });
    store.set(k, todayIso());
  } catch {}
}
async function oldMenus() {
  let list = [];
  try { list = await db.select('rancho_menus', { household_id: hh.id, archived: true }, '&order=created_at.desc&limit=100'); } catch (err) { return toast(errMsg(err)); }
  const lim = keepFrom();
  const gone = list.filter(m => !m.data?.saved && menuEnd(m) && menuEnd(m) < lim);
  if (gone.length) { gone.forEach(m => db.del('rancho_menus', { id: m.id }).catch(() => {})); list = list.filter(m => !gone.includes(m)); }
  list.sort((a, c) => (!!c.data?.saved - !!a.data?.saved) || (c.data?.days?.[0]?.date || menuEnd(c)).localeCompare(a.data?.days?.[0]?.date || menuEnd(a)));
  if (menu?.data?.saved) list.unshift({ ...menu, current: true });
  const range = m => { const d = m.data?.days || []; return d.length ? `${dayLabel(d[0].date)} – ${dayLabel(d[d.length - 1].date)}` : ''; };
  const b = openSheet(`<h2>Mis menús</h2><p class="soft" style="font-size:13px;margin-top:-4px">Los menús que guardas con 💾 se quedan siempre. El resto se guarda un mes y luego se borra solo para dejar sitio; las recetas se quedan en Recetas.</p>${list.length ? `<div class="items">${list.map(m => `<div class="item" data-m="${m.id}"><span class="name">${m.data?.saved || m.current ? `${m.data?.saved ? '<span class="chip ok">💾 guardado</span>' : ''}${m.current ? ' <span class="chip">en uso ahora</span>' : ''}<br>` : ''}<b>${esc(m.data?.saved?.name || m.data?.title || m.title || 'Menú')}</b><br><small class="soft">${esc(range(m))} · ${(m.data?.days || []).reduce((a, d) => a + (d.meals || []).length, 0)} platos</small></span>
    <button class="btn sm ghost" data-use ${m.current ? 'hidden' : ''}>Usar</button><button class="del" data-del aria-label="Borrar" ${m.current ? 'hidden' : ''}>×</button></div>`).join('')}</div>` : '<p class="empty">Todavía no hay menús guardados ni anteriores.</p>'}`);
  b.querySelectorAll('[data-m]').forEach(el => {
    const m = list.find(x => x.id === el.dataset.m);
    el.querySelector('[data-use]').onclick = () => confirmSheet('¿Volver a usar este menú?', 'Pasa a ser el menú actual del hogar. El menú actual queda en «Mis menús».', 'Usar este menú', async () => {
      try {
        if (menu) await db.update('rancho_menus', { id: menu.id }, { archived: true });
        const rows = await db.update('rancho_menus', { id: m.id }, { archived: false });
        menu = rows?.[0] || { ...m, archived: false };
        for (const p of proposals) await db.update('rancho_proposals', { id: p.id }, { status: 'rejected' }).catch(() => {});
        proposals = []; saveCache(); tab = 'menu'; render(); toast('Menú recuperado');
      } catch (err) { toast(errMsg(err)); }
    }, false);
    el.querySelector('[data-del]').onclick = () => confirmSheet('¿Borrar este menú?', 'Se borra para todo el hogar. Las recetas siguen guardadas.', 'Borrar', async () => { await deleteMenu(m); oldMenus(); });
  });
}
async function applySwap(key, nr) {
  // recargar el menú por si alguien lo cambió mientras tanto
  const fresh = await db.select('rancho_menus', { id: menu.id });
  if (fresh && fresh[0]) menu = fresh[0];
  const [di, mi] = key.split('-').map(Number);
  const data = structuredClone(menu.data);
  if (!data.days?.[di]?.meals?.[mi]) throw new Error('Ese plato ya no está en el menú');
  data.days[di].meals[mi].recipe = nr;
  const rows = await db.update('rancho_menus', { id: menu.id }, { data });
  menu = rows?.[0] || { ...menu, data };
  await db.upsert('rancho_recipes', [{ household_id: hh.id, id: nr.id, data: nr }]).catch(() => {});
  if (!recipes.some(x => x.id === nr.id)) recipes.unshift({ id: nr.id, data: nr, fav: false });
  saveCache(); render();
}
function proposalsSheet() {
  const n = Math.max(1, members.length);
  const b = openSheet(`<h2>Propuestas de cambio</h2><p class="soft">Un cambio se aplica cuando lo apoya la mayoría del hogar (${Math.floor(n / 2) + 1} de ${n}).</p>
    ${proposals.map(p => {
      const votes = Object.values(p.votes || {}), mine = (p.votes || {})[session.user.id];
      const slot = menuSlots().find(s => s.key === p.slot);
      return `<div class="prop" data-id="${p.id}"><b>${esc(p.created_by_name || 'Alguien')}</b> propone para <b>${esc(slot ? (slot.day.label || dayLabel(slot.day.date)) + ' · ' + mealName(slot.meal.meal) : 'un plato')}</b>
        ${p.note ? `<p style="margin:6px 0">“${esc(p.note)}”</p>` : ''}
        <div class="vs"><div><s>${esc(p.old_name)}</s></div><span>→</span><div><b>${esc(p.recipe?.name)}</b></div></div>
        <div class="votes">${votes.map(v => `<span class="chip ${v.v === 'si' ? 'ok' : 'warn'}">${v.v === 'si' ? '👍' : '👎'} ${esc(v.n)}</span>`).join('')}</div>
        <div class="row wrap"><button class="btn sm ${mine?.v === 'si' ? 'primary' : 'ghost'}" data-v="si">👍 A favor</button><button class="btn sm ${mine?.v === 'no' ? 'accent' : 'ghost'}" data-v="no">👎 En contra</button><button class="btn sm link" data-see>Ver receta</button>
        ${p.created_by === session.user.id ? '<button class="btn sm link" data-cancel>Retirar</button>' : ''}</div></div>`;
    }).join('') || '<p class="empty">No hay propuestas abiertas.</p>'}`);
  b.querySelectorAll('.prop').forEach(el => {
    const p = proposals.find(x => x.id === el.dataset.id);
    el.querySelectorAll('[data-v]').forEach(x => x.onclick = () => vote(p, x.dataset.v));
    el.querySelector('[data-see]').onclick = () => { recipeSheet(p.recipe); sheetClose = proposalsSheet; };
    const cancel = el.querySelector('[data-cancel]');
    if (cancel) cancel.onclick = async () => { try { await db.update('rancho_proposals', { id: p.id }, { status: 'rejected' }); await refresh(false); proposals.length ? proposalsSheet() : closeSheet(); } catch (err) { toast(errMsg(err)); } };
  });
}
async function vote(p, v) {
  try {
    const fresh = (await db.select('rancho_proposals', { id: p.id }))?.[0] || p;
    if (fresh.status !== 'open') { await refresh(false); return toast('Esa propuesta ya se ha cerrado'); }
    const votes = { ...(fresh.votes || {}), [session.user.id]: { v, n: myName() } };
    const n = Math.max(1, members.length), yes = Object.values(votes).filter(x => x.v === 'si').length, no = Object.values(votes).filter(x => x.v === 'no').length;
    let status = 'open';
    if (yes > n / 2) status = 'applied'; else if (no >= n / 2) status = 'rejected';
    await db.update('rancho_proposals', { id: p.id }, { votes, status });
    if (status === 'applied') { await applySwap(p.slot, fixRecipe(p.recipe)); toast('¡Aprobado! Plato cambiado'); }
    else if (status === 'rejected') toast('Propuesta rechazada');
    else toast('Voto guardado');
    await refresh(false);
    proposals.length ? proposalsSheet() : closeSheet();
  } catch (err) { toast(errMsg(err)); }
}

// ------------------------------------------------------------------ LISTA DE LA COMPRA
const listNames = () => ['', ...((hh?.settings?.lists) || [])];
const listLabel = n => n || 'Compra';
function renderList() {
  if (!listNames().includes(curList)) curList = '';
  const all = items.filter(i => i.kind === 'shop');
  const shop = all.filter(i => (i.list || '') === curList);
  const pend = shop.filter(i => !i.done), done = shop.filter(i => i.done);
  const v = $('view');
  let html = `<div class="head"><div><span class="kicker">${pend.length ? `${pend.length} por comprar` : 'Todo comprado'}</span><h2>Lista de la compra</h2></div></div>
    <div class="chips" style="margin-bottom:6px">${listNames().map(n => { const c = all.filter(i => (i.list || '') === n && !i.done).length;
      return `<button class="pick ${n === curList ? 'on' : ''}" data-l="${esc(n)}">${esc(listLabel(n))}${c ? ` · ${c}` : ''}</button>`; }).join('')}
      <button class="pick" id="newList">＋ Nueva lista</button>${curList ? '<button class="pick" id="listOpts">⋯</button>' : ''}</div>
    <form class="addrow" id="addShop"><input id="shopIn" data-voice="shop" placeholder="Añadir a ${esc(listLabel(curList))}: leche, 6 huevos…" maxlength="80" autocomplete="off"><button class="btn primary">Añadir</button></form>
    <div class="toolbar"><button class="btn sm accent" id="balanced">🥗 Dieta equilibrada</button>${shop.length ? '<button class="btn sm ghost" id="shareList">Compartir</button>' : ''}${done.length ? `<button class="btn sm ghost" id="toPantry">Pasar comprados a la despensa (${done.length})</button>` : ''}</div>`;
  if (!shop.length) html += `<div class="empty"><b>La lista está vacía</b>${!curList && menu ? 'Lo que gastes al cocinar los platos del menú aparecerá aquí. También puedes añadir cosas a mano.' : curList ? 'Añade lo que quieras comprar aquí.' : 'Cuando cocines un plato del menú, lo gastado aparecerá aquí.'}</div>`;
  const groups = SECTIONS.map(s => [s, pend.filter(i => (SECTIONS.includes(i.section) ? i.section : 'Otros') === s)]).filter(g => g[1].length);
  for (const [s, list] of groups) html += `<div class="group"><span>${esc(s)}</span><span>${list.length}</span></div><div class="items">${list.map(itemRow).join('')}</div>`;
  if (done.length) html += `<div class="group"><span>Comprado</span><button class="btn link" id="clearDone" style="min-height:0;padding:0;font-size:13px">Borrar comprados</button></div><div class="items">${done.map(itemRow).join('')}</div>`;
  v.innerHTML = html;
  bindItems(v);
  v.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { curList = b.dataset.l; store.set('list', curList); renderList(); });
  $('newList').onclick = () => listNameSheet();
  $('balanced').onclick = balancedSheet;
  if ($('listOpts')) $('listOpts').onclick = () => {
    const b = openSheet(`<h2>${esc(curList)}</h2><div class="actions"><button class="btn ghost" id="lRen">Renombrar</button><button class="btn accent" id="lDel">Borrar lista</button></div>`);
    b.querySelector('#lRen').onclick = () => listNameSheet(curList);
    b.querySelector('#lDel').onclick = () => confirmSheet(`¿Borrar «${curList}»?`, shop.length ? `Se borran también sus ${shop.length} cosas, para todo el hogar.` : 'La lista está vacía.', 'Borrar', async () => {
      const name = curList;
      await saveItems(shop.map(i => ({ ...i, deleted: true })));
      await saveSettings({ lists: listNames().slice(1).filter(n => n !== name) });
      curList = ''; store.set('list', ''); render();
    });
  };
  v.querySelectorAll('.item .name').forEach(el => el.onclick = () => moveSheet(items.find(x => x.id === el.closest('.item').dataset.id)));
  $('addShop').onsubmit = e => { e.preventDefault(); addManual('shop', $('shopIn').value); $('shopIn').value = ''; };
  if ($('shareList')) $('shareList').onclick = () => share(listLabel(curList), `🛒 ${listLabel(curList)}\n\n` + groups.map(([s, l]) => `*${s}*\n` + l.map(i => `☐ ${i.name}${i.qty ? ' — ' + i.qty : ''}`).join('\n')).join('\n\n') + '\n\nHecho con Rancho');
  if ($('toPantry')) $('toPantry').onclick = async () => {
    await saveItems(done.map(i => ({ ...i, kind: 'pantry', done: false, source: 'compra', list: '' }))); render(); toast('Guardado en la despensa');
  };
  if ($('clearDone')) $('clearDone').onclick = () => confirmSheet('¿Borrar lo comprado?', `Se quitan ${done.length} cosas de la lista para todo el hogar.`, 'Borrar', async () => { await saveItems(done.map(i => ({ ...i, deleted: true }))); render(); });
}
async function saveSettings(patch) {
  const ns = { ...(hh.settings || {}), ...patch };
  await db.update('rancho_households', { id: hh.id }, { settings: ns }); hh.settings = ns; saveCache();
}
function listNameSheet(old = '') {
  const b = openSheet(`<h2>${old ? 'Renombrar lista' : 'Nueva lista'}</h2><label for="lnI">Nombre</label><input id="lnI" maxlength="30" value="${esc(old)}" placeholder="Mercadona, Carnicería, Navidad…">
    <div class="actions"><button class="btn primary" id="lnOk">${old ? 'Guardar' : 'Crear lista'}</button></div>`);
  setTimeout(() => b.querySelector('#lnI').focus(), 50);
  b.querySelector('#lnOk').onclick = async () => {
    const n = b.querySelector('#lnI').value.trim();
    if (!n || n.toLowerCase() === 'compra') return toast('Ponle otro nombre');
    if (n !== old && listNames().includes(n)) return toast('Ya hay una lista con ese nombre');
    try {
      const lists = listNames().slice(1); 
      if (old) { lists[lists.indexOf(old)] = n; await saveItems(items.filter(i => i.kind === 'shop' && i.list === old).map(i => ({ ...i, list: n }))); }
      else lists.push(n);
      await saveSettings({ lists }); curList = n; store.set('list', n); closeSheet(); render();
    } catch (err) { toast(errMsg(err)); }
  };
}
function moveSheet(it) {
  if (!it || it.kind !== 'shop' || listNames().length < 2) return;
  const b = openSheet(`<h2>${esc(it.name)}</h2><p class="soft">Mover a otra lista:</p><div class="actions">${listNames().filter(n => n !== (it.list || '')).map(n => `<button class="btn ghost" data-to="${esc(n)}">${esc(listLabel(n))}</button>`).join('')}</div>`);
  b.querySelectorAll('[data-to]').forEach(x => x.onclick = async () => { closeSheet(); await saveItems([{ ...it, list: x.dataset.to }]); render(); toast('Movido a ' + listLabel(x.dataset.to)); });
}
function itemRow(i) {
  return `<div class="item ${i.done ? 'done' : ''}" data-id="${esc(i.id)}"><button class="tick" aria-label="${i.done ? 'Desmarcar' : 'Marcar'}" data-tick></button>
    <span class="name">${esc(i.name)}${i.note ? `<small class="note">📝 ${esc(i.note)}</small>` : ''}${lastPrice(i.name) ? `<small class="note price">${esc(priceNote(lastPrice(i.name)))}</small>` : ''}</span><span class="qty">${esc(i.qty)}</span><button class="del" aria-label="Quitar" data-del>×</button></div>`;
}
function bindItems(root) {
  root.querySelectorAll('.item').forEach(el => {
    const it = () => items.find(x => x.id === el.dataset.id);
    const t = el.querySelector('[data-tick]'); if (t) t.onclick = async () => { await saveItems([{ ...it(), done: !it().done }]); render(); };
    el.querySelector('[data-del]').onclick = async () => { const i = it(); await saveItems([{ ...i, deleted: true }]); render(); toast('Quitado', 3000, { label: 'Deshacer', fn: async () => { await saveItems([{ ...i, deleted: false }]); render(); } }); };
  });
}
function guessSection(name) {
  const n = norm(name);
  const rules = [['Platos cocinados congelados', /taper|tupper|cocinad|sobras|(lasana|croqueta|canelon|guiso|estofado|albondiga|cocido|lenteja|potaje|caldo|sopa|pure|crema).*congelad|congelad.*(lasana|croqueta|canelon|guiso|estofado|albondiga|cocido|lenteja|potaje|caldo|sopa|pure|crema)/],
    ['Comida preparada en bote', /(en|de) bote|en conserva|garbanzos cocidos|lentejas cocidas|alubias cocidas|judias cocidas|fabada|pisto|tomate frito|conserva|enlatad|lata de/],
    ['Snacks', /patatas fritas|chips|snack|galleta|chocolate|bombon|palomitas|barrita|frutos secos|almendra|nuez|nueces|cacahuete|pistacho|anacardo|pipas|gominola|chuche|aceituna|nachos|regaliz|turron|polvoron/],
    ['Fruta y verdura', /tomat|lechug|cebol|ajo|patat|zanahor|pimient|calabac|berenj|manzan|platan|naranj|limon|fresa|uva|pera|kiwi|espinac|brocol|coliflor|puerro|pepino|aguacat|champi|seta|judia verde|fruta|verdura|perejil|cilantro|albahaca/],
    ['Carne', /pollo|ternera|cerdo|lomo|chuleta|carne|pavo|cordero|hamburg|salchich|bacon|jamon|chorizo|costilla|solomillo/],
    ['Pescado', /merluza|salmon|atun|bacalao|gamba|langostin|pescado|sardin|boqueron|calamar|sepia|mejillon|almeja|dorada|lubina|pulpo/],
    ['Lácteos y huevos', /leche|yogur|queso|huevo|nata|mantequilla|kefir/],
    ['Panadería', /pan|tortilla de trigo|bolleria|baguette/],
    ['Congelados', /congelad|helado/],
    ['Bebidas', /agua|zumo|cerveza|vino|refresco|cafe|te /],
    ['Especias y salsas', /sal$|pimienta|oregano|comino|pimenton|curry|salsa|mostaza|mayonesa|ketchup|vinagre|especia|canela/]];
  for (const [s, re] of rules) if (re.test(n)) return s;
  return 'Despensa';
}
function addManual(kind, text) {
  const t = String(text || '').trim(); if (!t) return;
  const m = t.match(/^(\d+[.,]?\d*\s*(?:kg|g|gr|l|ml|ud|uds|unidades|paquetes?|latas?|botes?|docenas?)?)\s+(?:de\s+)?(.+)$/i);
  const name = m ? m[2] : t, qty = m ? m[1] : '';
  saveItems([{ id: uid(), kind, name: name[0].toUpperCase() + name.slice(1), qty, section: guessSection(name), done: false, deleted: false, source: 'mano', list: kind === 'shop' ? curList : '' }]).then(render);
}

// ------------------------------------------------------------------ DESPENSA (+ ticket)
function renderPantry() {
  const pan = items.filter(i => i.kind === 'pantry');
  let html = `<div class="head"><div><span class="kicker">${pan.length ? `${pan.length} cosas en casa` : 'Lo que tienes en casa'}</span><h2>Despensa</h2><p>El menú gasta primero lo que hay aquí.</p></div></div>
    <button class="btn accent wide" id="ticketBtn">📷 Foto del ticket de la compra</button>
    <form id="addPan" style="margin:12px 0">
      ${productFields('pan')}
      <div class="addrow" style="margin:8px 0 0"><input id="panPrice" inputmode="decimal" placeholder="Precio € (opcional)" aria-label="Precio" style="flex:0 0 150px"><input id="panNote" data-voice placeholder="Nota (opcional): caduca el viernes…" aria-label="Nota" maxlength="200" style="flex:1"></div>
      <button class="btn primary wide" style="margin-top:8px">Añadir a la despensa</button></form>`;
  if (pan.length > 3) html += `<input id="panSearch" type="search" placeholder="🔍 Buscar en la despensa" autocomplete="off" style="margin-bottom:4px">`;
  if (!pan.length) html += `<div class="empty"><b>No hay nada apuntado</b>Haz una foto al ticket al volver del súper o apunta lo que tengas en la nevera.</div>`;
  if (pan.length) html += `<p class="soft" style="font-size:13px;margin:4px 2px 0">Arrastra con ⠿ para cambiar de sección · toca un producto para editarlo o añadir una nota</p>`;
  const res = reservedNames();
  for (const s of SECTIONS) {
    const list = pan.filter(i => (SECTIONS.includes(i.section) ? i.section : 'Otros') === s).sort((a, b) => nice(a.name).localeCompare(nice(b.name), 'es', { sensitivity: 'base' }));
    if (!pan.length) break;
    html += `<div class="sec ${list.length ? '' : 'empty-sec'}" data-sec="${esc(s)}"><div class="group"><span>${esc(s)}</span><span>${list.length || ''}</span></div>${list.length ? '<div class="colhead"><span>Producto</span><span>Uds</span><span>Total</span></div>' : ''}<div class="items">${list.map(i => `<div class="item" data-id="${esc(i.id)}"><span class="handle" aria-label="Arrastrar ${esc(i.name)}">⠿</span><span class="name" data-edit style="cursor:pointer">${esc(nice(i.name))}${i.note ? `<small class="note">📝 ${esc(i.note)}</small>` : ''}${res.has(i.id) ? '<small class="note res">🍳 Apartado para el menú</small>' : ''}${(hh?.settings?.prices || {})[norm(i.name)] ? `<small class="note price">💶 ${esc(eur(hh.settings.prices[norm(i.name)].p))}</small>` : ''}</span><span class="uds" aria-label="Unidades">${esc(unitsOf(i.qty) ?? '—')}</span><span class="qty">${esc(String(i.qty || '').replace(/\s*\([^)]*\)\s*$/, '') || '—')}</span><button class="del" aria-label="Gastado" data-del>×</button></div>`).join('') || '<div class="drop-hint">Suelta aquí</div>'}</div></div>`;
  }
  if (pan.length) html += `<div class="toolbar" style="margin-top:14px"><button class="btn sm ghost" id="useNow">Preparar menú con esto</button><button class="btn sm link" id="emptyPan">Vaciar despensa</button></div>`;
  $('view').innerHTML = html;
  bindItems($('view'));
  const pf = wireProductFields($('addPan'), 'pan');
  $('addPan').onsubmit = e => {
    e.preventDefault();
    const t = pf.name(), note = $('panNote').value.trim(), price = $('panPrice').value.trim(); if (!t) return;
    let name = t, qty = pf.qty();
    if (!qty) { const p = parseSpoken(t)[0]; if (p) { name = p.name; qty = p.qty; } }
    const section = pf.section(name);
    pf.reset(); $('panNote').value = ''; $('panPrice').value = '';
    if (price) savePrice(name, price, qty);
    saveItems([{ id: uid(), kind: 'pantry', name: name[0].toUpperCase() + name.slice(1), qty, note, section, done: false, deleted: false, source: 'mano', list: '' }]).then(render);
  };
  document.querySelectorAll('[data-edit]').forEach(el => el.onclick = () => editPantry(items.find(x => x.id === el.closest('.item').dataset.id)));
  document.querySelectorAll('#view .handle').forEach(h => h.addEventListener('pointerdown', startDrag));
  $('ticketBtn').onclick = () => $('ticketInput').click();
  if ($('useNow')) $('useNow').onclick = wizard;
  const sIn = $('panSearch');
  if (sIn) sIn.oninput = () => {
    const qq = norm(sIn.value);
    document.querySelectorAll('#view .sec').forEach(sec => {
      let n = 0;
      sec.querySelectorAll('.item[data-id]').forEach(row => { const ok = !qq || norm(row.textContent).includes(qq); row.style.display = ok ? '' : 'none'; if (ok) n++; });
      sec.style.display = qq && !n ? 'none' : '';
    });
  };
  if (sIn && sIn.value) sIn.oninput();
  if ($('emptyPan')) $('emptyPan').onclick = () => confirmSheet('¿Vaciar la despensa?', 'Se borra todo lo apuntado, para todo el hogar.', 'Vaciar', async () => { await saveItems(pan.map(i => ({ ...i, deleted: true }))); render(); });
}
// Arrastrar productos de una sección a otra (dedo o ratón)
function startDrag(e) {
  const row = e.target.closest('.item'), it = items.find(x => x.id === row.dataset.id); if (!it) return;
  e.preventDefault();
  const view = $('view'), r = row.getBoundingClientRect();
  const ghost = row.cloneNode(true); ghost.className = 'item ghost';
  Object.assign(ghost.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
  document.body.appendChild(ghost); row.classList.add('lifted'); view.classList.add('dragging');
  const dy = e.clientY - r.top; let over = null, scrollT = null, lastY = e.clientY;
  const at = y => { ghost.style.top = (y - dy) + 'px';
    const el = document.elementFromPoint(r.left + r.width / 2, y); const sec = el && el.closest('[data-sec]');
    if (over && over !== sec) over.classList.remove('over'); over = sec; if (sec) sec.classList.add('over'); };
  const edge = () => { const h = innerHeight; const v = lastY < 120 ? -12 : lastY > h - 140 ? 12 : 0; if (v) { scrollBy(0, v); at(lastY); } };
  const move = ev => { lastY = ev.clientY; at(ev.clientY); };
  const end = async () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); clearInterval(scrollT);
    ghost.remove(); row.classList.remove('lifted'); view.classList.remove('dragging'); if (over) over.classList.remove('over');
    const sec = over?.dataset.sec;
    if (sec && sec !== it.section) { await saveItems([{ ...it, section: sec }]); render(); toast(`${nice(it.name)} → ${sec}`); }
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  scrollT = setInterval(edge, 30); navigator.vibrate?.(15); at(e.clientY);
}
function editPantry(it) {
  if (!it) return;
  const qp = qtyParts(it.qty);
  const b = openSheet(`<h2>Editar</h2>
    ${productFields('ep', { name: nice(it.name), cant: qp.cant, peso: qp.peso, pu: qp.pu, section: it.section })}
    ${qp.other ? `<p class="soft" style="font-size:13px;margin:4px 0 0">Ahora pone: ${esc(it.qty)}. Si no cambias cantidad ni peso, se queda así.</p>` : ''}
    <label for="epPr">Precio que te costó (€)</label><input id="epPr" inputmode="decimal" placeholder="Ej.: 2,35" value="${esc(String((hh?.settings?.prices || {})[norm(it.name)]?.p ?? '').replace('.', ','))}">
    <label for="epNote">Nota</label><textarea id="epNote" data-voice rows="2" maxlength="200" placeholder="Caduca el viernes, es para la tarta, está en el congelador de abajo…">${esc(it.note || '')}</textarea>
    <div class="actions"><button class="btn primary" id="epOk">Guardar</button><button class="btn ghost" id="epDel">Ya no queda</button></div>`);
  const ef = wireProductFields(b, 'ep');
  b.querySelector('#epOk').onclick = async () => {
    const pr = b.querySelector('#epPr').value.trim(), nm = ef.name() || it.name;
    const untouched = qp.other && b.querySelector('#epC').value === qp.cant && !b.querySelector('#epP').value;
    const qty = untouched ? it.qty : ef.qty();
    const old = (hh?.settings?.prices || {})[norm(it.name)]?.p;
    if (pr && num(pr) !== old) savePrice(nm, pr, qty);
    closeSheet(); await saveItems([{ ...it, name: nm, qty, section: b.querySelector('#epS').value || it.section || guessSection(nm), note: b.querySelector('#epNote').value.trim() }]); render();
  };
  b.querySelector('#epDel').onclick = async () => { closeSheet(); await saveItems([{ ...it, deleted: true }]); render(); };
}
async function shrink(file) {
  const img = await createImageBitmap(file);
  const max = 1600, k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}
$('ticketInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  busy(true, 'Leyendo el ticket…');
  try {
    const res = await db.ai({ action: 'ticket', image: await shrink(f), mime: 'image/jpeg' });
    busy(false);
    if (!res.items?.length) return toast(res.error || 'No he podido leer productos en esa foto. Prueba con más luz y el ticket estirado.', 5000);
    ticketReview(res);
  } catch (err) { busy(false); toast(errMsg(err), 10000); }
};
const eur = n => (Number(n) || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
// Lo que falta en casa para un hueco del menú (plato principal y otros platos, con sus raciones)
function missingFor(slot) {
  const people = menuPeople(), agg = new Map();
  const parts = [[slot.meal.recipe, mainPortions(slot.meal, people)], ...extrasOf(slot.meal).map(e => [e.recipe, Number(e.servings) || 1])];
  for (const [rc, n] of parts) {
    if (!rc || !n) continue; const f = n / (rc.servings || 1);
    for (const i of rc.ingredients || []) {
      const k = norm(i.name); if (!k || BASICS.includes(k) || inPantry(i.name)) continue;
      const key = k + '|' + (i.unit || ''), cur = agg.get(key) || { name: i.name, unit: i.unit || '', qty: null, section: i.section };
      if (i.qty != null && !isNaN(i.qty)) cur.qty = (cur.qty || 0) + i.qty * f;
      agg.set(key, cur);
    }
  }
  return [...agg.values()];
}
// Pasa a la lista de la compra lo que falta (sin repetir lo que ya está apuntado)
async function addMissing(slots) {
  const agg = new Map();
  for (const sl of slots) for (const x of missingFor(sl)) {
    const key = norm(x.name) + '|' + x.unit, cur = agg.get(key);
    if (cur) { if (x.qty != null) cur.qty = (cur.qty || 0) + x.qty; } else agg.set(key, { ...x });
  }
  const rows = [...agg.values()].filter(x => !items.some(i => i.kind === 'shop' && !i.done && norm(i.name) === norm(x.name)))
    .map(x => ({ id: uid(), kind: 'shop', name: nice(x.name), qty: x.qty != null ? fmtQty(x.qty, x.unit) : (x.unit || ''), section: SECTIONS.includes(x.section) ? x.section : guessSection(x.name), done: false, deleted: false, source: 'menu:' + (menu?.id || ''), list: '' }));
  if (rows.length) await saveItems(rows);
  return rows.length;
}
// Guardar un menú: se queda en «Menús guardados» sin caducar (los demás se borran al mes)
function saveMenuSheet() {
  const d = menu.data, def = d.saved?.name || `${d.title || 'Menú'}${d.days?.length ? ` (${dayLabel(d.days[0].date)})` : ''}`;
  const b = openSheet(`<h2>${d.saved ? 'Menú guardado' : 'Guardar menú'}</h2><p class="soft">Los menús guardados no se borran nunca y los tienes en «⋯ → Mis menús» para volver a usarlos.</p>
    <label for="svN">Nombre</label><input id="svN" maxlength="80" value="${esc(def)}">
    <div class="actions"><button class="btn primary" id="svOk">💾 ${d.saved ? 'Guardar cambios' : 'Guardar'}</button>${d.saved ? '<button class="btn link" id="svNo">Dejar de guardarlo</button>' : ''}</div>`);
  b.querySelector('#svOk').onclick = () => { const name = b.querySelector('#svN').value.trim() || def; editMenu(x => { x.saved = { name, at: todayIso() }; }, `Menú guardado: ${name}`); };
  if (b.querySelector('#svNo')) b.querySelector('#svNo').onclick = () => editMenu(x => { delete x.saved; }, 'Ya no está guardado; se borrará al mes como los demás');
}
async function acceptMenu() {
  busy(true, 'Apuntando lo que falta…');
  try {
    const n = await addMissing(menuSlots().filter(sl => !sl.meal.cooked));
    await editMenu(d => { d.accepted = true; });
    busy(false); toast(n ? `Menú aceptado · ${n} ${n === 1 ? 'producto' : 'productos'} a la lista de la compra 🛒` : 'Menú aceptado · tienes todo en casa', 6000);
  } catch (err) { busy(false); toast(errMsg(err)); }
}
// Lo de la despensa queda apartado para los platos del menú que aún no se han cocinado (no se descuenta hasta cocinar)
function reservedNames() {
  const out = new Set(); if (!menu) return out;
  const pan = items.filter(i => i.kind === 'pantry');
  for (const sl of menuSlots()) if (!sl.meal.cooked) for (const rc of [sl.meal.recipe, ...extrasOf(sl.meal).map(e => e.recipe)]) for (const i of rc?.ingredients || []) {
    const n = norm(i.name); if (!n || BASICS.includes(n)) continue;
    const hit = pan.find(p => { const m = norm(p.name); return m === n || m.includes(n) || n.includes(m); }); if (hit) out.add(hit.id);
  }
  return out;
}
// Precios: lo que costó cada producto (a mano en la despensa o leído de un ticket), para comparar en la lista de la compra
function lastPrice(name) {
  const n = norm(name); if (!n) return null;
  const same = x => { const m = norm(x); return m === n || (m.length > 3 && n.length > 3 && (m.includes(n) || n.includes(m))); };
  let best = null;
  const own = (hh?.settings?.prices || {})[n];
  if (own) best = { p: own.p, q: own.q || '', d: own.d || '', store: '' };
  for (const pu of purchases) for (const it of pu.items || []) if (it.price && same(it.name) && (!best || (pu.day || '') > best.d)) best = { p: Number(it.price), q: it.qty || '', d: pu.day || '', store: pu.store || '' };
  return best && best.p ? best : null;
}
const priceNote = lp => lp ? `💶 La última vez: ${eur(lp.p)}${lp.q ? ` (${lp.q})` : ''}${lp.d ? ` · ${new Date(lp.d + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}` : ''}${lp.store ? ` · ${lp.store}` : ''}` : '';
async function savePrice(name, price, qty) {
  const p = num(price); if (!p || !hh) return;
  const prices = { ...(hh.settings?.prices || {}), [norm(name)]: { n: nice(name), p, q: qty || '', d: todayIso() } };
  try { await saveSettings({ prices }); } catch (err) { toast('No se pudo guardar el precio: ' + errMsg(err), 5000); }
}
const num = v => { const n = parseFloat(String(v ?? '').replace(/[^\d,.-]/g, '').replace(',', '.')); return isNaN(n) ? 0 : n; };
function ticketReview(res) {
  const list = res.items.map(i => ({ ...i, on: true, price: num(i.price), section: SECTIONS.includes(i.section) ? i.section : guessSection(i.name) }));
  const sum = () => Math.round(list.reduce((a, i) => a + num(i.price), 0) * 100) / 100;
  let total = num(res.total_ticket) || sum();
  const b = openSheet(`<h2>Del ticket a casa</h2><p class="soft">${esc([res.store, res.date].filter(Boolean).join(' · '))}${res.store || res.date ? ' · ' : ''}${list.length} productos. Quita lo que no quieras guardar en la despensa y corrige los precios si hace falta.</p>
    <div class="items" id="tkList">${list.map((i, k) => `<div class="item done" data-k="${k}"><button class="tick" data-tick></button><span class="name">${esc(i.name)}<br><small class="soft">${esc(i.qty || '')}</small></span>
      <input class="price" data-p inputmode="decimal" value="${i.price ? String(i.price).replace('.', ',') : ''}" placeholder="€" aria-label="Precio de ${esc(i.name)}"></div>`).join('')}</div>
    <div class="box" style="margin-top:12px">
      <div class="daytime" style="border-top:0"><span><b>Total del ticket</b><br><small class="soft" id="tkSum"></small></span><input class="price big" id="tkTotal" inputmode="decimal" value="${String(total).replace('.', ',')}"></div>
      <div class="daytime"><span>Tienda</span><input id="tkStore" value="${esc(res.store || '')}" placeholder="Mercadona…" style="width:55%"></div>
      <div class="daytime"><span>Fecha</span><input id="tkDate" type="date" value="${esc(/^\d{4}-\d{2}-\d{2}$/.test(res.date || '') ? res.date : todayIso())}" style="width:55%"></div>
      <label class="switch"><span>Guardar en Gastos<small>Para ver lo que gastáis en comer</small></span><input type="checkbox" id="tkSpend" checked></label>
      <label class="switch"><span>Tachar de la lista de la compra<small>Lo que coincida se marca como comprado</small></span><input type="checkbox" id="tkShop" checked></label>
    </div>
    <div class="actions"><button class="btn accent" id="tkOk">Guardar</button></div>`);
  const paintSum = () => { b.querySelector('#tkSum').textContent = `Suma de productos: ${eur(sum())}`; };
  b.querySelectorAll('#tkList .item').forEach(el => {
    const x = list[el.dataset.k];
    const style = () => { el.classList.toggle('done', x.on); el.querySelector('.name').style.textDecoration = x.on ? 'none' : 'line-through'; };
    el.querySelector('[data-tick]').onclick = () => { x.on = !x.on; style(); };
    el.querySelector('[data-p]').oninput = e => { x.price = num(e.target.value); paintSum(); };
    style();
  });
  paintSum();
  b.querySelector('#tkOk').onclick = async () => {
    const chosen = list.filter(i => i.on);
    const rows = chosen.map(i => ({ id: uid(), kind: 'pantry', name: i.name, qty: i.qty || '', section: i.section, done: false, deleted: false, source: 'ticket', list: '' }));
    if (b.querySelector('#tkShop').checked) {
      for (const s of items.filter(i => i.kind === 'shop' && !i.done)) {
        const n = norm(s.name);
        if (list.some(c => { const m = norm(c.name); return m === n || m.includes(n) || n.includes(m); })) rows.push({ ...s, done: true });
      }
    }
    const spend = b.querySelector('#tkSpend').checked;
    const purchase = { household_id: hh.id, store: b.querySelector('#tkStore').value.trim(), day: b.querySelector('#tkDate').value || todayIso(),
      total: num(b.querySelector('#tkTotal').value), items: list.map(i => ({ name: i.name, qty: i.qty || '', price: num(i.price), section: i.section })), source: 'ticket', created_by_name: myName() };
    closeSheet(); await saveItems(rows);
    if (spend) { try { const r = await db.insert('rancho_purchases', [purchase]); purchases.unshift(r[0]); saveCache(); } catch (err) { toast('No se pudo guardar el gasto: ' + errMsg(err), 6000); } }
    render(); toast(`${chosen.length} productos a la despensa${spend ? ' · ' + eur(purchase.total) + ' en Gastos' : ''}`);
  };
}

// ------------------------------------------------------------------ GASTOS
let spendPeriod = store.get('spendPeriod', 'mes');
const ym = d => d.slice(0, 7);
const MONTHS_SHORT = MONTHS.map(m => m.slice(0, 3));
function periodStart() {
  const d = new Date(); d.setHours(12);
  if (spendPeriod === 'mes') return isoDay(new Date(d.getFullYear(), d.getMonth(), 1, 12));
  if (spendPeriod === '3m') return isoDay(new Date(d.getFullYear(), d.getMonth() - 2, 1, 12));
  return isoDay(new Date(d.getFullYear(), 0, 1, 12));
}
function bars(rows, fmt = eur) {
  const max = Math.max(...rows.map(r => r[1]), 0.01);
  return `<div class="bars">${rows.map(([k, v, sub]) => `<div class="bar"><span class="bl">${esc(k)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="bt"><i style="width:${Math.max(2, v / max * 100)}%"></i></span><b>${fmt(v)}</b></div>`).join('')}</div>`;
}
function renderSpend() {
  const today = todayIso(), now = new Date();
  const thisM = ym(today), lastM = ym(isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 15)));
  const tot = f => purchases.filter(f).reduce((a, p) => a + Number(p.total || 0), 0);
  const mTot = tot(p => ym(p.day) === thisM), lTot = tot(p => ym(p.day) === lastM);
  const w8 = isoDay(new Date(Date.now() - 56 * 864e5)), weekAvg = tot(p => p.day > w8) / 8;
  const people = settings().people || 1, dayOfM = now.getDate();
  const from = periodStart(), inP = purchases.filter(p => p.day >= from);
  // por meses (últimos 6)
  const months = [...Array(6)].map((_, k) => { const d = new Date(now.getFullYear(), now.getMonth() - 5 + k, 15); const key = ym(isoDay(d)); return [MONTHS_SHORT[d.getMonth()], tot(p => ym(p.day) === key)]; });
  // por sección y tienda en el periodo
  const bySec = {}, byStore = {};
  for (const p of inP) {
    const detail = (p.items || []).reduce((a, i) => a + num(i.price), 0);
    for (const i of p.items || []) if (num(i.price)) bySec[i.section || 'Otros'] = (bySec[i.section || 'Otros'] || 0) + num(i.price);
    const rest = Number(p.total || 0) - detail; if (rest > 0.5) bySec['Otros / sin detalle'] = (bySec['Otros / sin detalle'] || 0) + rest;
    const st = p.store || 'Sin tienda'; byStore[st] = byStore[st] || [0, 0]; byStore[st][0] += Number(p.total || 0); byStore[st][1]++;
  }
  // productos más caros del periodo
  const byItem = {};
  for (const p of inP) for (const i of p.items || []) if (num(i.price)) { const k = norm(i.name); byItem[k] = byItem[k] || [i.name, 0]; byItem[k][1] += num(i.price); }
  const sortD = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const label = { mes: 'este mes', '3m': 'los últimos 3 meses', ano: 'este año' }[spendPeriod];
  let html = `<div class="head"><div><span class="kicker">${purchases.length ? `${purchases.length} compras apuntadas` : 'Lo que gastáis en comer'}</span><h2>Gastos</h2></div></div>
    <div class="stats">
      <div><span>Este mes</span><b>${eur(mTot)}</b>${lTot ? `<small class="${mTot > lTot ? 'up' : 'down'}">${mTot > lTot ? '▲' : '▼'} ${eur(Math.abs(mTot - lTot))} vs. ${MONTHS[(now.getMonth() + 11) % 12]}</small>` : ''}</div>
      <div><span>Mes pasado</span><b>${eur(lTot)}</b></div>
      <div><span>Media por semana</span><b>${eur(weekAvg)}</b><small>últimas 8 semanas</small></div>
      <div><span>Por persona y día</span><b>${eur(mTot / dayOfM / people)}</b><small>este mes · ${people} ${people === 1 ? 'persona' : 'personas'}</small></div>
    </div>
    <div class="toolbar"><button class="btn sm accent" id="tkSpendBtn">📷 Leer un ticket</button><button class="btn sm ghost" id="addSpend">＋ Apuntar gasto a mano</button></div>`;
  if (!purchases.length) html += `<div class="empty"><b>Aún no hay gastos</b>Haz una foto al ticket al volver de la compra y Rancho apunta lo que habéis gastado, por tienda y por tipo de producto.</div>`;
  else {
    html += `<h3 class="sub">Últimos 6 meses</h3>${bars(months)}
      <div class="seg" style="margin-top:18px">${[['mes', 'Este mes'], ['3m', '3 meses'], ['ano', 'Este año']].map(([k, l]) => `<button data-sp="${k}" class="${spendPeriod === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <h3 class="sub">Por tipo de producto · ${label}</h3>${Object.keys(bySec).length ? bars(sortD(bySec)) : '<p class="soft">Sin datos en este periodo.</p>'}
      <h3 class="sub">Por tienda · ${label}</h3>${Object.keys(byStore).length ? bars(Object.entries(byStore).sort((a, b) => b[1][0] - a[1][0]).map(([k, v]) => [k, v[0], `${v[1]} ${v[1] === 1 ? 'compra' : 'compras'} · media ${eur(v[0] / v[1])}`])) : '<p class="soft">Sin datos en este periodo.</p>'}
      ${Object.keys(byItem).length ? `<h3 class="sub">En qué se va más · ${label}</h3>${bars(sortD(byItem).slice(0, 8).map(([, v]) => v))}` : ''}
      <h3 class="sub">Compras</h3><div class="items">${purchases.slice(0, 60).map(p => `<button class="item" data-pu="${p.id}" style="width:100%;text-align:left"><span class="name"><b>${esc(p.store || 'Compra')}</b><br><small class="soft">${esc(new Date(p.day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }))}${(p.items || []).length ? ` · ${p.items.length} productos` : ''}${p.created_by_name ? ' · ' + esc(p.created_by_name) : ''}</small></span><span class="qty"><b>${eur(p.total)}</b></span></button>`).join('')}</div>`;
  }
  $('view').innerHTML = html;
  $('tkSpendBtn').onclick = () => $('ticketInput').click();
  $('addSpend').onclick = () => manualSpend();
  document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { spendPeriod = b.dataset.sp; store.set('spendPeriod', spendPeriod); renderSpend(); });
  document.querySelectorAll('[data-pu]').forEach(b => b.onclick = () => purchaseSheet(purchases.find(p => p.id === b.dataset.pu)));
}
function manualSpend() {
  const b = openSheet(`<h2>Apuntar gasto</h2>
    <label for="msT">Importe</label><input id="msT" inputmode="decimal" placeholder="0,00 €">
    <label for="msS">Tienda</label><input id="msS" placeholder="Mercadona, frutería, mercado…" maxlength="60">
    <label for="msD">Fecha</label><input id="msD" type="date" value="${todayIso()}">
    <label for="msN">Nota (opcional)</label><input id="msN" maxlength="120" placeholder="Compra de Navidad…">
    <div class="actions"><button class="btn primary" id="msOk">Guardar</button></div>`);
  setTimeout(() => b.querySelector('#msT').focus(), 50);
  b.querySelector('#msOk').onclick = async () => {
    const total = num(b.querySelector('#msT').value); if (!total) return toast('Escribe el importe');
    try {
      const r = await db.insert('rancho_purchases', [{ household_id: hh.id, store: b.querySelector('#msS').value.trim(), day: b.querySelector('#msD').value || todayIso(), total, note: b.querySelector('#msN').value.trim(), source: 'mano', items: [], created_by_name: myName() }]);
      purchases.unshift(r[0]); purchases.sort((a, b) => b.day.localeCompare(a.day)); saveCache(); closeSheet(); render(); toast('Gasto apuntado');
    } catch (err) { toast(errMsg(err)); }
  };
}
function purchaseSheet(p) {
  if (!p) return;
  const b = openSheet(`<span class="kicker">${esc(new Date(p.day + 'T12:00:00').toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))}</span><h2>${esc(p.store || 'Compra')} · ${eur(p.total)}</h2>
    ${p.note ? `<p>${esc(p.note)}</p>` : ''}
    ${(p.items || []).length ? `<div class="items" style="margin-top:12px">${p.items.map(i => `<div class="item"><span class="name">${esc(i.name)}<br><small class="soft">${esc(i.qty || '')}${i.section ? ' · ' + esc(i.section) : ''}</small></span><span class="qty">${num(i.price) ? eur(i.price) : ''}</span></div>`).join('')}</div>` : ''}
    <p class="soft" style="font-size:13px">${p.created_by_name ? 'Apuntado por ' + esc(p.created_by_name) : ''}</p>
    <div class="actions"><button class="btn ghost" id="puDel">Borrar esta compra</button></div>`);
  b.querySelector('#puDel').onclick = () => confirmSheet('¿Borrar esta compra?', `Se quita ${eur(p.total)} de los gastos del hogar.`, 'Borrar', async () => {
    try { await db.del('rancho_purchases', { id: p.id }); purchases = purchases.filter(x => x.id !== p.id); saveCache(); render(); toast('Compra borrada'); } catch (err) { toast(errMsg(err)); }
  });
}

// ------------------------------------------------------------------ RECETAS (favoritas e historial)
let recFilter = 'all', recSearch = '';
function renderRecipes() {
  const list = recipes.filter(r => r.data?.name && (recFilter === 'all' || r.fav) && (!recSearch || norm(r.data.name + ' ' + (r.data.ingredients || []).map(i => i.name).join(' ')).includes(norm(recSearch))));
  $('view').innerHTML = `<div class="head"><div><span class="kicker">${recipes.length} recetas</span><h2>Recetas</h2><p>Todo lo que ha pasado por tus menús.</p></div></div>
    <input class="search" id="rSearch" type="search" placeholder="Buscar plato o ingrediente" value="${esc(recSearch)}">
    <div class="seg"><button data-f="all" class="${recFilter === 'all' ? 'on' : ''}">Todas</button><button data-f="fav" class="${recFilter === 'fav' ? 'on' : ''}">♥ Favoritas</button></div>
    <div id="rList">${list.map(r => `<button class="dish" data-id="${esc(r.id)}"><span class="body"><h4>${r.fav ? '♥ ' : ''}${esc(r.data.name)}</h4><span class="meta">
      ${r.data.time_min ? `<span class="chip">⏱ ${r.data.time_min} min</span>` : ''}${r.data.cuisine ? `<span class="chip">${esc(r.data.cuisine)}</span>` : ''}${r.cooked ? `<span class="chip ok">cocinada ${r.cooked}×</span>` : ''}</span></span><span class="go">›</span></button>`).join('')
      || `<div class="empty"><b>${recipes.length ? 'Nada por aquí' : 'Aún no hay recetas'}</b>${recipes.length ? 'Prueba con otra búsqueda.' : 'Cuando prepares tu primer menú, sus recetas se guardan aquí.'}</div>`}</div>`;
  const s = $('rSearch');
  s.oninput = () => { recSearch = s.value; const pos = s.selectionStart; renderRecipes(); const n = $('rSearch'); n.focus(); n.setSelectionRange(pos, pos); };
  document.querySelectorAll('.seg button').forEach(b => b.onclick = () => { recFilter = b.dataset.f; renderRecipes(); });
  document.querySelectorAll('#rList .dish').forEach(b => b.onclick = () => recipeSheet(recipes.find(r => r.id === b.dataset.id).data));
}

// ------------------------------------------------------------------ HOGAR, PREFERENCIAS, CUENTA
function householdSheet() {
  const link = location.origin + location.pathname + '?unirse=' + hh.code;
  const b = openSheet(`<h2>${esc(hh.name)}</h2>
    <label>Quién está</label><div class="box">${members.map(m => `<div class="person"><span class="avatar">${esc(initials(m.name))}</span><span class="grow">${esc(m.name || 'Sin nombre')}${m.user_id === session.user.id ? '<span class="tag">Tú</span>' : ''}</span></div>`).join('')}</div>
    <label>Invitar</label><div class="code">${esc(hh.code)}</div>
    <p class="soft" style="font-size:14px">Quien tenga cuenta en Rancho puede entrar con este código o con el enlace.</p>
    <div class="actions">
      <button class="btn primary" id="inv">Enviar invitación</button>
      <button class="btn ghost" id="prefs">Alergias, gustos y personas</button>
      ${households.length > 1 ? '<button class="btn ghost" id="switch">Cambiar de hogar</button>' : ''}
      <button class="btn ghost" id="newHH2">Crear o unirme a otro hogar</button>
      <div class="row" style="font-size:14px"><button class="btn link grow" id="rename">Renombrar</button><button class="btn link grow" id="newCode">Cambiar código</button><button class="btn link grow" id="leave">Salir del hogar</button></div>
    </div>`);
  b.querySelector('#inv').onclick = () => share('Únete a mi hogar en Rancho', `Te invito a «${hh.name}» en Rancho, para compartir el menú y la lista de la compra. Código: ${hh.code}`, link);
  b.querySelector('#prefs').onclick = () => prefsSheet();
  if (b.querySelector('#switch')) b.querySelector('#switch').onclick = () => {
    const s = openSheet(`<h2>Mis hogares</h2><div class="actions">${households.map(h => `<button class="btn ${h.id === hh.id ? 'primary' : 'ghost'}" data-h="${h.id}">${esc(h.name)}</button>`).join('')}</div>`);
    s.querySelectorAll('[data-h]').forEach(x => x.onclick = async () => { hh = households.find(h => h.id === x.dataset.h); store.set('hh', hh.id); closeSheet(); loadCache(); render(); await refresh(false); });
  };
  b.querySelector('#newHH2').onclick = () => {
    const s = openSheet(`<h2>Otro hogar</h2><label for="nh">Crear uno nuevo</label><div class="addrow"><input id="nh" placeholder="Nombre" maxlength="60"><button class="btn primary" id="nhOk">Crear</button></div>
      <label for="jc">O unirme con un código</label><div class="addrow"><input id="jc" placeholder="Código" maxlength="6" autocapitalize="characters"><button class="btn primary" id="jcOk">Unirme</button></div>`);
    s.querySelector('#nhOk').onclick = async () => { try { const id = await db.rpc('rancho_create_household', { p_name: s.querySelector('#nh').value }); store.set('hh', id); hh = null; closeSheet(); await loadHouseholds(); menu = null; items = []; recipes = []; proposals = []; await refresh(false); } catch (err) { toast(errMsg(err)); } };
    s.querySelector('#jcOk').onclick = () => doJoin(s.querySelector('#jc').value);
  };
  b.querySelector('#rename').onclick = () => {
    const s = openSheet(`<h2>Renombrar hogar</h2><input id="rn" value="${esc(hh.name)}" maxlength="60"><div class="actions"><button class="btn primary" id="rnOk">Guardar</button></div>`);
    s.querySelector('#rnOk').onclick = async () => { try { await db.update('rancho_households', { id: hh.id }, { name: s.querySelector('#rn').value.trim() || 'Mi casa' }); closeSheet(); await refresh(false); } catch (err) { toast(errMsg(err)); } };
  };
  b.querySelector('#newCode').onclick = () => confirmSheet('¿Cambiar el código?', 'El código y el enlace de invitación anteriores dejarán de funcionar. Quien ya está dentro sigue dentro.', 'Cambiar', async () => { try { await db.rpc('rancho_new_code', { h: hh.id }); await refresh(false); householdSheet(); } catch (err) { toast(errMsg(err)); } }, false);
  b.querySelector('#leave').onclick = () => confirmSheet('¿Salir del hogar?', members.length > 1 ? 'Dejarás de ver su menú y su lista. Puedes volver con el código.' : 'Eres la única persona: el hogar se borrará con su menú, su lista y sus recetas.', 'Salir', async () => {
    try { await db.rpc('rancho_leave', { h: hh.id }); store.set('hh', null); hh = null; await loadHouseholds(); menu = null; items = []; recipes = []; proposals = []; render(); if (hh) refresh(false); } catch (err) { toast(errMsg(err)); }
  });
}
function prefsSheet(first = false) {
  const s = settings();
  const st = { meals: new Set(s.meals), cuisines: new Set(s.cuisines), diet: s.diet, people: s.people, appliances: new Set(s.appliances || []) };
  const b = openSheet(`<h2>${first ? '¡Hogar creado! Cuéntame un poco' : 'Gustos del hogar'}</h2>
    <p class="soft">Se aplica a todos los menús de ${esc(hh.name)}.</p>
    <label>Personas que suelen comer</label><div class="stepper"><button id="ppM">−</button><b id="ppN"></b><button id="ppP">+</button></div>
    <label>Alimentación</label><div class="chips" id="pDiet">${DIETS.map(d => `<button class="pick" data-d="${d}">${d}</button>`).join('')}</div>
    <label for="pAll">Alergias e intolerancias</label><input id="pAll" value="${esc(s.allergies)}" placeholder="frutos secos, marisco…" maxlength="200">
    <label for="pDis">No nos gusta</label><input id="pDis" value="${esc(s.dislikes)}" placeholder="coliflor, hígado, picante…" maxlength="200">
    <label>Aparatos que tenemos para cocinar</label><div class="chips" id="pApp">${APPLIANCES.map(a => `<button class="pick" data-a="${a}">${a}</button>`).join('')}</div>
    <p class="soft" style="font-size:13px;margin:6px 0 0">Las recetas solo usarán lo que marques (y la placa o fuegos, que se dan por hecho).</p>
    <label>Comidas que solemos planificar</label><div class="chips" id="pMeals">${MEALS.map(([k, n]) => `<button class="pick" data-m="${k}">${n}</button>`).join('')}</div>
    <div id="pCuis"><label>Cocina favorita</label><div class="chips">${WORLD.map(c => `<button class="pick" data-c="${c}">${c}</button>`).join('')}</div>
    <label>Estilo</label><div class="chips">${STYLES.map(c => `<button class="pick" data-c="${c}">${c}</button>`).join('')}</div></div>
    <div class="actions"><button class="btn primary" id="pOk">Guardar</button></div>`);
  const paint = () => {
    b.querySelector('#ppN').textContent = st.people;
    b.querySelectorAll('#pDiet .pick').forEach(x => x.classList.toggle('on', x.dataset.d === st.diet));
    b.querySelectorAll('#pMeals .pick').forEach(x => x.classList.toggle('on', st.meals.has(x.dataset.m)));
    b.querySelectorAll('#pCuis .pick').forEach(x => x.classList.toggle('on', st.cuisines.has(x.dataset.c)));
    b.querySelectorAll('#pApp .pick').forEach(x => x.classList.toggle('on', st.appliances.has(x.dataset.a)));
  };
  b.querySelectorAll('#pApp .pick').forEach(x => x.onclick = () => { st.appliances.has(x.dataset.a) ? st.appliances.delete(x.dataset.a) : st.appliances.add(x.dataset.a); paint(); });
  b.querySelector('#ppM').onclick = () => { st.people = Math.max(1, st.people - 1); paint(); };
  b.querySelector('#ppP').onclick = () => { st.people = Math.min(12, st.people + 1); paint(); };
  b.querySelectorAll('#pDiet .pick').forEach(x => x.onclick = () => { st.diet = x.dataset.d; paint(); });
  b.querySelectorAll('#pMeals .pick').forEach(x => x.onclick = () => { st.meals.has(x.dataset.m) ? st.meals.delete(x.dataset.m) : st.meals.add(x.dataset.m); paint(); });
  b.querySelectorAll('#pCuis .pick').forEach(x => x.onclick = () => { st.cuisines.has(x.dataset.c) ? st.cuisines.delete(x.dataset.c) : st.cuisines.add(x.dataset.c); paint(); });
  b.querySelector('#pOk').onclick = async () => {
    const ns = { ...hh.settings, people: st.people, diet: st.diet, allergies: b.querySelector('#pAll').value.trim(), dislikes: b.querySelector('#pDis').value.trim(), meals: [...st.meals], cuisines: [...st.cuisines], appliances: [...st.appliances] };
    try { await db.update('rancho_households', { id: hh.id }, { settings: ns }); hh.settings = ns; store.set('wizard', null); saveCache(); closeSheet(); toast('Guardado'); render(); }
    catch (err) { toast(errMsg(err)); }
  };
  paint();
}

// «Mi cuenta» es común a toda la familia (familia/cuenta.js); aquí solo va lo particular de Rancho
function accountSheet() {
  TrincheraCuenta.open({
    app: 'rancho', version: APP_VERSION + (DEMO ? ' · DEMO' : ''), name: myName(), email: session?.user?.email, admin: !!me?.admin, trialDays: appsSt?.dias_prueba,
    own: [
      hh && { icon: '🏠', label: 'Mi hogar', fn: householdSheet },
      myMember() && 'diet_mode' in myMember() && instrMeta?.rancho && { icon: '🍽️', label: 'Mi menú', sub: myMember().diet_mode === 'instruccion' ? 'Instrucción' : 'normal', fn: instruccionAsk },
    ],
    sheet: (t, html) => openSheet(`<h2>${esc(t)}</h2>${html}`), close: closeSheet, users: adminSheet,
    openApp: id => id === 'avanzada' ? openAvanzada() : open(INSTRUCCION_URL, '_blank', 'noopener'),
    password: pw => api('/auth/v1/user', { method: 'PUT', body: { password: pw } }),
    confirm: confirmSheet, logout: () => logout(), toast,
  });
}
// Panel de usuarios común con Avanzada (usuarios.html), a pantalla completa
function adminSheet() {
  closeSheet();
  if (document.getElementById('usersFrame')) return;
  const f = document.createElement('iframe');
  f.id = 'usersFrame'; f.src = 'usuarios.html?app=rancho&v=' + APP_VERSION; f.title = 'Usuarios';
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:95;background:var(--paper)';
  document.body.appendChild(f); document.body.style.overflow = 'hidden';
}
addEventListener('message', async e => {
  if (e.origin !== location.origin) return;
  session = store.get('session', session);   // el panel puede haber renovado la sesión
  if (e.data?.type === 'usuarios-close') { document.getElementById('usersFrame')?.remove(); document.body.style.overflow = ''; }
  if (e.data?.type === 'usuarios-close' || e.data?.type === 'usuarios-changed') { try { trials = (await db.rpc('admin_trials')) || []; render(); } catch {} }
});

// ------------------------------------------------------------------ instalación y actualizaciones
if ('serviceWorker' in navigator && !DEMO) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) toast('Hay una versión nueva de Rancho', 15000, { label: 'Actualizar', fn: forceUpdate });
      });
    });
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
  }).catch(() => {});
}

// Comprueba si hay versión nueva publicada (sin caché) y ofrece actualizar
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function forceUpdate() {
  try { const regs = await navigator.serviceWorker?.getRegistrations?.() || []; await Promise.all(regs.map(r => r.unregister())); } catch {}
  try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch {}
  location.reload();
}
async function checkVersion(manual = false) {
  if (DEMO || !navigator.onLine) return;
  try {
    const v = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.json());
    if (v.version && newer(v.version, APP_VERSION)) toast(`Rancho ${v.version} disponible${v.notes ? ': ' + v.notes : ''}`, 20000, { label: 'Actualizar', fn: forceUpdate });
    else if (manual) toast(`Tienes la última versión (${APP_VERSION})`);
  } catch { if (manual) toast('No se pudo comprobar'); }
}
setTimeout(checkVersion, 4000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(); });

// ------------------------------------------------------------------ inicio
(async () => {
  if (!session) return showLogin();
  $('app').hidden = false;
  try { await start(); } catch (err) { toast(errMsg(err)); }
  if (navigator.onLine) db.rpc('rancho_me').then(async m => { me = m; store.set('me', me); if (!m?.ok) { const st = await db.rpc('apps_status').catch(() => null); logout(st?.prueba_terminada ? TRIAL_OVER : 'Tu acceso a Rancho se ha retirado. Habla con el administrador.'); } })
    .catch(err => { if (/JWT|refresh|expired|invalid/i.test(err.message)) logout('Tu sesión ha caducado. Vuelve a entrar.'); });
})();

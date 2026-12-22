// Usuarios · panel común de administración para Avanzada, Rancho e Instrucción (v1.20.0)
// Lo abren las tres apps (web y Android) para que el menú de usuarios sea el mismo en todas.
'use strict';
const SUPA = 'https://gnhwgcsafiugqzkexblj.supabase.co';
const SUPA_KEY = 'sb_publishable_YuSfwgApmlm0xcBwTAvN_Q_8KMisif4';
const URLS = { rancho: 'https://dumascougar.github.io/rancho/', avanzada: 'https://dumascougar.github.io/senda-web/', instruccion: 'https://dumascougar.github.io/instruccion/' };
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const initials = s => (String(s || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2) || '?').toUpperCase();
const ago = t => { if (!t) return 'nunca'; const m = (Date.now() - new Date(t)) / 60000;
  return m < 2 ? 'ahora' : m < 60 ? `hace ${Math.round(m)} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('es-ES'); };

// ---------------------------------------------------------------- sesión (la de la app que lo abre)
const params = new URLSearchParams(location.hash.slice(1));
const from = new URLSearchParams(location.search).get('app') || (params.get('at') ? 'android' : '');
let session = null, sessionKey = null;
(function loadSession() {
  if (params.get('at')) { session = { access_token: params.get('at'), refresh_token: null, expires_at: Number(params.get('exp')) || Date.now() / 1000 + 3000 }; history.replaceState(null, '', location.pathname + location.search); return; }
  const keys = from === 'avanzada' ? ['senda.session', 'rancho.session', 'instruccion.session'] : from === 'instruccion' ? ['instruccion.session', 'rancho.session', 'senda.session'] : ['rancho.session', 'senda.session', 'instruccion.session'];
  for (const k of keys) { try { const s = JSON.parse(localStorage.getItem(k)); if (s && s.access_token) { session = s; sessionKey = k; return; } } catch {} }
})();
async function ensureFresh() {
  if (!session) throw new Error('Entra primero en Avanzada, Rancho o Instrucción con tu cuenta de administrador.');
  if (session.expires_at - 60 > Date.now() / 1000) return;
  if (!session.refresh_token) throw new Error('La sesión ha caducado. Cierra y vuelve a abrir Usuarios.');
  const r = await fetch(SUPA + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: SUPA_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('La sesión ha caducado. Vuelve a entrar en la app.');
  session = { ...session, access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600) };
  if (sessionKey) { localStorage.setItem(sessionKey, JSON.stringify(session)); tell('usuarios-session'); }   // la app sigue con la sesión nueva
}
async function api(path, { method = 'GET', body } = {}) {
  await ensureFresh();
  const h = { apikey: SUPA_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' };
  if (method === 'DELETE') h.Prefer = 'return=minimal';
  const r = await fetch(SUPA + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch {}
  if (!r.ok) throw new Error((j && (j.message || j.msg || j.error)) || 'Error ' + r.status);
  return j;
}
const rpc = (fn, args) => api('/rest/v1/rpc/' + fn, { method: 'POST', body: args || {} });

// ---------------------------------------------------------------- utilidades de pantalla
let toastT;
function toast(msg, ms = 2800) { const t = $('toast'); clearTimeout(toastT); t.textContent = msg; t.hidden = false; toastT = setTimeout(() => (t.hidden = true), ms); }
function openSheet(html) { $('sheetBody').innerHTML = html; $('sheet').hidden = false; return $('sheetBody'); }
function closeSheet() { $('sheet').hidden = true; }
$('sheetX').onclick = closeSheet;
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
function confirmSheet(title, text, ok, fn) {
  const b = openSheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="actions"><button class="btn accent" id="cOk">${esc(ok)}</button><button class="btn ghost" id="cNo">Cancelar</button></div>`);
  b.querySelector('#cOk').onclick = () => { closeSheet(); fn(); }; b.querySelector('#cNo').onclick = closeSheet;
}
function tell(type) { try { if (window.parent !== window) window.parent.postMessage({ type }, location.origin); } catch {} }
$('close').onclick = () => {
  if (window.parent !== window) return tell('usuarios-close');
  if (window.Avanzada && window.Avanzada.close) return window.Avanzada.close();
  location.href = URLS[from] || URLS.rancho;
};
async function share(title, text) {
  try { if (navigator.share) return await navigator.share({ title, text }); } catch (e) { if (e.name === 'AbortError') return; }
  if (window.Avanzada && window.Avanzada.share) return window.Avanzada.share(text);
  try { await navigator.clipboard.writeText(text); toast('Copiado. Pégalo en WhatsApp o donde quieras'); } catch { open('https://wa.me/?text=' + encodeURIComponent(text)); }
}

// ---------------------------------------------------------------- datos
let people = [], reqs = [], q = '', showHidden = false, openMore = null, me = null;
async function load() {
  const [p, rr, ar] = await Promise.all([
    rpc('admin_people'),
    api('/rest/v1/rancho_requests?select=*&order=created_at.asc').catch(() => []),
    api('/rest/v1/access_requests?select=*&order=created_at.asc').catch(() => []),
  ]);
  people = p || [];
  reqs = [...(ar || []).map(x => ({ ...x, app: 'avanzada' })), ...(rr || []).map(x => ({ ...x, app: 'rancho', from: /^Instrucción( · |$)/.test(x.message || '') ? 'instruccion' : 'rancho' }))].sort((a, b) => a.created_at.localeCompare(b.created_at));
  me = session.user?.id || JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub;
}

// ---------------------------------------------------------------- pantalla
const APPS = [['avanzada', 'Avanzada'], ['rancho', 'Rancho'], ['instruccion', 'Instrucción']];
const appsOf = u => u.expired ? (u.apps || []) : APPS.map(a => a[0]).filter(a => u[a]);
const state = u => u.admin ? ['adm', 'Administrador'] : u.expired ? (u.reviewed ? ['warn', '⛔ Bloqueado'] : ['warn', '⏳ Prueba terminada'])
  : u.access_until ? ['', `Prueba · ${u.dias === 1 ? 'queda 1 día' : `quedan ${u.dias} días`}`] : ['ok', 'Sin límite'];
function card(u) {
  const [cls, txt] = state(u), ap = appsOf(u), self = u.id === me;
  return `<div class="ucard" data-u="${u.id}">
    <div class="person" style="border:0;padding:0"><span class="avatar">${esc(initials(u.name || u.email))}</span><span class="grow"><b>${esc(u.name || u.email.split('@')[0])}</b>${self ? '<span class="tag">Tú</span>' : ''}<br><small class="soft">${esc(u.email)} · ${esc(ago(u.last_seen))}</small></span></div>
    <div class="uapps">${txt === 'Sin límite' || u.admin ? `<span class="chip ${cls}">${u.admin ? 'Admin' : esc(txt)}</span>` : ''}${APPS.map(([k, n]) => `<span class="chip ${ap.includes(k) ? 'ok' : ''}">${ap.includes(k) ? '✓' : '✗'} ${n}</span>`).join('')}</div>
    ${txt === 'Sin límite' || u.admin ? '' : `<div class="uapps"><span class="chip ${cls}">${esc(txt)}</span></div>`}
    ${self ? '' : `<div class="ubtns">
      ${u.admin ? '' : '<button class="btn sm ghost" data-a="30">＋30 días</button>'}
      ${!u.admin && (u.access_until || u.expired) ? '<button class="btn sm primary" data-a="inf">Para siempre</button>' : ''}
      ${u.admin ? '' : u.expired ? (u.reviewed ? '' : '<button class="btn sm link" data-a="keep">Dejar bloqueado</button>') : '<button class="btn sm accent" data-a="block">Bloquear</button>'}
      <button class="btn sm link" data-a="more">${openMore === u.id ? 'Menos ▴' : 'Más ▾'}</button></div>
    ${openMore === u.id ? `<div class="more ubtns grid" style="--n:${u.expired ? 3 : 4}">
      ${u.expired ? '' : [['av', 'avanzada', 'Avanzada'], ['ra', 'rancho', 'Rancho'], ['in', 'instruccion', 'Instrucción']].map(([a, k, n]) => `<button class="btn sm ghost" data-a="${a}">${u[k] ? 'Quitar' : 'Dar'} ${n}</button>`).join('')}
      <button class="btn sm ghost" data-a="name">Renombrar</button><button class="btn sm ghost" data-a="pass">Contraseña</button>
      <button class="btn sm ghost" data-a="adm">${u.admin ? 'Quitar admin' : 'Hacer admin'}</button>
      <button class="btn sm ghost" data-a="${u.hidden ? 'show' : 'hide'}">${u.hidden ? 'Volver a mostrar' : 'Ocultar de la lista'}</button>
      <button class="btn sm accent" data-a="del">Eliminar cuenta</button></div>` : ''}`}</div>`;
}
function render() {
  const match = u => !q || norm(u.name + ' ' + u.email).includes(norm(q));
  const pend = people.filter(u => u.expired && !u.reviewed && match(u));
  const rest = people.filter(u => !pend.includes(u) && match(u));
  const vis = rest.filter(u => !u.hidden), hid = rest.filter(u => u.hidden);
  const trial = people.filter(u => u.access_until && !u.expired).length, blocked = people.filter(u => u.expired).length;
  $('root').innerHTML = `
    <p class="soft" style="margin:0 0 8px">${people.length} cuentas · ${trial} de prueba · ${blocked} ${blocked === 1 ? 'bloqueada' : 'bloqueadas'}. Las cuentas nuevas tienen 30 días.</p>
    <input id="q" type="search" placeholder="Buscar por nombre o correo" value="${esc(q)}">
    ${reqs.length ? `<label>Solicitudes de acceso (${reqs.length})</label><div class="box">${reqs.map((r, i) => `<div class="person" data-r="${i}"><span class="grow"><b>${esc(r.name)}</b> <span class="tag">${r.from === 'instruccion' ? 'Instrucción' : r.app === 'rancho' ? 'Rancho' : 'Avanzada'}</span><br><span class="soft">${esc(r.email)}</span>${r.uses ? `<br><small>${esc(r.uses)}</small>` : ''}${r.message ? `<br><small>${esc(r.message)}</small>` : ''}</span>
      <span class="row"><button class="btn sm primary" data-ok>Dar acceso</button><button class="btn sm ghost" data-no aria-label="Descartar">×</button></span></div>`).join('')}</div>` : ''}
    ${pend.length ? `<label>Han terminado la prueba (${pend.length})</label>${pend.map(card).join('')}` : ''}
    <label>Todos</label>${vis.map(card).join('') || '<p class="soft">Nadie con ese nombre.</p>'}
    ${hid.length ? `<button class="btn ghost wide" id="togH" style="margin-top:4px">${showHidden ? 'Esconder los ocultos' : `👁 Ver ocultos (${hid.length})`}</button>${showHidden ? `<label>Ocultos</label>${hid.map(card).join('')}` : ''}` : ''}
    <label>Nuevo usuario</label>
    <input id="nuName" placeholder="Nombre" maxlength="80"><input id="nuEmail" type="email" placeholder="Correo" style="margin-top:8px">
    <div class="addrow" style="margin:8px 0 0"><input id="nuPass" placeholder="Contraseña (si es nuevo)"><button class="btn ghost" id="nuGen" type="button">Inventar</button></div>
    <div class="apps"><label><input type="checkbox" id="nuAv" checked> Avanzada</label><label><input type="checkbox" id="nuRa" checked> Rancho</label><label><input type="checkbox" id="nuIn" checked> Instrucción</label></div>
    <p class="soft" style="font-size:13px">Tendrá 30 días de prueba. Si el correo ya tiene cuenta, solo se le dan las apps marcadas y entra con su contraseña de siempre.</p>
    <button class="btn primary wide" id="nuOk">Crear y dar acceso</button>`;
  bind();
}
function bind() {
  const qi = $('q'); qi.oninput = () => { q = qi.value; const p = qi.selectionStart; render(); const n = $('q'); n.focus(); n.setSelectionRange(p, p); };
  if ($('togH')) $('togH').onclick = () => { showHidden = !showHidden; render(); };
  const pw = () => { const c = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint32Array(10))].map(x => c[x % c.length]).join(''); };
  $('nuGen').onclick = () => { $('nuPass').value = pw(); };
  document.querySelectorAll('[data-r]').forEach(el => {
    const r = reqs[el.dataset.r];
    el.querySelector('[data-ok]').onclick = () => {
      $('nuName').value = r.name; $('nuEmail').value = r.email; $('nuPass').value = pw();
      $('nuAv').checked = r.app === 'avanzada'; $('nuRa').checked = r.app === 'rancho' && r.from !== 'instruccion'; $('nuIn').checked = r.from === 'instruccion';
      $('nuOk').dataset.req = JSON.stringify({ id: r.id, app: r.app, from: r.from }); $('nuName').scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    el.querySelector('[data-no]').onclick = () => confirmSheet(`¿Descartar a ${r.name}?`, 'Se borra la solicitud. No se le avisa.', 'Descartar', () =>
      act(() => api(`/rest/v1/${r.app === 'rancho' ? 'rancho_requests' : 'access_requests'}?id=eq.${r.id}`, { method: 'DELETE' }), 'Solicitud descartada'));
  });
  document.querySelectorAll('.ucard').forEach(el => {
    const u = people.find(x => x.id === el.dataset.u), who = u.name || u.email;
    el.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      const a = b.dataset.a;
      if (a === 'more') { openMore = openMore === u.id ? null : u.id; return render(); }
      if (a === '30') return act(() => rpc('admin_extend', { uid: u.id, p_days: 30 }), `${who}: 30 días más ✓`);
      if (a === 'inf') return act(() => rpc('admin_extend', { uid: u.id, p_days: null }), `${who}: sin límite ✓`);
      if (a === 'keep') return act(() => rpc('admin_trial_dismiss', { uid: u.id }), `${who} se queda bloqueado`);
      if (a === 'block') return confirmSheet(`¿Bloquear a ${who}?`, 'No podrá entrar en Avanzada, Rancho ni Instrucción hasta que le des 30 días más o acceso para siempre.', 'Bloquear', () => act(() => rpc('admin_block', { uid: u.id }), `${who} bloqueado`));
      if (a === 'av') return act(() => rpc('admin_update_user', { uid: u.id, p_approved: !u.avanzada }), u.avanzada ? `${who} ya no tiene Avanzada` : `${who} ya tiene Avanzada ✓`);
      if (a === 'ra') return act(() => rpc('rancho_admin_set', { uid: u.id, p_approved: !u.rancho }), u.rancho ? `${who} ya no tiene Rancho` : `${who} ya tiene Rancho ✓`);
      if (a === 'in') return act(() => rpc('instr_admin_set', { uid: u.id, p_approved: !u.instruccion }), u.instruccion ? `${who} ya no tiene Instrucción` : `${who} ya tiene Instrucción ✓`);
      if (a === 'hide') return act(() => rpc('admin_hide', { uid: u.id, p_hidden: true }), `${who} oculto. Lo verás en «Ver ocultos»`);
      if (a === 'show') return act(() => rpc('admin_hide', { uid: u.id, p_hidden: false }), `${who} vuelve a la lista`);
      if (a === 'adm') return confirmSheet(u.admin ? `¿Quitar administrador a ${who}?` : `¿Hacer administrador a ${who}?`, u.admin ? 'Dejará de ver los usuarios y las solicitudes.' : 'Podrá ver y cambiar a todos los usuarios de Avanzada, Rancho e Instrucción, y no tendrá límite de prueba.', u.admin ? 'Quitar' : 'Hacer administrador',
        () => act(async () => { await rpc('admin_update_user', { uid: u.id, p_role: u.admin ? 'user' : 'admin', p_approved: u.admin ? null : true }); if (!u.admin) await rpc('admin_extend', { uid: u.id, p_days: null }); }, 'Hecho ✓'));
      if (a === 'del') return confirmSheet(`¿Eliminar la cuenta de ${who}?`, 'Se borra para siempre en Avanzada, Rancho e Instrucción, con sus rutas, puntos, entrenamientos y su sitio en hogares y unidades. No se puede deshacer.', 'Eliminar', () => act(() => rpc('admin_delete_user', { uid: u.id }), 'Cuenta eliminada'));
      if (a === 'name') {
        const s = openSheet(`<h2>Renombrar</h2><input id="rn" value="${esc(u.name)}" maxlength="80"><div class="actions"><button class="btn primary" id="rnOk">Guardar</button></div>`);
        s.querySelector('#rnOk').onclick = () => { closeSheet(); act(() => rpc('admin_update_user', { uid: u.id, p_name: s.querySelector('#rn').value.trim() }), 'Nombre guardado ✓'); };
      }
      if (a === 'pass') {
        const s = openSheet(`<h2>Contraseña de ${esc(who)}</h2><div class="addrow"><input id="np" placeholder="Mínimo 6 caracteres"><button class="btn ghost" id="npGen">Inventar</button></div><div class="actions"><button class="btn primary" id="npOk">Guardar</button></div>`);
        s.querySelector('#npGen').onclick = () => { s.querySelector('#np').value = pw(); };
        s.querySelector('#npOk').onclick = async () => {
          const v = s.querySelector('#np').value.trim(); if (v.length < 6) return toast('Mínimo 6 caracteres');
          closeSheet(); await act(() => rpc('admin_set_password', { uid: u.id, pw: v }), 'Contraseña cambiada ✓');
          share('Nueva contraseña', `Hola${u.name ? ' ' + u.name : ''}, tu nueva contraseña para Avanzada, Rancho e Instrucción es: ${v}\n(Puedes cambiarla en Mi cuenta)`);
        };
      }
    });
  });
  $('nuOk').onclick = createUser;
}
async function act(fn, msg) {
  try { await fn(); toast(msg); tell('usuarios-changed'); const y = scrollY; await load(); render(); scrollTo(0, y); }
  catch (err) { toast(err.message || 'Error', 5000); }
}
async function createUser() {
  const name = $('nuName').value.trim(), email = $('nuEmail').value.trim().toLowerCase(), pass = $('nuPass').value.trim();
  const av = $('nuAv').checked, ra = $('nuRa').checked, ins = $('nuIn').checked;
  if (!email) return toast('Escribe el correo');
  if (!av && !ra && !ins) return toast('Marca al menos una app');
  const existing = people.find(p => (p.email || '').toLowerCase() === email);
  if (!existing && pass.length < 6) return toast('Pon una contraseña de al menos 6 caracteres (o pulsa «Inventar»)');
  try {
    let uid = existing?.id;
    if (ra) uid = await rpc('rancho_admin_create_user', { p_email: email, p_password: pass, p_name: name });
    if (av) { if (uid) await rpc('admin_update_user', { uid, p_approved: true, p_name: name || null }); else uid = await rpc('admin_create_user', { p_email: email, p_password: pass, p_name: name, p_admin: false }); }
    if (ins) uid = uid ? (uid === me ? uid : (await rpc('instr_admin_set', { uid, p_approved: true }), uid)) : await rpc('instr_admin_create_user', { p_email: email, p_password: pass, p_name: name });
    const req = $('nuOk').dataset.req ? JSON.parse($('nuOk').dataset.req) : null;
    if (req) await api(`/rest/v1/${req.app === 'rancho' ? 'rancho_requests' : 'access_requests'}?id=eq.${req.id}`, { method: 'DELETE' }).catch(() => {});
    const apps = [av ? `Avanzada (rutas): ${URLS.avanzada}` : '', ra ? `Rancho (menús): ${URLS.rancho}` : '', ins ? `Instrucción (entrenamiento): ${URLS.instruccion}` : ''].filter(Boolean).join('\n');
    const msg = `¡Hola${name ? ' ' + name : ''}! Ya tienes acceso 🙌\n\n${apps}\n\nCorreo: ${email}\n${existing ? 'Contraseña: la que ya usas' : 'Contraseña: ' + pass + '\n(Puedes cambiarla en Mi cuenta)'}\n\nTienes 30 días de prueba.`;
    tell('usuarios-changed'); await load(); render();
    const s = openSheet(`<h2>Usuario listo</h2><p>Pásale estos datos:</p><pre style="white-space:pre-wrap;background:#fff;border:1.5px solid var(--line);border-radius:12px;padding:12px;font:15px/1.4 inherit">${esc(msg)}</pre>
      <div class="actions"><button class="btn primary" id="sOk">Enviar</button><button class="btn ghost" id="sNo">Hecho</button></div>`);
    s.querySelector('#sOk').onclick = () => share('Acceso', msg); s.querySelector('#sNo').onclick = closeSheet;
  } catch (err) { toast(err.message || 'Error', 6000); }
}

(async () => {
  try { await load(); render(); }
  catch (err) { $('root').innerHTML = `<div class="empty"><b>No se puede abrir</b>${esc(err.message)}</div>`; }
})();

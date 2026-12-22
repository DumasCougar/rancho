/* Familia Trinchera · menú «Mi cuenta» común a Rancho, Avanzada e Instrucción.
 * Es UN solo archivo que cargan las tres webs: lo que se cambie aquí sale igual en todas.
 * Lo particular de cada app va en `own`, en su apartado «En <app>». La app Android lo replica en Cuenta.kt. */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const APPS = [
    { id: 'avanzada', name: 'Avanzada', icon: '🧭', url: 'https://dumascougar.github.io/senda-web/', inv: 'Rutas a pie y en 4x4 con mapas que funcionan sin cobertura.' },
    { id: 'rancho', name: 'Rancho', icon: '🍲', url: 'https://dumascougar.github.io/rancho/', inv: 'Te hace el menú de la semana, las recetas y la lista de la compra.' },
    { id: 'instruccion', name: 'Instrucción', icon: '💪', url: 'https://dumascougar.github.io/instruccion/', inv: 'El Sargento te entrena cada día, en casa o en el gimnasio, y compites con tu gente.' },
  ];
  const CSS = `
.tc{font-size:15px;line-height:1.4;color:#1F2433}
.tc *{box-sizing:border-box}
.tc-who{margin:8px 0 0}.tc-who b{display:block;font-size:17px;font-weight:700}.tc-who span{color:#625D54;overflow-wrap:anywhere}
.tc-tip{margin-top:12px;padding:10px 12px;border-radius:12px;background:#F4ECDD;font-size:14px}
.tc-h{margin:20px 0 8px;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#80592A}
.tc-row{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px;margin-top:8px}
.tc-row.two{grid-auto-flow:row;grid-template-columns:repeat(var(--n),minmax(0,1fr))}
.tc button.tc-b{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:100%;min-width:0;min-height:68px;margin:0;padding:8px 4px;border:1.5px solid #E7DDCB;border-radius:14px;background:#fff;color:#1F2433;font:inherit;font-weight:700;font-size:clamp(12px,3.5vw,15px);line-height:1.15;text-align:center;text-decoration:none;cursor:pointer;box-shadow:none}
.tc button.tc-b i{font-style:normal;font-size:20px;line-height:1.1}
.tc button.tc-b small{font-weight:500;font-size:11.5px;color:#625D54}
.tc button.tc-b.pri{background:#13213F;border-color:#13213F;color:#fff}.tc button.tc-b.pri small{color:#D9DDE8}
.tc button.tc-b.low{min-height:46px}
.tc button.tc-b.inv{flex-flow:row wrap;column-gap:8px;min-height:56px;border-color:#C9A262;background:#F4E8D6}.tc button.tc-b.inv small{flex-basis:100%;margin-top:-2px;color:#5E5444}
.tc button:focus-visible,.tc input:focus-visible{outline:3px solid #C9A262;outline-offset:2px}
.tc-ver{margin-top:18px;font-size:13px;color:#625D54}
.tc button.tc-l{display:inline;width:auto;min-height:0;margin:0;padding:6px 2px;border:0;background:none;box-shadow:none;font:inherit;font-weight:700;color:#13213F;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.tc input.tc-i{display:block;width:100%;margin:6px 0 4px;padding:12px;border:1.5px solid #E7DDCB;border-radius:12px;background:#fff;font:inherit;font-size:16px;color:#1F2433}
.tc-msg{min-height:1.3em;font-size:14px;color:#A33E2A}`;
  function css() { if (document.getElementById('tcCss')) return; const s = document.createElement('style'); s.id = 'tcCss'; s.textContent = CSS; document.head.appendChild(s); }

  let installEvt = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

  const btn = (id, icon, label, cls = '', sub = '') => `<button type="button" class="tc-b ${cls}" data-tc="${esc(id)}">${icon ? `<i aria-hidden="true">${icon}</i>` : ''}<span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</button>`;
  // Hasta 3 botones, una línea; si son más, dos líneas
  const row = a => !a.length ? '' : a.length <= 3 ? `<div class="tc-row">${a.join('')}</div>` : `<div class="tc-row two" style="--n:${Math.ceil(a.length / 2)}">${a.join('')}</div>`;

  /** o: { app, version, versionKey, name, email, admin, requests, trialDays, own:[{icon,label,sub,fn}],
   *       sheet(titulo, html) → elemento, close(), users(), openApp(id), password(pw) → promesa, confirm(titulo, texto, ok, fn), logout(), toast(texto) } */
  function open(o) {
    css();
    const me = APPS.find(a => a.id === o.app), others = APPS.filter(a => a.id !== o.app);
    const own = (o.own || []).filter(Boolean);
    if (!installed()) own.push({ icon: '📲', label: 'Instalar', sub: 'en el móvil', fn: () => install(o, me) });
    const root = o.sheet('Mi cuenta', `<div class="tc"><div class="tc-who"><b>${esc(o.name || String(o.email || '').split('@')[0])}</b><span>${esc(o.email || '')}${o.admin ? ' · Administrador' : ''}</span></div>`
      + (o.trialDays != null ? `<div class="tc-tip">⏳ Estás en el periodo de prueba: te ${o.trialDays === 1 ? 'queda 1 día' : `quedan ${o.trialDays} días`}.</div>` : '')
      + `<div style="height:8px"></div>`
      + row([...(o.admin ? [btn('users', '👥', 'Usuarios', 'pri', o.requests ? (o.requests === 1 ? '1 solicitud' : o.requests + ' solicitudes') : '')] : []), ...others.map(a => btn('app:' + a.id, a.icon, a.name))])
      + row([btn('inv', '📣', 'Enviar invitación', 'inv', `Trae gente a ${me.name}`)])
      + row([btn('pass', '', 'Cambiar contraseña', 'low'), btn('out', '', 'Cerrar sesión', 'low')])
      + (own.length ? `<div class="tc-h">En ${esc(me.name)}</div>` + row(own.map((x, i) => btn('own:' + i, x.icon, x.label, '', x.sub))) : '')
      + `<div class="tc-ver">${esc(me.name)} versión ${esc(o.version)} · <button type="button" class="tc-l" data-tc="upd">Buscar actualización</button><div class="tc-upd" role="status"></div></div></div>`);
    const on = (id, fn) => { const b = root.querySelector(`[data-tc="${id}"]`); if (b) b.onclick = fn; };
    on('users', () => { o.close(); o.users(); });
    others.forEach(a => on('app:' + a.id, () => { o.close(); o.openApp(a.id); }));
    own.forEach((x, i) => on('own:' + i, () => { o.close(); x.fn(); }));
    on('inv', () => invite(o, me));
    on('pass', () => password(o));
    on('out', () => o.confirm('¿Cerrar sesión?', 'Para volver a entrar necesitarás conexión.', 'Cerrar sesión', () => o.logout()));
    on('upd', () => update(o, me, root.querySelector('.tc-upd')));
  }

  // ---- invitar: el enlace lleva «#invita=Nombre» (tras la almohadilla no viaja al servidor) y abre «Pedir acceso» directamente
  const cleanName = s => String(s || '').normalize('NFC').replace(/[^\p{L}\p{M} '-]/gu, '').trim().slice(0, 24);
  async function invite(o, me) {
    const who = cleanName(String(o.name || '').trim().split(/\s+/)[0]);
    const url = me.url + '#invita=' + encodeURIComponent(who), title = 'Te invito a ' + me.name;
    const text = `¡Hola! Te invito a ${me.name}. ${me.inv} Pide acceso desde aquí y tienes 30 días de prueba:`;
    try { if (navigator.share) { await navigator.share({ title, text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text + '\n' + url); o.toast('Invitación copiada. Pégala donde quieras'); }
    catch { window.open('https://wa.me/?text=' + encodeURIComponent(text + '\n' + url), '_blank', 'noopener'); }
  }
  let guest = null;   // { who } si se ha llegado con una invitación
  { const m = /^#invita=([^&]*)/.exec(location.hash);
    if (m) { let n = ''; try { n = cleanName(decodeURIComponent(m[1])); } catch {} guest = { who: n }; try { history.replaceState(history.state, '', location.pathname + location.search); } catch {} } }
  /** En la pantalla de entrada: abre «Pedir acceso», dice quién invita y lo deja escrito en el mensaje. Solo la primera vez. */
  function welcome(appId, ask) {
    if (!guest) return; const { who } = guest; guest = null; const me = APPS.find(a => a.id === appId);
    ask();
    const f = document.getElementById('askForm'), t = document.getElementById('aText'); if (!f) return;
    css(); const p = document.createElement('p'); p.className = 'tc tc-tip'; p.style.margin = '6px 0';
    p.textContent = `📣 ${who ? who + ' te invita' : 'Te han invitado'} a ${me.name}. Pide acceso y tendrás 30 días de prueba. Si ya tienes cuenta, pulsa «Volver».`;
    f.querySelector('h2').after(p);
    if (t && !t.value) t.value = who ? 'Me invita ' + who : 'Vengo con una invitación';
  }

  function password(o) {
    const root = o.sheet('Cambiar contraseña', `<div class="tc"><div class="tc-who"><span>Es la misma para Avanzada, Rancho e Instrucción.</span></div>
      <label style="display:block;margin-top:12px;font-weight:600">Nueva contraseña<input class="tc-i" type="password" autocomplete="new-password" minlength="6" placeholder="Mínimo 6 caracteres"></label>
      <div class="tc-msg" role="alert"></div>${row([btn('ok', '', 'Guardar', 'pri low'), btn('no', '', 'Cancelar', 'low')])}</div>`);
    const msg = root.querySelector('.tc-msg'), ok = root.querySelector('[data-tc="ok"]');
    root.querySelector('[data-tc="no"]').onclick = () => open(o);
    ok.onclick = async () => {
      const pw = root.querySelector('.tc-i').value;
      if (pw.length < 6) { msg.textContent = 'Mínimo 6 caracteres.'; return; }
      ok.disabled = true; msg.textContent = '';
      try { await o.password(pw); o.close(); o.toast('Contraseña cambiada ✓'); }
      catch (e) { ok.disabled = false; msg.textContent = !navigator.onLine || e instanceof TypeError ? 'Sin conexión. Inténtalo cuando tengas internet.' : 'No se pudo cambiar: ' + e.message; }
    };
  }

  async function install(o, me) {
    if (installEvt) { const e = installEvt; installEvt = null; e.prompt(); return; }
    o.sheet('Instalar ' + me.name, `<div class="tc"><div class="tc-who"><span>${ios()
      ? 'En el iPhone, abre esta página en Safari, pulsa el botón Compartir (el cuadrado con la flecha) y elige «Añadir a pantalla de inicio».'
      : 'En Chrome, abre el menú ⋮ y pulsa «Instalar aplicación» o «Añadir a pantalla de inicio».' + (o.app === 'avanzada' ? ' En Android también tienes la app nativa, que graba con la pantalla apagada.' : '')}</span></div></div>`);
  }

  const num = s => String(s || '').split('.').reduce((a, x) => a * 1000 + (+x || 0), 0);
  async function update(o, me, out) {
    out.textContent = 'Buscando…';
    try {
      const v = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json(), last = v[o.versionKey || 'version'];
      if (num(last) <= num(o.version)) { out.textContent = 'Tienes la última versión ✓'; return; }
      out.innerHTML = `Hay una versión nueva: ${esc(last)} · <button type="button" class="tc-l">Actualizar</button>`;
      out.querySelector('button').onclick = async () => {
        out.textContent = 'Actualizando…';
        const urls = ['./', ...[...document.querySelectorAll('script[src],link[rel=stylesheet]')].map(x => x.src || x.href)].filter(u => new URL(u, location.href).origin === location.origin);
        await Promise.all(urls.map(u => fetch(u, { cache: 'reload' }).catch(() => {})));
        try { await (await navigator.serviceWorker?.getRegistration())?.update(); } catch {}
        location.reload();
      };
    } catch { out.textContent = 'No se pudo comprobar. Inténtalo con conexión.'; }
  }
  window.TrincheraCuenta = { open, welcome };
})();

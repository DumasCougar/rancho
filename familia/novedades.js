// Familia Trinchera \u00b7 aviso de apps nuevas
// Cada app llama a TrincheraNovedades.check({ current, has, open, user }).
//  - current: id de la app en la que est\u00e1s (no se anuncia a s\u00ed misma)
//  - has(): promesa con { avanzada, rancho, instruccion } \u2192 true si el usuario ya la tiene
//  - open(app): opcional, c\u00f3mo abrirla (p. ej. activar la cuenta antes); si no, abre la URL
//  Si le faltan varias, salen una detr\u00e1s de otra.
//  - user: id del usuario, para recordar \u00abm\u00e1s tarde\u00bb y \u00abno me interesa\u00bb por persona
// Las apps se apuntan en familia/apps.json: para anunciar una nueva basta con a\u00f1adirla ah\u00ed.
(function () {
  'use strict';
  const BASE = (document.currentScript && document.currentScript.src || location.href).replace(/[^/]*$/, '');
  const KEY = 'trinchera.novedades2.';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const get = (u, d) => { try { return JSON.parse(localStorage.getItem(KEY + u) || 'null') || d; } catch { return d; } };
  const set = (u, v) => { try { localStorage.setItem(KEY + u, JSON.stringify(v)); } catch {} };
  const css = `
  .tn-back{position:fixed;inset:0;z-index:200;background:rgba(7,18,48,.45);display:flex;align-items:center;justify-content:center;padding:20px;font-family:inherit}
  .tn-card{width:100%;max-width:400px;background:#fff;border-radius:20px;overflow:hidden;box-shadow:0 20px 60px rgba(7,18,48,.3);color:#071230;animation:tn-in .25s ease-out}
  .tn-card img{display:block;width:100%;aspect-ratio:2/1;object-fit:cover;background:#F6F4EE}
  .tn-body{padding:18px 20px 20px;display:flex;flex-direction:column;gap:10px}
  .tn-kick{font-size:11px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:#8a6430}
  .tn-body h2{margin:0;font-size:24px;line-height:1.15}
  .tn-body p{margin:0;font-size:15px;line-height:1.5;color:#3d4660}
  .tn-pts{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px;font-size:14px;color:#071230}
  .tn-pts li{padding-left:22px;position:relative}.tn-pts li:before{content:'';position:absolute;left:4px;top:6px;width:8px;height:8px;border-radius:2px;background:#C8975A;transform:rotate(45deg)}
  .tn-sub{font-size:13px!important;font-weight:600;color:#8a6430!important}
  .tn-card{max-height:calc(100vh - 40px);overflow-y:auto}
  .tn-act{display:flex;flex-direction:column;gap:8px;margin-top:6px}
  .tn-btn{min-height:46px;border-radius:12px;border:1.5px solid #071230;background:#071230;color:#fff;font:inherit;font-weight:700;font-size:15px;cursor:pointer}
  .tn-btn.ghost{background:#fff;color:#071230;border-color:#E2DED3}
  .tn-no{background:none;border:0;font:inherit;font-size:13px;color:#4a5268;text-decoration:underline;cursor:pointer;padding:6px}
  @keyframes tn-in{from{transform:translateY(16px);opacity:0}to{transform:none;opacity:1}}`;
  function show(app, user, open, next) {
    if (!document.getElementById('tn-css')) { const s = document.createElement('style'); s.id = 'tn-css'; s.textContent = css; document.head.appendChild(s); }
    const w = document.createElement('div'); w.className = 'tn-back';
    w.innerHTML = `<div class="tn-card" role="dialog" aria-modal="true" aria-labelledby="tn-t">
      <img src="${esc(app.image || BASE + app.id + '.svg?v=2')}" alt="">
      <div class="tn-body"><div class="tn-kick">${app.tag ? 'Nueva en la familia Trinchera' : 'De la familia Trinchera'}</div>
        <h2 id="tn-t">${esc(app.name)}</h2><p>${esc(app.desc)}</p>
        ${app.points ? `<ul class="tn-pts">${app.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <p class="tn-sub">Suscr\u00edbete con tu misma cuenta, sin rellenar nada.</p>
        <div class="tn-act"><button class="tn-btn" data-a="go">Suscribirme a ${esc(app.name)}</button><button class="tn-btn ghost" data-a="later">Ahora no</button></div>
        <button class="tn-no" data-a="never">No me interesa</button></div></div>`;
    const st = get(user, {});
    const close = a => { st[app.id] = a === 'never' ? { never: true } : { until: Date.now() + (a === 'go' ? 30 : 7) * 864e5 }; set(user, st); w.remove(); if (a !== 'go' && next) setTimeout(next, 700); };
    w.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a && e.target !== w) return;
      if (a === 'go') { close('go'); open ? open(app) : window.open(app.url, '_blank', 'noopener'); }
      else close(a || 'later');
    });
    document.body.appendChild(w); w.querySelector('[data-a="go"]').focus();
  }
  async function check(o) {
    try {
      if (!navigator.onLine || /[?&]demo\b/.test(location.search) && !/[?&]novedades\b/.test(location.search)) return;
      const user = o.user || 'x'; const st = get(user, {});
      const cat = await fetch(BASE + 'apps.json', { cache: 'no-cache' }).then(r => r.json());
      const test = /[?&]probaravisos\b/.test(location.search);   // para verlo aunque ya tengas todas las apps
      const has = test ? {} : await o.has();
      const list = (cat.apps || []).filter(a => a.id !== o.current && (test || has[a.id] === false && !st[a.id]?.never && !(st[a.id]?.until > Date.now())));
      const step = () => { const app = list.shift(); if (app && !document.querySelector('.tn-back')) show(app, user, o.open, list.length ? step : null); };
      if (list.length) setTimeout(step, o.delay ?? 2500);
    } catch {}
  }
  window.TrincheraNovedades = { check, show };
})();

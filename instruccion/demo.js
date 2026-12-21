// Modo demo: sin servidor, todo en este navegador (?demo)
window.InstruccionDemo = function () {
  return {
    async login(email) { return { access_token: 'demo', refresh_token: 'demo', expires_in: 360000, user: { id: 'demo', email: email || 'demo@trinchera' } }; },
    async rpc(fn) { if (fn === 'apps_status') return { avanzada: true, rancho: true }; if (fn === 'rancho_me') return { ok: true, admin: true, name: 'Raúl' }; return null; },
    async load() { try { return { data: JSON.parse(localStorage.getItem('instruccion.demoCloud') || 'null'), name: 'Raúl' }; } catch { return { data: null, name: 'Raúl' }; } },
    async save(d) { localStorage.setItem('instruccion.demoCloud', JSON.stringify(d)); },
    logout() {},
  };
};

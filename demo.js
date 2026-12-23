// Rancho · modo demostración (?demo): todo en este navegador, sin servidor ni IA de verdad.
'use strict';
window.RanchoDemo = function () {
  const K = 'rancho.demo.db';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  let D = load();
  const T = t => (D[t] = D[t] || []);
  const save = () => localStorage.setItem(K, JSON.stringify(D));
  const ME = { id: 'u-demo', email: 'demo@rancho.app', name: 'Raúl' };
  const now = () => new Date().toISOString();
  const id = () => crypto.randomUUID();
  const parse = extra => { const o = {}; (extra || '').split('&').forEach(p => { const m = p.match(/^order=(\w+)\.(asc|desc)/); if (m) o.order = m; const l = p.match(/^limit=(\d+)/); if (l) o.limit = +l[1]; }); return o; };
  const match = (r, f) => Object.entries(f || {}).every(([k, v]) => String(r[k]) === String(v));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const PK = { rancho_items: ['household_id', 'id'], rancho_recipes: ['household_id', 'id'] };
  const DEF = {
    rancho_menus: () => ({ id: id(), title: '', data: {}, archived: false, created_by: ME.id, created_at: now() }),
    rancho_proposals: () => ({ id: id(), status: 'open', votes: {}, note: '', created_by: ME.id, created_at: now() }),
    rancho_recipes: () => ({ fav: false, cooked: 0, created_at: now() }),
    rancho_purchases: () => ({ id: id(), items: [], note: '', created_at: now() }),
    rancho_items: () => ({ done: false, deleted: false, qty: '', section: 'Otros', source: '' }),
  };

  const R = (name, cuisine, time, kcal, p, c, f, ing, steps, extra = {}) => ({
    name, cuisine, time_min: time, difficulty: time > 45 ? 'media' : 'fácil', servings: 2, kcal, protein: p, carbs: c, fat: f,
    ingredients: ing.map(([qty, unit, name, section]) => ({ qty, unit, name, section })),
    steps: steps.map(s => Array.isArray(s) ? { text: s[0], timer_min: s[1] } : { text: s, timer_min: 0 }),
    tips: extra.tips || '', leftovers: extra.leftovers || '', source: extra.source || { title: 'Recetario de casa', url: '' },
  });
  const POOL = [
    R('Lentejas estofadas con verduras', 'De cuchara', 45, 480, 26, 62, 11, [[200, 'g', 'lentejas pardinas', 'Despensa'], [1, '', 'zanahoria', 'Fruta y verdura'], [1, '', 'cebolla', 'Fruta y verdura'], [1, '', 'pimiento verde', 'Fruta y verdura'], [1, '', 'patata', 'Fruta y verdura'], [1, 'cdta', 'pimentón dulce', 'Especias y salsas']],
      ['Pica la cebolla, el pimiento y la zanahoria y sofríe 8 minutos en una olla con aceite.', 'Añade el pimentón, remueve y echa enseguida las lentejas lavadas y la patata en trozos.', ['Cubre con agua, sala y cuece a fuego medio.', 30], 'Deja reposar 5 minutos antes de servir.'], { tips: 'Están aún mejor al día siguiente.' }),
    R('Merluza en salsa verde', 'Casera española', 25, 390, 34, 12, 20, [[400, 'g', 'merluza en lomos', 'Pescado'], [3, '', 'dientes de ajo', 'Fruta y verdura'], [1, 'manojo', 'perejil', 'Fruta y verdura'], [1, 'cda', 'harina', 'Despensa'], [150, 'ml', 'caldo de pescado', 'Despensa']],
      ['Lamina los ajos y dóralos en una cazuela con aceite.', 'Añade la harina, remueve 1 minuto y echa el caldo poco a poco.', ['Pon la merluza y cocina moviendo la cazuela para que ligue la salsa.', 6], 'Termina con el perejil picado.']),
    R('Pollo al horno con patatas y limón', 'Mediterránea', 60, 610, 42, 40, 28, [[4, '', 'muslos de pollo', 'Carne'], [3, '', 'patatas', 'Fruta y verdura'], [1, '', 'limón', 'Fruta y verdura'], [1, '', 'cebolla', 'Fruta y verdura'], [1, 'cdta', 'romero', 'Especias y salsas']],
      ['Precalienta el horno a 200 °C.', 'Corta las patatas en rodajas y la cebolla en tiras; ponlas en la bandeja con sal y aceite.', 'Coloca encima el pollo salpimentado con el limón en rodajas y el romero.', ['Hornea, dándole la vuelta a mitad.', 50]], { tips: 'Haz 2 muslos más: sirven para la ensalada de otro día.' }),
    R('Ensalada templada de pollo y garbanzos', 'Ligera', 15, 450, 35, 30, 19, [[200, 'g', 'pollo asado (sobras)', 'Carne'], [250, 'g', 'garbanzos cocidos', 'Despensa'], [1, 'bolsa', 'brotes verdes', 'Fruta y verdura'], [10, '', 'tomates cherry', 'Fruta y verdura']],
      ['Saltea los garbanzos 3 minutos en una sartén con aceite y pimentón.', 'Desmenuza el pollo y caliéntalo con los garbanzos.', 'Monta sobre los brotes y los tomates y aliña.'], { leftovers: 'Usa el pollo que sobró del horno.' }),
    R('Tortilla de patatas', 'Casera española', 35, 520, 18, 38, 32, [[4, '', 'huevos', 'Lácteos y huevos'], [3, '', 'patatas', 'Fruta y verdura'], [0.5, '', 'cebolla', 'Fruta y verdura']],
      ['Pela y corta las patatas y la cebolla finas.', ['Confítalas en aceite a fuego medio hasta que estén tiernas.', 20], 'Escúrrelas y mézclalas con los huevos batidos y sal.', ['Cuaja en la sartén por un lado, dale la vuelta con un plato y cuaja el otro.', 4]]),
    R('Espaguetis con tomate y albahaca', 'Italiana', 20, 560, 17, 88, 14, [[200, 'g', 'espaguetis', 'Despensa'], [400, 'g', 'tomate triturado', 'Despensa'], [2, '', 'dientes de ajo', 'Fruta y verdura'], [1, 'manojo', 'albahaca', 'Fruta y verdura'], [40, 'g', 'parmesano', 'Lácteos y huevos']],
      [['Cuece la pasta en agua con sal.', 10], 'Mientras, dora el ajo laminado y añade el tomate. Cocina 10 minutos.', 'Mezcla la pasta con la salsa, la albahaca y el parmesano.']),
    R('Salmón a la plancha con verduras', 'Proteica', 20, 470, 36, 10, 31, [[2, '', 'lomos de salmón', 'Pescado'], [1, '', 'calabacín', 'Fruta y verdura'], [1, '', 'pimiento rojo', 'Fruta y verdura'], [0.5, '', 'limón', 'Fruta y verdura']],
      ['Corta las verduras en tiras y saltéalas 8 minutos.', ['Haz el salmón a la plancha por la piel y luego por el otro lado.', 6], 'Sirve con un chorro de limón.']),
    R('Crema de calabacín', 'Ligera', 25, 210, 7, 16, 13, [[2, '', 'calabacines', 'Fruta y verdura'], [1, '', 'puerro', 'Fruta y verdura'], [1, '', 'patata', 'Fruta y verdura'], [2, '', 'quesitos', 'Lácteos y huevos']],
      ['Pocha el puerro 5 minutos.', ['Añade calabacín y patata troceados, cubre de agua y cuece.', 15], 'Tritura con los quesitos hasta que quede fina.']),
    R('Arroz con verduras y gambas', 'Mediterránea', 40, 540, 24, 78, 13, [[160, 'g', 'arroz', 'Despensa'], [200, 'g', 'gambas', 'Pescado'], [1, '', 'pimiento rojo', 'Fruta y verdura'], [100, 'g', 'judías verdes', 'Fruta y verdura'], [1, '', 'tomate', 'Fruta y verdura']],
      ['Saltea las gambas 1 minuto y resérvalas.', 'Sofríe el pimiento, las judías y el tomate rallado.', ['Añade el arroz y el caldo caliente (el doble que de arroz).', 18], 'Pon las gambas encima los últimos 3 minutos y deja reposar.']),
    R('Tacos de ternera', 'Mexicana', 25, 620, 33, 52, 29, [[300, 'g', 'carne picada de ternera', 'Carne'], [6, '', 'tortillas de maíz', 'Panadería'], [1, '', 'aguacate', 'Fruta y verdura'], [1, '', 'cebolla morada', 'Fruta y verdura'], [1, '', 'lima', 'Fruta y verdura']],
      ['Dora la carne con la cebolla picada, sal y comino.', 'Calienta las tortillas en la sartén.', 'Rellena con la carne, el aguacate y unas gotas de lima.']),
    R('Pollo al curry con arroz', 'Asiática', 30, 590, 38, 64, 18, [[300, 'g', 'pechuga de pollo', 'Carne'], [200, 'ml', 'leche de coco', 'Despensa'], [1, 'cda', 'curry', 'Especias y salsas'], [140, 'g', 'arroz basmati', 'Despensa']],
      [['Cuece el arroz.', 12], 'Saltea el pollo en dados y añade el curry.', ['Echa la leche de coco y deja que espese.', 8]]),
    R('Huevos rotos con pimientos', 'Rápida', 20, 560, 20, 40, 35, [[4, '', 'huevos', 'Lácteos y huevos'], [2, '', 'patatas', 'Fruta y verdura'], [6, '', 'pimientos de Padrón', 'Fruta y verdura']],
      [['Fríe las patatas en bastones.', 12], 'Fríe los pimientos y los huevos.', 'Rompe los huevos sobre las patatas.']),
    R('Tostadas con tomate y aceite', 'Mediterránea', 5, 280, 7, 38, 11, [[4, 'rebanadas', 'pan', 'Panadería'], [1, '', 'tomate', 'Fruta y verdura']],
      ['Tuesta el pan.', 'Ralla el tomate por encima, pon sal y aceite.']),
    R('Yogur con fruta y avena', 'Ligera', 5, 260, 12, 38, 6, [[2, '', 'yogures naturales', 'Lácteos y huevos'], [1, '', 'plátano', 'Fruta y verdura'], [40, 'g', 'copos de avena', 'Despensa']],
      ['Pon el yogur en un cuenco.', 'Añade el plátano en rodajas y la avena.']),
  ];
  const pick = (list, avoid) => { const ok = list.filter(r => !avoid.includes(r.name)); return structuredClone((ok.length ? ok : list)[Math.floor(Math.random() * (ok.length || list.length))]); };

  return {
    async select(t, f, extra) {
      await wait(60); const o = parse(extra);
      let rows = T(t).filter(r => match(r, f));
      if (t === 'rancho_households') rows = rows.filter(h => T('rancho_hh_members').some(m => m.household_id === h.id && m.user_id === ME.id));
      if (o.order) rows = [...rows].sort((a, b) => (String(a[o.order[1]]) > String(b[o.order[1]]) ? 1 : -1) * (o.order[2] === 'desc' ? -1 : 1));
      if (o.limit) rows = rows.slice(0, o.limit);
      return structuredClone(rows);
    },
    async insert(t, rows) { await wait(60); const out = rows.map(r => ({ ...(DEF[t] ? DEF[t]() : {}), ...structuredClone(r), updated_at: now() })); T(t).push(...out); save(); return structuredClone(out); },
    async upsert(t, rows) {
      await wait(40); const pk = PK[t] || ['id'];
      for (const r of rows) { const ex = T(t).find(x => pk.every(k => x[k] === r[k])); if (ex) Object.assign(ex, structuredClone(r), { updated_at: now() }); else T(t).push({ ...(DEF[t] ? DEF[t]() : {}), ...structuredClone(r), updated_at: now() }); }
      save();
    },
    async update(t, f, patch) { await wait(40); const rows = T(t).filter(r => match(r, f)); rows.forEach(r => Object.assign(r, structuredClone(patch), { updated_at: now() })); save(); return structuredClone(rows); },
    async del(t, f) { D[t] = T(t).filter(r => !match(r, f)); save(); },
    async rpc(fn, a) {
      await wait(60);
      if (fn === 'apps_status') return { avanzada: true, rancho: true, instruccion: true, dias_prueba: null };
      if (fn === 'admin_trials') return T('demo_trials');
      if (fn === 'admin_people') return [{ id: ME.id, email: ME.email, name: ME.name, admin: true, avanzada: true, rancho: true, access_until: null, expired: false }, ...T('demo_trials').map(t => ({ ...t, avanzada: !t.expired, rancho: !t.expired, access_until: t.dias < 9000 ? 'x' : null }))];
      if (fn === 'admin_hide') { const t = T('demo_trials').find(x => x.id === a.uid); if (t) t.hidden = a.p_hidden; save(); return; }
      if (fn === 'admin_block') { const t = T('demo_trials').find(x => x.id === a.uid); if (t) { t.expired = true; t.reviewed = true; } save(); return; }
      if (fn === 'admin_extend' || fn === 'admin_trial_dismiss') { const t = T('demo_trials').find(x => x.id === a.uid); if (t) { if (fn === 'admin_extend') { t.expired = false; t.dias = a.p_days || 9999; } else t.reviewed = true; } save(); return; }
      if (fn === 'rancho_me') return { ok: true, admin: true, name: ME.name, email: ME.email };
      if (fn === 'rancho_create_household') { const h = { id: id(), name: a.p_name || 'Mi casa', code: Math.random().toString(36).slice(2, 8).toUpperCase(), settings: {}, created_at: now() }; T('rancho_households').push(h); T('rancho_hh_members').push({ household_id: h.id, user_id: ME.id, name: ME.name, joined_at: now() }); save(); return h.id; }
      if (fn === 'rancho_join') { const h = T('rancho_households').find(x => x.code === a.p_code.toUpperCase()); if (!h) throw new Error('No existe ningún hogar con ese código'); return h.id; }
      if (fn === 'rancho_new_code') { const h = T('rancho_households').find(x => x.id === a.h); h.code = Math.random().toString(36).slice(2, 8).toUpperCase(); save(); return h.code; }
      if (fn === 'rancho_leave') { D.rancho_hh_members = T('rancho_hh_members').filter(m => m.household_id !== a.h); D.rancho_households = T('rancho_households').filter(h => h.id !== a.h); save(); return; }
      if (fn === 'rancho_admin_users') return [{ id: ME.id, email: ME.email, name: ME.name, approved: true, admin: true }, ...T('demo_users')];
      if (fn === 'rancho_admin_create_user') { T('demo_users').push({ id: id(), email: a.p_email, name: a.p_name, approved: true, admin: false }); save(); return 'x'; }
      if (fn === 'rancho_admin_set') { const u = T('demo_users').find(x => x.id === a.uid); if (u) u.approved = a.p_approved; save(); return; }
      if (fn === 'rancho_admin_remove') { D.demo_users = T('demo_users').filter(x => x.id !== a.uid); save(); return; }
      throw new Error('No disponible en la demo');
    },
    async ai(p) {
      await wait(1800);
      if (p.action === 'ticket') return { store: 'Mercadona', date: new Date().toISOString().slice(0, 10), items: [
        { name: 'Pechuga de pollo', qty: '600 g', price: 4.95, section: 'Carne' }, { name: 'Calabacines', qty: '2', price: 1.38, section: 'Fruta y verdura' }, { name: 'Huevos', qty: '12', price: 2.6, section: 'Lácteos y huevos' },
        { name: 'Leche semidesnatada', qty: '6 l', price: 5.7, section: 'Lácteos y huevos' }, { name: 'Arroz', qty: '1 kg', price: 1.45, section: 'Despensa' }, { name: 'Tomates', qty: '1 kg', price: 2.19, section: 'Fruta y verdura' }], total_ticket: 21.12 };
      if (p.action === 'swap') { const av = [...(p.avoid || []), ...(p.rejected || []), p.current], options = []; for (let i = 0; i < (p.options || 1); i++) { const r = pick(p.meal === 'desayuno' ? POOL.slice(12) : POOL.slice(0, 12), av); av.push(r.name); options.push(r); } return { recipe: options[0], options }; }
      const used = [];
      const days = p.days.map(d => ({ date: d.date, label: d.label, meals: p.meals.map(m => {
        const list = m === 'desayuno' ? POOL.slice(12) : POOL.slice(0, 12);
        const r = pick(list, m === 'desayuno' ? [] : used); used.push(r.name); return { meal: m, recipe: r };
      }) }));
      return { title: 'Semana ' + (p.cuisines[0] || 'casera').toLowerCase(), note: 'Platos de siempre, con legumbre, pescado y algo de horno el finde.', prep: p.batch ? ['Cuece las lentejas el domingo y guárdalas en táper.', 'Deja lavadas y cortadas las verduras de la semana.'] : [], days };
    },
    async login(email) { await wait(200); return { access_token: 'demo', refresh_token: 'demo', expires_in: 3600 * 24 * 365, user: { id: ME.id, email: email || ME.email } }; },
    async requestAccess() { await wait(200); },
  };
};

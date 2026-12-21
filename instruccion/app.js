// Instrucción · el Sargento te entrena (familia Trinchera)
'use strict';
const APP_VERSION = '0.2.1';
const SUPA = 'https://gnhwgcsafiugqzkexblj.supabase.co';
const SUPA_KEY = 'sb_publishable_YuSfwgApmlm0xcBwTAvN_Q_8KMisif4';
const RANCHO_URL = 'https://dumascougar.github.io/rancho/';
const AVANZADA_URL = 'https://dumascougar.github.io/senda-web/';
const DEMO = /[?&]demo\b/.test(location.search);

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('instruccion.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { v == null ? localStorage.removeItem('instruccion.' + k) : localStorage.setItem('instruccion.' + k, JSON.stringify(v)); } catch {} },
};
const isoDay = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const todayIso = () => isoDay(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDay(d); };
const mondayOf = iso => { const d = new Date(iso + 'T12:00:00'); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return isoDay(d); };
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DAYS_L = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clock = s => s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : String(s);
const fmtMin = s => s >= 60 ? Math.round(s / 60) + ' min' : s + ' s';

// ------------------------------------------------------------------ cuenta (Supabase, la misma de Avanzada y Rancho)
let session = store.get('session', null);
async function authFetch(path, body, method = 'POST', token) {
  const h = { apikey: SUPA_KEY, 'Content-Type': 'application/json' };
  if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch(SUPA + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.msg || j.message || 'Error ' + r.status);
  return j;
}
function saveSession(j) {
  session = { access_token: j.access_token, refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: { id: j.user.id, email: j.user.email } };
  store.set('session', session);
}
async function fresh() {
  if (!session) throw new Error('Sin sesión');
  if (session.expires_at - 60 > Date.now() / 1000) return;
  saveSession(await authFetch('/auth/v1/token?grant_type=refresh_token', { refresh_token: session.refresh_token }));
}
let cloud = {
  login: (email, password) => authFetch('/auth/v1/token?grant_type=password', { email, password }),
  async rpc(fn, args) { await fresh(); return authFetch('/rest/v1/rpc/' + fn, args || {}, 'POST', session.access_token); },
  async load() { await fresh(); const u = await authFetch('/auth/v1/user', null, 'GET', session.access_token); return { data: u.user_metadata?.instruccion || null, name: u.user_metadata?.name || '' }; },
  async save(data) { await fresh(); await authFetch('/auth/v1/user', { data: { instruccion: data } }, 'PUT', session.access_token); },
  logout(tok) { fetch(SUPA + '/auth/v1/logout', { method: 'POST', headers: { apikey: SUPA_KEY, Authorization: 'Bearer ' + tok } }).catch(() => {}); },
};
if (DEMO && window.InstruccionDemo) cloud = window.InstruccionDemo(cloud);

// ------------------------------------------------------------------ biblioteca de ejercicios
// Cada patrón es una escalera: del más fácil al más difícil. t = por tiempo (segundos) o r = repeticiones.
const LADDERS = {
  legs: [
    { n: 'Sentadilla a la silla', d: 'Siéntate y levántate de una silla sin ayudarte de las manos. Pecho alto.', r: 12 },
    { n: 'Sentadilla', d: 'Pies a la anchura de los hombros, baja como si te sentaras y sube empujando el suelo.', r: 15 },
    { n: 'Sentadilla con pausa', d: 'Baja, aguanta 2 segundos abajo y sube con fuerza.', r: 12 },
    { n: 'Zancada alterna', d: 'Paso largo adelante, baja hasta casi tocar con la rodilla y vuelve. Alterna piernas.', r: 16 },
    { n: 'Sentadilla búlgara', d: 'Pie de atrás apoyado en una silla. Baja recto con la pierna de delante. Las reps son por pierna.', r: 10 },
    { n: 'Sentadilla con salto', d: 'Sentadilla y salto explosivo. Aterriza suave, con las rodillas dobladas.', r: 12, jump: 1 },
  ],
  push: [
    { n: 'Flexión en la pared', d: 'Manos en la pared a la altura del pecho, cuerpo recto. Acerca el pecho y empuja.', r: 15 },
    { n: 'Flexión inclinada', d: 'Manos en una mesa o un banco. Cuerpo en bloque, del talón a la cabeza.', r: 12 },
    { n: 'Flexión de rodillas', d: 'Rodillas en el suelo, cadera alineada. Baja el pecho hasta casi tocar.', r: 12 },
    { n: 'Flexión', d: 'Manos bajo los hombros, abdomen firme. Baja controlado y empuja.', r: 10 },
    { n: 'Flexión declinada', d: 'Pies sobre una silla o un banco. Más carga en hombros y pecho.', r: 10 },
    { n: 'Flexión diamante', d: 'Manos juntas formando un rombo bajo el pecho. Codos pegados.', r: 8 },
  ],
  hinge: [
    { n: 'Puente de glúteo', d: 'Tumbado boca arriba, rodillas dobladas. Sube la cadera apretando glúteos.', r: 15 },
    { n: 'Puente de glúteo con pausa', d: 'Sube la cadera y aguanta 3 segundos arriba.', r: 12 },
    { n: 'Puente a una pierna', d: 'Una pierna estirada al aire, sube la cadera con la otra. Reps por pierna.', r: 10 },
    { n: 'Peso muerto con mochila', d: 'Mochila cargada en las manos, espalda recta. Lleva la cadera atrás y vuelve.', r: 12, eq: 'mochila' },
    { n: 'Peso muerto a una pierna', d: 'De pie sobre una pierna, inclina el tronco con la espalda recta y vuelve. Reps por pierna.', r: 10 },
  ],
  pull: [
    { n: 'Superman', d: 'Boca abajo, levanta brazos y piernas a la vez y aguanta un segundo arriba.', r: 12 },
    { n: 'Remo con mochila', d: 'Inclinado, espalda recta, tira de la mochila hacia el ombligo.', r: 12, eq: 'mochila' },
    { n: 'Remo con banda', d: 'Banda sujeta delante, tira hacia el pecho juntando omóplatos.', r: 15, eq: 'banda' },
    { n: 'Remo invertido bajo la mesa', d: 'Tumbado bajo una mesa robusta, agárrate al borde y sube el pecho. Comprueba que la mesa aguanta.', r: 10 },
    { n: 'Dominada negativa', d: 'Sube de un salto a la barra y baja lo más lento que puedas.', r: 5, eq: 'barra' },
    { n: 'Dominada', d: 'Desde colgado, sube hasta pasar la barbilla de la barra.', r: 5, eq: 'barra' },
  ],
  core: [
    { n: 'Plancha de rodillas', d: 'Antebrazos y rodillas en el suelo, abdomen apretado.', t: 30 },
    { n: 'Plancha', d: 'Antebrazos y puntas de los pies, cuerpo recto como una tabla.', t: 30 },
    { n: 'Plancha con toque de hombro', d: 'En plancha alta, toca el hombro contrario sin mover la cadera.', t: 40 },
    { n: 'Hollow', d: 'Boca arriba, brazos y piernas estirados y despegados del suelo. Zona lumbar pegada.', t: 30 },
    { n: 'Plancha lateral con elevación', d: 'De lado sobre un antebrazo, sube y baja la cadera. Cambia de lado a la mitad.', t: 40 },
  ],
  cardio: [
    { n: 'Marcha en el sitio', d: 'Rodillas arriba y brazos activos, a buen ritmo.', t: 40 },
    { n: 'Jumping jack sin salto', d: 'Abre una pierna y los brazos a un lado, luego al otro.', t: 40 },
    { n: 'Escaladores', d: 'En plancha alta, lleva las rodillas al pecho alternando, a ritmo.', t: 40 },
    { n: 'Jumping jacks', d: 'Salta abriendo piernas y brazos, y vuelve.', t: 40, jump: 1 },
    { n: 'Burpee', d: 'Agáchate, pies atrás a plancha, vuelve y salta arriba.', t: 40, jump: 1 },
  ],
};
const PATTERN_NAME = { legs: 'piernas', push: 'empuje', hinge: 'cadera', pull: 'tirón', core: 'core', cardio: 'cardio' };
const VARIANTS = {
  A: { title: 'Instrucción A', sub: 'Piernas, empuje y core', p: ['legs', 'push', 'core', 'cardio'] },
  B: { title: 'Instrucción B', sub: 'Cadera, tirón y core', p: ['hinge', 'pull', 'core', 'cardio'] },
  F: { title: 'Instrucción completa', sub: 'Todo el cuerpo', p: ['legs', 'push', 'pull', 'hinge', 'core'] },
};
const WARMUP = [
  { n: 'Círculos de brazos', d: 'Círculos amplios hacia delante y hacia atrás.', t: 30 },
  { n: 'Rotación de cadera', d: 'Manos en la cintura, círculos grandes con la cadera.', t: 30 },
  { n: 'Sentadilla suave', d: 'Sentadillas lentas, sin forzar, para despertar las piernas.', t: 40 },
  { n: 'Marcha con brazos', d: 'Marcha en el sitio moviendo bien los brazos.', t: 40 },
];
const COOLDOWN = [
  { n: 'Estiramiento de cuádriceps', d: 'De pie, lleva el talón al glúteo. Cambia de pierna a la mitad.', t: 40 },
  { n: 'Estiramiento de isquios', d: 'Pierna estirada adelante, inclínate con la espalda recta. Cambia a la mitad.', t: 40 },
  { n: 'Estiramiento de pecho y hombros', d: 'Manos entrelazadas detrás, abre el pecho y respira hondo.', t: 30 },
];
const YOGA = [
  { n: 'Respiración sentado', d: 'Sentado cómodo, espalda larga. Inspira en 4 tiempos y suelta en 6.', t: 60 },
  { n: 'Gato y vaca', d: 'A cuatro patas: redondea la espalda al soltar el aire y arquéala al cogerlo.', t: 60 },
  { n: 'Perro boca abajo', d: 'Manos y pies en el suelo, cadera arriba formando una V. Talones hacia el suelo.', t: 45 },
  { n: 'Montaña', d: 'De pie, pies juntos, brazos a los lados. Crece hacia arriba y respira.', t: 30 },
  { n: 'Guerrero I (derecha)', d: 'Pierna derecha adelante doblada, la izquierda atrás estirada. Brazos arriba.', t: 40 },
  { n: 'Guerrero I (izquierda)', d: 'Cambia: pierna izquierda adelante doblada. Brazos arriba.', t: 40 },
  { n: 'Guerrero II (derecha)', d: 'Piernas abiertas, rodilla derecha doblada, brazos en cruz mirando a la mano derecha.', t: 40 },
  { n: 'Guerrero II (izquierda)', d: 'Lo mismo hacia la izquierda.', t: 40 },
  { n: 'Árbol (derecha)', d: 'Sobre la pierna derecha, planta del pie izquierdo en el tobillo o el muslo. Manos al pecho.', t: 30 },
  { n: 'Árbol (izquierda)', d: 'Cambia de pierna.', t: 30 },
  { n: 'Cobra', d: 'Boca abajo, manos bajo los hombros. Sube el pecho sin forzar la zona lumbar.', t: 30 },
  { n: 'Postura del niño', d: 'De rodillas, siéntate sobre los talones y estira los brazos adelante. Descansa.', t: 45 },
  { n: 'Paloma (derecha)', d: 'Pierna derecha doblada delante, la izquierda estirada atrás. Baja el tronco si puedes.', t: 45 },
  { n: 'Paloma (izquierda)', d: 'Cambia de lado.', t: 45 },
  { n: 'Torsión tumbado', d: 'Boca arriba, lleva las rodillas a un lado y mira al contrario. Cambia a la mitad.', t: 60 },
  { n: 'Relajación final', d: 'Tumbado boca arriba, brazos sueltos, ojos cerrados. Solo respira.', t: 90 },
];
const STRETCH = [
  { n: 'Cuello', d: 'Lleva la oreja al hombro despacio. Cambia de lado a la mitad.', t: 40 },
  { n: 'Hombros', d: 'Cruza un brazo por delante del pecho y sujétalo con el otro. Cambia a la mitad.', t: 40 },
  { n: 'Pecho', d: 'Manos entrelazadas a la espalda, abre el pecho y respira hondo.', t: 30 },
  { n: 'Espalda', d: 'Manos entrelazadas delante, empuja hacia fuera y redondea la espalda.', t: 30 },
  { n: 'Cuádriceps', d: 'De pie, lleva el talón al glúteo. Cambia de pierna a la mitad.', t: 50 },
  { n: 'Isquiotibiales', d: 'Pierna estirada sobre un escalón, inclínate con la espalda recta. Cambia a la mitad.', t: 50 },
  { n: 'Gemelos', d: 'Manos en la pared, una pierna atrás con el talón en el suelo. Cambia a la mitad.', t: 50 },
  { n: 'Cadera', d: 'Zancada baja con la rodilla de atrás en el suelo, empuja la cadera adelante. Cambia a la mitad.', t: 60 },
  { n: 'Glúteo', d: 'Tumbado, cruza un tobillo sobre la rodilla contraria y tira del muslo. Cambia a la mitad.', t: 60 },
  { n: 'Postura del niño', d: 'De rodillas, siéntate sobre los talones y estira los brazos. Respira.', t: 45 },
];
const RUN = [
  { title: 'Andar y correr', sub: '8 × (1 min corriendo + 2 andando)', reps: 8, on: 60, off: 120 },
  { title: 'Intervalos de carrera', sub: '6 × (3 min corriendo + 1 andando)', reps: 6, on: 180, off: 60 },
  { title: 'Carrera continua', sub: '25 min a ritmo cómodo', reps: 1, on: 1500, off: 0 },
  { title: 'Carrera con cambios', sub: '5 × (4 min a ritmo vivo + 2 suave)', reps: 5, on: 240, off: 120 },
];
const KINDS = {
  walk: { t: 'Marcha', sub: 'Caminata de 45 min o más con Avanzada', ico: '⛰' },
  yoga: { t: 'Yoga', sub: 'Sesión guiada · unos 12 min', ico: '☯' },
  stretch: { t: 'Estiramientos', sub: 'Sesión guiada · unos 8 min', ico: '〰' },
  run: { t: 'Carrera', sub: 'Sesión guiada con avisos', ico: '»' },
  bike: { t: 'Bici', sub: 'Salida de 45 a 90 min', ico: '◎' },
  rest: { t: 'Descanso', sub: 'Recuperar', ico: '·' },
};
const ACTS = { yoga: 'Yoga', estiramientos: 'Estiramientos', correr: 'Salir a correr', bici: 'Bici' };
const GOALS = { grasa: 'Perder grasa', fuerza: 'Ganar fuerza', resistencia: 'Más resistencia', forma: 'Ponerme en forma' };
const LEVELS = { 0: 'Empiezo de cero', 1: 'Hago algo de deporte', 2: 'Estoy en forma' };
const EQUIP = { banda: 'Banda elástica', mochila: 'Mochila con peso', mancuernas: 'Mancuernas', barra: 'Barra de dominadas', comba: 'Comba', banco: 'Banco o silla firme' };
const HEALTH = [
  ['heart', '¿Algún médico te ha dicho que tienes un problema de corazón o de tensión?'],
  ['chest', '¿Notas dolor en el pecho al hacer esfuerzo o en reposo?'],
  ['dizzy', '¿Pierdes el equilibrio por mareos o has perdido el conocimiento alguna vez?'],
  ['joint', '¿Tienes alguna lesión o problema de huesos o articulaciones que empeore con el ejercicio?'],
  ['meds', '¿Tomas medicación para el corazón o la tensión, o hay otro motivo médico para no hacer ejercicio?'],
];
const RANKS = [[0, 'Recluta'], [5, 'Soldado'], [15, 'Cabo'], [30, 'Cabo primero'], [50, 'Sargento'], [80, 'Sargento primero'], [120, 'Brigada'], [170, 'Subteniente'], [230, 'Teniente']];
const GYM = {
  A: [['Sentadilla con barra o multipower', 'legs'], ['Press de banca', 'push'], ['Remo con barra', 'pull'], ['Press militar con mancuernas', 'push'], ['Plancha', 'core']],
  B: [['Peso muerto rumano', 'hinge'], ['Jalón al pecho', 'pull'], ['Press inclinado con mancuernas', 'push'], ['Prensa de piernas', 'legs'], ['Elevaciones de piernas colgado', 'core']],
};

// ------------------------------------------------------------------ datos del usuario
let D = null; let userName = '';
const blank = () => ({ v: 1, updatedAt: 0, profile: null, levels: {}, bonus: {}, week: null, log: [], weights: [], records: {}, gym: { table: 'A', custom: [], loads: {} }, rancho: null });
const dataKey = () => 'data.' + (session?.user?.id || 'x');
let saveT = null, saving = false;
function save(remote = true) {
  D.updatedAt = Date.now(); store.set(dataKey(), D);
  if (!remote) return;
  clearTimeout(saveT); saveT = setTimeout(pushCloud, 1200);
}
async function pushCloud() {
  if (saving) { saveT = setTimeout(pushCloud, 1500); return; }
  saving = true;
  try { await cloud.save(D); store.set('pending', null); } catch { store.set('pending', true); }
  saving = false;
}
async function pullCloud() {
  const local = store.get(dataKey(), null);
  try {
    const r = await cloud.load(); userName = r.name || userName;
    const remote = r.data;
    D = Object.assign(blank(), (remote && (!local || (remote.updatedAt || 0) >= (local.updatedAt || 0))) ? remote : local || {});
    if (local && (!remote || (local.updatedAt || 0) > (remote.updatedAt || 0))) pushCloud();
  } catch { D = Object.assign(blank(), local || {}); }
  store.set(dataKey(), D);
}

// ------------------------------------------------------------------ el plan
const ladderFor = p => {
  const eq = D.profile?.equip || [], soft = !!D.profile?.soft;
  return LADDERS[p].filter(x => (!x.eq || eq.includes(x.eq)) && !(soft && x.jump));
};
function exFor(p) {
  const L = ladderFor(p); const lv = clamp(D.levels[p] ?? 0, 0, L.length - 1);
  const x = L[lv]; const bonus = D.bonus[p] || 0;
  return Object.assign({ p }, x, x.r ? { r: x.r + bonus } : { t: x.t + bonus * 5 });
}
function presc() {
  const g = D.profile.goal;
  if (g === 'grasa') return { mode: 'circuit', work: 40, rest: 20, roundRest: 60 };
  if (g === 'resistencia') return { mode: 'circuit', work: 45, rest: 15, roundRest: 60 };
  if (g === 'fuerza') return { mode: 'sets', rest: 75 };
  return { mode: 'sets', rest: 60 };
}
function buildFlow(kind) {
  const steps = [];
  if (kind === 'yoga' || kind === 'stretch') {
    const L = kind === 'yoga' ? YOGA : STRETCH;
    L.forEach(x => steps.push({ phase: kind === 'yoga' ? 'Yoga' : 'Estiramientos', n: x.n, d: x.d, t: x.t }));
    return { variant: kind, kind, title: KINDS[kind].t, sub: kind === 'yoga' ? 'Movilidad, equilibrio y respiración' : 'Todo el cuerpo, de arriba abajo', exs: L, steps, mode: 'flow', secs: steps.reduce((a, s) => a + s.t, 0) };
  }
  const r = RUN[clamp(D.levels.run ?? 0, 0, RUN.length - 1)];
  steps.push({ phase: 'Calentamiento', n: 'Andar a paso vivo', d: 'Ve soltando piernas y brazos.', t: 300 });
  for (let i = 1; i <= r.reps; i++) {
    steps.push({ phase: r.reps > 1 ? `Bloque ${i} de ${r.reps}` : 'Carrera', n: r.reps > 1 && r.on <= 240 && r.title.includes('cambios') ? 'Ritmo vivo' : 'Corre', d: 'Ritmo en el que puedas hablar a frases cortas.', t: r.on });
    if (r.off) steps.push({ phase: `Bloque ${i} de ${r.reps}`, n: r.title.includes('cambios') ? 'Trote suave' : 'Anda', d: 'Recupera el aliento sin pararte.', t: r.off });
  }
  steps.push({ phase: 'Vuelta a la calma', n: 'Andar suave', d: 'Baja pulsaciones poco a poco.', t: 240 });
  STRETCH.slice(4, 7).forEach(x => steps.push({ phase: 'Estiramientos', n: x.n, d: x.d, t: x.t }));
  return { variant: 'run', kind: 'run', title: r.title, sub: r.sub, exs: [], steps, mode: 'flow', secs: steps.reduce((a, s) => a + s.t, 0) };
}
function buildSession(variant) {
  if (['yoga', 'stretch', 'run'].includes(variant)) return buildFlow(variant);
  const v = VARIANTS[variant] || VARIANTS.A; const P = presc();
  const exs = v.p.map(exFor);
  const main = Math.max(8, (D.profile.minutes || 30) - 7) * 60;
  const steps = [];
  const add = (phase, x, extra = {}) => steps.push(Object.assign({ phase, n: x.n, d: x.d, t: x.t, r: x.r }, extra));
  WARMUP.forEach(x => add('Calentamiento', x));
  let rounds, sets;
  if (P.mode === 'circuit') {
    const rt = exs.length * (P.work + P.rest) + P.roundRest;
    rounds = clamp(Math.round(main / rt), 2, 6);
    for (let i = 1; i <= rounds; i++) {
      exs.forEach((x, k) => {
        add(`Ronda ${i} de ${rounds}`, x, { t: P.work, r: undefined, p: x.p });
        if (k < exs.length - 1) steps.push({ rest: P.rest });
      });
      if (i < rounds) steps.push({ rest: P.roundRest, long: 1 });
    }
  } else {
    sets = clamp(Math.round(main / (exs.length * (45 + P.rest))), 2, 5);
    exs.forEach((x, k) => {
      for (let s = 1; s <= sets; s++) {
        add(`${x.n} · serie ${s} de ${sets}`, x, { p: x.p });
        if (!(k === exs.length - 1 && s === sets)) steps.push({ rest: P.rest });
      }
    });
  }
  COOLDOWN.forEach(x => add('Vuelta a la calma', x));
  steps.forEach((s, i) => { if (s.phase && s.phase.includes('serie')) s.phase = s.phase.replace(/^.* · /, ''); });
  const secs = steps.reduce((a, s) => a + (s.rest || s.t || (s.r ? s.r * 3 + 5 : 0)), 0);
  return { variant, title: v.title, sub: v.sub, exs, steps, rounds, sets, mode: P.mode, P, secs };
}
const TRAIN_DAYS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
function newWeek(start) {
  const n = clamp(D.profile.days || 3, 2, 6); const td = TRAIN_DAYS[n];
  const vs = n <= 2 ? ['F', 'F'] : ['A', 'B'];
  let k = (D.week && D.week.lastVariant === 'A') ? 1 : 0;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(start, i);
    if (td.includes(i)) days.push({ date, kind: 'train', variant: vs[(k++) % vs.length], done: false });
    else days.push({ date, kind: 'rest', done: false });
  }
  // días libres (primero el fin de semana): marcha con Avanzada, bici, carrera, yoga y estiramientos; siempre queda un descanso
  const acts = D.profile.acts || ['yoga', 'estiramientos'];
  const free = days.map((d, i) => d.kind === 'rest' ? i : -1).filter(i => i >= 0).sort((a, b) => b - a);
  const queue = ['walk', ...(acts.includes('bici') ? ['bike'] : []), ...(acts.includes('correr') ? ['run'] : []), ...(acts.includes('yoga') ? ['yoga'] : [])];
  const usable = free.slice(0, Math.max(0, free.length - 1));
  usable.forEach((i, k) => { if (queue[k]) days[i].kind = queue[k]; else if (acts.includes('estiramientos')) days[i].kind = 'stretch'; });
  // el día de descanso que queda se aprovecha para algo suave: yoga si no ha cabido, o estiramientos
  const keep = free[free.length - 1];
  if (keep != null) { if (queue.slice(usable.length).includes('yoga')) days[keep].kind = 'yoga'; else if (acts.includes('estiramientos')) days[keep].kind = 'stretch'; }
  D.week = { start, days, lastVariant: days.filter(d => d.variant).slice(-1)[0]?.variant || 'A' };
}
function ensureWeek() {
  const m = mondayOf(todayIso());
  if (!D.week || D.week.start !== m) { newWeek(m); save(); }
}
const todayPlan = () => D.week?.days.find(d => d.date === todayIso());

// ------------------------------------------------------------------ cálculos
function targets() {
  const p = D.profile; if (!p || !p.weight || !p.height || !p.age || !p.sex) return null;
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'h' ? 5 : -161);
  const act = 1.3 + 0.05 * (p.days || 3);
  const adj = p.goal === 'grasa' ? 0.85 : p.goal === 'fuerza' ? 1.05 : 1;
  const kcal = Math.round(bmr * act * adj / 50) * 50;
  const protein = Math.round(p.weight * (p.goal === 'fuerza' ? 1.8 : p.goal === 'grasa' ? 1.7 : 1.4) / 5) * 5;
  return { kcal, protein };
}
const totalSessions = () => D.log.length;
function rank() {
  const n = totalSessions(); let i = 0;
  RANKS.forEach((r, k) => { if (n >= r[0]) i = k; });
  const next = RANKS[i + 1];
  return { name: RANKS[i][1], n, next: next ? next[1] : null, need: next ? next[0] : null, from: RANKS[i][0] };
}
const isTrain = l => l.kind === 'train' || l.kind === 'gym';
function weekCount(kind) { const s = D.week?.start; return D.log.filter(l => l.d >= s && (!kind || (kind === 'train' ? isTrain(l) : kind === 'act' ? !isTrain(l) && l.kind !== 'walk' : l.kind === kind))).length; }
function streakWeeks() {
  let n = 0; let w = mondayOf(todayIso());
  if (weekCount('train') < (D.profile?.days || 3)) w = addDays(w, -7);
  for (;;) {
    const e = addDays(w, 7);
    const c = D.log.filter(l => l.d >= w && l.d < e && isTrain(l)).length;
    if (c >= Math.min(2, D.profile?.days || 2)) { n++; w = addDays(w, -7); } else break;
    if (n > 200) break;
  }
  return n;
}

// ------------------------------------------------------------------ interfaz común
let toastT;
function toast(msg, ms = 2600) { const t = $('toast'); clearTimeout(toastT); t.textContent = msg; t.hidden = false; toastT = setTimeout(() => (t.hidden = true), ms); }
let sheetClose = null;
function openSheet(html, onClose) { $('sheetBody').innerHTML = html; $('sheet').hidden = false; sheetClose = onClose || null; $('sheet').querySelector('.sheet-card').scrollTop = 0; document.body.style.overflow = 'hidden'; return $('sheetBody'); }
function closeSheet() { if ($('sheet').hidden) return; $('sheet').hidden = true; document.body.style.overflow = ''; const f = sheetClose; sheetClose = null; if (f) f(); }
$('sheetX').onclick = closeSheet;
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
const LOGO = '<svg width="26" height="29" viewBox="0 0 200 220" aria-hidden="true"><path d="M30,20 H170 V118 L100,208 L30,118 Z" fill="#071230"/><polyline points="62,78 100,44 138,78" fill="none" stroke="#C8975A" stroke-width="16"/><polyline points="62,110 100,76 138,110" fill="none" stroke="#fff" stroke-width="16"/><polyline points="62,142 100,108 138,142" fill="none" stroke="#fff" stroke-width="16"/></svg>';
const sarge = text => `<div class="sarge"><div class="badge">${LOGO}</div><div><div class="eyebrow">El Sargento</div><q>${esc(text)}</q></div></div>`;
function chipsHtml(name, opts, sel, multi) {
  return `<div class="chips" data-name="${name}" data-multi="${multi ? 1 : ''}">${Object.entries(opts).map(([k, v]) =>
    `<button type="button" class="chip${(multi ? (sel || []).includes(k) : String(sel) === String(k)) ? ' on' : ''}" data-v="${esc(k)}" aria-pressed="${(multi ? (sel || []).includes(k) : String(sel) === String(k))}">${esc(v)}</button>`).join('')}</div>`;
}
function wireChips(root) {
  root.querySelectorAll('.chips').forEach(c => c.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    if (!c.dataset.multi) c.querySelectorAll('.chip').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
    b.classList.toggle('on', c.dataset.multi ? !b.classList.contains('on') : true); b.setAttribute('aria-pressed', b.classList.contains('on'));
  }));
}
const chipVal = (root, name) => { const c = root.querySelector(`.chips[data-name="${name}"]`); const on = [...c.querySelectorAll('.chip.on')].map(b => b.dataset.v); return c.dataset.multi ? on : on[0]; };

// ------------------------------------------------------------------ alta
function onboarding(edit) {
  const p = D.profile || { goal: 'forma', level: 0, days: 3, minutes: 30, equip: [], health: {} };
  const b = openSheet(`
    <div class="eyebrow">${edit ? 'Tu perfil' : 'Alta en Instrucción'}</div>
    <h2>${edit ? 'Cambia lo que quieras' : 'Antes de empezar, el Sargento necesita conocerte'}</h2>
    <div class="field"><label>¿Qué buscas?</label>${chipsHtml('goal', GOALS, p.goal)}</div>
    <div class="field"><label>¿Cómo estás ahora?</label>${chipsHtml('level', LEVELS, p.level)}</div>
    <div class="field"><label>Días a la semana</label>${chipsHtml('days', { 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' }, p.days)}</div>
    <div class="field"><label>Minutos por sesión</label>${chipsHtml('minutes', { 15: '15', 20: '20', 30: '30', 45: '45', 60: '60' }, p.minutes)}</div>
    <div class="field"><label>Además de la instrucción, ¿qué más quieres hacer?</label>${chipsHtml('acts', ACTS, p.acts || ['yoga', 'estiramientos'], true)}</div>
    <div class="field"><label>Material que tienes (si no tienes nada, no marques ninguno)</label>${chipsHtml('equip', EQUIP, p.equip, true)}</div>
    <div class="field"><label>Para calcular lo que debes comer (opcional)</label>
      <div class="grid2">
        <div class="field"><label for="oSex">Sexo</label><select id="oSex"><option value="">—</option><option value="h"${p.sex === 'h' ? ' selected' : ''}>Hombre</option><option value="m"${p.sex === 'm' ? ' selected' : ''}>Mujer</option></select></div>
        <div class="field"><label for="oAge">Edad</label><input id="oAge" type="number" inputmode="numeric" min="14" max="99" value="${p.age || ''}"></div>
        <div class="field"><label for="oH">Altura (cm)</label><input id="oH" type="number" inputmode="numeric" min="120" max="230" value="${p.height || ''}"></div>
        <div class="field"><label for="oW">Peso (kg)</label><input id="oW" type="number" inputmode="decimal" step="0.1" min="30" max="250" value="${p.weight || ''}"></div>
      </div></div>
    <div class="field"><label>Cuestionario de salud</label>
      ${HEALTH.map(([k, q]) => `<div class="qa"><span>${esc(q)}</span>${chipsHtml('h_' + k, { no: 'No', si: 'Sí' }, p.health?.[k] ? 'si' : 'no')}</div>`).join('')}
    </div>
    <button class="btn primary wide" id="oOk">${edit ? 'Guardar y rehacer el plan' : 'Preparar mi instrucción'}</button>`);
  b.querySelectorAll('.qa .chips').forEach(c => c.classList.add('yn'));
  wireChips(b);
  b.querySelector('#oOk').onclick = () => {
    const health = {}; HEALTH.forEach(([k]) => { health[k] = chipVal(b, 'h_' + k) === 'si'; });
    const np = {
      goal: chipVal(b, 'goal') || 'forma', level: +chipVal(b, 'level') || 0, days: +chipVal(b, 'days') || 3, minutes: +chipVal(b, 'minutes') || 30,
      equip: chipVal(b, 'equip'), acts: chipVal(b, 'acts'), sex: b.querySelector('#oSex').value, age: +b.querySelector('#oAge').value || null,
      height: +b.querySelector('#oH').value || null, weight: +b.querySelector('#oW').value || null, health,
      soft: Object.values(health).some(Boolean), voice: p.voice !== false, createdAt: p.createdAt || Date.now(),
    };
    const first = !D.profile;
    D.profile = np;
    if (first || np.level !== p.level) Object.keys(LADDERS).forEach(k => { D.levels[k] = clamp(np.level, 0, ladderFor(k).length - 1); });
    if (np.weight && (!D.weights.length || D.weights[D.weights.length - 1].kg !== np.weight)) D.weights.push({ d: todayIso(), kg: np.weight });
    const t = targets(); D.rancho = t ? Object.assign({ goal: np.goal }, t) : null;
    newWeek(mondayOf(todayIso())); save();
    sheetClose = null; closeSheet(); render();
    if (np.soft) healthNote(); else toast('Plan listo. A la orden ✓');
  };
}
function healthNote() {
  openSheet(`<h2>Primero, el médico</h2><div class="note">Has marcado alguna respuesta del cuestionario de salud. Antes de empezar, consulta con tu médico si puedes hacer ejercicio y con qué intensidad.</div>
    <p>Mientras tanto, el Sargento te prepara un plan suave: sin saltos y con ejercicios de menos impacto. Si algo te duele o te marea, para.</p>
    <button class="btn primary wide" id="hOk">Entendido</button>`).querySelector('#hOk').onclick = closeSheet;
}

// ------------------------------------------------------------------ vistas
let tab = store.get('tab', 'hoy');
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; store.set('tab', tab); render(); window.scrollTo(0, 0); });
function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('meBtn').textContent = (userName || session?.user?.email || '?').trim().slice(0, 2).toUpperCase();
  if (!D.profile) { $('view').innerHTML = `<div class="card">${sarge('Recluta, antes de nada tengo que conocerte. Son dos minutos.')}<button class="btn primary wide" id="goOn">Empezar el alta</button></div>`; $('goOn').onclick = () => onboarding(); return; }
  ensureWeek();
  ({ hoy: viewToday, semana: viewWeek, gym: viewGym, progreso: viewProgress }[tab] || viewToday)();
}
const variantOf = d => VARIANTS[d.variant] || VARIANTS.A;
function dayLabel(d) { return d.kind === 'train' ? variantOf(d).title : (KINDS[d.kind] || KINDS.rest).t; }
const logLabel = l => l.kind === 'gym' ? 'Gimnasio · tabla ' + l.v : l.kind === 'train' ? (VARIANTS[l.v]?.title || 'Instrucción') : (KINDS[l.kind]?.t || 'Actividad') + (l.km ? ` · ${l.km} km` : '');

function viewToday() {
  const d = todayPlan(); const r = rank(); const t = D.rancho;
  const name = (userName || '').split(' ')[0];
  let main = '';
  if (d.kind === 'train') {
    const s = buildSession(d.variant);
    const msg = d.done ? `Instrucción de hoy cumplida${name ? ', ' + name : ''}. Así se hace. Descansa y come bien.` : `${name ? name + ', te' : 'Te'} he preparado la instrucción de hoy. ${Math.round(s.secs / 60)} minutos. Sin excusas.`;
    main = `<div class="card navy">${sarge(msg)}</div>
      <div class="card"><div class="between"><div><div class="eyebrow">Hoy · ${esc(s.title)}</div><h2>${esc(s.sub)}</h2></div>${d.done ? '<span class="pill ok">Hecho ✓</span>' : `<span class="pill gold">${Math.round(s.secs / 60)} min</span>`}</div>
      <p class="soft small">${s.mode === 'circuit' ? `Circuito: ${s.rounds} rondas de ${s.P.work} s de trabajo y ${s.P.rest} s de descanso.` : `${s.sets} series de cada ejercicio, ${s.P.rest} s de descanso entre series.`}</p>
      <ul class="exlist">${s.exs.map(x => `<li><span>${esc(x.n)}</span><span>${x.r ? (s.mode === 'circuit' ? s.P.work + ' s' : x.r + ' reps') : (s.mode === 'circuit' ? s.P.work : x.t) + ' s'}</span></li>`).join('')}</ul>
      <button class="btn ${d.done ? 'ghost' : 'primary'} wide" id="goTrain">${d.done ? 'Repetir la sesión' : 'Empezar la instrucción'}</button></div>`;
  } else if (d.kind === 'walk') {
    main = `<div class="card navy">${sarge(d.done ? 'Marcha cumplida. Las piernas lo agradecerán mañana.' : 'Hoy toca marcha. Mínimo 45 minutos a buen paso, y si es por el monte, mejor.')}</div>
      <div class="card"><div class="eyebrow">Hoy · Marcha</div><h2>Caminata con Avanzada</h2>
      <p class="soft">Busca una ruta en Avanzada y sal a caminar. Cuenta como entrenamiento.</p>
      <div class="actions"><a class="btn gold" href="${AVANZADA_URL}" target="_blank" rel="noopener">Abrir Avanzada</a>${d.done ? '<span class="pill ok">Hecho ✓</span>' : '<button class="btn primary" id="walkDone">He hecho la marcha</button>'}</div></div>`;
  } else if (['yoga', 'stretch', 'run'].includes(d.kind)) {
    const s = buildFlow(d.kind);
    const msg = d.done ? 'Cumplido. Así se forja un soldado.' : d.kind === 'run' ? 'Hoy toca correr. Zapatillas puestas y a la calle: yo te voy avisando de cuándo correr y cuándo andar.' : d.kind === 'yoga' ? 'Hoy toca yoga. Un buen soldado también sabe respirar y moverse con control.' : 'Hoy toca estirar. Ocho minutos y tu cuerpo te lo agradece.';
    main = `<div class="card navy">${sarge(msg)}</div>
      <div class="card"><div class="between"><div><div class="eyebrow">Hoy · ${esc(KINDS[d.kind].t)}</div><h2>${esc(s.title)}</h2></div>${d.done ? '<span class="pill ok">Hecho ✓</span>' : `<span class="pill gold">${Math.round(s.secs / 60)} min</span>`}</div>
      <p class="soft">${esc(s.sub)}</p>
      <button class="btn ${d.done ? 'ghost' : 'primary'} wide" id="goFlow">${d.done ? 'Repetir' : 'Empezar'}</button></div>`;
  } else if (d.kind === 'bike') {
    main = `<div class="card navy">${sarge(d.done ? 'Salida en bici cumplida. Buen trabajo.' : 'Hoy toca bici. Entre 45 y 90 minutos a ritmo cómodo; si hay cuestas, mejor. Casco puesto.')}</div>
      <div class="card"><div class="eyebrow">Hoy · Bici</div><h2>Salida en bici</h2>
      ${d.done ? '<span class="pill ok">Hecho ✓</span>' : bikeForm()}</div>`;
  } else {
    const next = D.week.days.find(x => x.date > d.date && x.kind === 'train');
    main = `<div class="card navy">${sarge('Hoy descanso. Descansar también es parte de la instrucción. Estira un poco y bebe agua.')}</div>
      <div class="card"><div class="eyebrow">Hoy · Descanso</div><h2>Recupera</h2><p class="soft">${next ? `La próxima instrucción es el ${DAYS_L[D.week.days.indexOf(next)]}.` : 'Esta semana ya no quedan sesiones.'}</p>
      <div class="actions"><button class="btn ghost" id="extra">Quiero hacer algo igualmente</button></div></div>`;
  }
  const goal = D.profile.days; const done = weekCount('train'); const walks = weekCount('walk');
  const walkGoal = D.week.days.filter(x => x.kind === 'walk').length;
  const actGoal = D.week.days.filter(x => ['yoga', 'stretch', 'run', 'bike'].includes(x.kind)).length; const acts = weekCount('act');
  $('view').innerHTML = main + `
    <div class="card"><div class="eyebrow">Misión de la semana</div>
      <div class="between"><span>${goal} sesiones de instrucción</span><b>${Math.min(done, goal)} / ${goal}</b></div><div class="bar"><i style="width:${Math.min(100, done / goal * 100)}%"></i></div>
      <div class="between"><span>${walkGoal} ${walkGoal === 1 ? 'marcha' : 'marchas'} con Avanzada</span><b>${Math.min(walks, walkGoal)} / ${walkGoal}</b></div><div class="bar"><i style="width:${walkGoal ? Math.min(100, walks / walkGoal * 100) : 0}%"></i></div>
      ${actGoal ? `<div class="between"><span>${actGoal} de yoga, estiramientos, carrera o bici</span><b>${Math.min(acts, actGoal)} / ${actGoal}</b></div><div class="bar"><i style="width:${Math.min(100, acts / actGoal * 100)}%"></i></div>` : ''}</div>
    <div class="card"><div class="between"><div><div class="eyebrow">Tu rango</div><h2>${esc(r.name)}</h2></div><span class="pill gold">${r.n} sesiones</span></div>
      ${r.next ? `<p class="soft small">Te faltan ${r.need - r.n} para ${esc(r.next)}.</p><div class="bar"><i style="width:${(r.n - r.from) / (r.need - r.from) * 100}%"></i></div>` : '<p class="soft small">Rango máximo. Respeto.</p>'}</div>
    <div class="card"><div class="eyebrow">El rancho · comida</div>
      ${t ? `<h2>~${t.kcal.toLocaleString('es-ES')} kcal al día</h2><p class="soft">Con unos ${t.protein} g de proteína, para tu objetivo de ${esc(GOALS[D.profile.goal].toLowerCase())}. Es orientativo.</p>`
        : '<p class="soft">Pon tu edad, altura y peso en tu perfil y te calculo cuánto comer.</p>'}
      <p class="soft small">Pronto Rancho te preguntará si quieres los menús acordes a Instrucción.</p>
      <div class="actions"><a class="btn gold" href="${RANCHO_URL}" target="_blank" rel="noopener">Abrir Rancho</a>${t ? '' : '<button class="btn ghost" id="toProf">Completar perfil</button>'}</div></div>`;
  $('goTrain')?.addEventListener('click', () => startSession(d.variant, d));
  $('goFlow')?.addEventListener('click', () => startSession(d.kind, d));
  wireBike(d);
  $('walkDone')?.addEventListener('click', () => logWalk(d));
  $('extra')?.addEventListener('click', () => pickExtra());
  $('toProf')?.addEventListener('click', () => onboarding(true));
}
function pickExtra() {
  const b = openSheet(`<h2>Sesión extra</h2><p class="soft">Elige qué quieres trabajar hoy.</p>
    ${Object.entries(VARIANTS).map(([k, v]) => `<button class="day" data-v="${k}"><div class="ico">▲</div><div class="what">${esc(v.title)}<small>${esc(v.sub)}</small></div></button>`).join('')}
    ${['yoga', 'stretch', 'run'].map(k => `<button class="day" data-v="${k}"><div class="ico">${KINDS[k].ico}</div><div class="what">${esc(KINDS[k].t)}<small>${esc(buildFlow(k).sub)}</small></div></button>`).join('')}
    <button class="day" data-v="bike"><div class="ico">◎</div><div class="what">Bici<small>Apuntar una salida</small></div></button>
    <button class="day" data-v="walk"><div class="ico">⛰</div><div class="what">Marcha<small>Apuntar una caminata</small></div></button>`);
  b.querySelectorAll('[data-v]').forEach(x => x.onclick = () => { closeSheet(); const v = x.dataset.v;
    if (v === 'bike' || v === 'walk') return logActivitySheet(v, todayPlan()?.kind === v ? todayPlan() : null);
    startSession(v, todayPlan()?.kind === v ? todayPlan() : null); });
}
function bikeForm() { return `<div class="grid2"><div class="field"><label for="bMin">Minutos</label><input id="bMin" type="number" inputmode="numeric" min="5" max="600" value="60"></div><div class="field"><label for="bKm">Kilómetros</label><input id="bKm" type="number" inputmode="decimal" step="0.1" min="0" max="400"></div></div><button class="btn primary wide" id="bOk">He hecho la salida</button>`; }
function wireBike(d) { const ok = document.getElementById('bOk'); if (!ok) return; ok.onclick = () => saveActivity('bike', +document.getElementById('bMin').value || 60, parseFloat(document.getElementById('bKm').value) || null, d); }
function saveActivity(kind, min, km, d) {
  D.log.push(Object.assign({ d: todayIso(), kind, min }, km ? { km } : {})); D.log = D.log.slice(-300);
  if (d) d.done = true; save(); closeSheet(); render(); toast((KINDS[kind]?.t || 'Actividad') + ' anotada ✓');
}
function logActivitySheet(kind, d) {
  const b = openSheet(`<h2>Apuntar ${kind === 'bike' ? 'salida en bici' : 'marcha'}</h2>${bikeForm().replace('He hecho la salida', 'Guardar')}`);
  if (kind === 'walk') b.querySelector('#bMin').value = 45;
  b.querySelector('#bOk').onclick = () => saveActivity(kind, +b.querySelector('#bMin').value || 45, parseFloat(b.querySelector('#bKm').value) || null, d);
}
function logWalk(d, min = 45) {
  D.log.push({ d: todayIso(), kind: 'walk', min }); if (d) d.done = true;
  D.log = D.log.slice(-300); save(); render(); toast('Marcha anotada ✓');
}

function viewWeek() {
  const today = todayIso();
  $('view').innerHTML = `<div class="card navy">${sarge(`Esta es tu semana: ${D.profile.days} instrucciones, marcha con Avanzada y ${(D.profile.acts || []).length ? 'tus actividades' : 'descanso'}. Toca un día para verlo o cambiarlo.`)}</div>
    <div class="week">${D.week.days.map((d, i) => {
      const s = d.kind === 'train' ? buildSession(d.variant) : null;
      return `<button class="day${d.date === today ? ' today' : ''}" data-i="${i}">
        <div class="dn">${DAYS[i]}<small>${+d.date.slice(8)}</small></div>
        <div class="what">${esc(dayLabel(d))}<small>${d.kind === 'train' ? esc(variantOf(d).sub) + ' · ' + Math.round(s.secs / 60) + ' min' : d.kind === 'run' ? esc(buildFlow('run').sub) : esc((KINDS[d.kind] || KINDS.rest).sub)}</small></div>
        <div class="ico${d.done ? ' done' : ''}">${d.done ? '✓' : d.kind === 'train' ? '▲' : (KINDS[d.kind] || KINDS.rest).ico}</div></button>`;
    }).join('')}</div>
    <div class="card"><h3>¿Te cambia la semana?</h3><p class="soft small">Rehaz el plan si cambias los días o el material. Lo ya hecho se queda.</p>
      <div class="actions"><button class="btn ghost" id="redo">Rehacer la semana</button><button class="btn ghost" id="prof">Mi perfil</button></div></div>`;
  $('view').querySelectorAll('.day').forEach(b => b.onclick = () => dayDetail(D.week.days[+b.dataset.i], +b.dataset.i));
  $('redo').onclick = () => { const done = D.week.days.filter(d => d.done).map(d => d.date); newWeek(D.week.start); D.week.days.forEach(d => { if (done.includes(d.date)) d.done = true; }); save(); render(); toast('Semana rehecha'); };
  $('prof').onclick = () => onboarding(true);
}
function dayDetail(d, i) {
  if (d.kind !== 'train') {
    const b = openSheet(`<div class="eyebrow">${DAYS_L[i]} ${+d.date.slice(8)}</div><h2>${esc(dayLabel(d))}</h2>
      <p class="soft">${d.kind === 'walk' ? 'Caminata de 45 minutos o más. Elige la ruta en Avanzada.' : d.kind === 'run' ? esc(buildFlow('run').title + ': ' + buildFlow('run').sub) : d.kind === 'rest' ? 'Día de descanso. Puedes estirar o dar un paseo tranquilo.' : esc(KINDS[d.kind].sub)}</p>
      <div class="actions">${d.kind === 'walk' && !d.done && d.date <= todayIso() ? '<button class="btn primary" id="w">He hecho la marcha</button>' : ''}${['yoga', 'stretch', 'run'].includes(d.kind) ? '<button class="btn primary" id="go">Empezar</button>' : ''}</div>
      <label>Cambiar este día por</label>
      <div class="chips">${[['train', 'Instrucción'], ['walk', 'Marcha'], ['run', 'Carrera'], ['bike', 'Bici'], ['yoga', 'Yoga'], ['stretch', 'Estiramientos'], ['rest', 'Descanso']].filter(([k]) => k !== d.kind).map(([k, v]) => `<button class="chip" data-k="${k}">${v}</button>`).join('')}</div>`);
    b.querySelector('#w')?.addEventListener('click', () => { closeSheet(); logWalk(d); });
    b.querySelector('#go')?.addEventListener('click', () => { closeSheet(); startSession(d.kind, d); });
    b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { d.kind = x.dataset.k; if (d.kind === 'train') d.variant = d.variant || 'A'; save(); closeSheet(); render(); });
    return;
  }
  const s = buildSession(d.variant);
  const b = openSheet(`<div class="eyebrow">${DAYS_L[i]} ${+d.date.slice(8)} · ${Math.round(s.secs / 60)} min</div><h2>${esc(s.title)}: ${esc(s.sub)}</h2>
    <ul class="exlist">${s.exs.map(x => `<li><span><b>${esc(x.n)}</b><br><small class="soft">${esc(x.d)}</small></span><span>${x.r ? x.r + ' reps' : x.t + ' s'}</span></li>`).join('')}</ul>
    <div class="actions"><button class="btn primary" id="go">Empezar</button><button class="btn ghost" id="sw">Cambiar a ${d.variant === 'A' ? 'B' : 'A'}</button><button class="btn ghost" id="rest">Pasar a descanso</button></div>
    <label>O cambiar este día por</label><div class="chips">${[['walk', 'Marcha'], ['run', 'Carrera'], ['bike', 'Bici'], ['yoga', 'Yoga'], ['stretch', 'Estiramientos']].map(([k, v]) => `<button class="chip" data-k="${k}">${v}</button>`).join('')}</div>`);
  b.querySelectorAll('[data-k]').forEach(x => x.onclick = () => { d.kind = x.dataset.k; save(); closeSheet(); render(); });
  b.querySelector('#go').onclick = () => { closeSheet(); startSession(d.variant, d); };
  b.querySelector('#sw').onclick = () => { d.variant = d.variant === 'A' ? 'B' : 'A'; save(); closeSheet(); render(); };
  b.querySelector('#rest').onclick = () => { d.kind = 'rest'; save(); closeSheet(); render(); };
}

// ------------------------------------------------------------------ sesión guiada
let P = null;
let audio = null;
function beep(f = 880, ms = 140) {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(.18, audio.currentTime); g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + ms / 1000); o.start(); o.stop(audio.currentTime + ms / 1000); } catch {}
}
function say(text) {
  if (!D.profile.voice || !('speechSynthesis' in window)) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'es-ES'; u.rate = 1.02; const v = speechSynthesis.getVoices().find(x => /^es(-|_)ES/i.test(x.lang)); if (v) u.voice = v; speechSynthesis.speak(u); } catch {}
}
let wake = null;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
function startSession(variant, day) {
  const s = buildSession(variant);
  P = { s, day, i: 0, left: 0, paused: false, timer: null, started: Date.now() };
  beep(660, 1); keepAwake();
  $('player').hidden = false; document.body.style.overflow = 'hidden';
  say(s.mode === 'flow' ? `${s.title}. Empezamos.` : `Instrucción ${variant === 'F' ? 'completa' : variant}. Empezamos con el calentamiento.`);
  enterStep();
}
function enterStep() {
  clearInterval(P.timer);
  const st = P.s.steps[P.i];
  if (!st) return finishSession();
  P.left = st.rest || st.t || 0;
  if (st.rest) { const nx = P.s.steps[P.i + 1]; say(`Descanso. Después, ${nx ? nx.n : 'terminamos'}.`); }
  else say(st.r ? `${st.n}. ${st.r} repeticiones.` : `${st.n}. ${st.t} segundos.`);
  if (P.left) P.timer = setInterval(tick, 1000);
  drawPlayer();
}
function tick() {
  if (P.paused) return;
  P.left--;
  if (P.left <= 3 && P.left > 0) beep(P.left === 1 ? 990 : 770);
  if (P.left <= 0) { beep(1200, 300); P.i++; return enterStep(); }
  const b = document.querySelector('#pTime'); if (b) b.textContent = clock(P.left);
  const c = document.querySelector('#pArc'); const st = P.s.steps[P.i]; const tot = st.rest || st.t;
  if (c) c.style.strokeDashoffset = String(603 * (1 - P.left / tot));
}
function drawPlayer() {
  const st = P.s.steps[P.i]; const tot = P.s.steps.length;
  const nx = P.s.steps.slice(P.i + 1).find(x => !x.rest);
  const ring = secs => `<div class="ring"><svg viewBox="0 0 210 210"><circle cx="105" cy="105" r="96" fill="none" stroke="#E6E1D5" stroke-width="12"/><circle id="pArc" cx="105" cy="105" r="96" fill="none" stroke="${st.rest ? '#071230' : '#C8975A'}" stroke-width="12" stroke-linecap="round" stroke-dasharray="603" style="stroke-dashoffset:${603 * (1 - P.left / secs)}"/></svg><b id="pTime">${clock(P.left)}</b></div>`;
  $('player').innerHTML = `
    <div class="p-top"><button class="btn ghost" id="pX">Salir</button><span class="pill">${P.i + 1} / ${tot}</span><button class="btn ghost" id="pV" aria-label="Voz">${D.profile.voice ? '🔊' : '🔇'}</button></div>
    <div class="p-prog"><i style="width:${P.i / tot * 100}%"></i></div>
    <div class="p-mid ${st.rest ? 'p-rest' : ''}">
      ${st.rest ? `<div class="p-phase">${st.long ? 'Descanso entre rondas' : 'Descanso'}</div><div class="p-name">Respira</div>${ring(st.rest)}`
        : `<div class="p-phase">${esc(st.phase)}</div><div class="p-name">${esc(st.n)}</div><p class="p-desc">${esc(st.d)}</p>${st.r ? `<div class="reps">${st.r}<small>repeticiones</small></div>` : ring(st.t)}`}
      <div class="p-next">${nx ? 'Después: ' + esc(nx.n) : 'Último ejercicio'}</div>
    </div>
    <div class="p-bot"><button class="btn ghost" id="pB" aria-label="Anterior">◀</button>${st.r && !st.rest ? '<button class="btn primary" id="pDone">Hecho</button>' : `<button class="btn primary" id="pPause">${P.paused ? 'Seguir' : 'Pausa'}</button>`}<button class="btn ghost" id="pN" aria-label="Saltar">▶</button></div>`;
  $('pX').onclick = () => { if (confirm('¿Salir de la instrucción? No se guardará.')) closePlayer(); };
  $('pV').onclick = () => { D.profile.voice = !D.profile.voice; save(); if (!D.profile.voice) speechSynthesis?.cancel(); drawPlayer(); };
  $('pB').onclick = () => { P.i = Math.max(0, P.i - 1); enterStep(); };
  $('pN').onclick = () => { P.i++; enterStep(); };
  $('pDone')?.addEventListener('click', () => { beep(1200, 200); P.i++; enterStep(); });
  $('pPause')?.addEventListener('click', () => { P.paused = !P.paused; drawPlayer(); });
}
function closePlayer() { clearInterval(P?.timer); try { speechSynthesis.cancel(); } catch {} try { wake?.release(); } catch {} $('player').hidden = true; document.body.style.overflow = ''; P = null; }
function finishSession() {
  clearInterval(P.timer);
  const min = Math.max(1, Math.round((Date.now() - P.started) / 60000));
  say(P.s.mode === 'flow' ? 'Terminado. Buen trabajo, soldado.' : 'Instrucción terminada. Buen trabajo, soldado.');
  $('player').innerHTML = `<div class="p-mid"><div class="p-phase">Instrucción terminada</div><div class="p-name">¡Buen trabajo!</div>
    <p class="p-desc">${min} minutos. ¿Cómo te ha ido? El Sargento ajusta la próxima según lo que digas.</p>
    <div class="actions" style="justify-content:center"><button class="btn ghost" data-fb="facil">Fácil</button><button class="btn primary" data-fb="justo">Justo</button><button class="btn ghost" data-fb="duro">Muy duro</button></div></div>`;
  $('player').querySelectorAll('[data-fb]').forEach(b => b.onclick = () => {
    const fb = b.dataset.fb; const s = P.s;
    if (s.mode === 'flow') {
      if (s.kind === 'run') { if (fb === 'facil') D.levels.run = clamp((D.levels.run ?? 0) + 1, 0, RUN.length - 1); if (fb === 'duro') D.levels.run = clamp((D.levels.run ?? 0) - 1, 0, RUN.length - 1); }
      D.log.push({ d: todayIso(), kind: s.kind, min, fb }); D.log = D.log.slice(-300);
      if (P.day) P.day.done = true; save(); closePlayer(); tab = 'hoy'; render(); toast(KINDS[s.kind].t + ' anotado ✓'); return;
    }
    const pats = [...new Set(s.exs.map(x => x.p))];
    pats.forEach(p => {
      const max = ladderFor(p).length - 1;
      if (fb === 'facil') { if ((D.levels[p] ?? 0) < max) { D.levels[p] = (D.levels[p] ?? 0) + 1; D.bonus[p] = 0; } else D.bonus[p] = (D.bonus[p] || 0) + 2; }
      else if (fb === 'justo') { D.bonus[p] = (D.bonus[p] || 0) + 1; if (D.bonus[p] >= 4 && (D.levels[p] ?? 0) < max) { D.levels[p] = (D.levels[p] ?? 0) + 1; D.bonus[p] = 0; } }
      else { if ((D.bonus[p] || 0) > 0) D.bonus[p] = 0; else D.levels[p] = Math.max(0, (D.levels[p] ?? 0) - 1); }
    });
    D.log.push({ d: todayIso(), kind: 'train', v: s.variant, min, fb });
    D.log = D.log.slice(-300);
    if (P.day) P.day.done = true;
    save(); closePlayer(); tab = 'hoy'; render();
    toast(fb === 'facil' ? 'Anotado. La próxima subo el nivel.' : fb === 'duro' ? 'Anotado. La próxima bajo un punto.' : 'Anotado. Seguimos subiendo poco a poco.', 3500);
  });
}

// ------------------------------------------------------------------ gimnasio
function gymPlan(table) {
  const g = D.profile.goal; const strength = g === 'fuerza';
  const rows = table === 'C' ? D.gym.custom.map(x => ({ n: x.n, sets: x.sets, reps: x.reps })) : GYM[table].map(([n, p]) => ({ n, sets: strength ? 5 : 3, reps: p === 'core' ? (n === 'Plancha' ? '40 s' : 12) : strength ? 5 : g === 'grasa' || g === 'resistencia' ? 15 : 10 }));
  return rows.map(r => { const h = D.gym.loads[r.n] || []; const last = h[h.length - 1];
    const sug = last ? (last.ok ? +(last.kg + (last.kg >= 40 ? 2.5 : 1)).toFixed(1) : last.kg) : null;
    return Object.assign(r, { last, sug }); });
}
function viewGym() {
  const t = D.gym.table || 'A'; const rows = gymPlan(t);
  $('view').innerHTML = `<div class="card navy">${sarge('Si hoy vas al gimnasio, aquí tienes la tabla. Apunta el peso y si completaste todas las series: yo te digo cuánto poner la próxima vez.')}</div>
    <div class="card"><div class="chips" id="gT">${[['A', 'Tabla A'], ['B', 'Tabla B'], ['C', 'Mi tabla']].map(([k, v]) => `<button class="chip${k === t ? ' on' : ''}" data-v="${k}">${v}</button>`).join('')}</div>
    ${rows.length ? `<table class="loads"><tbody>${rows.map((r, i) => `<tr><td><b>${esc(r.n)}</b><br><small class="soft">${r.sets} × ${esc(r.reps)}${r.last ? ' · última: ' + r.last.kg + ' kg' : ''}</small></td>
      <td><label class="small soft" for="kg${i}">kg</label><input id="kg${i}" type="number" inputmode="decimal" step="0.5" min="0" placeholder="${r.sug ?? ''}" value="${r.sug ?? ''}"></td>
      <td><label class="small soft" for="ok${i}">Todo</label><br><input id="ok${i}" type="checkbox" checked></td></tr>`).join('')}</tbody></table>
      <button class="btn primary wide" id="gSave">Guardar sesión de gimnasio</button>` : '<p class="soft">Aún no has puesto ejercicios en tu tabla.</p>'}
    ${t === 'C' ? '<button class="btn ghost wide" id="gEdit">Editar mi tabla</button>' : ''}
    <p class="soft small">Si completas todas las series, la próxima vez te propongo subir peso. Si no, repites.</p></div>`;
  $('gT').onclick = e => { const b = e.target.closest('.chip'); if (!b) return; D.gym.table = b.dataset.v; save(false); render(); };
  $('gEdit')?.addEventListener('click', editCustom);
  $('gSave')?.addEventListener('click', () => {
    rows.forEach((r, i) => { const kg = parseFloat($('kg' + i).value); if (!(kg >= 0)) return;
      (D.gym.loads[r.n] = D.gym.loads[r.n] || []).push({ d: todayIso(), kg, ok: $('ok' + i).checked }); D.gym.loads[r.n] = D.gym.loads[r.n].slice(-30); });
    D.log.push({ d: todayIso(), kind: 'gym', v: t, min: 60 }); D.log = D.log.slice(-300);
    const d = todayPlan(); if (d && d.kind === 'train') d.done = true;
    save(); render(); toast('Sesión de gimnasio guardada ✓');
  });
}
function editCustom() {
  const draw = () => {
    const b = openSheet(`<h2>Mi tabla</h2><p class="soft small">Mete la tabla que te ha dado tu monitor y el Sargento te lleva el seguimiento.</p>
      ${D.gym.custom.map((x, i) => `<div class="between"><span><b>${esc(x.n)}</b> · ${x.sets} × ${esc(x.reps)}</span><button class="btn ghost" data-del="${i}" aria-label="Quitar ${esc(x.n)}">Quitar</button></div>`).join('') || '<p class="soft">Vacía.</p>'}
      <div class="field"><label for="cN">Ejercicio</label><input id="cN" maxlength="60" placeholder="Press de banca"></div>
      <div class="grid2"><div class="field"><label for="cS">Series</label><input id="cS" type="number" inputmode="numeric" value="3" min="1" max="10"></div><div class="field"><label for="cR">Repeticiones</label><input id="cR" value="10" maxlength="10"></div></div>
      <button class="btn primary wide" id="cAdd">Añadir</button>`, () => render());
    b.querySelectorAll('[data-del]').forEach(x => x.onclick = () => { D.gym.custom.splice(+x.dataset.del, 1); save(); draw(); });
    b.querySelector('#cAdd').onclick = () => { const n = b.querySelector('#cN').value.trim(); if (!n) return;
      D.gym.custom.push({ n, sets: +b.querySelector('#cS').value || 3, reps: b.querySelector('#cR').value.trim() || '10' }); save(); draw(); };
  };
  draw();
}

// ------------------------------------------------------------------ progreso
function spark(pts) {
  if (pts.length < 2) return '';
  const xs = pts.map(p => p.kg); const lo = Math.min(...xs) - .5, hi = Math.max(...xs) + .5;
  const W = 600, H = 90; const path = pts.map((p, i) => `${i ? 'L' : 'M'}${(i / (pts.length - 1) * (W - 20) + 10).toFixed(1)},${(H - 10 - (p.kg - lo) / (hi - lo) * (H - 20)).toFixed(1)}`).join(' ');
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Evolución del peso"><path d="${path}" fill="none" stroke="#C8975A" stroke-width="3" vector-effect="non-scaling-stroke"/></svg>`;
}
function viewProgress() {
  const r = rank(); const mins = D.log.reduce((a, l) => a + (l.min || 0), 0);
  const w = D.weights.slice(-30); const lastW = w[w.length - 1]; const firstW = w[0];
  const rec = D.records;
  $('view').innerHTML = `
    <div class="card"><div class="between"><div><div class="eyebrow">Rango</div><h2>${esc(r.name)}</h2></div><span class="pill gold">${r.next ? 'Siguiente: ' + esc(r.next) : 'Máximo'}</span></div>
      <div class="stats"><div class="stat"><b>${r.n}</b><small>sesiones</small></div><div class="stat"><b>${Math.round(mins / 60)}</b><small>horas</small></div><div class="stat"><b>${streakWeeks()}</b><small>semanas seguidas</small></div></div></div>
    <div class="card"><div class="between"><div class="eyebrow">Peso</div>${lastW ? `<b>${lastW.kg} kg</b>` : ''}</div>
      ${spark(w)}${firstW && lastW && w.length > 1 ? `<p class="soft small">${(lastW.kg - firstW.kg > 0 ? '+' : '') + (lastW.kg - firstW.kg).toFixed(1)} kg desde el ${+firstW.d.slice(8)}/${+firstW.d.slice(5, 7)}</p>` : ''}
      <div class="row"><input id="wIn" type="number" inputmode="decimal" step="0.1" min="30" max="250" placeholder="Peso de hoy (kg)" aria-label="Peso de hoy en kilos" style="flex:1"><button class="btn primary" id="wAdd">Apuntar</button></div></div>
    <div class="card"><div class="eyebrow">Récords</div>
      <div class="between"><span>Máximo de flexiones seguidas</span><b>${rec.push?.v ?? '—'}</b></div>
      <div class="between"><span>Plancha más larga</span><b>${rec.plank ? rec.plank.v + ' s' : '—'}</b></div>
      <button class="btn ghost" id="rAdd">Apuntar una prueba</button></div>
    <div class="card"><div class="eyebrow">Últimas sesiones</div>
      <ul class="exlist">${D.log.slice(-10).reverse().map(l => `<li><span>${esc(logLabel(l))}</span><span>${+l.d.slice(8)}/${+l.d.slice(5, 7)} · ${l.min} min</span></li>`).join('') || '<li><span class="soft">Todavía nada. Hoy es buen día.</span></li>'}</ul></div>`;
  $('wAdd').onclick = () => { const kg = parseFloat($('wIn').value); if (!(kg > 25 && kg < 260)) return toast('Pon un peso válido');
    D.weights = D.weights.filter(x => x.d !== todayIso()); D.weights.push({ d: todayIso(), kg }); D.weights = D.weights.slice(-200);
    D.profile.weight = kg; const t = targets(); if (t) D.rancho = Object.assign({ goal: D.profile.goal }, t); save(); render(); toast('Peso anotado ✓'); };
  $('rAdd').onclick = () => {
    const b = openSheet(`<h2>Prueba de récord</h2><div class="grid2"><div class="field"><label for="rP">Flexiones seguidas</label><input id="rP" type="number" inputmode="numeric" min="0"></div><div class="field"><label for="rL">Plancha (segundos)</label><input id="rL" type="number" inputmode="numeric" min="0"></div></div><button class="btn primary wide" id="rOk">Guardar</button>`);
    b.querySelector('#rOk').onclick = () => { const p = +b.querySelector('#rP').value, l = +b.querySelector('#rL').value; let nw = [];
      if (p > (rec.push?.v || 0)) { rec.push = { v: p, d: todayIso() }; nw.push('flexiones'); }
      if (l > (rec.plank?.v || 0)) { rec.plank = { v: l, d: todayIso() }; nw.push('plancha'); }
      save(); closeSheet(); render(); toast(nw.length ? '¡Nuevo récord de ' + nw.join(' y ') + '!' : 'Anotado. El récord sigue en pie.'); };
  };
}

// ------------------------------------------------------------------ cuenta
$('meBtn').onclick = () => {
  const b = openSheet(`<h2>${esc(userName || 'Mi cuenta')}</h2><p class="soft">${esc(session?.user?.email || '')}</p>
    <button class="btn ghost wide" id="mProf">Mi perfil y cuestionario</button>
    <button class="btn ghost wide" id="mVoice">Voz del Sargento: ${D?.profile?.voice === false ? 'apagada' : 'encendida'}</button>
    <div class="actions"><a class="btn gold" href="${RANCHO_URL}" target="_blank" rel="noopener">Rancho</a><a class="btn gold" href="${AVANZADA_URL}" target="_blank" rel="noopener">Avanzada</a></div>
    <button class="btn ghost wide" id="mOut">Salir</button><p class="ver">Instrucción · versión ${APP_VERSION}${DEMO ? ' · DEMO' : ''}</p>`);
  b.querySelector('#mProf').onclick = () => { closeSheet(); onboarding(true); };
  b.querySelector('#mVoice').onclick = () => { if (D.profile) { D.profile.voice = D.profile.voice === false; save(); } closeSheet(); toast('Voz ' + (D.profile?.voice === false ? 'apagada' : 'encendida')); };
  b.querySelector('#mOut').onclick = () => { closeSheet(); logout(); };
};
$('lVer').textContent = 'Versión ' + APP_VERSION + (DEMO ? ' · DEMO' : '');
function showLogin(msg) { closeSheet(); $('app').hidden = true; $('login').hidden = false; $('lMsg').textContent = msg || ''; }
function logout(msg) { const s = session; session = null; store.set('session', null); D = null; if (s && !DEMO) cloud.logout(s.access_token); showLogin(msg); }
async function checkAccess() {
  const st = await cloud.rpc('apps_status').catch(() => null);
  if (!st) return true; // sin conexión: se deja entrar con lo guardado
  if (st.prueba_terminada) throw new Error('Tu prueba de 30 días ha terminado. El administrador ya está avisado.');
  const me = await cloud.rpc('rancho_me').catch(() => null);
  if (st.avanzada || st.rancho || me?.admin) { userName = me?.name || userName; return true; }
  throw new Error('Tu cuenta necesita Avanzada o Rancho activos para entrar en Instrucción.');
}
$('loginForm').addEventListener('submit', async e => {
  e.preventDefault(); const btn = $('lBtn'); btn.disabled = true; btn.textContent = 'Entrando…'; $('lMsg').textContent = '';
  try { saveSession(await cloud.login($('lEmail').value.trim(), $('lPass').value)); await checkAccess(); $('lPass').value = ''; await start(); }
  catch (err) { const m = !navigator.onLine ? 'Sin conexión. La primera vez necesitas internet.' : /invalid/i.test(err.message) ? 'Correo o contraseña incorrectos.' : err.message; if (session) logout(m); else $('lMsg').textContent = m; }
  btn.disabled = false; btn.textContent = 'Entrar';
});
async function start() {
  $('login').hidden = true; $('app').hidden = false;
  D = Object.assign(blank(), store.get(dataKey(), {})); render();
  await pullCloud(); render();
  if (window.TrincheraNovedades && !DEMO) TrincheraNovedades.check({ current: 'instruccion', user: session.user.id,
    has: async () => { const st = await cloud.rpc('apps_status'); return { avanzada: !!st.avanzada, rancho: !!st.rancho, instruccion: true }; },
    open: async app => { const w = window.open('about:blank', '_blank');
      try { await cloud.rpc(app.id === 'avanzada' ? 'avanzada_self_join' : 'rancho_self_join'); } catch (err) { toast(err.message, 6000); }
      if (w) w.location = app.url; else location.href = app.url; } });
}
(async () => {
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (!session) return showLogin();
  try { await checkAccess(); } catch (err) { if (navigator.onLine) return logout(err.message); }
  start();
})();
window.addEventListener('online', () => { if (store.get('pending', null) && D) pushCloud(); });

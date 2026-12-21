// Rancho · función de IA (v1.14.0: platos aparte para quien entrena con Instrucción)
// Supabase → Edge Functions → rancho-ai. Secretos necesarios: GEMINI_API_KEY (y opcional GEMINI_MODEL).
// Acciones: "menu" (menú de varios días), "swap" (otro plato para un hueco), "ticket" (leer la foto de un ticket).
// Solo la usan cuentas con acceso a Rancho, con un límite diario por persona para no gastar la clave.

import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
function secretKey() {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); const v = Object.values(k)[0]; if (v) return String(v); } catch { /* sin claves nuevas */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const SERVICE = secretKey();
const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
let MODELS = (Deno.env.get("GEMINI_MODEL") ?? "gemini-flash-latest").split(",").map((m) => m.trim()).filter(Boolean);
let discovered = false;
// Google retira modelos con el tiempo: si el elegido ya no existe, se busca el Flash más nuevo disponible.
async function discoverModels() {
  if (discovered) return; discovered = true;
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": KEY } });
    const j = await r.json();
    const ok = (j.models || []).filter((m: any) => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map((m: any) => String(m.name).replace(/^models\//, ""))
      .filter((n: string) => /flash/.test(n) && !/image|tts|audio|live|thinking|exp|embedding/.test(n));
    const ver = (n: string) => Number((n.match(/(\d+(?:\.\d+)?)/) || [0, 0])[1]);
    ok.sort((a: string, b: string) => (Number(/lite/.test(a)) - Number(/lite/.test(b))) || (ver(b) - ver(a)) || (Number(/preview/.test(a)) - Number(/preview/.test(b))));
    console.log("modelos disponibles", ok.slice(0, 6).join(", "));
    const full = ok.filter((n: string) => !/lite/.test(n)).slice(0, 3), lite = ok.filter((n: string) => /lite/.test(n)).slice(0, 2);
    if (ok.length) MODELS = [...new Set([...MODELS, ...full, ...lite])];
  } catch (e) { console.error("listar modelos", (e as Error).message); }
}
const DAILY = Number(Deno.env.get("RANCHO_DAILY_LIMIT") ?? "40");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SECTIONS = ["Fruta y verdura", "Carne", "Pescado", "Lácteos y huevos", "Panadería", "Despensa", "Congelados", "Especias y salsas", "Bebidas", "Otros"];

const RECIPE_SHAPE = `{
  "name": "nombre del plato",
  "cuisine": "tipo de cocina",
  "time_min": 30,
  "difficulty": "fácil | media | elaborada",
  "appliances": ["aparatos que usa, de la lista de los que tienen; vacío si solo placa"],
  "servings": 2,
  "kcal": 520, "protein": 32, "carbs": 45, "fat": 18,
  "ingredients": [{"name": "pechuga de pollo", "qty": 300, "unit": "g", "section": "Carne"}],
  "steps": [{"text": "Paso claro y concreto.", "timer_min": 0}],
  "tips": "consejo breve o vacío",
  "leftovers": "si aprovecha sobras de otro plato, cuál; si no, vacío",
  "source": {"title": "web o libro en que se inspira", "url": "https://... o vacío"}
}`;

function rules(p: any) {
  const lines = [
    `Escribe todo en español de España, con medidas métricas (g, ml, cucharada, unidad).`,
    `"kcal", "protein", "carbs" y "fat" son aproximados POR RACIÓN.`,
    `"qty" es para el número total de raciones de la receta ("servings"); usa null si es "al gusto".`,
    `"section" de cada ingrediente es una de: ${SECTIONS.join(", ")}.`,
    `En "steps", "timer_min" son los minutos de espera de ese paso (horno, cocción, reposo) o 0.`,
    `Recetas realistas, de casa, con ingredientes fáciles de encontrar en un supermercado español en ${p.month || "esta época"}; prioriza producto de temporada.`,
  ];
  if (p.allergies) lines.push(`ALERGIAS E INTOLERANCIAS (prohibido usar, ni trazas evidentes): ${p.allergies}.`);
  if (p.dislikes) lines.push(`No incluir (no les gusta): ${p.dislikes}.`);
  if (p.diet) lines.push(`Tipo de alimentación: ${p.diet}.`);
  if (Array.isArray(p.appliances)) {
    const ap = p.appliances.map((a: unknown) => clean(a, 40)).filter(Boolean).slice(0, 15);
    lines.push(ap.length
      ? `Aparatos de cocina que tienen (además de placa o fuegos): ${ap.join(", ")}. Usa SOLO estos y la placa; no propongas otros (si no tienen horno, nada de horno). Aprovéchalos cuando venga bien y di en "appliances" cuáles usa cada receta.`
      : `Solo tienen placa o fuegos: nada de horno, microondas ni otros aparatos.`);
  }
  return lines.join("\n");
}

function extractJson(text: string) {
  const a = text.indexOf("{"), b = text.lastIndexOf("}");
  if (a < 0 || b < a) throw new Error("La IA no devolvió un menú válido. Prueba otra vez.");
  return JSON.parse(text.slice(a, b + 1));
}

async function gemini(parts: unknown[], { search = false, temperature = 0.8 } = {}) {
  if (!KEY) throw new Error("Falta la clave de Gemini en Supabase (GEMINI_API_KEY).");
  let last = "";
  const tried = new Set<string>();
  // Se prueba cada modelo con búsqueda en Google y, si la cuota no llega, sin ella; luego otros modelos disponibles.
  for (let round = 0; round < 2; round++) {
    const plan: [string, boolean][] = [];
    for (const m of MODELS) { if (search) plan.push([m, true]); plan.push([m, false]); }
    for (const [model, useSearch] of plan) {
      const key = model + useSearch; if (tried.has(key)) continue; tried.add(key);
      const body: any = { contents: [{ role: "user", parts }], generationConfig: { temperature, maxOutputTokens: 32000 } };
      if (useSearch) body.tools = [{ google_search: {} }];
      else body.generationConfig.responseMimeType = "application/json";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": KEY }, body: JSON.stringify(body),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        last = j?.error?.message || `Error ${r.status} de Gemini`;
        console.error("gemini", model, useSearch, r.status, last.slice(0, 200));
        if (r.status === 429 || r.status === 404 || r.status >= 500 || /no longer available|not found|quota/i.test(last)) continue;
        throw new Error(last);
      }
      const text = (j.candidates?.[0]?.content?.parts || []).map((x: any) => x.text || "").join("");
      try { const out = extractJson(text); console.log("ok", model, useSearch); return out; }
      catch (e) { last = (e as Error).message; console.error("json", model, text.slice(0, 300)); }
    }
    await discoverModels();
  }
  throw new Error((/quota|429|exhausted/i.test(last) ? "La IA está saturada o se ha agotado la cuota gratuita de hoy. Prueba más tarde. " : "") + "(" + last.slice(0, 200) + ")");
}

function athletesText(p: any) {
  const a = Array.isArray(p.athletes) ? p.athletes.slice(0, 6) : [];
  if (!a.length) return "";
  const list = a.map((x: any) => `- ${clean(x.name, 40)}: objetivo ${clean(x.goal, 40)}, unas ${Number(x.kcal) || 2000} kcal y ${Number(x.protein) || 120} g de proteína al día`).join("\n");
  const rest = Math.max(0, (Number(p.people) || 2) - a.length);
  return `
ENTRENAMIENTO (app Instrucción): estas personas de la casa entrenan y necesitan su propio plato en CADA comida:
${list}
Para cada comida pon en "athletes" un plato para cada una, con "servings": 1, ajustado a su objetivo (reparte sus kcal y proteína del día entre las comidas pedidas; más proteína y verdura, menos fritos y azúcar; si es perder grasa, ración contenida y saciante).
Puede parecerse al plato de los demás (mismos ingredientes base para cocinar a la vez) pero adaptado. El plato principal "recipe" es para las otras ${rest} ${rest === 1 ? "persona" : "personas"} ("servings": ${rest || 1}).`;
}

function menuPrompt(p: any) {
  const days = (p.days || []).map((d: any) => `- ${d.label} (${d.date}): tiempo para cocinar ${d.time || "normal"}`).join("\n");
  const meals = (p.meals || ["comida", "cena"]).join(", ");
  return `Eres el cocinero de casa de una familia española. Prepara un menú para estos días:
${days}

Comidas de cada día: ${meals}. Para ${p.people || 2} personas.${athletesText(p)}
Tipo de cocina que quieren: ${(p.cuisines || []).join(", ") || "variada, mediterránea"}.
Presupuesto: ${p.budget || "normal"}. Objetivo: ${p.goal || "equilibrado"}.
Tiempo: "rápido" = 20 min máximo, "normal" = unos 40 min, "sin prisa" = puede ser elaborado o de horno.
${p.pantry?.length ? `Tienen en casa y hay que gastar primero (sobre todo lo perecedero): ${p.pantry.join(", ")}.` : ""}
${p.leftovers ? "Aprovecha sobras: algún plato debe reutilizar lo que sobra de otro (dilo en \"leftovers\")." : ""}
${p.batch ? `Batch cooking: en "prep" explica qué dejar preparado el ${p.batchDay || "domingo"} para ahorrar tiempo entre semana.` : ""}
${p.avoid?.length ? `No repitas estos platos recientes: ${p.avoid.join(", ")}.` : ""}
${p.notes ? `Además: ${p.notes}` : ""}
Varía proteínas (legumbre, pescado, carne, huevo) y no repitas plato. Los desayunos, si se piden, sencillos.
Busca en internet recetas reales y fiables en español para inspirarte y pon la fuente de cada una en "source" con su URL real de la página de la receta (no inventes URLs; si no la tienes, deja "url" vacío).

${rules(p)}

Responde SOLO con este JSON, sin texto antes ni después:
{
  "title": "título corto del menú",
  "days": [{"date": "AAAA-MM-DD", "label": "Lunes 21", "meals": [{"meal": "comida", "recipe": ${RECIPE_SHAPE}${Array.isArray(p.athletes) && p.athletes.length ? `, "athletes": [{"name": "nombre de la persona que entrena", "recipe": ${RECIPE_SHAPE}}]` : ""}}]}],
  "prep": ["paso de preparación previa", "..."],
  "note": "una frase con la idea del menú"
}`;
}

function swapPrompt(p: any) {
  return `Eres el cocinero de casa de una familia española. Necesitan OTRO plato para ${p.meal || "comer"} del ${p.label || "día"},
en lugar de "${p.current || ""}". Para ${p.people || 2} personas. Tiempo disponible: ${p.time || "normal"}.
Tipo de cocina del menú: ${(p.cuisines || []).join(", ") || "variada"}.
${p.reason ? `Lo que piden: ${p.reason}.` : "Que sea claramente distinto."}
No uses ninguno de estos platos que ya están en el menú: ${(p.avoid || []).join(", ")}.
${p.pantry?.length ? `Si encaja, usa algo de lo que tienen en casa: ${p.pantry.join(", ")}.` : ""}
Busca en internet una receta real y pon su fuente en "source" (no inventes la URL; si no la tienes, déjala vacía).

${rules(p)}

Responde SOLO con este JSON: {"recipe": ${RECIPE_SHAPE}}`;
}

function ticketPrompt() {
  return `Esta es la foto de un ticket de supermercado o tienda de España. Saca los productos de ALIMENTACIÓN y BEBIDA comprados
(ignora bolsas, productos de limpieza, higiene y droguería, pero sí cuéntalos en "total_ticket").
Traduce las abreviaturas del ticket a nombres normales (p. ej. "PECH.POLLO" → "pechuga de pollo", "LECHE S/L" → "leche sin lactosa").
Agrupa unidades repetidas. "price" es lo que se pagó por esa línea en euros (número con decimales, con descuentos aplicados).
"section" es una de: ${SECTIONS.join(", ")}.
Responde SOLO con este JSON:
{"store": "nombre de la tienda o vacío", "date": "AAAA-MM-DD o vacío", "total_ticket": 0.0,
 "items": [{"name": "pechuga de pollo", "qty": "500 g", "price": 3.95, "section": "Carne"}]}
Si no es un ticket o no se lee, devuelve {"store": "", "date": "", "total_ticket": 0, "items": [], "error": "explica qué pasa en una frase"}.`;
}

const clean = (s: unknown, n = 400) => String(s ?? "").slice(0, n);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  try {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
    const { data: u, error: ue } = await admin.auth.getUser(jwt);
    if (ue || !u?.user) return json({ error: "Sesión caducada. Vuelve a entrar." }, 401);
    const uid = u.user.id;

    const [{ data: prof }, { data: acc }] = await Promise.all([
      admin.from("profiles").select("role, approved").eq("id", uid).maybeSingle(),
      admin.from("rancho_access").select("approved").eq("user_id", uid).maybeSingle(),
    ]);
    const isAdmin = prof?.role === "admin" && prof?.approved;
    if (!isAdmin && !acc?.approved) return json({ error: "Tu cuenta no tiene acceso a Rancho." }, 403);

    // límite diario por persona (los administradores no tienen límite)
    const day = new Date().toISOString().slice(0, 10);
    const { data: use } = await admin.from("rancho_ai_usage").select("n").eq("user_id", uid).eq("day", day).maybeSingle();
    const n = use?.n ?? 0;
    if (!isAdmin && n >= DAILY) return json({ error: `Has llegado al límite de ${DAILY} peticiones de hoy. Mañana más.` }, 429);

    const p = await req.json();
    let out;
    if (p.action === "menu") {
      if (!Array.isArray(p.days) || !p.days.length || p.days.length > 14) return json({ error: "Elige entre 1 y 14 días" }, 400);
      for (const k of ["allergies", "dislikes", "diet", "notes", "budget", "goal"]) p[k] = clean(p[k]);
      out = await gemini([{ text: menuPrompt(p) }], { search: true });
      if (!Array.isArray(out.days)) throw new Error("La IA no devolvió un menú válido. Prueba otra vez.");
    } else if (p.action === "swap") {
      for (const k of ["allergies", "dislikes", "diet", "reason", "current"]) p[k] = clean(p[k]);
      out = await gemini([{ text: swapPrompt(p) }], { search: true, temperature: 1 });
      if (!out.recipe?.name) throw new Error("La IA no devolvió un plato válido. Prueba otra vez.");
    } else if (p.action === "ticket") {
      if (!p.image || String(p.image).length > 8_000_000) return json({ error: "Foto no válida o demasiado grande" }, 400);
      out = await gemini([{ text: ticketPrompt() }, { inline_data: { mime_type: p.mime || "image/jpeg", data: p.image } }], { temperature: 0.1 });
    } else {
      return json({ error: "Acción desconocida" }, 400);
    }

    await admin.from("rancho_ai_usage").upsert({ user_id: uid, day, n: n + 1 });
    return json({ ok: true, result: out, used: n + 1, limit: isAdmin ? null : DAILY });
  } catch (e) {
    console.error("rancho-ai", (e as Error).message);
    return json({ error: (e as Error).message || "Error inesperado" }, 500);
  }
});

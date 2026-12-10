import {
AREAS, KINDS, TITLE_MAX, DURATION_MIN, DURATION_MAX,
esFecha, esHora, normalizarTexto, recortar, largo, crearTarea,
} from './modelo.js';
export const PREFIX = 'MD1.';
export const PLAN_VERSION = 1;
export const MAX_CODE = 12000;
export const MAX_TASKS = 40;
const MAX_INPUT = 200000;
const MAX_STEPS = 20;
const MAX_STEP_LEN = 120;
const MAX_NOTES = 1000;
const MAX_NOTA = 280;
const MAX_ID = 64;
const fail = (error) => ({ ok: false, error });
function bytesToBase64url(bytes) {
let bin = '';
for (let i = 0; i < bytes.length; i += 0x8000) {
bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
}
return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function base64urlToBytes(s) {
if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) throw new Error('base64');
let b64 = s.replace(/-/g, '+').replace(/_/g, '/');
while (b64.length % 4) b64 += '=';
const bin = atob(b64);
const out = new Uint8Array(bin.length);
for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
return out;
}
function compactarTarea(t) {
const out = {};
for (const [k, v] of Object.entries(t || {})) {
if (v === null || v === undefined || v === '') continue;
if (Array.isArray(v) && v.length === 0) continue;
if (k === 'f' && !v) continue;
out[k] = v;
}
return out;
}
export function encodePlan(plan) {
const p = { ...plan };
if (!p.nota) delete p.nota;
if (Array.isArray(p.tasks)) p.tasks = p.tasks.map(compactarTarea);
const json = JSON.stringify(p);
return PREFIX + bytesToBase64url(new TextEncoder().encode(json));
}
export function planLink(plan, baseUrl = 'https://<tu-sitio>/mi-dia/') {
return `${baseUrl}#importar=${encodePlan(plan)}`;
}
function extraerCodigo(text) {
const i = text.indexOf('#importar=');
if (i >= 0) {
const resto = text.slice(i + '#importar='.length);
const m = /^MD1\.[A-Za-z0-9_-]*/.exec(resto);
return m ? m[0] : resto.split(/\s/)[0] || '#';
}
const m = /MD1\.[A-Za-z0-9_-]+/.exec(text);
return m ? m[0] : null;
}
function decodificarCodigo(code) {
if (!code.startsWith(PREFIX)) return fail('El enlace no trae un código de Mi Día.');
if (code.length > MAX_CODE) return fail('El plan es demasiado grande.');
const payload = code.slice(PREFIX.length);
if (!payload) return fail('El código está vacío.');
let json;
try {
json = new TextDecoder('utf-8', { fatal: true }).decode(base64urlToBytes(payload));
} catch {
return fail('El código está incompleto o dañado.');
}
try {
return { ok: true, obj: JSON.parse(json) };
} catch {
return fail('El código está incompleto o dañado.');
}
}
function objetoDesde(text, from) {
let depth = 0, cierre = null, esc = false;
for (let i = from; i < text.length; i++) {
const c = text[i];
if (cierre) {
if (esc) esc = false;
else if (c === '\\') esc = true;
else if (c === cierre) cierre = null;
continue;
}
if (c === '"') cierre = '"';
else if (c === '“') cierre = '”';
else if (c === '{') depth++;
else if (c === '}' && --depth === 0) return text.slice(from, i + 1);
}
return null;
}
function parsearJson(s) {
try { return { ok: true, obj: JSON.parse(s) }; } catch { }
try { return { ok: true, obj: JSON.parse(s.replace(/[“”]/g, '"')) }; } catch { }
return { ok: false };
}
function extraerJson(text) {
let from = text.indexOf('{');
let primero = null;
for (let n = 0; from >= 0 && n < 20; n++) {
const s = objetoDesde(text, from);
if (s === null) return primero || { error: 'El JSON del plan está incompleto.' };
if (s.length > MAX_CODE) return { error: 'El plan es demasiado grande.' };
const r = parsearJson(s);
if (r.ok && r.obj && typeof r.obj === 'object' && !Array.isArray(r.obj)) return { obj: r.obj };
if (!primero) primero = { error: 'El JSON del plan tiene un error de formato.' };
from = text.indexOf('{', from + 1);
}
return primero;
}
function enumerado(valor, lista) {
const v = normalizarTexto(valor);
return lista.includes(v) ? v : null;
}
function hora(valor) {
if (typeof valor !== 'string') return null;
const v = valor.trim();
const m = /^(\d{1,2}):(\d{2})$/.exec(v);
if (!m) return null;
const s = `${m[1].padStart(2, '0')}:${m[2]}`;
return esHora(s) ? s : null;
}
function entero(valor) {
if (typeof valor === 'number' && Number.isFinite(valor)) return Math.round(valor);
if (typeof valor === 'string' && /^\s*\d+\s*$/.test(valor)) return parseInt(valor, 10);
return null;
}
function validarTareaPlan(raw, idx, warnings) {
const ref = (titulo) => (titulo ? `«${titulo}»` : `Tarea ${idx + 1}`);
if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
warnings.push(`Tarea ${idx + 1}: no tiene el formato esperado, se omitió.`);
return null;
}
let t = typeof raw.t === 'string' ? raw.t.replace(/\s+/g, ' ').trim() : '';
if (!t) {
warnings.push(`Tarea ${idx + 1}: sin título, se omitió.`);
return null;
}
if (largo(t) > TITLE_MAX) {
t = recortar(t, TITLE_MAX).trim();
warnings.push(`${ref(t)}: título de más de ${TITLE_MAX} caracteres, se recortó.`);
}
const out = { t, a: 'personal', k: 'otro', m: null, s: null, f: 0, due: null, p: null, steps: [], n: '', id: null };
if (raw.a !== undefined && raw.a !== null && raw.a !== '') {
const a = enumerado(raw.a, AREAS);
if (a) out.a = a;
else warnings.push(`${ref(t)}: área «${String(raw.a)}» desconocida, quedó en Personal.`);
}
if (raw.k !== undefined && raw.k !== null && raw.k !== '') {
const k = enumerado(raw.k, KINDS);
if (k) out.k = k;
else warnings.push(`${ref(t)}: tipo «${String(raw.k)}» desconocido, quedó como Otro.`);
}
if (raw.m !== undefined && raw.m !== null && raw.m !== '') {
const m = entero(raw.m);
if (m !== null && m >= DURATION_MIN && m <= DURATION_MAX) out.m = m;
else warnings.push(`${ref(t)}: minutos no válidos, se usa la duración por defecto.`);
}
if (raw.s !== undefined && raw.s !== null && raw.s !== '') {
const s = hora(raw.s);
if (s) out.s = s;
else warnings.push(`${ref(t)}: hora «${String(raw.s)}» no válida, se ignoró.`);
}
if (raw.f === 1 || raw.f === true || raw.f === '1') {
if (out.s) out.f = 1;
else warnings.push(`${ref(t)}: marcada fija sin hora, quedó flexible.`);
}
if (raw.due !== undefined && raw.due !== null && raw.due !== '') {
if (esFecha(raw.due)) out.due = raw.due;
else warnings.push(`${ref(t)}: fecha de entrega no válida, se ignoró.`);
}
if (raw.p !== undefined && raw.p !== null && raw.p !== '') {
const p = entero(raw.p);
if (p !== null && p >= 1 && p <= 9) out.p = p;
else warnings.push(`${ref(t)}: prioridad no válida, se ignoró.`);
}
if (Array.isArray(raw.steps)) {
out.steps = raw.steps
.map((s) => (typeof s === 'string' ? s : s && typeof s.text === 'string' ? s.text : ''))
.map((s) => recortar(s.replace(/\s+/g, ' ').trim(), MAX_STEP_LEN))
.filter(Boolean)
.slice(0, MAX_STEPS);
}
if (typeof raw.n === 'string') out.n = recortar(raw.n.trim(), MAX_NOTES);
if ((typeof raw.id === 'string' && raw.id.trim()) || (typeof raw.id === 'number' && Number.isFinite(raw.id))) {
out.id = recortar(String(raw.id).trim(), MAX_ID);
}
return out;
}
const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function fechaLarga(dia) {
const [y, m, d] = dia.split('-').map(Number);
return `${DIAS_L[new Date(y, m - 1, d).getDay()]} ${d} de ${MESES_L[m - 1]}`;
}
function validarPlan(obj, opts) {
if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('El plan no tiene el formato esperado.');
if (typeof obj.v === 'number' && obj.v > PLAN_VERSION) return fail('Este plan pide una versión más nueva de la app.');
if (obj.v !== PLAN_VERSION) return fail('El plan no indica una versión válida ("v": 1).');
if (!esFecha(obj.date)) return fail('La fecha del plan no es válida.');
if (!Array.isArray(obj.tasks)) return fail('El plan no trae la lista de tareas.');
if (obj.tasks.length > MAX_TASKS) return fail(`El plan trae más de ${MAX_TASKS} tareas.`);
const warnings = [];
if (opts?.today && obj.date !== opts.today) warnings.push(`El plan es para el ${fechaLarga(obj.date)}, no para hoy.`);
const tasks = [];
obj.tasks.forEach((raw, i) => {
const t = validarTareaPlan(raw, i, warnings);
if (t) tasks.push(t);
});
if (tasks.length === 0) warnings.push('El plan no trae tareas.');
const nota = typeof obj.nota === 'string' ? recortar(obj.nota.trim(), MAX_NOTA) : '';
return { ok: true, plan: { v: PLAN_VERSION, date: obj.date, nota, tasks }, warnings };
}
export function decodePlan(text, opts = {}) {
if (typeof text !== 'string' || !text.trim()) return fail('No hay nada que importar.');
if (text.length > MAX_INPUT) return fail('El texto es demasiado largo.');
let errorCodigo = null;
const code = extraerCodigo(text);
if (code) {
const r = decodificarCodigo(code);
if (r.ok) return validarPlan(r.obj, opts);
errorCodigo = r.error;
}
const j = extraerJson(text);
if (j && j.obj) return validarPlan(j.obj, opts);
return fail(errorCodigo || (j && j.error) || 'No encontré un plan en el texto.');
}
export function importKeyFor(planTask, day) {
if (planTask.id) return planTask.id;
return `${day}|${normalizarTexto(planTask.t)}|${planTask.s || ''}`;
}
export function planToTasks(plan, { today, settings = {}, nowMs = 0, useToday = false } = {}) {
const day = useToday && today ? today : plan.date;
const vistas = new Map();
return (plan.tasks || []).map((pt) => {
let key = importKeyFor(pt, day);
const n = (vistas.get(key) || 0) + 1;
vistas.set(key, n);
if (n > 1) key = `${key}#${n}`;
return crearTarea({
title: pt.t,
area: pt.a,
kind: pt.k,
day,
start: pt.s ? `${day}T${pt.s}` : null,
dueDate: pt.due || null,
durationMin: pt.m ?? undefined,
fixed: !!pt.f,
priority: pt.p ?? null,
steps: pt.steps || [],
notes: pt.n || '',
source: 'claude',
importKey: key,
}, settings, nowMs);
});
}
const CAMPOS_PLAN = ['title', 'area', 'kind', 'day', 'start', 'dueDate', 'durationMin', 'fixed', 'priority', 'notes', 'steps'];
function actualizar(existente, nueva) {
const hechos = new Map(existente.steps.map((s) => [normalizarTexto(s.text), s.done]));
const steps = nueva.steps.map((s) => ({ text: s.text, done: hechos.get(normalizarTexto(s.text)) || false }));
return {
...existente,
title: nueva.title,
area: nueva.area,
kind: nueva.kind,
day: nueva.day,
start: nueva.start,
dueDate: nueva.dueDate,
durationMin: nueva.durationMin,
fixed: nueva.fixed,
priority: nueva.priority,
notes: nueva.notes || existente.notes,
steps,
};
}
const igual = (a, b) => CAMPOS_PLAN.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
export function mergePlan(existingTasks, newTasks, mode = 'sumar', day) {
const existentes = existingTasks instanceof Map ? [...existingTasks.values()] : [...(existingTasks || [])];
const dia = day ?? newTasks[0]?.day ?? null;
const delDia = existentes.filter((t) => t.day === dia && t.source !== 'manual' && t.importKey);
const porClave = new Map();
for (const t of delDia) if (!porClave.has(t.importKey)) porClave.set(t.importKey, t);
const upserts = [];
const counts = { nuevas: 0, actualizadas: 0, sinCambio: 0, quitadas: 0 };
const clavesNuevas = new Set();
for (const nueva of newTasks) {
clavesNuevas.add(nueva.importKey);
const ex = porClave.get(nueva.importKey);
if (!ex) {
upserts.push(nueva);
counts.nuevas++;
} else if (ex.status === 'pendiente') {
const act = actualizar(ex, nueva);
if (igual(act, ex)) counts.sinCambio++;
else { upserts.push(act); counts.actualizadas++; }
} else {
counts.sinCambio++;
}
}
const deletes = [];
if (mode === 'reemplazar') {
for (const t of delDia) {
if (t.source === 'claude' && t.status === 'pendiente' && !clavesNuevas.has(t.importKey)) deletes.push(t.id);
}
counts.quitadas = deletes.length;
}
return { upserts, deletes, counts };
}

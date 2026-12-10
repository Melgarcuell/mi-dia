import { addDays, weekday, toDay } from './tiempo.js';
import { hayEscuela } from './escuela.js';
export const AREAS = Object.freeze(['escuela', 'mdg', 'estudios', 'personal']);
export const esCompromiso = t => typeof t?.importKey === 'string' && t.importKey.startsWith('cal:');
export const AREA_LABELS = Object.freeze({ escuela: 'Escuela', mdg: 'MDG', estudios: 'Estudios', personal: 'Personal' });
export const KINDS = Object.freeze(['llamada', 'edicion', 'reunion', 'entrega', 'iep', 'reporte', 'estudio', 'rutina', 'otro']);
export const KIND_LABELS = Object.freeze({
llamada: 'Llamada', edicion: 'Edición', reunion: 'Reunión', entrega: 'Entrega',
iep: 'IEP', reporte: 'Reporte de progreso', estudio: 'Bloque de estudio', rutina: 'Rutina', otro: 'Otro',
});
export const IEP_TIPOS = Object.freeze(['anual', 'inicial', 'reevaluacion', 'enmienda']);
export const IEP_TIPO_LABELS = Object.freeze({ anual: 'Anual', inicial: 'Inicial', reevaluacion: 'Reevaluación', enmienda: 'Enmienda' });
export const STATUSES = Object.freeze(['pendiente', 'en_curso', 'hecha', 'saltada']);
export const SOURCES = Object.freeze(['manual', 'claude', 'calendar']);
export const VIAS = Object.freeze(['texto', 'voz']);
export const FREQS = Object.freeze(['diaria', 'semanal']);
export const TITLE_MAX = 120;
export const DURATION_MIN = 1;
export const DURATION_MAX = 600;
export const FALLBACK_DURATION = 15;
export const LIMITES = Object.freeze({
titulo: 120,
pasos: 20,
paso: 120,
notas: 500,
nombre: 80,
telefono: 30,
estudiante: 40,
lugar: 120,
curso: 40,
idRef: 100,
duracionMin: DURATION_MIN,
duracionMax: DURATION_MAX,
});
const RE_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const RE_START = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/;
export function esFecha(s) {
if (typeof s !== 'string') return false;
const m = RE_DAY.exec(s);
if (!m) return false;
const y = +m[1], mo = +m[2], d = +m[3];
if (mo < 1 || mo > 12 || d < 1) return false;
const dt = new Date(Date.UTC(y, mo - 1, d));
return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
export function esHora(s) {
return typeof s === 'string' && RE_TIME.test(s);
}
export function esInicio(s) {
if (typeof s !== 'string') return false;
const m = RE_START.exec(s);
return !!m && esFecha(m[1]) && esHora(m[2]);
}
export function normalizarTexto(s) {
return String(s ?? '')
.normalize('NFD').replace(/[̀-ͯ]/g, '')
.toLowerCase().replace(/\s+/g, ' ').trim();
}
export function recortar(s, n) {
const chars = Array.from(String(s));
return chars.length > n ? chars.slice(0, n).join('') : String(s);
}
export function largo(s) {
return Array.from(String(s)).length;
}
const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
export function nuevoId(prefix = 'x') {
const bytes = new Uint8Array(12);
globalThis.crypto.getRandomValues(bytes);
let out = '';
for (const b of bytes) out += ID_ALPHABET[b & 31];
return `${prefix}_${out}`;
}
function duracionPorDefecto(kind, settings) {
const d = settings?.defaultDurations?.[kind];
return Number.isInteger(d) && d >= DURATION_MIN && d <= DURATION_MAX ? d : FALLBACK_DURATION;
}
function pasos(steps) {
if (!Array.isArray(steps)) return [];
return steps
.map((s) => (typeof s === 'string' ? { text: s.trim(), done: false } : { text: String(s?.text ?? '').trim(), done: !!s?.done }))
.filter((s) => s.text)
.slice(0, LIMITES.pasos)
.map((s) => ({ ...s, text: recortar(s.text, LIMITES.paso).trim() }));
}
const textoCorto = (v, n) => (typeof v === 'string' ? recortar(v.replace(/\s+/g, ' ').trim(), n).trim() : '');
const RE_EXT = /(?<=\d[\s.)-]*)\s*;?\s*(?:ext\.?|extensi[oó]n|x|#)\s*[=:]?\s*(?=\d)/giu;
const EXT = '\u0001';
export function limpiarTelefono(v) {
const s = recortar(typeof v === 'number' ? String(v) : typeof v === 'string' ? v : '', 80)
.replace(/\s+/g, ' ').replace(RE_EXT, EXT).replace(/[^\d+\-(). /,\u0001]/g, '')
.replace(/\u0001+/g, ' ext ').replace(/ {2,}/g, ' ').trim();
return s.length > LIMITES.telefono ? s.slice(0, LIMITES.telefono).replace(/[\s\p{L}]+$/u, '').trim() : s;
}
export function enlaceTel(telefono) {
const principal = limpiarTelefono(telefono).split(/[^\d+\-(). ]/)[0];
const digitos = principal.replace(/\D/g, '');
return digitos.length >= 3 ? `tel:${principal.trim().startsWith('+') ? '+' : ''}${digitos}` : null;
}
export function normalizarContacto(c) {
if (!c || typeof c !== 'object') return null;
const nombre = textoCorto(c.nombre, LIMITES.nombre), telefono = limpiarTelefono(c.telefono);
return nombre || telefono ? { nombre, telefono } : null;
}
export function normalizarEvento(e) {
if (!e || typeof e !== 'object') return null;
const nombre = textoCorto(e.nombre, LIMITES.nombre);
if (!nombre) return null;
return {
id: typeof e.id === 'string' && /^[\w-]{1,40}$/.test(e.id) ? e.id : nuevoId('e'),
nombre,
fecha: esFecha(e.fecha) ? e.fecha : null,
lugar: textoCorto(e.lugar, LIMITES.lugar),
};
}
export function normalizarIep(v, kind) {
if (kind !== 'iep' || !v || typeof v !== 'object' || Array.isArray(v)) return null;
const tipo = IEP_TIPOS.includes(v.tipo) ? v.tipo : null, estudiante = textoCorto(v.estudiante, LIMITES.estudiante);
if (!tipo && !estudiante) return null;
return { ...(tipo ? { tipo } : {}), ...(estudiante ? { estudiante } : {}) };
}
export function normalizarCurso(v, area) {
return area === 'estudios' ? textoCorto(v, LIMITES.curso) || null : null;
}
export function normalizarParaEntrega(v, kind) {
return kind === 'estudio' && typeof v === 'string' && v.trim() && largo(v) <= LIMITES.idRef ? v : null;
}
export const MAX_SESIONES = 60;
export function normalizarSesiones(v) {
if (!Array.isArray(v)) return [];
return v.filter(s => s && typeof s === 'object' && esFecha(s.dia) && Number.isFinite(s.min) && s.min >= 1 && s.min <= 10080)
.map(s => ({ dia: s.dia, ...(Number.isInteger(s.ini) && s.ini >= 0 && s.ini < 1440 ? { ini: s.ini } : {}), min: Math.round(s.min) }))
.slice(-MAX_SESIONES);
}
export function agregarSesion(t, inicioMs, min) {
if (!(min >= 1) || !Number.isFinite(inicioMs)) return t;
const d = new Date(inicioMs);
const s = { dia: toDay(d), ini: d.getHours() * 60 + d.getMinutes(), min: Math.round(min) };
return { ...t, sesiones: [...(Array.isArray(t.sesiones) ? t.sesiones : []), s].slice(-MAX_SESIONES) };
}
export const finDelDia = ms => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); };
export const topeSesion = (t, inicioMs) => Math.min(Math.max(120, (Number(t?.durationMin) || 0) * 3), Math.floor((finDelDia(inicioMs) - inicioMs) / 60000));
export const minutosSesion = (t, ms) => (t?.status === 'en_curso' && Number.isFinite(t.startedAt)
? Math.min(Math.max(0, Math.round((ms - t.startedAt) / 60000)), topeSesion(t, t.startedAt)) : 0);
export const sesionPasada = (t, ms) => t?.status === 'en_curso' && Number.isFinite(t.startedAt) && ms - t.startedAt > topeSesion(t, t.startedAt) * 60000;
export function acotarDuracion(v) {
const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
if (typeof n !== 'number' || !Number.isFinite(n)) return null;
return Math.min(LIMITES.duracionMax, Math.max(LIMITES.duracionMin, Math.round(n)));
}
export function crearTarea(partial = {}, settings = {}, nowMs = 0) {
const p = partial || {};
const kind = KINDS.includes(p.kind) ? p.kind : 'otro';
const area = AREAS.includes(p.area) ? p.area : kind === 'reporte' ? 'escuela' : 'personal';
const dur = acotarDuracion(p.durationMin) ?? duracionPorDefecto(kind, settings);
const start = esInicio(p.start) ? p.start : null;
return {
id: typeof p.id === 'string' && p.id ? p.id : nuevoId('t'),
title: recortar(String(p.title ?? '').trim(), LIMITES.titulo).trim(),
area,
kind,
day: esFecha(p.day) ? p.day : null,
start,
dueDate: esFecha(p.dueDate) ? p.dueDate : null,
durationMin: dur,
fixed: !!p.fixed && !!start,
priority: Number.isInteger(p.priority) && p.priority >= 1 && p.priority <= 9 ? p.priority : null,
status: STATUSES.includes(p.status) ? p.status : 'pendiente',
steps: pasos(p.steps),
notes: typeof p.notes === 'string' ? recortar(p.notes, LIMITES.notas) : '',
createdAt: Number.isFinite(p.createdAt) ? p.createdAt : nowMs,
doneAt: Number.isFinite(p.doneAt) ? p.doneAt : null,
startedAt: Number.isFinite(p.startedAt) ? p.startedAt : null,
actualMin: Number.isFinite(p.actualMin) ? p.actualMin : null,
source: SOURCES.includes(p.source) ? p.source : 'manual',
importKey: typeof p.importKey === 'string' && p.importKey ? p.importKey : null,
rolled: Number.isInteger(p.rolled) && p.rolled >= 0 ? p.rolled : 0,
recurrence: p.recurrence && FREQS.includes(p.recurrence.freq)
? {
freq: p.recurrence.freq,
days: Array.isArray(p.recurrence.days) ? p.recurrence.days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7) : [],
until: esFecha(p.recurrence.until) ? p.recurrence.until : null,
}
: null,
contacto: normalizarContacto(p.contacto),
evento: normalizarEvento(p.evento),
lugar: textoCorto(p.lugar, LIMITES.lugar) || null,
iep: normalizarIep(p.iep, kind),
curso: normalizarCurso(p.curso, area),
paraEntrega: normalizarParaEntrega(p.paraEntrega, kind),
...(typeof p.importante === 'boolean' ? { importante: p.importante } : {}),
...(p.sesiones !== undefined ? { sesiones: normalizarSesiones(p.sesiones).length ? normalizarSesiones(p.sesiones) : undefined } : {}),
...(p.hechaDespues !== undefined ? { hechaDespues: p.hechaDespues === true ? true : undefined } : {}),
};
}
export function importanteAuto(t) {
if (!t || esCompromiso(t)) return false;
const dia = t.day || (typeof t.start === 'string' ? t.start.slice(0, 10) : null);
if (t.area === 'mdg') return t.kind === 'llamada' || t.kind === 'reunion' || (t.kind === 'edicion' && !!t.dueDate) || (!!t.evento?.fecha && dia === t.evento.fecha);
if (t.area === 'estudios') return t.kind === 'entrega' || (!!t.dueDate && t.kind !== 'estudio');
if (t.area === 'escuela') return t.kind === 'reunion' || ((t.kind === 'iep' || t.kind === 'reporte') && !!(t.dueDate || dia));
return false;
}
export function importanteEnVentana(t, hoy) {
if (!importanteAuto(t) || t.kind === 'estudio' || t.kind === 'rutina') return false;
if (t.area === 'mdg' && (t.kind === 'llamada' || t.kind === 'reunion') && t.fixed && esInicio(t.start)
&& (t.recurrence ? proximaOcurrencia(t, hoy) : t.start.slice(0, 10)) === hoy) return true;
const l = esFecha(t.dueDate) ? t.dueDate : t.kind === 'entrega' ? (esFecha(t.day) ? t.day : esInicio(t.start) ? t.start.slice(0, 10) : null) : null;
return !!l && l <= addDays(hoy, t.kind === 'entrega' ? 2 : 1);
}
export const RECORDATORIOS = Object.freeze([10080, 4320, 1440, 60, 15]);
export const esImportante = t => (typeof t?.importante === 'boolean' ? t.importante : importanteAuto(t));
export function saltaSinEscuela(t, dia, settings) {
if (!settings || t?.area !== 'escuela' || !t.recurrence) return false;
const sc = settings.school;
if (sc === null || (Array.isArray(sc?.days) && !sc.days.length)) return false;
return !hayEscuela(dia, settings);
}
function ocurre(t, dia, settings = null) {
if (saltaSinEscuela(t, dia, settings)) return false;
const r = t.recurrence;
const base = esFecha(t.day) ? t.day : esInicio(t.start) ? t.start.slice(0, 10) : Number.isFinite(t.createdAt) ? toDay(new Date(t.createdAt)) : null;
if (base && dia < base) return false;
if (r.freq === 'diaria') return true;
const dias = Array.isArray(r.days) && r.days.length ? r.days : base ? [weekday(base)] : [];
return dias.includes(weekday(dia));
}
export function proximaOcurrencia(t, hoy, ids = new Set(), extra = null, settings = null) {
if (!t.recurrence) return null;
let d = hoy;
for (let i = 0; i < 370; i++, d = addDays(d, 1)) {
if (esFecha(t.recurrence.until) && d > t.recurrence.until) return null;
if (!ocurre(t, d, settings) || t.lastDoneDay === d || ids.has(`${t.id}_${d}`) || extra?.has(d)) continue;
return d;
}
return null;
}
export function normalizarTarea(t, settings = {}) {
const base = t && typeof t === 'object' ? t : {};
return { ...base, ...crearTarea(base, settings, Number.isFinite(base.createdAt) ? base.createdAt : 0) };
}
const esNumOpcional = (v) => v === null || (typeof v === 'number' && Number.isFinite(v));
export function validarTarea(t) {
const errors = [];
if (!t || typeof t !== 'object' || Array.isArray(t)) return { ok: false, errors: ['La tarea no es un objeto.'] };
if (typeof t.id !== 'string' || !t.id) errors.push('id: falta.');
if (typeof t.title !== 'string' || !t.title.trim()) errors.push('title: falta el título.');
else if (largo(t.title) > LIMITES.titulo) errors.push(`title: más de ${LIMITES.titulo} caracteres.`);
if (!AREAS.includes(t.area)) errors.push('area: no válida.');
if (!KINDS.includes(t.kind)) errors.push('kind: no válido.');
if (t.day !== null && !esFecha(t.day)) errors.push('day: fecha no válida.');
if (t.start !== null && !esInicio(t.start)) errors.push('start: formato AAAA-MM-DDTHH:mm.');
if (t.dueDate !== null && !esFecha(t.dueDate)) errors.push('dueDate: fecha no válida.');
if (!Number.isInteger(t.durationMin) || t.durationMin < DURATION_MIN || t.durationMin > DURATION_MAX) {
errors.push(`durationMin: entero de ${DURATION_MIN} a ${DURATION_MAX}.`);
}
if (typeof t.fixed !== 'boolean') errors.push('fixed: debe ser true o false.');
else if (t.fixed && !t.start) errors.push('fixed: una tarea fija necesita hora (start).');
if (t.priority !== null && !(Number.isInteger(t.priority) && t.priority >= 1 && t.priority <= 9)) {
errors.push('priority: entero de 1 a 9 o null.');
}
if (!STATUSES.includes(t.status)) errors.push('status: no válido.');
if (!Array.isArray(t.steps) || !t.steps.every((s) => s && typeof s.text === 'string' && typeof s.done === 'boolean')) {
errors.push('steps: lista de { text, done }.');
} else {
if (t.steps.length > LIMITES.pasos) errors.push(`steps: más de ${LIMITES.pasos} pasos.`);
if (t.steps.some((s) => largo(s.text) > LIMITES.paso)) errors.push(`steps: un paso pasa de ${LIMITES.paso} caracteres.`);
}
if (typeof t.notes !== 'string') errors.push('notes: debe ser texto.');
else if (largo(t.notes) > LIMITES.notas) errors.push(`notes: más de ${LIMITES.notas} caracteres.`);
if (typeof t.createdAt !== 'number' || !Number.isFinite(t.createdAt)) errors.push('createdAt: marca de tiempo.');
if (!esNumOpcional(t.doneAt)) errors.push('doneAt: marca de tiempo o null.');
if (!esNumOpcional(t.startedAt)) errors.push('startedAt: marca de tiempo o null.');
if (!esNumOpcional(t.actualMin)) errors.push('actualMin: número o null.');
if (!SOURCES.includes(t.source)) errors.push('source: no válido.');
if (t.importKey !== null && (typeof t.importKey !== 'string' || !t.importKey)) errors.push('importKey: texto o null.');
if (!Number.isInteger(t.rolled) || t.rolled < 0) errors.push('rolled: entero ≥ 0.');
if (t.recurrence !== null) {
const r = t.recurrence;
if (!r || typeof r !== 'object' || !FREQS.includes(r.freq)) errors.push('recurrence: freq diaria o semanal.');
else {
if (!Array.isArray(r.days) || !r.days.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) {
errors.push('recurrence.days: lista de 1 (lunes) a 7.');
}
if (r.until !== null && !esFecha(r.until)) errors.push('recurrence.until: fecha o null.');
}
}
const txt = (v, n) => typeof v === 'string' && largo(v) <= n;
const c = t.contacto, e = t.evento;
if (c != null && !(typeof c === 'object' && txt(c.nombre, LIMITES.nombre) && txt(c.telefono, LIMITES.telefono)
&& c.telefono === limpiarTelefono(c.telefono) && (c.nombre || c.telefono))) errors.push('contacto: { nombre, telefono } o null.');
if (e != null && !(typeof e === 'object' && typeof e.id === 'string' && /^[\w-]{1,40}$/.test(e.id) && txt(e.nombre, LIMITES.nombre)
&& e.nombre.trim() && (e.fecha === null || esFecha(e.fecha)) && txt(e.lugar, LIMITES.lugar))) errors.push('evento: { id, nombre, fecha, lugar } o null.');
if (t.lugar != null && !(txt(t.lugar, LIMITES.lugar) && t.lugar.trim())) errors.push('lugar: texto o null.');
const i = t.iep;
if (i != null && !(t.kind === 'iep' && typeof i === 'object' && !Array.isArray(i)
&& (i.tipo == null || IEP_TIPOS.includes(i.tipo))
&& (i.estudiante == null || (txt(i.estudiante, LIMITES.estudiante) && i.estudiante === textoCorto(i.estudiante, LIMITES.estudiante) && !!i.estudiante))
&& (IEP_TIPOS.includes(i.tipo) || !!i.estudiante))) errors.push('iep: { tipo, estudiante } solo en tareas IEP, o null.');
if (t.curso != null && !(t.area === 'estudios' && txt(t.curso, LIMITES.curso) && t.curso === normalizarCurso(t.curso, 'estudios'))) errors.push('curso: texto corto solo en Estudios, o null.');
if (t.paraEntrega != null && t.paraEntrega !== normalizarParaEntrega(t.paraEntrega, t.kind)) errors.push('paraEntrega: id de una entrega, solo en bloques de estudio, o null.');
if (t.importante != null && typeof t.importante !== 'boolean') errors.push('importante: true, false o nada.');
if (t.sesiones != null && JSON.stringify(normalizarSesiones(t.sesiones)) !== JSON.stringify(t.sesiones)) errors.push('sesiones: lista de { dia, ini, min }.');
return { ok: errors.length === 0, errors };
}
export function crearNota(text, via = 'texto', nowMs = 0) {
return {
id: nuevoId('n'),
text: String(text ?? '').trim(),
via: VIAS.includes(via) ? via : 'texto',
createdAt: nowMs,
processed: false,
taskId: null,
};
}

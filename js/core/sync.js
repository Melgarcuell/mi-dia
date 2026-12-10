import { AREAS, AREA_LABELS, KINDS, esCompromiso, KIND_LABELS, LIMITES, esFecha, esInicio, normalizarTexto, recortar, crearTarea, normalizarTarea, acotarDuracion, nuevoId as idNuevo, esImportante, proximaOcurrencia } from './modelo.js';
import { addDays, toDay, diaCorto } from './tiempo.js';
import { momentoAviso, momentosDe, perfilAvisos, horaAvisos } from './avisos.js';
export const MARCA = 'mi-dia: v1';
export const MARCA_AVISO = 'mi-dia: aviso';
const PREFIJO_EV = 'midia';
const VENTANA_HECHAS = 7;
const COLORES = { escuela: '9', mdg: '4', estudios: '10', personal: '5' };
const COLOR_HECHA = '8';
const RE_COPIA = /_\d{4}-\d{2}-\d{2}$/;
const ENLACE = ['eventoRemoto', 'etagRemota', 'baseSync', 'baseVieja', 'basesViejas', 'syncedAt', 'noSube'];
export const MAX_BASES = 4;
export const LIMITE_BORRAR = 3;
const DIAS_LIMPIAR = 14;
const CAMPOS = ['title', 'area', 'kind', 'fecha', 'sinDia', 'hora', 'fixed', 'durationMin', 'dueDate', 'priority', 'status', 'steps', 'notes', 'lugar', 'importante'];
const DIAS = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const definidos = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const canon = s => (s === 'hecha' || s === 'saltada' ? s : 'pendiente');
export const esCopia = t => !t.recurrence && RE_COPIA.test(String(t.id));
export const esExterna = esCompromiso;
export const AREAS_SUBEN = Object.freeze(AREAS.filter(a => a !== 'escuela'));
export const marcaDe = t => [t.updatedAt, t.doneAt, t.createdAt].find(Number.isFinite) ?? 0;
export const basesViejasDe = t => (Array.isArray(t?.basesViejas) ? t.basesViejas : t?.baseVieja ? [t.baseVieja] : []).filter(b => b && typeof b === 'object');
export const sinEnlace = t => { const n = { ...t }; ENLACE.forEach(k => delete n[k]); return n; };
export function eventIdDe(id) {
return PREFIJO_EV + [...new TextEncoder().encode(String(id))].map(b => b.toString(16).padStart(2, '0')).join('');
}
export const eventIdNuevo = (id, ms) => `${eventIdDe(id)}v${Math.max(0, Math.round(ms) || 0).toString(32)}`;
export function tareaDeEventId(ev) {
const hex = String(ev || '').slice(PREFIJO_EV.length).replace(/v[0-9a-v]+$/, '');
if (!String(ev).startsWith(PREFIJO_EV) || !hex || hex.length % 2 || !/^[0-9a-f]+$/.test(hex)) return null;
try {
const id = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(hex.match(/../g).map(h => parseInt(h, 16))));
return /^[\w-]{1,100}$/.test(id) ? id : null;
} catch { return null; }
}
export function cambioSincronizable(a, b) {
if (!a || !b) return true;
return ['title', 'area', 'kind', 'day', 'start', 'durationMin', 'fixed', 'dueDate', 'priority', 'steps', 'notes', 'lugar', 'recurrence', 'importante']
.some(k => !igual(a[k], b[k])) || canon(a.status) !== canon(b.status);
}
export { proximaOcurrencia };
export function camposDe(t, ctx = {}) {
const st = esInicio(t.start) ? { dia: t.start.slice(0, 10), hora: t.start.slice(11, 16) } : null;
let fecha = null, sinDia = false;
if (t.recurrence) fecha = proximaOcurrencia(t, ctx.hoy, ctx.ids, ctx.hechos?.get(t.id), ctx.ajustes || null);
else if (t.fixed && st) fecha = st.dia;
else if (esFecha(t.day)) fecha = t.day;
else if (st) fecha = st.dia;
else if (esFecha(t.dueDate)) { fecha = t.dueDate; sinDia = true; }
if (!fecha) return null;
const imp = esImportante(t), status = t.recurrence ? 'pendiente' : canon(t.status), fija = !!(t.fixed && st);
return {
title: t.title, area: t.area, kind: t.kind, fecha, sinDia,
hora: st && !sinDia ? st.hora : null, fixed: fija, durationMin: t.durationMin,
dueDate: t.dueDate ?? null, priority: t.priority ?? null, status,
steps: (t.steps || []).map(s => ({ text: s.text, done: !!s.done })), notes: t.notes || '', lugar: t.lugar || null,
...(imp ? { importante: true } : {}),
...(imp && fija && status === 'pendiente' ? { avisos: [...perfilAvisos(t)] } : {}),
};
}
function describir(t, c) {
const l = [MARCA, `id: ${t.id}`, `area: ${c.area}`, `tipo: ${c.kind}`, `min: ${c.durationMin}`];
if (!c.fixed && c.hora) l.push(`hora: ${c.hora}`);
if (c.sinDia) l.push('dia: sin dia');
else if (c.dueDate) l.push(`vence: ${c.dueDate}`);
if (c.priority) l.push(`prioridad: ${c.priority}`);
if (c.importante) l.push('importante: si');
if (t.recurrence) l.push(`repite: ${t.recurrence.freq === 'diaria' ? 'diaria' : 'semanal ' + (t.recurrence.days || []).map(d => DIAS[d - 1]).join(' ')}`.trim());
l.push(`estado: ${c.status}`);
if (c.steps.length) l.push('pasos:', ...c.steps.map(s => `${s.done ? '[x]' : '[ ]'} ${s.text}`));
if (c.notes) l.push('notas:', c.notes);
return l.join('\n');
}
const dos = n => String(n).padStart(2, '0');
const FMT = new Map();
function pared(ms, zona) {
if (!FMT.has(zona)) FMT.set(zona, new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
const p = Object.fromEntries(FMT.get(zona).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour === '24' ? '00' : p.hour}:${p.minute}` };
}
const comoUtc = (dia, hora) => Date.parse(`${dia}T${hora}:00Z`);
function instante(dia, hora, zona) {
const w = comoUtc(dia, hora);
let ms = w;
try { for (let i = 0; i < 2; i++) { const p = pared(ms, zona); ms = w - (comoUtc(p.dia, p.hora) - ms); } } catch { return w; }
return ms;
}
function finDe(dia, hora, min, zona) {
try { return pared(instante(dia, hora, zona) + min * 60000, zona); }
catch { const x = new Date(comoUtc(dia, hora) + min * 60000).toISOString(); return { dia: x.slice(0, 10), hora: x.slice(11, 16) }; }
}
export const recordatorios = minutos => ({ useDefault: false, overrides: minutos.map(minutes => ({ method: 'popup', minutes })) });
const SIN_AVISOS = Object.freeze({ useDefault: false });
const avisosDe = c => (Array.isArray(c.avisos) && c.avisos.length ? recordatorios(c.avisos) : SIN_AVISOS);
export function taskToEvent(t, { zona = 'UTC', hoy, ids, hechos, campos, ajustes } = {}) {
const c = campos || camposDe(t, { hoy, ids: ids || new Set(), hechos, ajustes });
if (!c) return null;
const fin = c.fixed ? finDe(c.fecha, c.hora, c.durationMin, zona) : null;
return {
summary: c.title,
description: describir(t, c),
location: c.lugar || '',
colorId: c.status === 'pendiente' ? COLORES[c.area] || null : COLOR_HECHA,
transparency: c.fixed ? 'opaque' : 'transparent',
reminders: avisosDe(c),
start: c.fixed ? { dateTime: `${c.fecha}T${c.hora}:00`, timeZone: zona, date: null } : { date: c.fecha, dateTime: null, timeZone: null },
end: c.fixed ? { dateTime: `${fin.dia}T${fin.hora}:00`, timeZone: zona, date: null } : { date: addDays(c.fecha, 1), dateTime: null, timeZone: null },
status: 'confirmed',
};
}
const RE_DESFASE = /(Z|[+-]\d{2}:?\d{2})$/;
export function aLocal(s, zona, tzEvento) {
const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(s || ''));
if (!m) return null;
try {
if (zona && RE_DESFASE.test(s) && Number.isFinite(Date.parse(s))) return pared(Date.parse(s), zona);
if (zona && tzEvento && tzEvento !== zona) return pared(instante(m[1], m[2], tzEvento), zona);
} catch { }
return { dia: m[1], hora: m[2] };
}
const msDe = (x, zona) => {
const s = String(x?.dateTime || ''), m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(s);
return RE_DESFASE.test(s) ? Date.parse(s) : m ? instante(m[1], m[2], x.timeZone || zona || 'UTC') : NaN;
};
const RE_TAG = /<\/?(br|p|div|span|b|i|u|a|ul|ol|li|strong|em)(?:\s+[\w-]+\s*=\s*(?:"[^"]*"|'[^']*'))*\s*\/?>/gi;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function sinHtml(s) {
if (!String(s).match(RE_TAG)) return s;
return s.replace(RE_TAG, (_, t) => (/^(br|p|div|li|ul|ol)$/i.test(t) ? '\n' : ''))
.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_, e) => {
const n = e[0] === '#' ? parseInt(e.slice(e[1] === 'x' || e[1] === 'X' ? 2 : 1), e.length > 1 && /x/i.test(e[1]) ? 16 : 10) : null;
return n === null ? ENT[e.toLowerCase()] : String.fromCodePoint(Math.min(n, 0x10ffff));
});
}
const CLAVES = {
'mi-dia': 'marca', 'mi dia': 'marca', midia: 'marca', id: 'id', area: 'area', tipo: 'kind', kind: 'kind',
min: 'dur', mins: 'dur', minutos: 'dur', duracion: 'dur', dura: 'dur', hora: 'hora', 'a las': 'hora', dia: 'dia',
vence: 'vence', 'fecha limite': 'vence', prioridad: 'prio', estado: 'estado', status: 'estado', hecha: 'hecha', hecho: 'hecha',
pasos: 'pasos', notas: 'notas', nota: 'notas', repite: 'repite', lugar: 'lugar', importante: 'imp',
};
const AREA_ALIAS = { school: 'escuela', estudio: 'estudios' };
const KIND_ALIAS = Object.fromEntries(Object.entries(KIND_LABELS).map(([k, v]) => [normalizarTexto(v), k]));
const RE_PASO = /^(?:[-*•]\s*)?(?:\[\s*([xX✓✔])?\s*\]|(☐)|(☑|✅|✔️?|✓))\s*(.+)$/u;
const SI = ['si', 'sí', 'x', 'true', 'yes', '1'];
function leerDur(v) {
const s = normalizarTexto(v);
let m = /^(\d{1,2}):(\d{2})$/.exec(s);
if (m) return acotarDuracion(+m[1] * 60 + +m[2]);
const h = /(\d+(?:[.,]\d+)?)\s*h(?:oras?|rs?)?/.exec(s), resto = h ? s.replace(h[0], '').trim() : s;
const mi = /^(\d+)\s*(?:m|min|mins|minutos?)?$/.exec(resto);
if (!(h || mi) || (resto && !mi)) return undefined;
return acotarDuracion((h ? parseFloat(h[1].replace(',', '.')) * 60 : 0) + (mi ? +mi[1] : 0)) || undefined;
}
function leerHora(v) {
const m = /^(\d{1,2})(?:[:h](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)?$/.exec(normalizarTexto(v));
if (!m || (!m[2] && !m[3])) return undefined;
let h = +m[1]; const min = +(m[2] || 0), pm = m[3]?.startsWith('p');
if (m[3]) { if (h < 1 || h > 12) return undefined; h = (h % 12) + (pm ? 12 : 0); }
return h < 24 && min < 60 ? `${dos(h)}:${dos(min)}` : undefined;
}
const ESTADOS = Object.fromEntries([
...['hecha', 'hecho', 'terminada', 'terminado', 'lista', 'listo', 'completada', 'completado', 'done', '✓', '✔', '✅'].map(k => [k, 'hecha']),
...['saltada', 'saltado', 'no se hizo'].map(k => [k, 'saltada']), ['pendiente', 'pendiente'], ['reabierta', 'reabierta'], ['reabierto', 'reabierta'],
]);
const leerEstado = v => ESTADOS[normalizarTexto(v).replace(/[.!]+$/, '')];
function leerRepite(v) {
const s = normalizarTexto(v);
if (/^(diari[ao]|todos los dias)/.test(s)) return { freq: 'diaria', days: [], until: null };
if (!s.startsWith('semanal')) return null;
const palabras = s.split(/[\s,.]+/).map(p => p.slice(0, 3));
return { freq: 'semanal', days: DIAS.map((d, i) => (palabras.includes(d) ? i + 1 : 0)).filter(Boolean), until: null };
}
function leerPrio(v) {
const s = normalizarTexto(v);
if (/^[1-9]$/.test(s)) return +s;
return { alta: 1, media: 5, baja: 9, ninguna: null, no: null, '-': null, '': null }[s];
}
const RE_KV = /^([\p{L} -]{1,20}?)\s*:\s*(.*)$/u;
const claveDe = linea => { const kv = RE_KV.exec(linea); return kv ? CLAVES[normalizarTexto(kv[1])] : undefined; };
export function leerEvento(e, zona) {
const avisos = [], c = {};
const desc = sinHtml(String(e.description || '').slice(0, 20000)).replace(/\r\n?/g, '\n');
let marcado = false, id = null, enNotas = false, enBloque = false, sueltas = [], notas = null, pasos = null, repite = null;
const lineas = desc.split('\n');
const marca = lineas.findIndex(l => claveDe(l.trim()) === 'marca');
for (const [i, cruda] of lineas.entries()) {
const linea = cruda.trim();
if (enNotas) {
const k = claveDe(linea);
if (k === 'marca') { enBloque = true; continue; }
if (enBloque) {
if (k === 'notas') { enBloque = false; const v = RE_KV.exec(linea)[2].trim(); if (v) notas.push(v); continue; }
if (!linea || k || RE_PASO.test(linea)) continue;
enBloque = false;
}
notas.push(cruda.replace(/\s+$/, ''));
continue;
}
if (!linea) continue;
const p = RE_PASO.exec(linea);
if (p) { (pasos ||= []).push({ text: recortar(p[4].trim(), LIMITES.paso), done: !!(p[1] || p[3]) }); continue; }
const kv = RE_KV.exec(linea);
const clave = kv && CLAVES[normalizarTexto(kv[1])];
if (!clave || (clave === 'notas' && i < marca)) { sueltas.push(linea); continue; }
const v = kv[2].trim(), n = normalizarTexto(v);
const no = que => { avisos.push(`${que}: ${v}`); sueltas.push(linea); };
if (clave === 'marca') { marcado = true; if (n && n !== 'v1') avisos.push(`Formato ${v}: se lee como v1.`); }
else if (clave === 'id') { if (/^[\w-]{1,100}$/.test(v)) id = v; else no('Id sin entender'); }
else if (clave === 'area') { const a = AREA_ALIAS[n] || n; if (AREAS.includes(a)) c.area = a; else no('Área desconocida'); }
else if (clave === 'kind') { const k = KINDS.includes(n) ? n : KIND_ALIAS[n]; if (k) c.kind = k; else no('Tipo desconocido'); }
else if (clave === 'dur') { const d = leerDur(v); if (d) c.durationMin = d; else no('Minutos sin entender'); }
else if (clave === 'hora') { const h = leerHora(v); if (h) c.hora = h; else if (['', '-', 'ninguna'].includes(n)) c.hora = null; else no('Hora sin entender'); }
else if (clave === 'dia') { if (/^(sin dia|ninguno|-|no)$/.test(n)) c.sinDia = true; else if (n) no('Día sin entender'); }
else if (clave === 'vence') { if (esFecha(v)) c.dueDate = v; else if (['', '-', 'ninguna', 'no'].includes(n)) c.dueDate = null; else no('Fecha sin entender'); }
else if (clave === 'prio') { const pr = leerPrio(v); if (pr !== undefined) c.priority = pr; else no('Prioridad sin entender'); }
else if (clave === 'estado') {
const s = leerEstado(v);
if (s === 'reabierta') c.status = 'pendiente'; else if (s && s !== 'pendiente') c.status = s; else if (!s) no('Estado sin entender');
}
else if (clave === 'hecha') { if (SI.includes(n)) c.status = 'hecha'; }
else if (clave === 'imp') { if (SI.includes(n)) c.importante = true; else if (['no', '-', 'ninguna', 'false', '0'].includes(n)) c.importante = false; else no('Importante sin entender'); }
else if (clave === 'pasos') { if (/^(ninguno|-)$/.test(n)) pasos = []; }
else if (clave === 'notas') { enNotas = true; notas = v ? [v] : []; }
else if (clave === 'lugar') c.lugar = recortar(v, LIMITES.lugar) || null;
else if (clave === 'repite') { repite = leerRepite(v); if (!repite) no('Repetición sin entender'); }
}
if (pasos) c.steps = pasos.slice(0, LIMITES.pasos);
if (notas) c.notes = recortar(notas.join('\n').trim(), LIMITES.notas);
const titulo = recortar(String(e.summary || '').replace(/\s+/g, ' ').trim(), LIMITES.titulo).trim();
if (titulo) c.title = titulo;
if (e.location !== undefined || c.lugar === undefined) c.lugar = recortar(String(e.location || '').trim(), LIMITES.lugar) || null;
const s = e.start || {}, f = e.end || {};
if (s.dateTime) {
const ini = aLocal(s.dateTime, zona, s.timeZone);
if (ini) {
c.fecha = ini.dia; c.hora = ini.hora; c.fixed = true; c.sinDia = false;
const min = Math.round((msDe(f, zona) - msDe(s, zona)) / 60000);
if (Number.isFinite(min) && min > 0) c.durationMin = acotarDuracion(min);
}
} else if (esFecha(s.date)) {
c.fecha = s.date; c.fixed = false;
if (c.sinDia) { c.dueDate = s.date; c.hora = null; }
else c.sinDia = false;
}
const ev = tareaDeEventId(e.id);
return { id: id || ev, marcado: marcado || !!ev, campos: c, sueltas, rrule: Array.isArray(e.recurrence) ? e.recurrence : null, repite, avisos };
}
export function leerRrule(lineas) {
const r = (lineas || []).find(l => /^RRULE:/i.test(l));
if (!r) return null;
const p = Object.fromEntries(r.slice(6).split(';').map(x => x.split('=')).map(([k, v]) => [k.toUpperCase(), v || '']));
const u = /^(\d{4})(\d{2})(\d{2})/.exec(p.UNTIL || '');
const until = u ? `${u[1]}-${u[2]}-${u[3]}` : null;
if (p.FREQ === 'DAILY' && !p.BYDAY && (!p.INTERVAL || p.INTERVAL === '1')) return { freq: 'diaria', days: [], until };
if (p.FREQ === 'WEEKLY' && (!p.INTERVAL || p.INTERVAL === '1')) {
const days = (p.BYDAY || '').split(',').filter(Boolean).map(d => ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].indexOf(d) + 1).filter(d => d > 0);
return { freq: 'semanal', days, until };
}
return null;
}
function aplicar(t, c, { ajustes, doneAt }) {
const n = { ...t, title: c.title || t.title, area: c.area, kind: c.kind, durationMin: c.durationMin, priority: c.priority, steps: c.steps, notes: c.notes, lugar: c.lugar };
if (t.recurrence) {
const base = esInicio(t.start) ? t.start.slice(0, 10) : esFecha(t.day) ? t.day : c.fecha;
n.start = c.hora ? `${base}T${c.hora}` : null;
n.dueDate = c.dueDate;
} else if (c.sinDia) { n.day = null; n.start = null; n.dueDate = c.fecha; }
else { n.day = c.fecha; n.start = c.hora ? `${c.fecha}T${c.hora}` : null; n.dueDate = c.dueDate; }
n.fixed = !!(c.fixed && n.start);
if (c.importante !== undefined && !!c.importante !== esImportante(t)) n.importante = !!c.importante;
if (!t.recurrence && canon(t.status) !== c.status) {
n.status = c.status === 'pendiente' && t.status === 'en_curso' ? 'en_curso' : c.status;
n.doneAt = c.status === 'hecha' ? doneAt : null;
}
return normalizarTarea(n, ajustes);
}
function unirPasos(l, r) {
const out = l.map(s => ({ ...s })), idx = new Map(out.map((s, i) => [normalizarTexto(s.text), i]));
for (const s of r) {
const i = idx.get(normalizarTexto(s.text));
if (i === undefined) out.push({ ...s }); else out[i].done = out[i].done || s.done;
}
return out.slice(0, LIMITES.pasos);
}
const lineasDe = s => String(s || '').split('\n').map(x => normalizarTexto(x)).filter(Boolean);
const pedazoDe = (r, l) => { const ls = new Set(lineasDe(l)), rs = lineasDe(r); return rs.length > 0 && rs.every(x => ls.has(x)); };
export function mezclar(L, R, B, tL, tR, V = null, sueltas = []) {
const M = { ...L }, conflictos = [], VS = (Array.isArray(V) ? V : V ? [V] : []).filter(Boolean);
for (const f of CAMPOS) {
const r = R[f], l = L[f];
if (r === undefined || igual(l, r)) continue;
const lc = !B || !igual(l, B[f]), rc = !B || !igual(r, B[f]);
if (rc && B && VS.some(v => igual(r, v[f]) && !igual(v[f], B[f]))) continue;
if (f === 'notes' && rc && pedazoDe(r, l)) continue;
if (!lc) { M[f] = r; continue; }
if (!rc) continue;
if (f === 'notes' && String(r).includes(l)) { M[f] = r; continue; }
if (f === 'status') M[f] = l === 'hecha' || r === 'hecha' ? 'hecha' : tR > tL ? r : l;
else if (f === 'steps') M[f] = unirPasos(l, r);
else if (f === 'title' || f === 'notes') { if (!String(l).includes(r)) conflictos.push({ campo: f, local: l, remoto: r }); }
else M[f] = tR > tL ? r : l;
}
for (const k of conflictos) {
const extra = k.campo === 'title' ? `Versión de Google (título): ${k.remoto}` : `Versión de Google: ${k.remoto}`;
M.notes = recortar([M.notes, extra].filter(Boolean).join(M.notes ? '\n\n' : ''), LIMITES.notas);
}
const ya = normalizarTexto(M.notes), nuevas = [...new Set(sueltas)].filter(x => !ya.includes(normalizarTexto(x)));
if (nuevas.length) M.notes = recortar([M.notes, ...nuevas].filter(Boolean).join('\n'), LIMITES.notas);
return { M, conflictos };
}
const avisosTxt = r => (!r || r.useDefault !== false ? 'calendario' : JSON.stringify((r.overrides || []).map(o => [o.method, o.minutes]).sort()));
export function mismoEvento(ev, e, zona) {
const t = x => (x?.dateTime ? JSON.stringify(aLocal(x.dateTime, zona, x.timeZone)) : x?.date || null);
return ev.summary === (e.summary || '') && ev.description === sinHtml(String(e.description || '')).replace(/\r\n?/g, '\n').trim()
&& (ev.location || '') === (e.location || '') && (ev.colorId || null) === (e.colorId || null)
&& ev.transparency === (e.transparency || 'opaque') && t(ev.start) === t(e.start) && t(ev.end) === t(e.end)
&& avisosTxt(ev.reminders) === avisosTxt(e.reminders);
}
export const venceIdDe = id => `${eventIdDe(id)}u`;
export const venceIdNuevo = (id, ms) => `${eventIdDe(id)}u${Math.max(0, Math.round(ms) || 0).toString(32)}`;
export function tareaDeVence(ev) {
const m = /^midia((?:[0-9a-f]{2})+)u[0-9a-v]*$/.exec(String(ev || ''));
if (!m) return null;
try {
const id = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(m[1].match(/../g).map(x => parseInt(x, 16))));
return /^[\w-]{1,100}$/.test(id) ? id : null;
} catch { return null; }
}
export const avisoIdDe = ranura => `aviso${ranura}`;
export const avisoIdNuevo = (ranura, ms) => `${avisoIdDe(ranura)}v${Math.max(0, Math.round(ms) || 0).toString(32)}`;
export const ranuraDeAviso = ev => /^aviso(d\d{8}|t(?:[0-9a-f]{2})+)(?:v[0-9a-v]+)?$/.exec(String(ev || ''))?.[1] || null;
export const ranuraDia = dia => `d${dia.replace(/-/g, '')}`;
export const ranuraTarea = id => `t${eventIdDe(id).slice(PREFIJO_EV.length)}`;
const RE_MARCA_AVISO = /^\s*mi-dia:\s*(aviso|vence)\b/i;
const DESC_AVISO = `${MARCA_AVISO}\nSolo avisa; no es una tarea. Mi Día lo crea, lo cambia y lo quita sola.`;
const NEUTRO = { iep: 'IEP', reporte: 'reporte', llamada: 'llamada', entrega: 'entrega', edicion: 'edición', estudio: 'estudio', rutina: 'rutina' };
export const tituloNeutro = t => `${AREA_LABELS[t.area] || 'Mi Día'}: ${t.kind === 'reunion' ? (t.area === 'escuela' ? 'junta' : 'reunión') : NEUTRO[t.kind] || 'algo importante'}`;
const areasDe = ajustes => (Array.isArray(ajustes?.sync?.areas) ? ajustes.sync.areas : AREAS_SUBEN);
const firmaDe = (summary, dateTime, minutos, colorId) => JSON.stringify([summary, dateTime, minutos, colorId || null]);
function firmaLeida(e, zona) {
const ini = aLocal(e.start?.dateTime, zona, e.start?.timeZone);
const min = e.reminders?.useDefault === false ? (e.reminders.overrides || []).map(o => o.minutes).sort((a, b) => b - a) : null;
return ini ? firmaDe(e.summary || '', `${ini.dia}T${ini.hora}:00`, min, e.colorId) : null;
}
function eventoAviso({ summary, dia, hora, minutos, colorId, zona, ids }) {
const fin = finDe(dia, hora, 15, zona), dateTime = `${dia}T${hora}:00`;
let ms;
try { ms = instante(dia, hora, zona); } catch { ms = comoUtc(dia, hora); }
return {
evento: {
summary, description: DESC_AVISO, location: '', colorId: colorId || null, transparency: 'transparent', reminders: recordatorios(minutos),
start: { dateTime, timeZone: zona, date: null }, end: { dateTime: `${fin.dia}T${fin.hora}:00`, timeZone: zona, date: null }, status: 'confirmed',
},
firma: firmaDe(summary, dateTime, minutos, colorId), ms, ids,
};
}
const nombres = l => { const n = [...new Set(l)]; return n.length > 3 ? `${n.slice(0, 3).join(', ')} y ${n.length - 3} más` : n.join(', '); };
export function tituloAviso(dia, vencen = [], del = []) {
const d = diaCorto(dia), D = d.charAt(0).toUpperCase() + d.slice(1);
if (!del.length) return `Vence ${d}: ${nombres(vencen)}`;
return `${D}: ${nombres(del)}${vencen.length ? ` · vence ${nombres(vencen)}` : ''}`;
}
const avisoAparte = (t, x, hoy, ids, ajustes) => !!t.recurrence && x.que === 'hora' && camposDe(t, { hoy, ids: ids || new Set(), ajustes })?.fecha !== x.dia;
export function avisosDeseados({ tareas = [], ajustes = {}, zona = 'UTC', hoy, ahoraMs = 0, ids } = {}) {
const areas = areasDe(ajustes), neutros = ajustes.avisos?.sinNombre !== false, porDia = new Map(), out = new Map();
for (const t of tareas) {
if (esCopia(t)) continue;
const sube = areas.includes(t.area);
if (!sube && (!neutros || t.eventoRemoto)) continue;
for (const x of momentosDe(momentoAviso(t, ajustes, hoy, ids, ahoraMs))) {
const nombre = sube ? t.title : tituloNeutro(t);
if (x.que === 'hora') {
if (sube && !avisoAparte(t, x, hoy, ids, ajustes)) continue;
const q = eventoAviso({ summary: nombre, dia: x.dia, hora: x.hora, minutos: [...x.perfil], colorId: COLORES[t.area], zona, ids: [t.id] });
if (q.ms > ahoraMs) out.set(ranuraTarea(t.id), q);
} else (porDia.get(x.dia) || porDia.set(x.dia, []).get(x.dia)).push({ t, x, nombre });
}
}
const hora = horaAvisos(ajustes);
for (const [dia, items] of porDia) {
items.sort((a, b) => a.nombre.localeCompare(b.nombre) || String(a.t.id).localeCompare(String(b.t.id)));
const vencen = items.filter(i => i.x.que === 'vence').map(i => i.nombre), del = items.filter(i => i.x.que !== 'vence').map(i => i.nombre);
const summary = tituloAviso(dia, vencen, del);
const minutos = [...new Set(items.flatMap(i => i.x.perfil))].sort((a, b) => b - a);
const colores = [...new Set(items.map(i => COLORES[i.t.area] || null))];
const q = eventoAviso({ summary, dia, hora, minutos, colorId: colores.length === 1 ? colores[0] : null, zona, ids: [...new Set(items.map(i => i.t.id))] });
if (q.ms > ahoraMs) out.set(ranuraDia(dia), q);
}
return out;
}
export function estadoAvisos(t, { tareas = [], ajustes = {}, enlace = {}, zona = 'UTC', hoy, ahoraMs = 0 } = {}) {
const ids = new Set(tareas.map(x => x.id));
const ms = momentosDe(momentoAviso(t, ajustes, hoy, ids, ahoraMs));
if (!ms.length) return null;
if (!ajustes.sync?.conectado) return 'sin-google';
const sube = areasDe(ajustes).includes(t.area);
if (!sube && (ajustes.avisos?.sinNombre === false || t.eventoRemoto)) return 'area';
const futuro = x => { try { return instante(x.dia, x.hora, zona) > ahoraMs; } catch { return true; } };
const vivos = ms.filter(futuro);
if (!vivos.length) return 'pasado';
const deseados = avisosDeseados({ tareas: tareas.some(x => x.id === t.id) ? tareas.map(x => (x.id === t.id ? t : x)) : [...tareas, t], ajustes, zona, hoy, ahoraMs, ids });
const listo = vivos.every(x => {
if (x.que === 'hora' && sube && !avisoAparte(t, x, hoy, ids, ajustes)) return !!t.eventoRemoto && !!t.baseSync && igual(camposDe(t, { hoy, ids, ajustes }), t.baseSync) && t.noSube !== marcaDe(t);
const r = x.que === 'hora' ? ranuraTarea(t.id) : ranuraDia(x.dia), q = deseados.get(r), l = enlace?.[r];
return !!q && !!l?.ev && !l.fallo && l.firma === q.firma;
});
return listo ? 'listo' : 'falta';
}
export const COMPARTE_DIA = 'Comparte día con otra cosa importante: puede avisarte antes.';
export function comparteAvisos(t, { tareas = [], ajustes = {}, zona = 'UTC', hoy, ahoraMs = 0 } = {}) {
const ids = new Set(tareas.map(x => x.id));
const ms = momentosDe(momentoAviso(t, ajustes, hoy, ids, ahoraMs)).filter(x => x.que !== 'hora');
if (!ms.length) return false;
const lista = tareas.some(x => x.id === t.id) ? tareas.map(x => (x.id === t.id ? t : x)) : [...tareas, t];
const d = avisosDeseados({ tareas: lista, ajustes, zona, hoy, ahoraMs, ids });
return ms.some(x => (d.get(ranuraDia(x.dia))?.evento.reminders.overrides || []).some(o => !x.perfil.includes(o.minutes)));
}
export function combinar({ tareas = [], eventos = [], completa = false, entera = true, lapidas = [], retenidas = [], ganaTelefono = false, hoy, zona = 'UTC', ahoraMs = 0, desfaseMs = 0, ajustes = {}, enlaceAvisos = {}, nuevoId = idNuevo } = {}) {
const out = { aCrear: [], aActualizar: [], aBorrar: [], localCambios: [], conflictos: [], borradas: [], porBorrar: [], colaQuitar: [], colaAgregar: [], bajadas: 0, avisos: [], detalle: [], enlaceAvisos: { ...(enlaceAvisos && typeof enlaceAvisos === 'object' ? enlaceAvisos : {}) } };
const porId = new Map(tareas.map(t => [t.id, t]));
const ids = new Set(porId.keys());
const ctx = { hoy, ids, hechos: new Map(), ajustes };
const porEvento = new Map(tareas.filter(t => t.eventoRemoto && !esCopia(t)).map(t => [t.eventoRemoto, t]));
const lapidaId = new Map(lapidas.map(l => [l.id, l])), lapidaEv = new Map(lapidas.map(l => [l.ev, l]));
const retener = new Set(retenidas);
const areas = areasDe(ajustes);
const bajo = (tipo, title) => { out.bajadas++; out.detalle.push({ tipo, title }); };
const aviso = (tipo, texto, id) => out.avisos.push(id ? { tipo, texto, id } : { tipo, texto });
const vistos = new Set(), evVistos = new Set(), evVivos = new Set(), candidatas = [], vences = [], avisosLeidos = [];
let resubidas = 0;
const opc = { zona, hoy, ids, hechos: ctx.hechos, ajustes };
const horaRemota = e => { const ms = Date.parse(e.updated); return Number.isFinite(ms) ? ms : 0; };
const enLocal = ms => Math.min(ahoraMs, ms ? ms - desfaseMs : ahoraMs);
const poner = t => { porId.set(t.id, t); ids.add(t.id); out.localCambios.push({ tipo: 'poner', tarea: t }); return t; };
const soltar = t => poner(sinEnlace(t));
const conflicto = (t, tipo, extra = {}) => out.conflictos.push({ id: t.id, title: t.title, tipo, ...extra });
const limpia = t => !!t.baseSync && igual(camposDe(t, ctx), t.baseSync);
const crear = (t, c, ev) => out.aCrear.push({ id: t.id, evento: taskToEvent(t, { ...opc, campos: c }), base: c, ...(ev ? { ev } : {}) });
const sube = (t, c) => c && t.noSube !== marcaDe(t) && !(canon(t.status) !== 'pendiente' && c.fecha < addDays(hoy, -VENTANA_HECHAS));
const quitarAlla = (t, ev) => {
const op = { clave: `ev:${ev}`, tipo: 'borrar', ev, etag: null, title: t.title, area: t.area };
out.colaAgregar.push(op); out.aBorrar.push({ id: op.clave, ev, etag: null, lapida: true });
};
function borradoAlla(t) {
const c = camposDe(t, ctx);
vistos.add(t.id);
if (t.recurrence) {
const dia = t.baseSync?.fecha || c?.fecha;
if (esFecha(dia) && t.lastDoneDay !== dia && !ids.has(`${t.id}_${dia}`)) {
out.localCambios.push({ tipo: 'ocurrencia', id: t.id, dia, status: 'saltada' });
ctx.hechos.set(t.id, new Set([...(ctx.hechos.get(t.id) || []), dia]));
bajo('cambio', t.title);
aviso('saltada', `"${t.title}" se borró en Google solo esa vez: la salté y sigue repitiéndose.`, t.id);
}
const n = soltar(t), sig = camposDe(n, ctx);
if (sube(n, sig)) crear(n, sig, eventIdNuevo(t.id, ahoraMs));
return;
}
if (!limpia(t) && c) {
conflicto(t, 'borrada-alla');
crear(soltar(t), c, eventIdNuevo(t.id, ahoraMs));
} else if (canon(t.status) !== 'pendiente' || !c) soltar(t);
else candidatas.push(t);
}
function nueva(e, info, id, origen) {
const c = info.campos, rrule = info.rrule ? leerRrule(info.rrule) : null, rec = rrule || info.repite;
const tR = horaRemota(e);
let t = crearTarea({
id, title: c.title || 'Sin título', area: c.area, kind: c.kind, durationMin: c.durationMin, priority: c.priority,
day: c.sinDia ? null : c.fecha, start: c.hora && !c.sinDia ? `${c.fecha}T${c.hora}` : null, dueDate: c.sinDia ? c.fecha : c.dueDate,
fixed: c.fixed, status: rec ? 'pendiente' : c.status, steps: c.steps, lugar: c.lugar, source: origen, recurrence: rec, importante: c.importante,
notes: recortar([...info.sueltas, c.notes].filter(Boolean).join('\n'), LIMITES.notas),
}, ajustes, enLocal(tR));
if (t.status === 'hecha') t.doneAt = enLocal(tR);
t.updatedAt = enLocal(tR);
bajo('nueva', t.title);
if (!areas.includes(t.area)) {
poner(t); quitarAlla(t, e.id);
aviso('area', `"${t.title}" es de un área que no se sube a Google: la traje al teléfono y la quité de Google.`, t.id);
return;
}
if (rrule) {
poner(t);
out.aBorrar.push({ id: null, ev: e.id, etag: e.etag });
const base = camposDe(t, ctx);
if (base) crear(t, base);
return;
}
const base = camposDe(t, ctx);
t = poner({ ...t, eventoRemoto: e.id, etagRemota: e.etag, syncedAt: ahoraMs, baseSync: { ...base, ...definidos(c) } });
const ev = taskToEvent(t, { ...opc, campos: base });
if (!mismoEvento(ev, e, zona)) out.aActualizar.push({ id: t.id, ev: e.id, etag: e.etag, evento: ev, base });
}
function unir(t, e, info) {
const L = camposDe(t, ctx);
if (!L) return;
vistos.add(t.id);
const R = { ...info.campos };
let ocurrencia = null;
if (t.recurrence) {
if (R.status && R.status !== 'pendiente' && R.fecha) ocurrencia = { dia: R.fecha, status: R.status };
delete R.fecha; delete R.sinDia; delete R.status;
}
const B = t.baseSync && typeof t.baseSync === 'object' ? t.baseSync : null;
const tR = horaRemota(e);
const { M, conflictos } = mezclar(L, R, B, marcaDe(t) + desfaseMs, tR, basesViejasDe(t), info.sueltas);
conflictos.forEach(k => conflicto(t, 'ambos', k));
let n = aplicar(t, M, { ajustes, doneAt: enLocal(tR) });
if (ocurrencia && t.lastDoneDay !== ocurrencia.dia && !ids.has(`${t.id}_${ocurrencia.dia}`)) {
out.localCambios.push({ tipo: 'ocurrencia', id: t.id, ...ocurrencia, doneAt: enLocal(tR) });
ctx.hechos.set(t.id, new Set([...(ctx.hechos.get(t.id) || []), ocurrencia.dia]));
bajo('cambio', t.title);
}
const base = camposDe(n, ctx);
if (!ocurrencia && !igual(base, L)) bajo('cambio', n.title);
const { baseVieja: _v, basesViejas: _vs, ...sinVieja } = n;
n = { ...sinVieja, eventoRemoto: e.id, etagRemota: e.etag, syncedAt: ahoraMs, baseSync: { ...base, ...definidos(info.campos) } };
if (!igual(n, t)) poner(n);
const ev = taskToEvent(n, { ...opc, campos: base });
if (!mismoEvento(ev, e, zona)) out.aActualizar.push({ id: n.id, ev: e.id, etag: e.etag, evento: ev, base, cambioLocal: !limpia(t) });
}
for (const e of eventos) {
if (!e?.id || evVistos.has(e.id)) continue;
evVistos.add(e.id);
if (ranuraDeAviso(e.id)) { avisosLeidos.push(e); if (e.status !== 'cancelled') evVivos.add(e.id); continue; }
if (tareaDeVence(e.id)) { vences.push(e); continue; }
if (RE_MARCA_AVISO.test(sinHtml(String(e.description || '')))) continue;
const info = leerEvento(e, zona);
let t = porEvento.get(e.id) || (info.id && porId.get(info.id)) || null;
if (t && (esCopia(t) || esExterna(t))) t = null;
if (t && (retener.has(t.id) || !areas.includes(t.area))) continue;
const copiado = t && t.eventoRemoto && t.eventoRemoto !== e.id;
if (e.status === 'cancelled') {
const l = lapidaEv.get(e.id);
if (l) out.colaQuitar.push(l.id);
if (t && !copiado && t.eventoRemoto === e.id && !completa) borradoAlla(t);
continue;
}
evVivos.add(e.id);
const nombre = e.summary || 'Evento';
info.avisos.forEach(a => aviso('formato', `"${nombre}" cambió en Google con algo que no entendí (${a}); quedó en las notas.`, t?.id));
if (copiado) t = null;
if (!info.campos.fecha) { aviso('formato', `"${nombre}" no tiene una fecha que entienda; no lo traje.`); continue; }
if (ganaTelefono) {
const c = t && !vistos.has(t.id) ? camposDe(t, ctx) : null;
if (!c) continue;
vistos.add(t.id);
const n = poner({ ...sinEnlace(t), eventoRemoto: e.id, etagRemota: e.etag, syncedAt: ahoraMs, baseSync: { ...c, ...definidos(info.campos) } });
const ev = taskToEvent(n, { ...opc, campos: c });
if (!mismoEvento(ev, e, zona)) out.aActualizar.push({ id: n.id, ev: e.id, etag: e.etag, evento: ev, base: c, cambioLocal: true });
continue;
}
if (!t) {
const l = (info.id && lapidaId.get(info.id)) || lapidaEv.get(e.id);
if (l) {
if (l.etag && l.etag === e.etag) continue;
out.colaQuitar.push(l.id);
conflicto({ id: l.id, title: info.campos.title || '' }, 'borrada-aqui');
nueva(e, info, /^[\w-]{1,100}$/.test(l.id) && !porId.has(l.id) ? l.id : nuevoId('t'), 'calendar');
continue;
}
const id = info.marcado && info.id && !porId.has(info.id) && !copiado ? info.id : nuevoId('t');
nueva(e, info, id, 'calendar');
continue;
}
if (t.etagRemota && t.etagRemota === e.etag && t.baseSync) continue;
unir(t, e, info);
}
if (candidatas.length > LIMITE_BORRAR) {
out.porBorrar = candidatas.map(t => ({ id: t.id, titulo: t.title, marca: marcaDe(t) }));
candidatas.forEach(t => retener.add(t.id));
} else for (const t of candidatas) {
out.localCambios.push({ tipo: 'borrar', id: t.id, papelera: true });
out.borradas.push({ id: t.id, title: t.title }); bajo('borrada', t.title);
}
const borradas = new Set(out.localCambios.filter(c => c.tipo === 'borrar').map(c => c.id));
const viejo = addDays(hoy, -DIAS_LIMPIAR);
for (const t0 of tareas) {
let t = porId.get(t0.id);
if (!t || vistos.has(t.id) || borradas.has(t.id) || retener.has(t.id) || esCopia(t) || esExterna(t)) continue;
if (t.eventoRemoto && !areas.includes(t.area)) {
if (t.baseSync && areas.includes(t.baseSync.area)) { quitarAlla(t, t.eventoRemoto); soltar(t); }
continue;
}
const c = areas.includes(t.area) ? camposDe(t, ctx) : null;
if (t.eventoRemoto) {
if (completa && entera && !evVivos.has(t.eventoRemoto)) { t = soltar(t); if (sube(t, c)) resubidas++; }
else if (!c) { out.aBorrar.push({ id: t.id, ev: t.eventoRemoto, etag: t.etagRemota }); soltar(t); continue; }
else if (canon(t.status) !== 'pendiente' && [c.fecha, Number.isFinite(t.doneAt) ? toDay(new Date(t.doneAt)) : ''].sort()[1] < viejo) {
quitarAlla(t, t.eventoRemoto); soltar(t); continue;
} else {
if (!igual(c, t.baseSync) && t.noSube !== marcaDe(t)) out.aActualizar.push({ id: t.id, ev: t.eventoRemoto, etag: t.etagRemota || null, evento: taskToEvent(t, { ...opc, campos: c }), base: c, cambioLocal: true });
continue;
}
}
if (sube(t, c)) crear(t, c);
}
repasarAvisos();
if (resubidas) aviso('resubidas', `${resubidas} ${resubidas === 1 ? 'tarea no estaba' : 'tareas no estaban'} en el calendario de Google: las subí otra vez.`);
function repasarAvisos() {
const enlace = out.enlaceAvisos;
const yaVan = new Set(lapidas.map(l => l.ev));
const quitarViejo = (ev, title) => {
if (!ev || yaVan.has(ev)) return;
yaVan.add(ev);
const op = { clave: `ev:${ev}`, tipo: 'borrar', ev, etag: null, title };
out.colaAgregar.push(op); out.aBorrar.push({ id: op.clave, ev, etag: null, lapida: true });
};
for (const e of vences) if (e.status === 'cancelled') { const l = lapidaEv.get(e.id); if (l) out.colaQuitar.push(l.id); } else quitarViejo(e.id, e.summary || 'Vence');
for (const t of [...porId.values()]) {
if (!t.venceRemoto || borradas.has(t.id)) continue;
quitarViejo(t.venceRemoto.ev, `Vence: ${t.title}`);
const { venceRemoto: _v, ...n } = t; poner(n);
}
if (completa && entera) for (const [r, l] of Object.entries(enlace)) if (l?.ev && !evVivos.has(l.ev)) delete enlace[r];
const usados = new Set();
for (const e of avisosLeidos) {
const r = ranuraDeAviso(e.id), l = enlace[r];
if (e.status === 'cancelled') { usados.add(e.id); const lp = lapidaEv.get(e.id); if (lp) out.colaQuitar.push(lp.id); if (l?.ev === e.id) delete enlace[r]; continue; }
if (lapidaEv.has(e.id)) continue;
if (l?.ev && l.ev !== e.id) { out.aBorrar.push({ id: null, ev: e.id, etag: e.etag || null }); continue; }
const ini = aLocal(e.start?.dateTime, zona, e.start?.timeZone);
let ms = l?.ms;
try { if (ini) ms = instante(ini.dia, ini.hora, zona); } catch { }
enlace[r] = { ev: e.id, firma: firmaLeida(e, zona), ms: Number.isFinite(ms) ? ms : 0 };
}
const deseados = avisosDeseados({ tareas: [...porId.values()].filter(t => !borradas.has(t.id)), ajustes, zona, hoy, ahoraMs, ids });
for (const r of new Set([...Object.keys(enlace), ...deseados.keys()])) {
const q = deseados.get(r), l = enlace[r] || null;
if (!q) {
const yaSono = Number.isFinite(l?.ms) && l.ms <= ahoraMs;
if (l?.ev && yaSono && l.ms > ahoraMs - DIAS_LIMPIAR * 864e5) continue;
if (l?.ev) { quitarViejo(l.ev, 'un aviso'); usados.add(l.ev); }
delete enlace[r]; continue;
}
const x = { id: null, aviso: r, evento: q.evento, firma: q.firma, ms: q.ms };
if (l?.ev) { if (l.firma !== q.firma) out.aActualizar.push({ ...x, ev: l.ev, etag: null }); }
else if (!l?.fallo || l.firma !== q.firma) out.aCrear.push({ ...x, ev: usados.has(avisoIdDe(r)) || yaVan.has(avisoIdDe(r)) ? avisoIdNuevo(r, ahoraMs) : avisoIdDe(r) });
}
}
for (const l of lapidas) {
if (out.colaQuitar.includes(l.id)) continue;
if (porId.has(l.id) || (completa && entera && !evVivos.has(l.ev))) { out.colaQuitar.push(l.id); continue; }
out.aBorrar.push({ id: l.id, ev: l.ev, etag: l.etag || null, lapida: true });
}
return out;
}
export function pendientes({ tareas, lapidas = [], hoy, ajustes, zona, ahoraMs, enlaceAvisos }) {
const r = combinar({ tareas, lapidas, hoy, ajustes, zona, ahoraMs, enlaceAvisos });
return r.aCrear.length + r.aActualizar.length + r.aBorrar.length;
}
export function combinarExternos({ tareas = [], cal, eventos = [], desde, hasta, zona, ajustes = {}, ahoraMs = 0 }) {
const pref = `cal:${cal.id}:`, out = { nuevas: [], cambiar: [], borrar: [] };
const mias = new Map(tareas.filter(t => t.importKey?.startsWith(pref)).map(t => [t.importKey, t]));
const vistas = new Set();
for (const e of eventos) {
if (!e?.id || e.status === 'cancelled' || !e.start?.dateTime) continue;
if (ahoraMs && msDe(e.end?.dateTime ? e.end : e.start, zona) <= ahoraMs) continue;
if ((e.attendees || []).some(a => a.self && a.responseStatus === 'declined')) continue;
const ini = aLocal(e.start.dateTime, zona, e.start.timeZone);
if (!ini) continue;
const key = pref + e.id;
vistas.add(key);
const datos = {
title: recortar(String(e.summary || 'Ocupado').replace(/\s+/g, ' ').trim(), LIMITES.titulo).trim() || 'Ocupado',
day: ini.dia, start: `${ini.dia}T${ini.hora}`, fixed: true,
durationMin: acotarDuracion(Math.round((msDe(e.end, zona) - msDe(e.start, zona)) / 60000)) || 30,
lugar: recortar(String(e.location || '').trim(), LIMITES.lugar) || null,
};
const t = mias.get(key);
if (!t) out.nuevas.push(crearTarea({ ...datos, area: cal.area, kind: 'reunion', source: 'calendar', importKey: key }, ajustes, ahoraMs));
else if (canon(t.status) === 'pendiente' && Object.keys(datos).some(k => !igual(t[k], datos[k]))) out.cambiar.push(normalizarTarea({ ...t, ...datos }, ajustes));
}
for (const [key, t] of mias) if (!vistas.has(key) && t.status === 'pendiente' && t.day >= desde && t.day <= hasta) out.borrar.push(t.id);
return out;
}
export function compromisosPasados(tareas = [], ahoraMs) {
return tareas.filter(t => esCompromiso(t) && canon(t.status) === 'pendiente' && typeof t.start === 'string' && (() => {
const [d, h = '00:00'] = t.start.split('T'), [y, m, dd] = d.split('-').map(Number), [hh, mi] = h.split(':').map(Number);
return new Date(y, m - 1, dd, hh, mi + (Number(t.durationMin) || 30)).getTime() <= ahoraMs;
})()).map(t => t.id);
}

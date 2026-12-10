import { AREAS, AREA_LABELS, KIND_LABELS, esCompromiso, esImportante } from './modelo.js';
import { toDay, toHHmm } from './tiempo.js';
import { hechasConDia, trabajo, movidasUnicas } from './estadisticas.js';
export const BOM = '﻿';
export const AVISO_CSV = 'Los títulos pueden llevar nombres (clientes, estudiantes): guárdalo en un lugar privado.';
export const NOTA_APOSTROFO = "Si ves un ' al inicio de una celda, es para proteger la hoja.";
const PELIGRO = /^\s*[=+\-@]|^[\t\r]/;
export const separadorDe = settings => (settings?.csvSeparador === ';' ? ';' : ',');
export function celda(v, sep = ',') {
if (v == null || v === '') return '';
if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
let s = String(v);
if (PELIGRO.test(s)) s = `'${s}`;
return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const armarCsv = (filas, sep = ',') => BOM + filas.map(f => f.map(c => celda(c, sep)).join(sep)).join('\r\n') + '\r\n';
const ESTADO = { pendiente: 'Pendiente', en_curso: 'En curso', hecha: 'Hecha', saltada: 'Hoy no' };
const cuando = ms => (Number.isFinite(ms) ? `${toDay(new Date(ms))} ${toHHmm(new Date(ms))}` : '');
const entero = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : '');
export function csvTareas(state, movidas, { notas = false, sep = ',' } = {}) {
const veces = new Map(), delDia = new Map();
for (const e of movidasUnicas(movidas?.lista || [])) {
veces.set(e.tarea, (veces.get(e.tarea) || 0) + 1);
delDia.set(`${e.tarea}|${e.dia}`, (delDia.get(`${e.tarea}|${e.dia}`) || 0) + 1);
}
const vecesDe = id => { const c = /^(.+)_(\d{4}-\d{2}-\d{2})$/.exec(id); return (c ? delDia.get(`${c[1]}|${c[2]}`) : veces.get(id)) || 0; };
const cab = ['Título', 'Área', 'Tipo', 'Estado', 'Día', 'Fecha límite', 'Hecha el', 'Duración planeada (min)', 'Minutos trabajados', 'Importante', 'Veces que se movió', 'Se repite'];
if (notas) cab.push('Notas');
const tareas = [...(state.tasks instanceof Map ? state.tasks.values() : state.tasks || [])].filter(t => t && !esCompromiso(t));
const clave = t => (t.day || (Number.isFinite(t.doneAt) ? toDay(new Date(t.doneAt)) : '') || t.dueDate || '9999');
tareas.sort((a, b) => clave(a).localeCompare(clave(b)) || String(a.title).localeCompare(String(b.title)));
const filas = tareas.map(t => {
const f = [t.title, AREA_LABELS[t.area] || AREA_LABELS.personal, KIND_LABELS[t.kind] || KIND_LABELS.otro, ESTADO[t.status] || t.status || '',
t.day || '', t.dueDate || '', t.status === 'hecha' ? cuando(t.doneAt) : '', entero(t.durationMin),
entero(t.status === 'hecha' ? t.actualMin : t.workedMin), esImportante(t) ? 'Sí' : 'No', vecesDe(String(t.id)),
t.recurrence ? (t.recurrence.freq === 'diaria' ? 'Cada día' : 'Cada semana') : ''];
if (notas) f.push(t.notes || '');
return f;
});
return armarCsv([cab, ...filas], sep);
}
export function csvTiempo(state, { sep = ',', ahoraMs = null } = {}) {
const dias = new Map();
const de = dia => dias.get(dia) || dias.set(dia, { ...Object.fromEntries(AREAS.map(a => [a, 0])), medido: 0, planeado: 0, n: 0 }).get(dia);
for (const x of trabajo(state, ahoraMs)) { const d = de(x.dia); d[x.area] += x.min; d[x.medido ? 'medido' : 'planeado'] += x.min; }
for (const x of hechasConDia(state)) de(x.dia).n++;
const cab = ['Día', ...AREAS.map(a => `${AREA_LABELS[a]} (min)`), 'Total (min)', 'Medido (min)', 'Planeado (min)', 'Tareas hechas'];
const filas = [...dias].sort((a, b) => a[0].localeCompare(b[0]))
.map(([dia, d]) => [dia, ...AREAS.map(a => d[a]), AREAS.reduce((s, a) => s + d[a], 0), d.medido, d.planeado, d.n]);
return armarCsv([cab, ...filas], sep);
}

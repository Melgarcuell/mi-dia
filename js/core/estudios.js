import { tasksForDay, weekLoad } from './planner.js';
import { daysBetween, addDays, toDay, weekday } from './tiempo.js';
import { lunesDe } from './escuela.js';
import { diasDescansoDe } from './personal.js';
import { activa, todasLasTareas as todas, cuando, cuenta, textoVence, diaTarea } from './areas-comun.js';
export { textoVence };
const porCreacion = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);
export const esEntrega = t => t.kind === 'entrega' || (!!t.dueDate && t.kind !== 'estudio');
export const fechaEntrega = t => t.dueDate || (t.fixed && typeof t.start === 'string' ? t.start.slice(0, 10) : null);
const pasosDe = t => {
const pasos = t.steps || [];
return { hechos: pasos.filter(p => p.done).length, total: pasos.length, siguiente: pasos.find(p => !p.done)?.text || null };
};
export function entregasEstudios(state, hoy, { area = 'estudios' } = {}) {
const ts = todas(state);
return ts.filter(t => t.area === area && esEntrega(t) && activa(t) && !t.recurrence)
.map(t => {
const fecha = fechaEntrega(t), faltan = fecha ? daysBetween(hoy, fecha) : null;
const bl = ts.filter(b => b.kind === 'estudio' && b.paraEntrega === t.id && b.status !== 'saltada' && !b.recurrence);
const hechos = bl.filter(b => b.status === 'hecha');
return {
tarea: t, fecha, faltan, cerca: faltan !== null && faltan <= 7, curso: t.curso || null, pasos: pasosDe(t),
bloques: { hechos: hechos.length, total: bl.length, min: hechos.reduce((a, b) => a + (b.actualMin || b.durationMin || 0), 0) },
};
})
.sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9') || porCreacion(a.tarea, b.tarea));
}
export function bloquesDeSemana(state, hoy, { area = 'estudios' } = {}) {
const inicio = lunesDe(hoy), fin = addDays(inicio, 6);
const vistos = new Map();
const poner = (t, dia) => {
if (t.area !== area || t.kind !== 'estudio' || t.status === 'saltada') return;
const clave = t.recurrence ? `${t.id}@${dia}` : t.id;
if (!vistos.has(clave)) vistos.set(clave, { tarea: t, dia, hecho: t.status === 'hecha', min: t.status === 'hecha' ? (t.actualMin || t.durationMin || 0) : (t.durationMin || 0) });
};
for (let i = 0; i < 7; i++) {
const d = addDays(inicio, i);
for (const t of tasksForDay(state, d, null)) poner(t, d);
}
for (const t of todas(state)) {
if (t.status !== 'hecha' || !Number.isFinite(t.doneAt)) continue;
const d = toDay(new Date(t.doneAt));
if (d >= inicio && d <= fin) poner(t, d);
}
const bloques = [...vistos.values()].sort((a, b) => a.dia.localeCompare(b.dia) || (a.tarea.start || '').localeCompare(b.tarea.start || '') || porCreacion(a.tarea, b.tarea));
const hechos = bloques.filter(b => b.hecho);
const antes = todas(state)
.filter(t => t.area === area && t.kind === 'estudio' && activa(t) && !t.recurrence && diaTarea(t) && diaTarea(t) < inicio)
.map(t => ({ tarea: t, dia: diaTarea(t) }))
.sort((a, b) => a.dia.localeCompare(b.dia) || porCreacion(a.tarea, b.tarea));
return {
inicio, fin, bloques, hechos: hechos.length, total: bloques.length,
minHechos: hechos.reduce((a, b) => a + b.min, 0), minPlaneados: bloques.reduce((a, b) => a + b.min, 0), antes,
};
}
export function planBloque(state, ahora, { min = 45, hasta = null } = {}) {
const hoy = toDay(ahora);
const descanso = new Set(diasDescansoDe(state?.settings));
for (const r of weekLoad(state, ahora, 7)) {
if (hasta && r.date >= hasta) break;
if (r.dormido || descanso.has(weekday(r.date))) continue;
if ((r.freeMin || 0) - (r.neededMin || 0) >= min) return { dia: r.date, nota: '' };
}
const man = addDays(hoy, 1);
if (!hasta) return { dia: man, nota: '' };
if (man < hasta) return { dia: man, nota: 'No vi un hueco libre antes de la entrega: te lo propongo para mañana.' };
if (hasta <= hoy) return { dia: hoy, nota: 'La entrega ya es hoy: un rato de estudio hoy ya ayuda.' };
return { dia: hoy, nota: 'No vi un hueco libre antes de la entrega: te lo propongo para hoy.' };
}
export const diaParaBloque = (state, ahora, opciones) => planBloque(state, ahora, opciones).dia;
export const entregaMasCercana = entregas => entregas.find(e => e.fecha && e.faltan >= 0) || entregas.find(e => e.fecha) || entregas[0] || null;
export const nombreEntrega = t => (/\bentrega\b/i.test(t.title) ? t.title : `Entrega de ${t.title}`);
export function avisosEstudios(state, hoy) {
const out = [];
const poner = (orden, clave, texto) => out.push({ orden, clave, texto });
for (const e of entregasEstudios(state, hoy)) {
if (!e.cerca) continue;
const n = e.faltan, nom = nombreEntrega(e.tarea);
const pasos = e.pasos.total ? `: llevas ${e.pasos.hechos} de ${cuenta(e.pasos.total, 'paso', 'pasos')}` : '';
poner(n, 'entrega:' + e.tarea.id, n < 0 ? `${nom}: su fecha ya pasó. Un paso hoy ya ayuda.` : `${nom} ${n === 0 ? 'vence hoy' : n === 1 ? 'vence mañana' : cuando(n)}${pasos}`);
}
const s = bloquesDeSemana(state, hoy);
if (s.total) {
const texto = s.hechos >= s.total ? `Esta semana: ${s.hechos} de ${cuenta(s.total, 'bloque', 'bloques')}. ¡Bien hecho!` : `Esta semana: ${s.hechos} de ${cuenta(s.total, 'bloque', 'bloques')}`;
poner(3.5, 'bloques', texto);
}
return out;
}

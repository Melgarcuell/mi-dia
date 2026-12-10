import { buildDayPath, validCallWindow } from './planner.js';
import { parseHHmm, weekday, minutesOfDay, toDay } from './tiempo.js';
import { diasDescansoDe } from './personal.js';
import { hayEscuela as hayEscuelaDia } from './escuela.js';
export const NOMBRES = { manana: 'Mañana', escuela: 'Escuela', tarde: 'Tarde', noche: 'Noche' };
export function hayEscuela(settings = {}, dia) {
return hayEscuelaDia(dia, settings) && !diasDescansoDe(settings).includes(weekday(dia));
}
export function paradasDeHoy(state, dia, now) {
const { stops = [], currentId = null } = buildDayPath(state, dia, now) || {};
const tareas = state.tasks instanceof Map ? state.tasks : new Map();
const escuela = hayEscuela(state.settings || {}, dia);
const v = validCallWindow(state.settings || {}), ini = v && parseHHmm(v[0]), fin = v && parseHHmm(v[1]);
const ahora = now instanceof Date && toDay(now) === dia ? minutesOfDay(now) : null;
const ps = stops.map(s => ({ ...s, a: parseHHmm(s.start), b: parseHHmm(s.end), taskIds: [...(s.taskIds || [])] }));
if (v) {
const dentro = ps.filter(p => p.b > ini && p.a < fin && (ahora === null || p.b > ahora));
for (const p of ps) {
if (p.b > ini && p.a < fin) continue;
for (const id of [...p.taskIds]) {
const t = tareas.get(id);
const fija = typeof t?.start === 'string' && t.start.slice(0, 10) === dia;
if (!t || t.kind !== 'llamada' || fija || !['pendiente', 'en_curso'].includes(t.status)) continue;
const otra = dentro.find(x => !(escuela && x.id === 'escuela' && t.area !== 'escuela')) || dentro[0];
if (!otra || otra === p) continue;
p.taskIds.splice(p.taskIds.indexOf(id), 1);
otra.taskIds.push(id);
}
}
}
return ps.flatMap(p => {
const ts = p.taskIds.map(id => tareas.get(id)).filter(Boolean);
const total = ts.length, done = ts.filter(t => t.status === 'hecha').length;
if (p.id === 'escuela' && !escuela && !total && p.id !== currentId) return [];
const status = p.id === currentId ? 'actual' : !total ? 'vacia' : done === total ? 'hecha' : 'pendiente';
const pend = ts.filter(t => t.status !== 'hecha'), ver = pend.length ? pend : ts;
const { a, b, ...resto } = p, n = {};
for (const t of ts) n[t.area] = (n[t.area] || 0) + 1;
const area = Object.keys(n).sort((x, y) => n[y] - n[x])[0] || p.area;
return [{ ...resto, area, total, done, status, nombre: p.id === 'escuela' && !escuela ? 'Mediodía' : NOMBRES[p.id] || p.id,
titulos: ver.slice(0, 2).map(t => t.title), mas: Math.max(0, ver.length - 2) }];
});
}

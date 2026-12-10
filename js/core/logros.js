import { AREAS, esCompromiso } from './modelo.js';
import { toDay, addDays, isDay, weekday, parseHHmm, minutesOfDay } from './tiempo.js';
import { tasksForDay, rankOf } from './planner.js';
import { computeStreak, diaConBono } from './racha.js';
import { META_SEMANAL, ajustesIniciales } from '../data/predeterminados.js';
export const BONO_DIA_COMPLETO = 20;
const PUNTOS_BASE = 10;
const PUNTOS_DURACION_TOPE = 12;
const PUNTOS_FIJA = 5;
const PUNTOS_TOPE = 35;
const BONO_PRIORIDAD = [8, 6, 4, 2];
const comoDia = (x) => (x instanceof Date ? toDay(x) : String(x));
function valores(x) {
if (!x) return [];
if (x instanceof Map) return [...x.values()];
if (Array.isArray(x)) return x;
if (typeof x === 'object') return Object.values(x);
return [];
}
function tareasUnicas(state) {
const vistos = new Map();
for (const t of valores(state && state.tasks)) {
if (t && typeof t === 'object' && t.id != null && !vistos.has(String(t.id))) vistos.set(String(t.id), t);
}
return vistos;
}
function diaHecha(t) {
if (Number.isFinite(t.doneAt)) return toDay(new Date(t.doneAt));
return isDay(t.day) ? t.day : null;
}
function hechas(state, hasta) {
const porId = tareasUnicas(state);
const out = [];
for (const t of porId.values()) {
if (t.status !== 'hecha') continue;
const dia = diaHecha(t);
if (!dia || (hasta && dia > hasta)) continue;
if (t.recurrence && porId.has(`${t.id}_${dia}`)) continue;
out.push({ t, dia });
}
out.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1
: ((a.t.doneAt ?? 0) - (b.t.doneAt ?? 0)) || (String(a.t.id) < String(b.t.id) ? -1 : 1)));
return out;
}
function registros(state, hasta) {
return valores(state && state.days)
.filter((l) => l && isDay(l.date) && (!hasta || l.date <= hasta))
.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
function diasConAvance(lista, logs) {
const s = new Set(lista.map((x) => x.dia));
for (const l of logs) if (l.withProgress) s.add(l.date);
return s;
}
const minutosDe = (t) => (Number.isFinite(t.actualMin) && t.actualMin > 0 ? t.actualMin : Number(t.durationMin) || 0);
const lunesDe = (dia) => addDays(dia, 1 - weekday(dia));
function metaSemanal(settings) {
const g = (settings && settings.weeklyGoal) || {};
const ent = (v, def) => (Number.isFinite(v) && v >= 1 ? Math.floor(v) : def);
return { days: ent(g.days, META_SEMANAL.days), tasks: ent(g.tasks, META_SEMANAL.tasks) };
}
const pct = (a, b) => (b > 0 ? Math.min(100, Math.floor((a / b) * 100)) : 0);
export function priorityBonus(task, settings) {
if (!task) return 0;
const order = settings && Array.isArray(settings.priorityOrder) ? settings.priorityOrder : ajustesIniciales().priorityOrder;
const pos = rankOf({ kind: task.kind, area: task.area }, { priorityOrder: order }, null) - 1;
return pos >= 0 && pos < order.length ? (BONO_PRIORIDAD[pos] || 0) : 0;
}
export function pointsForTask(task, settings) {
if (!task || task.status !== 'hecha' || esCompromiso(task)) return 0;
const dur = Number(task.durationMin);
const extra = Number.isFinite(dur) && dur > 0 ? Math.min(PUNTOS_DURACION_TOPE, 2 * Math.floor(dur / 15)) : 0;
const total = PUNTOS_BASE + extra + priorityBonus(task, settings) + (task.fixed ? PUNTOS_FIJA : 0);
return Math.min(PUNTOS_TOPE, total);
}
const umbral = (n) => 50 * n * (n - 1);
export function levelForXp(xp) {
let level = 1;
while (xp >= umbral(level + 1)) level++;
const xpInLevel = xp - umbral(level);
const xpForNext = 100 * level;
return { xp, level, xpInLevel, xpForNext, pct: pct(xpInLevel, xpForNext) };
}
const INSIGNIAS = [
{ id: 'primera-tarea', name: 'Primer paso', desc: 'Terminaste tu primera tarea.', icon: 'estrella', tipo: 'cuenta', n: 1 },
{ id: 'racha-3', name: 'Tres seguidos', desc: '3 días seguidos con avance.', icon: 'fuego', tipo: 'racha', n: 3 },
{ id: 'racha-7', name: 'Semana seguida', desc: '7 días seguidos con avance.', icon: 'fuego', tipo: 'racha', n: 7 },
{ id: 'racha-14', name: 'Dos semanas', desc: '14 días seguidos con avance.', icon: 'fuego', tipo: 'racha', n: 14 },
{ id: 'racha-30', name: 'Un mes entero', desc: '30 días seguidos con avance.', icon: 'fuego', tipo: 'racha', n: 30 },
{ id: 'llamadas-10', name: 'Buena voz', desc: '10 llamadas hechas.', icon: 'llamada', tipo: 'cuenta', n: 10, f: (t) => t.kind === 'llamada' },
{ id: 'llamadas-50', name: 'Al teléfono', desc: '50 llamadas hechas.', icon: 'llamada', tipo: 'cuenta', n: 50, f: (t) => t.kind === 'llamada' },
{ id: 'ediciones-5', name: 'Primer corte', desc: '5 ediciones terminadas.', icon: 'edicion', tipo: 'cuenta', n: 5, f: (t) => t.kind === 'edicion' },
{ id: 'ediciones-25', name: 'Mano de editor', desc: '25 ediciones terminadas.', icon: 'edicion', tipo: 'cuenta', n: 25, f: (t) => t.kind === 'edicion' },
{ id: 'tareas-25', name: 'En marcha', desc: '25 tareas hechas.', icon: 'check', tipo: 'cuenta', n: 25 },
{ id: 'tareas-100', name: 'Cien', desc: '100 tareas hechas.', icon: 'check', tipo: 'cuenta', n: 100 },
{ id: 'tareas-500', name: 'Quinientas', desc: '500 tareas hechas.', icon: 'estrella', tipo: 'cuenta', n: 500 },
{ id: 'dia-completo', name: 'Día completo', desc: 'Terminaste todo lo del día.', icon: 'check', tipo: 'diaCompleto' },
{ id: 'madrugador', name: 'Madrugador', desc: 'Una tarea hecha temprano, antes de las 8:00.', icon: 'reloj', tipo: 'madrugador' },
{ id: 'cuatro-areas', name: 'Las cuatro áreas', desc: 'Avance en las 4 áreas el mismo día.', icon: 'estrella', tipo: 'cuatroAreas' },
{ id: 'meta-semanal', name: 'Meta semanal', desc: 'Cumpliste la meta de una semana.', icon: 'semana', tipo: 'semana' },
{ id: 'entrega-a-tiempo', name: 'Antes de tiempo', desc: 'Una entrega lista antes de su fecha.', icon: 'entrega', tipo: 'entrega' },
{ id: 'regreso', name: 'De vuelta', desc: 'Retomaste el ritmo tras un día de pausa.', icon: 'luna', tipo: 'regreso' },
{ id: 'area-escuela', name: 'Escuela al día', desc: '10 tareas de Escuela hechas.', icon: 'escuela', tipo: 'cuenta', n: 10, f: (t) => t.area === 'escuela' },
{ id: 'area-mdg', name: 'MDG en marcha', desc: '10 tareas de MDG hechas.', icon: 'mdg', tipo: 'cuenta', n: 10, f: (t) => t.area === 'mdg' },
{ id: 'area-estudios', name: 'Estudiando', desc: '10 tareas de Estudios hechas.', icon: 'estudios', tipo: 'cuenta', n: 10, f: (t) => t.area === 'estudios' },
{ id: 'area-personal', name: 'Para ti', desc: '10 tareas personales hechas.', icon: 'personal', tipo: 'cuenta', n: 10, f: (t) => t.area === 'personal' },
];
export const BADGES = Object.freeze(INSIGNIAS.map(({ id, name, desc, icon }) => Object.freeze({ id, name, desc, icon })));
function primero(lista, f) {
const x = lista.find(f);
return x ? x.dia : null;
}
function evaluar(def, c) {
switch (def.tipo) {
case 'cuenta': {
const l = def.f ? c.hechas.filter((x) => def.f(x.t)) : c.hechas;
return { earnedOn: l.length >= def.n ? l[def.n - 1].dia : null, progress: Math.min(1, l.length / def.n) };
}
case 'racha':
return { earnedOn: c.racha.alcanza(def.n), progress: Math.min(1, c.racha.mejor / def.n) };
case 'diaCompleto': {
const l = c.logs.find(diaConBono);
return { earnedOn: l ? l.date : null, progress: l ? 1 : 0 };
}
case 'madrugador': {
const [desde, hasta] = c.madrugada;
const d = primero(c.hechas, (x) => {
if (!Number.isFinite(x.t.doneAt)) return false;
const m = minutesOfDay(new Date(x.t.doneAt));
return m >= desde && m < hasta;
});
return { earnedOn: d, progress: d ? 1 : 0 };
}
case 'cuatroAreas':
return { earnedOn: c.areas.dia, progress: c.areas.max / AREAS.length };
case 'semana':
return { earnedOn: c.semanasCumplidas[0] || null, progress: c.semana.mejor };
case 'entrega': {
const d = primero(c.hechas, (x) => x.t.kind === 'entrega' && isDay(x.t.dueDate) && x.dia < x.t.dueDate);
return { earnedOn: d, progress: d ? 1 : 0 };
}
case 'regreso': {
let d = null;
for (let i = 1; i < c.avance.length && !d; i++) {
if (c.avance[i - 1] !== addDays(c.avance[i], -1)) d = c.avance[i];
}
return { earnedOn: d, progress: d ? 1 : 0 };
}
default:
return { earnedOn: null, progress: 0 };
}
}
function analizarRachas(avance) {
const primerDia = new Map();
let run = 0, prev = null, mejor = 0;
for (const d of avance) {
run = prev && addDays(prev, 1) === d ? run + 1 : 1;
if (!primerDia.has(run)) primerDia.set(run, d);
if (run > mejor) mejor = run;
prev = d;
}
return { mejor, alcanza: (n) => primerDia.get(n) ?? null };
}
function analizarAreas(lista) {
const porDia = new Map();
for (const { t, dia } of lista) {
if (!AREAS.includes(t.area)) continue;
if (!porDia.has(dia)) porDia.set(dia, new Set());
porDia.get(dia).add(t.area);
}
let dia = null, max = 0;
for (const [d, s] of [...porDia].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
if (s.size > max) max = s.size;
if (!dia && s.size === AREAS.length) dia = d;
}
return { dia, max };
}
function ventanaMadrugada(settings) {
const wake = parseHHmm(settings && settings.wake) ?? parseHHmm(ajustesIniciales().wake);
const desde = Math.max(0, wake - 120);
return [desde, Math.max(8 * 60, desde + 60)];
}
function analizarSemanas(lista, avanceSet, meta, hasta) {
const lunes = new Set([...avanceSet].map(lunesDe));
const tareasPorDia = new Map();
for (const { dia } of lista) tareasPorDia.set(dia, (tareasPorDia.get(dia) || 0) + 1);
const cumplidas = [];
let mejor = 0;
for (const l of [...lunes].sort()) {
let dias = 0, tareas = 0;
for (let i = 0; i < 7; i++) {
const d = addDays(l, i);
if (d > hasta) break;
if (avanceSet.has(d)) dias++;
tareas += tareasPorDia.get(d) || 0;
const p = Math.min(dias / meta.days, tareas / meta.tasks, 1);
if (p > mejor) mejor = p;
if (p >= 1) { cumplidas.push(d); break; }
}
}
return { cumplidas, mejor };
}
function base(state, hoy) {
const lista = hechas(state, hoy);
const logs = registros(state, hoy);
const avanceSet = diasConAvance(lista, logs);
return { lista, logs, avanceSet, meta: metaSemanal(state && state.settings) };
}
function semanasGuardadas(state, hoy) {
const g = state && state.stats && state.stats.semanasCumplidas;
if (!Array.isArray(g)) return null;
return [...new Set(g.filter((d) => isDay(d) && d <= hoy))].sort();
}
export function weeksMetWithCurrentGoal(state, today) {
const hoy = comoDia(today);
const b = base(state, hoy);
return analizarSemanas(b.lista, b.avanceSet, b.meta, hoy).cumplidas;
}
export function weeklyProgress(state, today) {
const hoy = comoDia(today);
return semanaActual(base(state, hoy), hoy);
}
function semanaActual({ lista, avanceSet, meta }, hoy) {
const lunes = lunesDe(hoy);
const enSemana = (d) => d >= lunes && d <= hoy;
const wDays = [...avanceSet].filter(enSemana).length;
const wTasks = lista.filter((x) => enSemana(x.dia)).length;
const met = wDays >= meta.days && wTasks >= meta.tasks;
let metOn = null;
if (met) {
const delaSemana = lista.filter((x) => enSemana(x.dia));
metOn = analizarSemanas(delaSemana, new Set([...avanceSet].filter(enSemana)), meta, hoy).cumplidas[0] || hoy;
}
return {
goalDays: meta.days, goalTasks: meta.tasks, days: wDays, tasks: wTasks,
pctDays: pct(wDays, meta.days), pctTasks: pct(wTasks, meta.tasks),
met, metOn,
};
}
function puntosDelDia(lista, logs, dia, settings) {
const delDia = lista.filter((x) => x.dia === dia);
const log = logs.find((l) => l.date === dia);
const bonus = diaConBono(log) ? BONO_DIA_COMPLETO : 0;
return { delDia, log, bonus, points: delDia.reduce((s, x) => s + pointsForTask(x.t, settings), 0) + bonus };
}
export function computeLogros(state, today) {
const hoy = comoDia(today);
const settings = state && state.settings;
const b = base(state, hoy);
const { lista, logs, avanceSet, meta } = b;
const avance = [...avanceSet].sort();
const pts = (t) => pointsForTask(t, settings);
const points = lista.reduce((s, x) => s + pts(x.t), 0)
+ logs.filter(diaConBono).length * BONO_DIA_COMPLETO;
const hoyInfo = puntosDelDia(lista, logs, hoy, settings);
const lunes = lunesDe(hoy);
const areas = {};
for (const a of AREAS) {
const deArea = lista.filter((x) => x.t.area === a);
areas[a] = {
...levelForXp(deArea.reduce((s, x) => s + pts(x.t), 0)),
semana: deArea.filter((x) => x.dia >= lunes).length,
};
}
const semana = analizarSemanas(lista, avanceSet, meta, hoy);
const guardadas = semanasGuardadas(state, hoy);
const semanasCumplidas = guardadas || semana.cumplidas;
const weekly = {
...semanaActual(b, hoy),
recorded: semanasCumplidas.some((d) => d >= lunes),
weeksMet: semanasCumplidas.length,
};
const c = {
hechas: lista, logs, avance,
racha: analizarRachas(avance),
areas: analizarAreas(lista),
semana,
semanasCumplidas,
madrugada: ventanaMadrugada(settings),
};
const badges = INSIGNIAS.map((def) => {
const { earnedOn, progress } = evaluar(def, c);
return {
id: def.id, name: def.name, desc: def.desc, icon: def.icon,
earned: earnedOn !== null, earnedOn,
progress: earnedOn !== null ? 1 : Math.max(0, Math.min(1, progress)),
};
});
return {
points,
today: { points: hoyInfo.points, done: hoyInfo.delDia.length, bonus: hoyInfo.bonus },
areas, weekly, badges,
};
}
export function newlyEarned(before, after) {
if (!before || !after) return [];
const antes = new Set((before.badges || before).filter((b) => b.earned).map((b) => b.id));
return (after.badges || after).filter((b) => b.earned && !antes.has(b.id));
}
export function levelUps(before, after) {
if (!before || !after || !before.areas || !after.areas) return [];
const out = [];
for (const a of AREAS) {
const b = before.areas[a], n = after.areas[a];
if (b && n && n.level > b.level) out.push({ area: a, level: n.level });
}
return out;
}
function mensaje({ done, completo, streak, aunHayDia }) {
if (done === 0) {
return aunHayDia ? 'Aún no empiezas: una de 10 minutos y ya cuenta.' : 'Mañana es otro día. Empieza con algo de 10 minutos.';
}
if (completo) return 'Día completo.';
if (done >= 5) return `Gran día: ${done} tareas hechas.`;
if (streak >= 3) return `${streak} días seguidos con avance. Bien.`;
if (done === 1) return 'Una tarea hecha. Eso cuenta.';
return `${done} tareas hechas. Buen paso.`;
}
function quedaDia(dia, ahora, settings) {
const hoy = toDay(ahora);
if (dia > hoy) return true;
if (dia < hoy) return false;
const dormir = parseHHmm(settings && settings.bedtime) ?? parseHHmm(ajustesIniciales().bedtime);
const despertar = parseHHmm(settings && settings.wake) ?? parseHHmm(ajustesIniciales().wake);
const m = minutesOfDay(ahora);
return dormir > despertar ? m < dormir : (m >= despertar || m < dormir);
}
export function daySummary(state, date, now) {
const dia = comoDia(date);
const settings = state && state.settings;
const ahora = now instanceof Date ? now : date instanceof Date ? date : new Date();
const lista = hechas(state, dia);
const logs = registros(state, dia);
const { delDia, log, points } = puntosDelDia(lista, logs, dia, settings);
const byArea = {};
for (const a of AREAS) byArea[a] = { done: 0, minutes: 0 };
let minutes = 0, best = null, bestMin = -1;
for (const { t } of delDia) {
const m = minutosDe(t);
minutes += m;
if (byArea[t.area]) { byArea[t.area].done++; byArea[t.area].minutes += m; }
if (m > bestMin) { bestMin = m; best = t.title ?? null; }
}
const avanceSet = diasConAvance(lista, logs);
const streak = computeStreak([...avanceSet].map((d) => ({ date: d, withProgress: true })), dia).current;
const planeadas = tasksForDay(state, dia, null).filter((t) => t.status !== 'saltada' && !esCompromiso(t));
const completo = delDia.length > 0 && (!!(log && log.completed) || planeadas.every((t) => t.status === 'hecha'));
const manana = addDays(dia, 1);
const fijas = tasksForDay(state, manana, null)
.filter((t) => t.fixed && typeof t.start === 'string' && t.start && t.status !== 'hecha' && t.status !== 'saltada')
.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
return {
date: dia,
done: delDia.length,
minutes,
points,
byArea,
best,
streak,
message: mensaje({ done: delDia.length, completo, streak, aunHayDia: quedaDia(dia, ahora, settings) }),
tomorrowFirst: fijas[0] || null,
};
}

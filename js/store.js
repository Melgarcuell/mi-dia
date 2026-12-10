import * as storage from './data/storage.js';
import { crearTarea, crearNota, normalizarTarea, esFecha, esInicio, nuevoId, esCompromiso, agregarSesion, topeSesion, minutosSesion, finDelDia } from './core/modelo.js';
import { guardarGrupo, quitarGrupo, restaurarGrupo, sumarMinutos, quitarRegistro, podarServicio, servicioVacio, diaServicioValido, reportesDeLineas } from './core/escuela.js';
import { tasksForDay, isDayComplete, diaDestinoManana } from './core/planner.js';
import { planToTasks, mergePlan } from './core/plan-codigo.js';
import { computeStreak, daysCompleted, diaConBono } from './core/racha.js';
import { weeklyProgress, weeksMetWithCurrentGoal } from './core/logros.js';
import { weekday } from './core/tiempo.js';
import { diaParaManana } from './core/personal.js';
import { cambioSincronizable, sinEnlace } from './core/sync.js';
import { colaSync, pedirCompleta } from './data/sync-cola.js';
import { anotarMovida, quitarMovida, podarMovidas } from './core/estadisticas.js';
const pad = n => String(n).padStart(2, '0');
export const diaDe = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const sumarDias = (dia, n) => { const [y, m, d] = dia.split('-').map(Number); return diaDe(new Date(y, m - 1, d + n)); };
let estado = null;
let reloj = () => new Date();
const subs = new Set();
const errores = [];
let infoInicio = { memoria: true, error: null, mensaje: null };
const copias = new WeakMap();
export const getState = () => estado;
export const ahora = () => reloj();
export function setReloj(fn) { reloj = fn; notificar(); }
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
function notificar(cambio = {}) { subs.forEach(fn => { try { fn(estado, cambio); } catch (e) { console.error(e); } }); }
const guardar = p => p.catch(e => { errores.push(e); notificar({ errorGuardado: String(e.message || e) }); });
export async function init(opciones) {
const r = await storage.init(opciones);
pap = null;
infoInicio = { memoria: !!r.memoria, error: r.error || null, mensaje: r.mensaje || null };
estado = r.estado;
estado.meta.lastOpen = reloj().getTime();
guardar(storage.setMeta(estado.meta));
recalcularRacha();
asegurarMovidas();
await leerPap();
await purgarPapelera();
return r;
}
function asegurarMovidas() {
const hoy = diaDe(reloj()), m = estado.movidas;
const nueva = m?.desde ? podarMovidas(m, hoy) : { desde: hoy, lista: m?.lista || [] };
if (nueva !== m) { estado.movidas = nueva; guardar(storage.setKv('movidas', nueva)); }
}
function anotar(tareas, tipo) {
if (!tareas.length) return;
const hoy = diaDe(reloj());
let m = estado.movidas;
for (const t of tareas) m = anotarMovida(m, t, tipo, hoy);
estado.movidas = m; guardar(storage.setKv('movidas', m));
}
function desanotar(ids, tipos) {
const hoy = diaDe(reloj());
let m = estado.movidas;
for (const id of ids) m = quitarMovida(m, id, tipos, hoy);
if (m !== estado.movidas) { estado.movidas = m; guardar(storage.setKv('movidas', m)); }
}
const diaTarea = t => (esFecha(t?.day) ? t.day : esInicio(t?.start) ? t.start.slice(0, 10) : null);
function anotarCambioDeDia(antes, despues) {
if (!antes || !despues || antes.recurrence || esCompromiso(antes)) return;
const a = diaTarea(antes), d = diaTarea(despues);
if (!a || !d || a === d) return;
if (d > a && a >= diaDe(reloj()) && despues.status !== 'hecha') anotar([despues], 'reprogramar');
else if (d < a) desanotar([antes.id], ['reprogramar']);
}
export const movidas = () => estado?.movidas || { desde: null, lista: [] };
export const guardando = () => !!estado && !infoInicio.memoria && !storage.enMemoria();
export const estadoGuardado = () => ({ guardando: guardando(), error: infoInicio.error, mensaje: infoInicio.mensaje });
const diaDeMs = ms => (Number.isFinite(ms) ? diaDe(new Date(ms)) : null);
function diasDe(t) {
if (!t) return [];
const dias = [diaDeMs(t.doneAt), t.lastDoneDay, t.dueDate];
if (!t.recurrence) dias.push(t.day, typeof t.start === 'string' ? t.start.slice(0, 10) : null);
return dias;
}
function registrarDia(dia) {
const hoy = diaDe(reloj());
const delDia = tasksForDay(estado, dia, hoy);
const hechas = [...estado.tasks.values()].filter(t => t.status === 'hecha' && diaDeMs(t.doneAt) === dia);
const planeadas = new Set([...delDia.map(t => t.id), ...hechas.map(t => t.id)]);
const prev = estado.days.get(dia);
if (!prev && planeadas.size === 0) return;
if (prev && planeadas.size === 0 && !prev.shortPlan && !prev.closedAt) { estado.days.delete(dia); guardar(storage.deleteDay(dia)); return; }
const byArea = {};
for (const t of hechas) { const a = (byArea[t.area] ||= { done: 0, min: 0 }); a.done++; a.min += t.actualMin || t.durationMin || 0; }
const log = {
...(prev || {}), date: dia, planned: planeadas.size, done: hechas.length,
minutesDone: hechas.reduce((s, t) => s + (t.actualMin || t.durationMin || 0), 0),
byArea, completed: isDayComplete(estado, dia),
shortPlan: !!prev?.shortPlan, closedAt: prev?.closedAt || null,
};
const conHecha = hechas.length > 0 || delDia.some(t => t.status === 'hecha' && !(Number.isFinite(t.doneAt) && diaDeMs(t.doneAt) > dia));
log.withProgress = conHecha;
if (!conHecha) log.bonoAt = null;
else if (diaConBono(prev)) log.bonoAt = Number.isFinite(prev.bonoAt) ? prev.bonoAt : (prev.closedAt || reloj().getTime());
else log.bonoAt = log.completed ? reloj().getTime() : null;
estado.days.set(dia, log);
guardar(storage.putDay(log));
}
function semanasCumplidas(hoy) {
const previas = estado.stats.semanasCumplidas;
if (!Array.isArray(previas)) return weeksMetWithCurrentGoal(estado, hoy);
const w = weeklyProgress(estado, hoy);
const lunes = sumarDias(hoy, 1 - weekday(hoy));
const otras = previas.filter(d => !(d >= lunes && d <= hoy));
const actual = previas.find(d => d >= lunes && d <= hoy);
if (actual) return w.tasks > 0 ? previas : otras;
return w.met ? [...otras, w.metOn || hoy].sort() : previas;
}
function recalcularRacha() {
const hoy = diaDe(reloj());
const r = computeStreak(estado.days, hoy);
const { points: _p, level: _l, badges: _b, ...resto } = estado.stats || {};
estado.stats = {
...resto,
streak: { current: r.current, best: r.best, lastDate: r.lastDate },
daysCompleted: daysCompleted(estado.days),
};
estado.stats.semanasCumplidas = semanasCumplidas(hoy);
guardar(storage.setStats(estado.stats));
}
function tocarDias(...dias) {
const unicos = new Set([diaDe(reloj()), ...dias.flat(Infinity)].filter(d => esFecha(d)));
for (const d of unicos) registrarDia(d);
recalcularRacha();
}
const conMarca = t => (cambioSincronizable(estado.tasks.get(t.id), t) ? { ...t, updatedAt: reloj().getTime() } : t);
function ponerTarea(t, desdeSync = false) {
if (!desdeSync) t = conMarca(t);
estado.tasks.set(t.id, t); guardar(storage.putTask(t));
}
function alBorrar(t) {
if (t?.eventoRemoto) guardar(colaSync().agregar({ clave: t.id, tipo: 'borrar', ev: t.eventoRemoto, etag: t.etagRemota || null, title: t.title }));
quitarVence(t);
}
const claveVence = t => (t?.venceRemoto?.ev ? `ev:${t.venceRemoto.ev}` : null);
function quitarVence(t) {
if (claveVence(t)) guardar(colaSync().agregar({ clave: claveVence(t), tipo: 'borrar', ev: t.venceRemoto.ev, etag: null, title: `Vence: ${t.title}` }));
}
const sinVence = t => { const { venceRemoto: _v, ...n } = t; return n; };
function quitarTarea(id) { const t = estado.tasks.get(id); estado.tasks.delete(id); guardar(storage.deleteTask(id)); alBorrar(t); return t; }
function sincronizarEvento(t) {
const e = t.evento; if (!e) return;
for (const o of estado.tasks.values()) {
if (o.id === t.id || o.evento?.id !== e.id) continue;
if (o.evento.nombre !== e.nombre || o.evento.fecha !== e.fecha || o.evento.lugar !== e.lugar) ponerTarea({ ...o, evento: { ...e } });
}
}
export function addTask(parcial) {
const t = crearTarea({ day: diaDe(reloj()), source: 'manual', ...parcial }, estado.settings, reloj().getTime());
ponerTarea(t); sincronizarEvento(t); tocarDias(diasDe(t)); notificar({ tarea: t.id, tipo: 'nueva' });
return estado.tasks.get(t.id) || t;
}
export function updateTask(id, cambios = {}) {
const t = estado.tasks.get(id); if (!t) return;
const { id: _ignorado, ...resto } = cambios || {};
const n = normalizarTarea({ ...t, ...resto, id }, estado.settings);
if (!n.title) n.title = t.title;
ponerTarea(n); sincronizarEvento(n); anotarCambioDeDia(t, n); tocarDias(diasDe(t), diasDe(n)); notificar({ tarea: id, tipo: 'editada' });
return estado.tasks.get(id) || n;
}
export function deleteTask(id) {
const t = estado.tasks.get(id); if (!t) return null;
quitarTarea(id); tocarDias(diasDe(t));
notificar({ tarea: id, tipo: 'borrada' });
return t;
}
export function restoreTask(t) {
if (!t?.id) return;
const antes = estado.tasks.get(t.id);
if (t.eventoRemoto) { guardar(colaSync().quitar(t.id)); t = { ...t, baseSync: null }; }
if (claveVence(t)) { guardar(colaSync().quitar(claveVence(t))); t = sinVence(t); }
sacarDePapelera(t.id);
ponerTarea(t); anotarCambioDeDia(antes, t); tocarDias(diasDe(antes), diasDe(t)); notificar({ tarea: t.id, tipo: 'restaurada' });
}
const DIAS_PAPELERA = 30;
let pap = null, filaPap = Promise.resolve();
const leerPap = async () => (pap ||= await storage.getKv('papelera').then(v => (Array.isArray(v) ? v.filter(x => x?.tarea?.id) : []), () => []));
const cambiarPap = fn => (filaPap = filaPap.then(async () => {
const antes = await leerPap(), nueva = fn(antes);
if (nueva !== antes) { pap = nueva; await storage.setKv('papelera', nueva); }
}).catch(e => { errores.push(e); }));
const sacarDePapelera = id => cambiarPap(l => (l.some(x => x.tarea.id === id) ? l.filter(x => x.tarea.id !== id) : l));
export async function papelera() {
await filaPap;
return (await leerPap()).map(x => ({ id: x.tarea.id, title: x.tarea.title, area: x.tarea.area, borradaMs: x.ms }));
}
export async function restaurarDePapelera(id) {
await filaPap;
const x = (await leerPap()).find(p => p.tarea.id === id);
if (!x) return null;
await sacarDePapelera(id);
if (estado.tasks.has(id)) return estado.tasks.get(id);
const t = sinVence(sinEnlace(x.tarea));
ponerTarea(t); tocarDias(diasDe(t)); notificar({ tarea: id, tipo: 'restaurada' });
return estado.tasks.get(id);
}
export const purgarPapelera = (ms = reloj().getTime()) => cambiarPap(l => (l.some(x => !(ms - x.ms < DIAS_PAPELERA * 864e5)) ? l.filter(x => ms - x.ms < DIAS_PAPELERA * 864e5) : l));
const minutosDesde = (ms, desde) => Math.max(0, Math.round((ms - desde) / 60000));
function pausar(t, ms = reloj().getTime(), sesion = minutosSesion(t, ms)) {
if (t.status !== 'en_curso' && !Number.isFinite(t.startedAt)) return t;
const workedMin = (Number(t.workedMin) || 0) + sesion;
const con = sesion ? agregarSesion(t, t.startedAt, sesion) : t;
return { ...con, status: t.status === 'en_curso' ? 'pendiente' : t.status, startedAt: null, ...(workedMin ? { workedMin } : {}) };
}
export function minutosTrabajados(t, ms = reloj().getTime()) {
return t ? (Number(t.workedMin) || 0) + minutosSesion(t, ms) : 0;
}
export function cerrarSesion(id, seguiste) {
const t = estado.tasks.get(id);
if (t?.status !== 'en_curso' || !Number.isFinite(t.startedAt)) return null;
const ms = reloj().getTime();
const min = Math.max(1, seguiste ? minutosDesde(Math.min(ms, finDelDia(t.startedAt)), t.startedAt) : topeSesion(t, t.startedAt));
ponerTarea(pausar(t, ms, min)); tocarDias(diasDe(t)); notificar({ tarea: id, tipo: 'pausada' });
return min;
}
export function anotarAvance(id, min) {
const t = estado.tasks.get(id);
const m = Math.round(Number(min));
if (!t || t.status === 'hecha' || t.status === 'saltada' || t.status === 'en_curso' || !(m >= 1 && m <= 600)) return null;
const ms = reloj().getTime();
const inicio = Math.max(ms - m * 60000, finDelDia(ms) - 864e5);
ponerTarea({ ...agregarSesion(t, inicio, m), workedMin: (Number(t.workedMin) || 0) + m });
tocarDias(diasDe(t)); notificar({ tarea: id, tipo: 'avance' });
return { ...t };
}
export function deshacerAvance(antes) {
const t = antes?.id ? estado.tasks.get(antes.id) : null;
if (!t) return;
const { workedMin: _w, sesiones: _s, ...base } = t;
ponerTarea({ ...base, ...(antes.workedMin ? { workedMin: antes.workedMin } : {}), ...(antes.sesiones ? { sesiones: antes.sesiones } : {}) });
tocarDias(diasDe(t)); notificar({ tarea: t.id, tipo: 'avance-deshecho' });
}
export function startTask(id) {
const t = estado.tasks.get(id); if (!t || t.status === 'hecha') return;
const ms = reloj().getTime();
const tocadas = [t];
for (const o of estado.tasks.values()) if (o.status === 'en_curso' && o.id !== id) { tocadas.push(o); ponerTarea(pausar(o, ms)); }
if (t.status === 'en_curso' && Number.isFinite(t.startedAt)) { tocarDias(tocadas.map(diasDe)); return; }
ponerTarea({ ...t, status: 'en_curso', startedAt: ms });
tocarDias(tocadas.map(diasDe));
notificar({ tarea: id, tipo: 'empezada' });
}
const MAX_MUESTRAS = 20;
const MAX_MUESTRA_MIN = 240;
const promedio = xs => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
function aprendidoDe(kind) {
const k = (estado.stats.durations || {})[kind];
if (!k || k.olvidado) return { n: 0, avgMin: 0, samples: [] };
const n = Number(k.n) || 0, avg = Number(k.avgMin) || 0;
const samples = Array.isArray(k.samples) ? k.samples.filter(x => Number.isFinite(x) && x > 0) : (n && avg ? Array(Math.min(n, MAX_MUESTRAS)).fill(avg) : []);
return { n, avgMin: avg, samples };
}
function ponerAprendido(kind, valor) {
const d = { ...(estado.stats.durations || {}) };
if (valor == null) delete d[kind]; else d[kind] = valor;
estado.stats = { ...estado.stats, durations: d };
}
function muestraValida(kind, min) {
const normal = Number(estado.settings.defaultDurations?.[kind]) || 15;
return Number.isFinite(min) && min >= 1 && min <= MAX_MUESTRA_MIN && min <= normal * 4;
}
function sumarMuestra(kind, min) {
const a = aprendidoDe(kind);
const samples = [...a.samples, min].slice(-MAX_MUESTRAS);
ponerAprendido(kind, { n: a.n + 1, avgMin: promedio(samples), samples });
}
function quitarMuestra(kind, min) {
const k = (estado.stats.durations || {})[kind];
if (!k || k.olvidado) return;
const a = aprendidoDe(kind);
const i = a.samples.lastIndexOf(min);
if (i < 0) return;
const samples = a.samples.filter((_, j) => j !== i);
ponerAprendido(kind, samples.length ? { n: Math.max(samples.length, a.n - 1), avgMin: promedio(samples), samples } : null);
}
export function olvidarDuracion(kind) {
const previo = (estado.stats.durations || {})[kind];
ponerAprendido(kind, { olvidado: true, samples: [] });
guardar(storage.setStats(estado.stats)); notificar({ tipo: 'duraciones' });
return previo === undefined ? null : JSON.parse(JSON.stringify(previo));
}
export function restaurarDuracion(kind, previo) {
ponerAprendido(kind, previo ?? null);
guardar(storage.setStats(estado.stats)); notificar({ tipo: 'duraciones' });
}
export function completeTask(id, { despues = false } = {}) {
const t0 = estado.tasks.get(id); if (!t0 || t0.status === 'hecha') return null;
const { hechaDespues: _hd, ...t } = t0;
const ms = reloj().getTime();
const hoy = diaDe(reloj());
const corre = t.status === 'en_curso' && Number.isFinite(t.startedAt);
const trabajado = minutosTrabajados(t, ms);
const actualMin = corre ? Math.max(1, trabajado) : trabajado > 0 ? trabajado : null;
const antes = { ...t0 };
const conSesion = corre ? agregarSesion(t, t.startedAt, Math.max(1, minutosSesion(t, ms))) : t;
const n = { ...conSesion, status: 'hecha', doneAt: ms, actualMin, steps: (t.steps || []).map(s => ({ ...s, done: true })), ...(despues ? { hechaDespues: true } : {}) };
const cambiadas = [];
if (t.recurrence) {
let start = t.start; if (start) start = hoy + start.slice(10);
const copia = sinEnlace({ ...n, id: t.id + '_' + hoy, recurrence: null, day: hoy, start });
ponerTarea(copia); copias.set(antes, copia.id); cambiadas.push(copia);
const { workedMin: _w, sesiones: _s, ...base } = t;
ponerTarea({ ...base, lastDoneDay: hoy, status: 'pendiente', startedAt: null, steps: (t.steps || []).map(s => ({ ...s, done: false })) });
} else { ponerTarea(n); cambiadas.push(n); }
if (corre && t.kind && muestraValida(t.kind, actualMin)) { sumarMuestra(t.kind, actualMin); antes.muestra = { kind: t.kind, min: actualMin }; }
tocarDias(diasDe(t), cambiadas.map(diasDe));
notificar({ tarea: id, tipo: 'hecha' });
return antes;
}
function deshacer(snap) {
const { muestra, ...antes } = snap;
if (muestra?.kind) quitarMuestra(muestra.kind, muestra.min);
const tocadas = [antes];
const actual = estado.tasks.get(antes.id);
if (actual) tocadas.push(actual);
if (antes.recurrence) {
const idCopia = copias.get(snap) || antes.id + '_' + diaDe(reloj());
const copia = quitarTarea(idCopia);
if (copia) tocadas.push(copia);
}
ponerTarea(antes);
return tocadas;
}
function soltarBono(lista) {
const horas = lista.map(a => {
const actual = estado.tasks.get(a.id);
const copia = a.recurrence ? estado.tasks.get(copias.get(a) || a.id + '_' + diaDe(reloj())) : null;
return (copia || actual)?.doneAt;
}).filter(Number.isFinite);
if (!horas.length) return;
const desde = Math.min(...horas);
for (const [dia, log] of estado.days) if (Number.isFinite(log.bonoAt) && log.bonoAt >= desde) estado.days.set(dia, { ...log, bonoAt: null, completed: false });
}
export function undoComplete(antes) {
if (!antes?.id) return;
soltarBono([antes]);
tocarDias(deshacer(antes).map(diasDe)); notificar({ tarea: antes.id, tipo: 'deshecha' });
}
export function undoMany(snapshots = []) {
const lista = (snapshots || []).filter(a => a?.id);
if (!lista.length) return;
soltarBono(lista);
const tocadas = [];
for (const a of [...lista].reverse()) tocadas.push(...deshacer(a));
tocarDias(tocadas.map(diasDe)); notificar({ tareas: lista.map(a => a.id), tipo: 'deshecha' });
}
export function skipTask(id, { anotarMovida: siAnota = true } = {}) {
const t = estado.tasks.get(id); if (!t || t.status === 'hecha' || t.status === 'saltada') return null;
const hoy = diaDe(reloj());
const antes = { ...t };
const cambiadas = [];
if (t.recurrence) {
let start = t.start; if (start) start = hoy + start.slice(10);
const { workedMin: _w, sesiones: _s, ...base } = t;
const { sesiones } = pausar(t);
const copia = sinEnlace({ ...base, id: t.id + '_' + hoy, recurrence: null, day: hoy, start, status: 'saltada', startedAt: null, ...(sesiones ? { sesiones } : {}) });
if (estado.tasks.has(copia.id)) return null;
ponerTarea(copia); copias.set(antes, copia.id); cambiadas.push(copia);
if (t.status === 'en_curso' || t.sesiones) ponerTarea({ ...base, status: t.status === 'en_curso' ? 'pendiente' : t.status, startedAt: null });
} else {
const n = { ...pausar(t), status: 'saltada' };
ponerTarea(n); cambiadas.push(n);
}
if (siAnota) anotar([t], 'hoy-no');
tocarDias(diasDe(t), cambiadas.map(diasDe), hoy);
notificar({ tarea: id, tipo: 'saltada' });
return antes;
}
export function undoSkip(antes) {
if (!antes?.id) return;
desanotar([antes.id], ['hoy-no']);
tocarDias(deshacer(antes).map(diasDe)); notificar({ tarea: antes.id, tipo: 'deshecha' });
}
export function toggleStep(id, i) {
const t = estado.tasks.get(id); if (!t?.steps?.[i]) return;
const steps = t.steps.map((s, j) => j === i ? { ...s, done: !s.done } : s);
ponerTarea({ ...t, steps }); tocarDias(diasDe(t)); notificar({ tarea: id, tipo: 'paso' });
}
export function moveToTomorrow(id) {
const t = estado.tasks.get(id); if (!t) return null;
const hoy = diaDe(reloj());
const man = t.area === 'personal' ? diaParaManana(estado.settings, hoy, t.area) : diaDestinoManana(estado, t, hoy);
let start = t.start; if (start) start = man + start.slice(10);
const n = { ...pausar(t), day: man, start, status: 'pendiente', rolled: (t.rolled || 0) + 1 };
ponerTarea(n); anotar([t], 'manana'); tocarDias(diasDe(t), diasDe(n), man); notificar({ tarea: id, tipo: 'movida' });
return { ...t };
}
export function capture(text, via = 'texto') {
const n = crearNota(text, via, reloj().getTime());
estado.inbox = [...estado.inbox, n]; guardar(storage.putInbox(n)); notificar({ nota: n.id });
return n;
}
export function deleteNote(id) {
estado.inbox = estado.inbox.filter(n => n.id !== id); guardar(storage.deleteInbox(id)); notificar({ nota: id });
}
export function noteToTask(id, parcial) {
const t = addTask(parcial); deleteNote(id); return t;
}
export function applyPlan(plan, modo = 'sumar', { useToday = false } = {}) {
const hoy = diaDe(reloj());
const nuevas = planToTasks(plan, { today: hoy, settings: estado.settings, nowMs: reloj().getTime(), useToday });
const dia = nuevas[0]?.day || (useToday ? hoy : plan.date);
const r = mergePlan([...estado.tasks.values()], nuevas, modo, dia);
r.upserts = r.upserts.map(conMarca);
const dias = [dia];
r.upserts.forEach(t => { dias.push(diasDe(estado.tasks.get(t.id)), diasDe(t)); estado.tasks.set(t.id, t); });
r.deletes.forEach(id => { const t = estado.tasks.get(id); dias.push(diasDe(t)); estado.tasks.delete(id); alBorrar(t); });
guardar(storage.lote({ tasks: r.upserts, deletes: r.deletes }));
tocarDias(dias);
notificar({ tipo: 'plan' });
return r.counts;
}
export function applyReplan(prop) {
if (!prop) return null;
const dias = [];
const hoy = diaDe(reloj());
const antes = [];
for (const m of prop.move || []) {
const t = estado.tasks.get(m.id); if (!t || !esFecha(m.toDay)) continue;
antes.push({ ...t });
let start = t.start; if (start && !t.fixed) start = null;
const n = { ...pausar(t), day: m.toDay, start, rolled: (t.rolled || 0) + 1 };
ponerTarea(n); dias.push(diasDe(t), diasDe(n), m.toDay);
}
anotar(antes, 'acomodo');
const previo = !!estado.days.get(hoy)?.shortPlan;
if (prop.shortPlan) { const d = estado.days.get(hoy) || { date: hoy }; estado.days.set(hoy, { ...d, shortPlan: true }); }
const deshacerCon = { dia: hoy, tareas: antes, ...(prop.shortPlan ? { shortPlan: previo } : {}) };
if (antes.length || prop.shortPlan) {
estado.settings = { ...estado.settings, ultimoAcomodo: deshacerCon };
guardar(storage.setSettings(estado.settings));
}
tocarDias(dias); notificar({ tipo: 'replan' });
return deshacerCon;
}
export function ultimoAcomodo() {
const u = estado?.settings?.ultimoAcomodo;
return u && u.dia === diaDe(reloj()) && (u.tareas?.length || u.shortPlan !== undefined) ? u : null;
}
export function deshacerUltimoAcomodo() {
const u = ultimoAcomodo();
if (estado.settings.ultimoAcomodo) {
const { ultimoAcomodo: _u, ...resto } = estado.settings;
estado.settings = resto; guardar(storage.setSettings(estado.settings));
}
if (!u) { notificar({ tipo: 'replan-deshecho' }); return false; }
undoReplan(u.tareas, u.shortPlan !== undefined ? { dia: u.dia, shortPlan: u.shortPlan } : {});
return true;
}
export function undoReplan(snapshots = [], { dia, shortPlan } = {}) {
const dias = [];
const ids = [];
for (const s of snapshots || []) {
const t = s?.id ? estado.tasks.get(s.id) : null; if (!t) continue;
const n = { ...t, day: s.day ?? null, start: s.start ?? null, rolled: s.rolled ?? 0 };
if (s.rolled === undefined) delete n.rolled;
const otraCorre = [...estado.tasks.values()].some(o => o.id !== t.id && o.status === 'en_curso');
if (s.status === 'en_curso' && t.status === 'pendiente' && !otraCorre) Object.assign(n, { status: 'en_curso', startedAt: reloj().getTime() });
if (n.workedMin === undefined || n.workedMin === 0) delete n.workedMin;
ponerTarea(n); dias.push(diasDe(t), diasDe(n)); ids.push(s.id);
}
desanotar(ids, ['manana', 'acomodo']);
if (esFecha(dia) && shortPlan !== undefined) {
const d = estado.days.get(dia);
if (d && !!d.shortPlan !== !!shortPlan) estado.days.set(dia, { ...d, shortPlan: !!shortPlan });
dias.push(dia);
}
tocarDias(dias); notificar({ tareas: ids, tipo: 'replan-deshecho' });
}
function ponerServicio(s) {
estado.servicio = podarServicio(s, diaDe(reloj()));
guardar(storage.setServicio(estado.servicio)); notificar({ tipo: 'servicio' });
}
const servicioActual = () => estado.servicio || servicioVacio();
export function guardarGrupoServicio(datos = {}) {
const id = datos.id || nuevoId('g');
const antes = servicioActual(), nuevo = guardarGrupo(antes, { ...datos, id }, diaDe(reloj()));
if (nuevo === antes) return null;
ponerServicio(nuevo);
return estado.servicio.grupos.find(g => g.id === id) || null;
}
export function quitarGrupoServicio(id) {
const g = servicioActual().grupos.find(x => x.id === id);
if (!g) return null;
ponerServicio(quitarGrupo(servicioActual(), id, diaDe(reloj())));
return JSON.parse(JSON.stringify(g));
}
export function restaurarGrupoServicio(g) { if (g?.id) ponerServicio(restaurarGrupo(servicioActual(), g)); }
export function sumarMinutosServicio(grupo, min, dia, id) {
const hoy = diaDe(reloj()), d = dia ?? hoy;
if (!diaServicioValido(d, hoy)) return null;
const r = { id: typeof id === 'string' && /^r_[\w-]{1,37}$/.test(id) ? id : nuevoId('r'), grupo, dia: d, min: Math.round(Number(min)), at: reloj().getTime() };
const antes = servicioActual(), nuevo = sumarMinutos(antes, r);
if (nuevo === antes) return null;
ponerServicio(nuevo);
return r;
}
export function deshacerMinutosServicio(id) {
const r = servicioActual().registros.find(x => x.id === id);
if (!r) return null;
ponerServicio(quitarRegistro(servicioActual(), id));
return { ...r };
}
export function restaurarMinutosServicio(r) {
if (!r?.id) return false;
const antes = servicioActual(), nuevo = sumarMinutos(antes, r);
if (nuevo === antes) return false;
ponerServicio(nuevo);
return true;
}
export function agregarReportes(fecha, texto) {
const { tareas: parciales, omitidas } = reportesDeLineas(texto, fecha);
const ms = reloj().getTime();
const tareas = parciales.map(p => crearTarea({ source: 'manual', ...p }, estado.settings, ms));
if (!tareas.length) return { tareas, omitidas };
tareas.forEach(t => estado.tasks.set(t.id, t));
guardar(storage.lote({ tasks: tareas }));
tocarDias(tareas.map(diasDe)); notificar({ tareas: tareas.map(t => t.id), tipo: 'nuevas' });
return { tareas, omitidas };
}
export function quitarTareas(ids = []) {
const quitadas = ids.map(id => estado.tasks.get(id)).filter(Boolean);
if (!quitadas.length) return [];
quitadas.forEach(t => { estado.tasks.delete(t.id); alBorrar(t); });
guardar(storage.lote({ deletes: quitadas.map(t => t.id) }));
tocarDias(quitadas.map(diasDe)); notificar({ tareas: quitadas.map(t => t.id), tipo: 'borradas' });
return quitadas;
}
export function aplicarSync(cambios = []) {
const dias = [];
for (const c of cambios || []) {
const t = estado.tasks.get(c.id ?? c.tarea?.id);
if (c.tipo === 'poner' && c.tarea?.id) { ponerTarea(c.tarea, true); dias.push(diasDe(t), diasDe(c.tarea)); }
else if (c.tipo === 'borrar' && t) {
estado.tasks.delete(t.id); guardar(storage.deleteTask(t.id)); dias.push(diasDe(t)); quitarVence(t);
if (c.papelera) { const x = { tarea: sinEnlace(t), ms: reloj().getTime() }; cambiarPap(l => [x, ...l.filter(p => p.tarea.id !== t.id)]); }
}
else if (c.tipo === 'enlace' && t) { const { tipo: _t, id: _i, ...enlace } = c; ponerTarea({ ...t, ...enlace }, true); }
else if (c.tipo === 'ocurrencia' && t?.recurrence && esFecha(c.dia) && !estado.tasks.has(`${t.id}_${c.dia}`)) {
const hecha = c.status === 'hecha';
const { workedMin: _w, ...base } = t;
const copia = sinEnlace({ ...base, id: `${t.id}_${c.dia}`, recurrence: null, day: c.dia, start: t.start ? c.dia + t.start.slice(10) : null,
status: hecha ? 'hecha' : 'saltada', doneAt: hecha ? c.doneAt ?? reloj().getTime() : null, startedAt: null,
steps: (t.steps || []).map(s => ({ ...s, done: hecha || s.done })) });
ponerTarea(copia, true); dias.push(c.dia, diasDe(copia));
}
}
if (dias.length) tocarDias(dias);
notificar({ tipo: 'sync' });
}
export function updateSettings(patch) {
estado.settings = { ...estado.settings, ...patch };
guardar(storage.setSettings(estado.settings)); notificar({ tipo: 'ajustes' });
}
export function cerrarDia(dia) {
const d = estado.days.get(dia) || { date: dia };
estado.days.set(dia, { ...d, closedAt: reloj().getTime() }); guardar(storage.putDay(estado.days.get(dia)));
}
export const exportar = () => storage.exportAll(estado, reloj().getTime(), pap || []);
const tomarPapelera = () => {
const nueva = Array.isArray(estado.papelera) ? estado.papelera : [];
delete estado.papelera;
return (filaPap = filaPap.then(async () => { pap = nueva; await storage.setKv('papelera', nueva); }).catch(e => { errores.push(e); }));
};
export async function importar(json, modo) {
const antes = estado;
await filaPap;
estado = await storage.importAll(json, { mode: modo, ahoraMs: reloj().getTime(), estadoActual: estado, papeleraActual: pap || [] });
await tomarPapelera();
await trasRespaldo(antes); recalcularRacha(); asegurarMovidas(); notificar({ tipo: 'importado' });
}
const conGoogle = s => !!s && (!!s.settings?.sync?.conectado || [...s.tasks.values()].some(t => t.eventoRemoto));
const trasRespaldo = antes => pedirCompleta(colaSync(), conGoogle(antes) || conGoogle(estado));
export async function hayRespaldoPrevio() { try { return !!(await storage.leerPrevio()); } catch { return false; } }
export async function restaurarPrevio() {
const antes = estado;
await filaPap;
estado = await storage.restaurarPrevio({ ahoraMs: reloj().getTime(), estadoActual: estado, papeleraActual: pap || [] });
await tomarPapelera();
await trasRespaldo(antes); recalcularRacha(); asegurarMovidas(); notificar({ tipo: 'importado' });
}
export { diaDe as hoyDe, sumarDias };

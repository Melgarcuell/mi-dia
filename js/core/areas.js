import * as planner from './planner.js';
import { sesionPasada } from './modelo.js';
import { daysBetween, minutesOfDay, parseHHmm, formatHHmm, weekday, toDay } from './tiempo.js';
import { avisosEscuela, hayEscuela } from './escuela.js';
import { avisosEstudios, esEntrega } from './estudios.js';
import { avisosPersonal, cuentaDormir, esDiaDescanso } from './personal.js';
import {
activa, todasLasTareas, diaTarea, horaTarea, cuenta, cuando, sePaso, textoDias, textoFaltan, textoVence, textoCuenta,
cambiosParaReprogramar, textoSePasoHora,
} from './areas-comun.js';
export {
activa, todasLasTareas, diaTarea, horaTarea, cuenta, cuando, sePaso, textoDias, textoFaltan,
textoVence, textoCuenta, cambiosParaReprogramar, textoSePasoHora,
};
const { rankOf, tasksForDay, validCallWindow, fijaPasada } = planner;
const porCreacion = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);
export function pendientesDeArea(state, hoy, area) {
const deHoy = tasksForDay(state, hoy, hoy).filter(t => t.area === area && activa(t));
const ids = new Set(deHoy.map(t => t.id));
const sinDia = [], luego = [];
for (const t of todasLasTareas(state)) {
if (t.area !== area || !activa(t) || t.recurrence || ids.has(t.id)) continue;
const d = diaTarea(t);
if (!d) sinDia.push(t); else if (d > hoy) luego.push(t);
}
const s = state?.settings || {};
const porRango = (a, b) => rankOf(a, s, hoy) - rankOf(b, s, hoy) || porCreacion(a, b);
deHoy.sort((a, b) => (horaTarea(a) || '99').localeCompare(horaTarea(b) || '99') || porRango(a, b));
luego.sort((a, b) => (a.start || a.day).localeCompare(b.start || b.day) || porRango(a, b));
sinDia.sort(porRango);
return { hoy: deHoy, sinDia, luego };
}
export const pendientesDeHoy = (state, hoy, area) => pendientesDeArea(state, hoy, area).hoy.length;
export const textoParaHoy = n => (n ? `${n} para hoy` : 'Nada para hoy');
const propiaDelDescanso = (t, ahora = null) => t.area === 'personal' || (t.fixed && !!t.start)
|| (t.status === 'en_curso' && !(ahora instanceof Date && sesionPasada(t, ahora.getTime())));
export function resumenParaHoy(state, hoy, area, ahora = null) {
const s = state?.settings || {};
const lista = pendientesDeArea(state, hoy, area).hoy;
const conHora = ahora instanceof Date ? ahora : null;
const descanso = esDiaDescanso(s, hoy);
const ll = conHora && lista.some(t => t.kind === 'llamada') ? llamadasEnBloques(state, hoy, { area, ahora: conHora }) : null;
const r = { hoy: 0, manana: 0, otroDia: 0, pasadas: 0, abre: ll?.abre || null };
const esperan = [];
for (const t of lista) {
if (conHora && fijaPasada(t, conHora, s)) r.pasadas++;
else if (descanso && !propiaDelDescanso(t, conHora)) { r.otroDia++; esperan.push(t); }
else if (ll?.cerrado && t.kind === 'llamada' && !t.fixed && t.status !== 'en_curso') r.manana++;
else r.hoy++;
}
const partes = [];
if (r.hoy) partes.push(`${r.hoy} para hoy`);
if (r.manana) partes.push(partes.length ? `${cuenta(r.manana, 'llamada', 'llamadas')} mañana` : `${cuenta(r.manana, 'llamada', 'llamadas')} para mañana${r.abre ? ` desde las ${r.abre}` : ''}`);
if (r.otroDia) {
const que = esperan.every(t => t.kind === 'llamada') ? ['llamada', 'llamadas'] : ['cosa', 'cosas'];
partes.push(partes.length ? `${r.otroDia} otro día` : `${cuenta(r.otroDia, ...que)} para otro día`);
}
return { ...r, texto: partes.length ? partes.join(' · ') : 'Nada para hoy' };
}
export function atrasadosDeArea(state, hoy, area, { ahora = null, excluir = null } = {}) {
const out = [];
for (const t of todasLasTareas(state)) {
if (t.area !== area || excluir?.has(t.id)) continue;
const x = sePaso(t, hoy, { ahora, bloques: true, settings: state?.settings });
if (x) out.push({ tarea: t, ...x });
}
return out.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora) || porCreacion(a.tarea, b.tarea));
}
export function siguienteDeArea(state, now, area) {
if (typeof planner.pickForArea === 'function') return planner.pickForArea(state, now, area);
const tasks = new Map(todasLasTareas(state).filter(t => t.area === area).map(t => [t.id, t]));
return planner.pickNow({ ...state, tasks }, now);
}
export function ordenDeHoy(state, now, area) {
if (typeof planner.ordenDeArea === 'function') return planner.ordenDeArea(state, now, area);
const hoy = toDay(now), s = state?.settings || {};
const vence = t => (t.dueDate && t.dueDate <= hoy ? 0 : 1);
return pendientesDeArea(state, hoy, area).hoy.slice()
.sort((a, b) => vence(a) - vence(b) || rankOf(a, s, hoy) - rankOf(b, s, hoy) || (a.dueDate || '9').localeCompare(b.dueDate || '9') || porCreacion(a, b));
}
function bloqueosDeHoy(s, hoy) {
const wd = weekday(hoy), out = [];
const sc = s.school;
if (sc && Array.isArray(sc.days) && hayEscuela(hoy, s)) {
const a = parseHHmm(sc.start), b = parseHHmm(sc.end);
if (a !== null && b !== null && a < b) out.push([a, b]);
}
for (const w of Array.isArray(s.protectedWindows) ? s.protectedWindows : []) {
if (!w || (Array.isArray(w.days) && w.days.length && !w.days.includes(wd))) continue;
const a = parseHHmm(w.start), b = parseHHmm(w.end);
if (a === null || b === null || a === b) continue;
if (a < b) out.push([a, b]); else { out.push([a, 1440]); out.push([0, b]); }
}
return out;
}
export function llamadasEnBloques(state, hoy, { area = 'mdg', bloqueMin = 10, ahora = null, orden = null } = {}) {
const p = pendientesDeArea(state, hoy, area);
const s = state?.settings || {};
const evento = t => t.evento?.fecha || '9999';
const porRango = (a, b) => rankOf(a, s, hoy) - rankOf(b, s, hoy) || evento(a).localeCompare(evento(b)) || porCreacion(a, b);
const esLlamada = t => t.kind === 'llamada';
const conHora = ahora instanceof Date ? ahora : null;
const pasadas = [], fijas = [], flex = [];
for (const t of p.hoy.filter(esLlamada)) {
if (sePaso(t, hoy, { ahora: conHora, settings: s })) pasadas.push(t);
else if (t.fixed && horaTarea(t)) fijas.push(t);
else flex.push(t);
}
fijas.sort((a, b) => horaTarea(a).localeCompare(horaTarea(b)) || porRango(a, b));
if (Array.isArray(orden)) {
const pos = new Map(orden.map((t, i) => [t?.id, i]));
const en = t => (pos.has(t.id) ? pos.get(t.id) : Infinity);
flex.sort((a, b) => en(a) - en(b) || porRango(a, b));
} else flex.sort(porRango);
const grupos = [];
let g = null;
for (const t of flex) {
const min = Number(t.durationMin) > 0 ? Number(t.durationMin) : bloqueMin;
if (!g || g.min + min > bloqueMin) { g = { min: 0, llamadas: [] }; grupos.push(g); }
g.min += min; g.llamadas.push(t);
}
const cw = validCallWindow(s);
const ini = cw ? parseHHmm(cw[0]) : 0;
let fin = cw ? parseHHmm(cw[1]) : 1440;
const dormir = parseHHmm(s.bedtime);
if (dormir !== null && dormir > ini && dormir < fin) fin = dormir;
const nowMin = conHora ? minutesOfDay(conHora) : null;
const cerrado = nowMin !== null && nowMin >= fin;
const descanso = esDiaDescanso(s, hoy);
const bloqueos = bloqueosDeHoy(s, hoy);
const libre = (c, dur) => {
for (let vuelta = 0, movido = true; movido && vuelta < 20; vuelta++) {
movido = false;
for (const [a, b] of bloqueos) if (c < b && c + dur > a) { c = b; movido = true; }
}
return c;
};
const durDe = t => (Number(t.durationMin) > 0 ? Number(t.durationMin) : bloqueMin);
const bloques = [];
const ponerFija = t => {
const h0 = parseHHmm(horaTarea(t)), min = durDe(t);
bloques.push({ n: 0, fija: true, min, hora: horaTarea(t), desde: horaTarea(t), hasta: formatHHmm(h0 + min), llamadas: [t] });
};
let n = 0;
const ponerFlex = (gr, desde) => bloques.push({ n: ++n, fija: false, min: gr.min, hora: '', desde: desde === null ? '' : formatHHmm(desde),
hasta: desde === null ? '' : formatHHmm(desde + gr.min), llamadas: gr.llamadas });
let cursor = nowMin === null || cerrado || descanso ? null : Math.max(ini, Math.ceil(nowMin / 5) * 5);
const cola = fijas.slice();
if (cursor === null) {
cola.forEach(ponerFija);
grupos.forEach(gr => ponerFlex(gr, null));
} else {
let i = 0;
for (; i < grupos.length; i++) {
const gr = grupos[i];
cursor = libre(cursor, gr.min);
while (cola.length && parseHHmm(horaTarea(cola[0])) < cursor + gr.min) {
const f = cola.shift();
ponerFija(f);
cursor = libre(Math.max(cursor, parseHHmm(horaTarea(f)) + durDe(f)), gr.min);
}
if (cursor + gr.min > fin) break;
ponerFlex(gr, cursor);
cursor += gr.min;
}
cola.forEach(ponerFija);
grupos.slice(i).forEach(gr => ponerFlex(gr, null));
}
const sinDia = p.sinDia.filter(esLlamada).sort(porRango);
return {
bloques, pasadas, sinDia, luego: p.luego.filter(esLlamada),
hoy: fijas.length + flex.length, total: pasadas.length + fijas.length + flex.length,
cerrado, abre: cw ? cw[0] : null, ventana: cw, descanso,
};
}
export function colaEdicion(state, hoy, { area = 'mdg', excluir = null } = {}) {
const grupos = new Map();
const deArea = todasLasTareas(state).filter(t => t.area === area && t.kind === 'edicion' && !t.recurrence);
for (const t of deArea.filter(x => activa(x) && !excluir?.has(x.id))) {
const clave = t.evento?.id ? 'e:' + t.evento.id : 't:' + t.id;
const g = grupos.get(clave) || { clave, evento: t.evento || null, nombre: t.evento?.nombre || t.title, entrega: null, tareas: [] };
g.tareas.push(t);
if (t.dueDate && (!g.entrega || t.dueDate < g.entrega)) g.entrega = t.dueDate;
grupos.set(clave, g);
}
const lista = [...grupos.values()].map(g => {
const todasG = g.evento ? deArea.filter(t => t.evento?.id === g.evento.id && t.status !== 'saltada') : g.tareas;
const pasos = todasG.flatMap(t => (t.steps || []).map(x => t.status === 'hecha' || x.done));
const avance = pasos.length
? { hechos: pasos.filter(Boolean).length, total: pasos.length, de: 'pasos' }
: { hechos: todasG.filter(t => t.status === 'hecha').length, total: todasG.length, de: 'tareas' };
g.tareas.sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9') || porCreacion(a, b));
return { ...g, faltan: g.entrega ? daysBetween(hoy, g.entrega) : null, avance };
});
return lista.sort((a, b) => (a.entrega || '9').localeCompare(b.entrega || '9') || a.nombre.localeCompare(b.nombre));
}
export function reunionesProximas(state, hoy, { area = 'mdg', ahora = null } = {}) {
return todasLasTareas(state)
.filter(t => t.area === area && t.kind === 'reunion' && activa(t) && !t.recurrence && (!diaTarea(t) || diaTarea(t) >= hoy)
&& !(ahora instanceof Date && sePaso(t, hoy, { ahora, settings: state?.settings })))
.sort((a, b) => ((diaTarea(a) || '9') + horaTarea(a)).localeCompare((diaTarea(b) || '9') + horaTarea(b)) || porCreacion(a, b));
}
export function eventosConocidos(state, hoy, { area = 'mdg', max = 8 } = {}) {
const porId = new Map();
for (const t of todasLasTareas(state)) {
if (t.area !== area || !t.evento?.id) continue;
const prev = porId.get(t.evento.id);
if (!prev || (t.createdAt || 0) > prev.creado) porId.set(t.evento.id, { ...t.evento, creado: t.createdAt || 0, activo: (prev?.activo || false) || activa(t) });
else if (activa(t)) prev.activo = true;
}
const lista = [...porId.values()].filter(e => e.activo || !e.fecha || daysBetween(e.fecha, hoy) <= 30);
const clave = e => (e.fecha && e.fecha >= hoy ? '0' + e.fecha : e.fecha ? '1' + String(99999999 - Number(e.fecha.replace(/-/g, ''))) : '2');
return lista.sort((a, b) => clave(a).localeCompare(clave(b)) || a.nombre.localeCompare(b.nombre))
.slice(0, max).map(({ creado: _c, activo: _a, ...e }) => e);
}
const descansando = (s, ahora) => ahora instanceof Date && cuentaDormir(s, ahora).descansando;
export function avisosDeArea(state, hoy, area, { max = Infinity, ahora = null } = {}) {
const out = [];
const poner = (orden, clave, texto) => out.push({ orden, clave, texto });
const s = state?.settings || {};
const conHora = ahora instanceof Date ? ahora : null;
const p = pendientesDeArea(state, hoy, area);
if (area === 'mdg') {
const ll = llamadasEnBloques(state, hoy, { area, ahora: conHora });
const flex = ll.bloques.filter(b => !b.fija).reduce((a, b) => a + b.llamadas.length, 0);
if (ll.descanso && flex) poner(0, 'llamadas', 'Hoy es tu día de descanso: las llamadas, otro día');
else if (ll.cerrado && flex) poner(0, 'llamadas', `Las llamadas, mañana desde las ${ll.abre}`);
else if (ll.hoy) {
const antes = conHora && ll.abre && minutesOfDay(conHora) < parseHHmm(ll.abre);
poner(0, 'llamadas', `${cuenta(ll.hoy, 'llamada', 'llamadas')} para hoy${antes ? `, desde las ${ll.abre}` : ''}`);
}
for (const g of colaEdicion(state, hoy, { area })) {
if (g.faltan === null || g.faltan > 7) continue;
poner(g.faltan, 'edicion:' + g.clave, g.faltan < 0 ? `La edición de ${g.nombre}: su fecha ya pasó. Un paso hoy ya ayuda.`
: `La edición de ${g.nombre} vence ${cuando(g.faltan)}`);
}
for (const r of reunionesProximas(state, hoy, { area, ahora: conHora })) {
const n = diaTarea(r) ? daysBetween(hoy, diaTarea(r)) : null;
if (n === null || n > 1) continue;
const hora = horaTarea(r), quien = r.contacto?.nombre;
poner(n, 'reunion:' + r.id, `Reunión ${cuando(n)}${hora ? ' a las ' + hora : ''}${quien ? ' con ' + quien : ''}`);
}
const vistos = new Set();
for (const e of eventosConocidos(state, hoy, { area, max: 50 })) {
const n = e.fecha ? daysBetween(hoy, e.fecha) : null;
if (n === null || n < 0 || n > 7 || vistos.has(e.id)) continue;
vistos.add(e.id);
poner(n + 0.5, 'evento:' + e.id, `${e.nombre}: ${n === 0 ? 'es hoy' : cuando(n)}${e.lugar ? ' · ' + e.lugar : ''}`);
}
} else {
if (area === 'escuela') out.push(...avisosEscuela(state, hoy, reunionesProximas(state, hoy, { area, ahora: conHora })));
if (area === 'estudios') out.push(...avisosEstudios(state, hoy));
if (area === 'personal') out.push(...avisosPersonal(state, hoy, conHora));
}
const yaArriba = t => (area === 'mdg' && t.kind === 'edicion') || (area === 'escuela' && (t.kind === 'iep' || t.kind === 'reporte'))
|| (area === 'estudios' && esEntrega(t));
for (const t of [...p.hoy, ...p.sinDia, ...p.luego]) {
if (!t.dueDate || yaArriba(t)) continue;
const n = daysBetween(hoy, t.dueDate);
if (n >= 0 && n <= 2) poner(n, 'vence:' + t.id, `${t.title}: vence ${cuando(n)}`);
}
const pasadas = area === 'escuela' ? [] : atrasadosDeArea(state, hoy, area).filter(x => x.motivo !== 'hora');
const avisosPasados = area === 'escuela' ? [] : out.filter(a => a.orden < 0 && !a.prioridad);
let lista = out;
if (pasadas.length >= 2 || avisosPasados.length >= 2) {
lista = out.filter(a => !avisosPasados.includes(a));
lista.push({ orden: -1, clave: 'pasadas', texto: `${Math.max(pasadas.length, avisosPasados.length)} cosas con fecha pasada` });
} else if (pasadas.length === 1 && !avisosPasados.length) {
const x = pasadas[0];
lista.push({ orden: -1, clave: 'pasada:' + x.tarea.id, texto: x.motivo === 'dia' ? `Un bloque de estudio quedó de otro día: ${x.tarea.title}` : `${x.tarea.title}: su fecha ya pasó. Un paso hoy ya ayuda.` });
}
if (conHora) {
const deHora = atrasadosDeArea(state, hoy, area, { ahora: conHora }).filter(x => x.motivo === 'hora');
if (deHora.length) lista.push({ orden: -0.5, clave: 'hora', texto: textoSePasoHora(deHora) });
}
if (descansando(s, conHora)) lista = lista.filter(a => /^(dormir|descanso)/.test(a.clave) || (a.orden < 0 || a.orden >= 1) && !/^vence:/.test(a.clave));
return lista.sort((a, b) => a.orden - b.orden).slice(0, max).map(({ clave, texto }) => ({ clave, texto }));
}

import { h } from '../ui/dom.js';
import { restartPlan, tasksForDay, fijaPasada, diaDestinoManana } from '../core/planner.js';
import { duracion } from '../ui/componentes/tarea.js';
import { hojaAbierta } from '../ui/componentes/hoja.js';
import { sesionPasada, topeSesion, finDelDia } from '../core/modelo.js';
import { labelDay } from '../core/tiempo.js';
let ignoradoEn = null;
const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const horaTexto = d => hm(d).replace(/^0(\d)/, '$1');
export function revisarReinicio(ctx) {
const { store } = ctx;
const st = store.getState(), now = store.ahora();
const hoy = store.hoyDe(now), ayer = store.sumarDias(hoy, -1);
if (st.settings.ultimoReinicio === hoy || ignoradoEn === hoy || hojaAbierta()) return;
const { wake = '06:30', bedtime = '21:30' } = st.settings;
const hora = hm(now);
const durmiendo = bedtime > wake ? (hora >= bedtime || hora < wake) : (hora >= bedtime && hora < wake);
if (durmiendo) return;
const logAyer = st.days.get(ayer);
if (!logAyer || !(logAyer.planned > 0) || logAyer.withProgress || logAyer.completed) return;
const pendientesHoy = tasksForDay(st, hoy, hoy).filter(t => t.status !== 'hecha');
if (pendientesHoy.length <= 3) return;
const plan = restartPlan(st, hoy, now);
if (!plan?.taskIds?.length) return;
const elegidas = plan.taskIds.map(id => st.tasks.get(id)).filter(t => t && !fijaPasada(t, now, st.settings));
if (!elegidas.length) return;
let respondio = false;
const responder = () => { respondio = true; store.updateSettings({ ultimoReinicio: hoy }); };
const hoja = ctx.abrirHoja({
titulo: `Hoy, solo ${elegidas.length === 1 ? 'una cosa' : `${elegidas.length} cosas`}`,
cuerpo: [
h('p', { text: 'Ayer no se pudo. Pasa. Empezamos ligero:' }),
h('ul', { class: 'lista-simple' }, elegidas.map(t => h('li', { dataset: { area: t.area } }, h('span', { class: 'punto' }), h('span', {}, h('b', { text: t.title }), h('span', { class: 'suave', text: ` · ${duracion(t.durationMin)}` }))))),
h('p', { class: 'suave', text: 'Lo demás pasa a mañana, sin perderse. Las citas con hora se quedan.' }),
],
alCerrar: () => { if (!respondio) ignoradoEn = hoy; },
pie: [
h('button', { type: 'button', class: 'btn', onclick: () => { responder(); hoja.cerrar(); } }, 'Dejar todo'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => {
responder();
const quedan = new Set(plan.taskIds);
const move = pendientesHoy.filter(t => !quedan.has(t.id) && !t.fixed && !t.recurrence).map(t => ({ id: t.id, toDay: diaDestinoManana(st, t, hoy) }));
store.applyReplan({ move, shortPlan: true });
hoja.cerrar(); ctx.avisar(`Listo. ${move.length} ${move.length === 1 ? 'pasa' : 'pasan'} ${move.every(m => m.toDay === store.sumarDias(hoy, 1)) ? 'a mañana' : 'a su siguiente día'}.`);
} }, 'Va, plan corto'),
],
});
}
const preguntadas = new Set();
export function revisarSesionLarga(ctx) {
const { store } = ctx, now = store.ahora(), ms = now.getTime();
if (hojaAbierta()) return;
const t = [...store.getState().tasks.values()].find(x => sesionPasada(x, ms) && !preguntadas.has(x.startedAt));
if (!t) return;
preguntadas.add(t.startedAt);
const ini = new Date(t.startedAt), hoy = store.hoyDe(now), dia = store.hoyDe(ini), tope = duracion(topeSesion(t, t.startedAt));
const responder = si => { const min = store.cerrarSesion(t.id, si); hoja.cerrar(); if (min) ctx.avisar(`Anotado: ${duracion(min)} en «${t.title}».`); };
const hoja = ctx.abrirHoja({
titulo: `¿Seguiste en «${t.title}»?`,
cuerpo: [h('p', { text: `La empezaste ${dia === hoy ? 'hoy' : `el ${labelDay(dia, hoy)}`} a las ${horaTexto(ini)}. Si no me dices otra cosa, cuento ${tope}.` })],
pie: [
h('button', { type: 'button', class: 'btn', onclick: () => responder(true) }, ms > finDelDia(t.startedAt) ? 'Sí, hasta la medianoche' : 'Sí, hasta ahora'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => responder(false) }, `No, cuenta ${tope}`),
],
});
}

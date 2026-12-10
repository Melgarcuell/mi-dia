import { h, icono } from '../ui/dom.js';
import { daySummary } from '../core/logros.js';
import { duracion, nombreArea, horaDe } from '../ui/componentes/tarea.js';
import { copiar } from '../plataforma/portapapeles.js';
import { AREAS } from '../core/modelo.js';
export function abrirResumen(ctx, dia) {
const st = ctx.store.getState();
const r = daySummary(st, dia || ctx.store.diaDe(ctx.store.ahora()), ctx.store.ahora());
const totalMin = AREAS.reduce((s, a) => s + (r.byArea[a]?.minutes || 0), 0);
const cuerpo = [
h('p', { class: 'resumen-msg', text: r.message }),
h('div', { class: 'resumen-cifras' },
h('div', {}, h('b', { text: String(r.done) }), h('span', { text: r.done === 1 ? 'tarea' : 'tareas' })),
h('div', {}, h('b', { text: String(r.points) }), h('span', { text: 'puntos' })),
h('div', {}, h('b', { text: String(r.streak) }), h('span', { text: r.streak === 1 ? 'día seguido' : 'días seguidos' }))),
totalMin ? h('div', { class: 'resumen-areas', role: 'img', 'aria-label': AREAS.filter(a => r.byArea[a]?.minutes).map(a => `${nombreArea(a)} ${duracion(r.byArea[a].minutes)}`).join(', ') },
AREAS.filter(a => r.byArea[a]?.minutes).map(a => h('i', { dataset: { area: a }, style: { flex: String(r.byArea[a].minutes) } }))) : null,
totalMin ? h('ul', { class: 'lista-simple' }, AREAS.filter(a => r.byArea[a]?.done).map(a =>
h('li', { dataset: { area: a } }, h('span', { class: 'punto' }), `${nombreArea(a)}: ${r.byArea[a].done} · ${duracion(r.byArea[a].minutes)}`))) : null,
r.best ? h('p', {}, h('span', { class: 'suave', text: 'Lo más grande: ' }), h('b', { text: r.best })) : null,
r.tomorrowFirst ? h('p', { class: 'resumen-manana' }, icono('reloj'), ` Mañana empiezas con: `, h('b', { text: typeof r.tomorrowFirst === 'string' ? r.tomorrowFirst : `${horaDe(r.tomorrowFirst)} ${r.tomorrowFirst.title}`.trim() })) : null,
];
const texto = () => [
`RESUMEN ${r.date}: ${r.done === 1 ? '1 tarea' : r.done + ' tareas'}, ${duracion(totalMin) || '0 min'}, ${r.points === 1 ? '1 punto' : r.points + ' puntos'}, racha ${r.streak} ${r.streak === 1 ? 'día' : 'días'}.`,
...AREAS.filter(a => r.byArea[a]?.done).map(a => `- ${nombreArea(a)}: ${r.byArea[a].done} (${duracion(r.byArea[a].minutes)})`),
].join('\n');
const hoja = ctx.abrirHoja({
titulo: 'Tu día',
cuerpo,
pie: [
h('button', { type: 'button', class: 'btn btn-chico', onclick: async () => { ctx.avisar(await copiar(texto()) ? 'Resumen copiado' : 'No se pudo copiar'); } }, icono('copiar'), 'Copiar'),
h('button', { type: 'button', class: 'btn btn-tinta', autofocus: true, onclick: () => hoja.cerrar() }, icono('luna'), 'Listo'),
],
});
const guardado = st.settings.ultimoResumen, hoyEs = ctx.store.diaDe(ctx.store.ahora());
if (!(guardado > r.date) || guardado > hoyEs) ctx.store.updateSettings({ ultimoResumen: r.date });
return hoja;
}

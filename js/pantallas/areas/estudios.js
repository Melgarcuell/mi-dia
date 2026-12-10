import { h, icono } from '../../ui/dom.js';
import { entregasEstudios, bloquesDeSemana, textoVence, planBloque, entregaMasCercana } from '../../core/estudios.js';
import { labelDay } from '../../core/tiempo.js';
import { diaTarea, atrasadosDeArea } from '../../core/areas.js';
import { filaTarea, duracion } from '../../ui/componentes/tarea.js';
import { abrirFormulario } from '../tarea-hoja.js';
import { vacio } from '../../ui/componentes/vacio.js';
function cuentaGrande(n) {
if (n === null || n < 0) return h('span', { class: 'mosaico' }, icono('entrega'));
if (n === 0) return h('span', { class: 'cuenta-grande', 'aria-hidden': 'true' }, h('b', { text: 'Hoy' }));
if (n === 1) return h('span', { class: 'cuenta-grande', 'aria-hidden': 'true' }, h('b', { class: 'palabra', text: 'Mañana' }));
return h('span', { class: 'cuenta-grande', 'aria-hidden': 'true' }, h('b', { text: String(n) }), h('small', { text: 'días' }));
}
function filaEntrega(x, abrir, barra) {
const t = x.tarea, p = x.pasos, b = x.bloques;
const dia = diaTarea(t);
const cuando = x.fecha ? [`${labelDay(x.fecha)} · `, h('b', { text: textoVence(x.faltan) })] : `Sin fecha de entrega${dia ? ` · en tu plan el ${labelDay(dia)}` : ''}`;
return h('button', { type: 'button', class: 'fila-tarea fila-entrega' + (x.cerca ? ' cerca' : ''), dataset: { area: t.area }, onclick: () => abrir(t) },
cuentaGrande(x.faltan),
h('span', { class: 'txt' },
h('span', { class: 'titulo', text: t.title }),
x.curso ? h('span', { class: 'meta curso', text: x.curso }) : null,
h('span', { class: 'meta' }, cuando),
p.total ? h('span', { class: 'grupo-avance' }, barra(p.hechos, p.total, `Pasos ${p.hechos} de ${p.total}`), h('span', { text: `Pasos ${p.hechos} de ${p.total}` })) : null,
p.siguiente ? h('span', { class: 'meta', text: `Sigue: ${p.siguiente}` }) : null,
b.total ? h('span', { class: 'meta', text: `Bloques de estudio: ${b.hechos} de ${b.total} hechos` }) : null),
icono('flecha', 'ico suave'));
}
export function secciones(ctx, st, hoy, { area, abrir, seccion, pendientes, ahora, barra, grupoSePaso }) {
const entregas = entregasEstudios(st, hoy, { area });
const sem = bloquesDeSemana(st, hoy, { area });
const pasadas = atrasadosDeArea(st, hoy, area, { ahora });
const idsPasadas = new Set(pasadas.map(x => x.tarea.id));
const esBloque = x => x.tarea.kind === 'estudio';
const vistas = new Set([...entregas.map(x => x.tarea.id), ...sem.bloques.map(x => x.tarea.id)]);
const titulos = new Map([...st.tasks.values()].map(t => [t.id, t.title]));
const secEntregas = seccion('Entregas', 'sec-entregas',
grupoSePaso(pasadas.filter(x => !esBloque(x) && vistas.has(x.tarea.id)), { sub: true }),
entregas.some(x => !idsPasadas.has(x.tarea.id))
? h('div', { class: 'pila' }, entregas.filter(x => !idsPasadas.has(x.tarea.id)).map(x => filaEntrega(x, abrir, barra)))
: vacio({ ilustracion: 'estrella', area, compacto: true, texto: 'No hay entregas pendientes. Vas al día.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirFormulario(ctx, { area, kind: 'entrega' }) }, icono('mas'), 'Agregar entrega'));
const planear = () => {
const e = entregaMasCercana(entregas.filter(x => !idsPasadas.has(x.tarea.id))) || entregaMasCercana(entregas);
const min = Number(st.settings?.defaultDurations?.estudio) || 45;
const { dia, nota } = planBloque(st, ahora, { min, hasta: e?.fecha && e.faltan >= 0 ? e.fecha : null });
abrirFormulario(ctx, { area, kind: 'estudio', day: dia, paraEntrega: e?.tarea.id || null, curso: e?.curso || null,
titulo: e ? `Estudiar: ${e.tarea.title}` : 'Bloque de estudio' });
if (nota) ctx.avisar(nota);
};
const que = `${sem.hechos} de ${sem.total} bloques`;
const enLista = sem.bloques.filter(x => !idsPasadas.has(x.tarea.id));
const secBloques = seccion('Bloques de estudio', 'sec-bloques',
h('p', { class: 'suave panel-nota', text: `Semana del ${labelDay(sem.inicio)} al ${labelDay(sem.fin)}` }),
sem.total ? h('div', { class: 'grupo-avance servicio-total', dataset: { area } }, barra(sem.hechos, sem.total, `Esta semana: ${que}`),
h('span', { text: `${que} · ${duracion(sem.minHechos) || '0 min'} de ${duracion(sem.minPlaneados)}` })) : null,
grupoSePaso(pasadas.filter(esBloque), { sub: true }),
enLista.length ? h('div', { class: 'pila' }, enLista.map(x => {
const para = x.tarea.paraEntrega && titulos.get(x.tarea.paraEntrega);
const extra = `${x.hecho ? 'hecho' : 'planeado'} · ${labelDay(x.dia)}${para ? ` · para ${para}` : ''}`;
return filaTarea({ ...x.tarea, durationMin: x.min || x.tarea.durationMin }, { alTocar: abrir, ajustes: st.settings, extra });
})) : sem.total ? null : vacio({ ilustracion: 'reloj', area, compacto: true, texto: 'Aún no hay bloques esta semana. Un bloque corto ya cuenta.' }),
h('button', { type: 'button', class: 'btn btn-area btn-ancho btn-planear', dataset: { area }, onclick: planear }, icono('mas'), 'Planear bloque'));
return [secEntregas, secBloques, ...pendientes({ excluir: vistas, titulo: 'Otras cosas de Estudios' })];
}

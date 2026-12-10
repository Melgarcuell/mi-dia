import { h, icono } from '../../ui/dom.js';
import {
llamadasEnBloques, colaEdicion, reunionesProximas, textoFaltan, diaTarea, horaTarea, ordenDeHoy, atrasadosDeArea,
} from '../../core/areas.js';
import { pickNow } from '../../core/planner.js';
import { labelDay, toDay } from '../../core/tiempo.js';
import { filaTarea } from '../../ui/componentes/tarea.js';
import { textoContacto, lineasLlamada, botonLlamar, filaInfo } from '../../ui/componentes/contacto.js';
import { terminarTarea } from '../../ui/juego.js';
import { abrirFormulario } from '../tarea-hoja.js';
import { vacio } from '../../ui/componentes/vacio.js';
import { barra } from './panel.js';
function filaLlamada(ctx, t, abrir, esAhora) {
const [uno, dos] = lineasLlamada(t);
const hecho = h('button', { type: 'button', class: 'btn btn-tinta btn-icono', 'aria-label': `Hecho: ${t.title}`, onclick: e => {
const b = e.currentTarget; if (b.disabled) return; b.disabled = true; terminarTarea(ctx, t.id, b);
} }, icono('check'));
const llamar = botonLlamar(t, { clase: 'btn btn-area btn-chico', alLlamar: x => { if (x.status !== 'en_curso') setTimeout(() => ctx.store.startTask(x.id), 400); } });
return h('div', { class: 'llamada-compacta' + (esAhora ? ' es-ahora' : '') + (llamar ? ' con-llamar' : ''), dataset: { area: t.area, id: t.id } },
h('button', { type: 'button', class: 'llamada-txt', onclick: () => abrir(t) },
h('span', { class: 'titulo' }, esAhora ? h('span', { class: 'chip-ahora', text: 'Ahora' }) : null, uno),
h('span', { class: 'meta', text: dos || 'Sin número: agrégalo en Editar' })),
llamar, hecho);
}
const tituloBloque = b => (b.fija ? `A las ${b.hora} · fija`
: b.desde ? `${b.desde}–${b.hasta} · ${b.llamadas.length > 1 ? `${b.llamadas.length} llamadas` : `${b.min} min`}`
: `Bloque ${b.n} · ${b.min} min`);
const agregar = (ctx, area, kind, texto) => h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirFormulario(ctx, { area, kind }) }, icono('mas'), texto);
export function secciones(ctx, st, hoy, { area, abrir, seccion, pendientes, ahora, grupoSePaso }) {
const ll = llamadasEnBloques(st, hoy, { area, ahora, orden: ordenDeHoy(st, ahora, area) });
const pasadas = atrasadosDeArea(st, hoy, area, { ahora });
const idsPasadas = new Set(pasadas.map(x => x.tarea.id));
const cola = colaEdicion(st, hoy, { area, excluir: idsPasadas });
const reuniones = reunionesProximas(st, hoy, { area, ahora });
const deAhora = pickNow(st, ahora).now;
const idAhora = deAhora?.area === area && deAhora.kind === 'llamada' ? deAhora.id : null;
const vistas = new Set([...ll.bloques.flatMap(b => b.llamadas), ...ll.sinDia, ...ll.luego, ...cola.flatMap(g => g.tareas), ...reuniones].map(t => t.id));
const deHoy = x => x.motivo === 'hora';
const llamadaPasada = x => x.tarea.kind === 'llamada';
const reunionPasada = x => x.tarea.kind === 'reunion';
const fila = t => filaLlamada(ctx, t, abrir, t.id === idAhora);
const llamadas = seccion('Llamadas', 'sec-llamadas',
ll.descanso && ll.bloques.some(b => !b.fija) ? h('p', { class: 'suave panel-nota nota-cerrado', text: 'Hoy es tu día de descanso: las llamadas, otro día' })
: ll.ventana ? h('p', { class: 'suave panel-nota' + (ll.cerrado ? ' nota-cerrado' : ''), text: ll.cerrado && ll.bloques.some(b => !b.fija)
? `Las llamadas, mañana desde las ${ll.abre}` : `Horario de llamadas: ${ll.ventana[0]} a ${ll.ventana[1]}` }) : null,
ll.bloques.length ? ll.bloques.map(b => h('div', { class: 'bloque-llamadas' },
h('h3', { class: 'panel-sub', text: tituloBloque(b) }),
h('div', { class: 'pila pila-llamadas' }, b.llamadas.map(fila))))
: vacio({ ilustracion: 'sol', area, compacto: true, texto: 'No hay llamadas para hoy.' }),
grupoSePaso(pasadas.filter(x => deHoy(x) && llamadaPasada(x)), { titulo: 'Se pasó la hora', sub: true }),
ll.sinDia.length ? [h('h3', { class: 'panel-sub', text: `Sin día (${ll.sinDia.length})` }), h('div', { class: 'pila pila-llamadas' }, ll.sinDia.map(fila))] : null,
ll.luego.length ? [h('h3', { class: 'panel-sub', text: `Más adelante (${ll.luego.length})` }),
h('div', { class: 'pila' }, ll.luego.map(t => filaInfo(t, [labelDay(diaTarea(t)) + (horaTarea(t) ? ` · ${horaTarea(t)}` : ''), textoContacto(t)], abrir)))] : null,
agregar(ctx, area, 'llamada', 'Agregar llamada'));
const secPasadas = grupoSePaso(pasadas.filter(x => !deHoy(x)));
const edicion = seccion('Edición', 'sec-edicion', cola.length ? h('div', { class: 'pila' }, cola.map(g => {
const que = `${g.avance.de === 'pasos' ? 'Pasos' : 'Partes'} ${g.avance.hechos} de ${g.avance.total}`;
return h('article', { class: 'grupo-edicion', dataset: { area } },
h('h3', { class: 'grupo-tit', text: g.nombre }),
h('p', { class: 'grupo-meta' }, g.entrega ? [`Entrega ${labelDay(g.entrega)} · `, h('b', { text: textoFaltan(g.faltan) })] : 'Sin fecha de entrega'),
h('div', { class: 'grupo-avance' }, barra(g.avance.hechos, g.avance.total, que), h('span', { text: que })),
h('div', { class: 'pila' }, g.tareas.map(t => filaTarea(t, { alTocar: abrir, ajustes: st.settings, extra: t.dueDate && t.dueDate !== g.entrega ? 'entrega ' + labelDay(t.dueDate) : null }))));
})) : vacio({ ilustracion: 'caja', area, compacto: true, texto: 'No hay edición pendiente.' }), agregar(ctx, area, 'edicion', 'Agregar edición'));
const juntas = seccion('Reuniones', 'sec-reuniones', reuniones.length ? h('div', { class: 'pila' }, reuniones.map(t => {
const d = diaTarea(t), hora = horaTarea(t);
const lugar = t.lugar || t.evento?.lugar;
return filaInfo(t, [(d ? labelDay(d) : 'Sin fecha') + (hora ? ` · ${hora}` : ''), lugar ? `En ${lugar}` : '', textoContacto(t) && `Con ${textoContacto(t)}`], abrir);
})) : vacio({ ilustracion: 'calendario', area, compacto: true, texto: 'No hay reuniones próximas.' }),
grupoSePaso(pasadas.filter(x => deHoy(x) && reunionPasada(x)), { titulo: 'Se pasó la hora', sub: true }),
agregar(ctx, area, 'reunion', 'Agregar reunión'));
return [llamadas, secPasadas, edicion, juntas, ...pendientes({ excluir: vistas, titulo: 'Otras cosas de MDG' })].filter(Boolean);
}
secciones.firma = (st, ahora) => llamadasEnBloques(st, toDay(ahora), { ahora }).bloques.map(b => b.desde).join();

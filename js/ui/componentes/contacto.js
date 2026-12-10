import { h, icono } from '../dom.js';
import { enlaceTel } from '../../core/modelo.js';
import { labelDay } from '../../core/tiempo.js';
export const textoContacto = t => [t?.contacto?.nombre, t?.contacto?.telefono].filter(Boolean).join(' · ');
export const textoEvento = t => (t?.evento ? [t.evento.nombre, t.evento.fecha && labelDay(t.evento.fecha), t.evento.lugar].filter(Boolean).join(' · ') : '');
export function lineasLlamada(t) {
const nombre = t?.contacto?.nombre || '';
const uno = !nombre || t.title.toLowerCase().includes(nombre.toLowerCase()) ? t.title : `${nombre} · ${t.title}`;
const ev = t?.evento ? [t.evento.fecha && labelDay(t.evento.fecha), t.evento.lugar] : [];
return [uno, [t?.contacto?.telefono, ...ev].filter(Boolean).join(' · ')];
}
export function botonLlamar(t, { clase = 'btn btn-area', alLlamar } = {}) {
const tel = enlaceTel(t?.contacto?.telefono);
if (!tel) return null;
const quien = t.contacto.nombre || t.contacto.telefono;
return h('a', { href: tel, class: clase + ' btn-llamar', dataset: { area: t.area }, 'aria-label': `Llamar a ${quien}`, onclick: () => alLlamar?.(t) }, icono('llamada'), 'Llamar');
}
export function filaInfo(t, lineas, alTocar) {
return h('button', { type: 'button', class: 'fila-tarea', dataset: { area: t.area }, onclick: () => alTocar?.(t) },
h('span', { class: 'mosaico' }, icono(t.kind || 'otro')),
h('span', { class: 'txt' }, h('span', { class: 'titulo', text: t.title }),
lineas.filter(Boolean).map(l => h('span', { class: 'meta', text: l }))),
icono('flecha', 'ico suave'));
}

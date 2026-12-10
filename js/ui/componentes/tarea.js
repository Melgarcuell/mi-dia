import { h, icono } from '../dom.js';
import { AREA_LABELS as AREAS, KIND_LABELS as KINDS } from '../../core/modelo.js';
import { remainingMin, fijaTarde } from '../../core/planner.js';
import { esFecha } from '../../core/modelo.js';
import { toDay, diaCorto } from '../../core/tiempo.js';
export const nombreArea = a => AREAS[a] || a;
export const nombreTipo = k => KINDS[k] || k;
export function duracion(min) {
if (!min && min !== 0) return '';
if (min < 60) return `${min} min`;
const hh = Math.floor(min / 60), mm = min % 60;
return mm ? `${hh} h ${mm} min` : `${hh} h`;
}
export function horaDe(t) { return t?.start ? t.start.slice(11, 16) : ''; }
export const conAvance = (t, now) => !!t && t.status !== 'hecha' && t.status !== 'saltada'
&& ((Number(t.workedMin) || 0) > 0 || (now instanceof Date && t.status === 'en_curso' && Number.isFinite(t.startedAt)));
export function duracionQueFalta(t, ajustes, now) {
if (!conAvance(t, now)) return duracion(t?.durationMin);
return `te faltan ~${duracion(remainingMin(t, ajustes || {}, now))}`;
}
export function horaFila(t, { ajustes, ahora } = {}) {
const hora = horaDe(t);
if (!hora) return '';
if (!t.fixed) {
const diaHora = t.start.slice(0, 10), hoy = ahora instanceof Date ? toDay(ahora) : null;
const vieja = hoy ? diaHora < hoy : esFecha(t.day) && diaHora < t.day;
return vieja ? `era el ${diaCorto(diaHora)}` : `~${hora}`;
}
const era = ahora instanceof Date && t.status !== 'hecha' ? fijaTarde(t, ahora, ajustes) : null;
return era ? `era a las ${era}` : `a las ${hora}`;
}
export function filaTarea(t, { alTocar, extra, ajustes, ahora, avance } = {}) {
const hecha = t.status === 'hecha';
const meta = [h('b', { text: nombreArea(t.area) }), ' · ', avance?.min ? `Avanza ${duracion(avance.min)}${avance.hasta ? ` · hasta ${avance.hasta}` : ''}` : duracionQueFalta(t, ajustes)];
const hora = avance?.min ? '' : horaFila(t, { ajustes, ahora });
if (hora) meta.push(' · ', hora);
if (extra) meta.push(' · ', extra);
return h('button', { type: 'button', class: 'fila-tarea' + (hecha ? ' hecha' : ''), dataset: { area: t.area }, onclick: () => alTocar?.(t) },
h('span', { class: 'mosaico' }, icono(hecha ? 'check' : t.kind || 'otro')),
h('span', { class: 'txt' }, h('span', { class: 'titulo', text: t.title }), h('span', { class: 'meta' }, meta)),
icono('flecha', 'ico suave'));
}

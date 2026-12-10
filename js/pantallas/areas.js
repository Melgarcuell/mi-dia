import { h, icono, vaciar, repintarConFoco } from '../ui/dom.js';
import { AREA_LABELS as AREAS } from '../core/modelo.js';
import { abrirFormulario } from './tarea-hoja.js';
import { montarPanel } from './areas/panel.js';
import { computeLogros } from '../core/logros.js';
import { resumenParaHoy } from '../core/areas.js';
import { vacio } from '../ui/componentes/vacio.js';
import { abrirCaptura } from './captura.js';
import { montar as montarRevision } from './revision.js';
let vengoDe = null;
export function montar(el, ctx) {
const { store } = ctx;
if (ctx.sub && AREAS[ctx.sub]) { vengoDe = ctx.sub; return montarPanel(el, ctx, ctx.sub); }
if (ctx.sub === 'revision') return montarRevision(el, { ...ctx, volverA: 'areas' });
function pintar() {
const st = store.getState(), now = store.ahora();
const hoy = store.hoyDe(now);
vaciar(el);
el.append(h('header', { class: 'cab-pantalla fila' }, h('h1', { text: 'Tus áreas' })));
const rejilla = h('div', { class: 'rejilla-areas' });
const logros = computeLogros(st, hoy);
for (const [k, nombre] of Object.entries(AREAS)) {
const a = logros.areas[k];
const deHoy = resumenParaHoy(st, hoy, k, now);
rejilla.append(h('button', { type: 'button', class: 'tarjeta-area', dataset: { area: k }, onclick: () => ctx.abrirSub(`areas/${k}`) },
h('span', { class: 'area-cab' }, h('span', { class: 'mosaico' }, icono(k)), h('span', { class: 'area-nombre', text: nombre })),
h('span', { class: 'area-nivel' }, h('span', { class: 'nivel' }, icono('estrella'), `Nivel ${a.level}`),
h('span', { class: 'area-xp', 'aria-hidden': 'true', text: `${a.xpInLevel}/${a.xpForNext}` }),
h('span', { class: 'oculto-visual', text: `, ${a.xpInLevel} de ${a.xpForNext} puntos para el nivel ${a.level + 1},` })),
h('span', { class: 'barra barra-area', 'aria-hidden': 'true' }, h('i', { style: { width: (a.xpForNext ? Math.min(100, Math.round(100 * a.xpInLevel / a.xpForNext)) : 0) + '%' } })),
h('span', { class: 'area-dato', text: deHoy.texto }),
h('span', { class: 'area-semana', text: `${a.semana} esta semana` })));
}
el.append(rejilla,
h('button', { type: 'button', class: 'btn btn-ancho btn-revision', onclick: () => ctx.abrirSub('areas/revision') }, icono('grafica'), 'Mi semana y mi mes'));
if (st.inbox.length) {
el.append(h('section', { class: 'notas', 'aria-labelledby': 'tit-notas' },
h('h2', { id: 'tit-notas', class: 'tit-seccion', text: `Notas sin ordenar (${st.inbox.length})` }),
h('ul', { class: 'pila lista-notas' }, st.inbox.map(n => h('li', { class: 'nota', dataset: { id: n.id } },
icono(n.via === 'voz' ? 'mic' : 'nota', 'ico suave'),
h('p', { class: 'nota-txt', text: n.text }),
h('span', { class: 'nota-acciones' },
h('button', { type: 'button', class: 'btn btn-chico', 'aria-label': `Ordenar: ${n.text}`, onclick: () => abrirFormulario(ctx, { nota: n }) }, 'Ordenar'),
h('button', { type: 'button', class: 'btn btn-chico btn-icono btn-plano', 'aria-label': `Borrar nota: ${n.text}`, onclick: () => {
store.deleteNote(n.id); ctx.avisar('Nota borrada', { accion: 'Deshacer', alAccion: () => store.capture(n.text, n.via) });
} }, icono('basura'))))))));
} else {
el.append(h('section', { class: 'notas', 'aria-labelledby': 'tit-notas' },
h('h2', { id: 'tit-notas', class: 'tit-seccion', text: 'Notas sin ordenar' }),
vacio({ ilustracion: 'nota', texto: 'Sin notas sueltas. Lo que anotes con + llega aquí.', compacto: true,
accion: { texto: 'Anotar algo', icono: 'mas', alTocar: () => abrirCaptura(ctx) } })));
}
}
pintar();
if (vengoDe) { el.querySelector(`.tarjeta-area[data-area="${vengoDe}"]`)?.focus({ preventScroll: true }); vengoDe = null; }
const textos = () => { const now = store.ahora(), hoy = store.hoyDe(now); return Object.keys(AREAS).map(k => resumenParaHoy(store.getState(), hoy, k, now).texto).join('|'); };
let firma = textos();
const quitar = [store.subscribe(() => { firma = textos(); repintarConFoco(el, pintar); }),
ctx.alTic?.(() => { const f = textos(); if (f !== firma) { firma = f; repintarConFoco(el, pintar); } })];
return () => quitar.forEach(f => f?.());
}

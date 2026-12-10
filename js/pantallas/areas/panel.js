import { h, icono, vaciar, repintarConFoco, movimientoReducido } from '../../ui/dom.js';
import { AREA_LABELS } from '../../core/modelo.js';
import { computeLogros } from '../../core/logros.js';
import {
pendientesDeArea, avisosDeArea, diaTarea, horaTarea, atrasadosDeArea, siguienteDeArea, resumenParaHoy,
sePaso, cambiosParaReprogramar, textoSePasoHora,
} from '../../core/areas.js';
import { explainReason } from '../../core/planner.js';
import { labelDay, addDays, toHHmm } from '../../core/tiempo.js';
import { filaTarea, duracionQueFalta, duracion } from '../../ui/componentes/tarea.js';
import { botonLlamar } from '../../ui/componentes/contacto.js';
import { terminarTarea } from '../../ui/juego.js';
import { unToque, avisarJunto, tituloCorto } from '../../ui/toques.js';
import { abrirTarea, abrirFormulario } from '../tarea-hoja.js';
import { vacio } from '../../ui/componentes/vacio.js';
import { secciones as mdg } from './mdg.js';
import { secciones as escuela } from './escuela.js';
import { secciones as estudios } from './estudios.js';
import { secciones as personal } from './personal.js';
const SECCIONES = { mdg, escuela, estudios, personal };
const AVISOS_VISIBLES = 3;
export function barra(valor, max, etiqueta, clase = 'barra') {
return h('span', { class: clase, role: 'progressbar', 'aria-label': etiqueta, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.min(valor, max)), 'aria-valuetext': `${valor} de ${max}` },
h('i', { style: { width: (max ? Math.min(100, Math.round(100 * valor / max)) : 0) + '%' } }));
}
const seccion = (titulo, id, ...hijos) => h('section', { class: 'panel-sec', 'aria-labelledby': id },
h('h2', { id, class: 'tit-seccion', tabindex: '-1', text: titulo }), hijos);
let pasadasMostradas = null;
let contador = 0;
function cuandoEra(x, hoy) {
const hora = x.hora ? ` a las ${x.hora}` : '';
if (x.motivo === 'hora' || x.fecha === hoy) return `Era hoy${hora}`;
if (x.motivo === 'dia') return `Estaba para el ${labelDay(x.fecha, hoy)}`;
if (x.tarea.dueDate && x.fecha === x.tarea.dueDate && !x.tarea.fixed) return `Vencía el ${labelDay(x.fecha, hoy)}`;
return `Era el ${labelDay(x.fecha, hoy)}${hora}`;
}
function elegirDia(ctx, t) {
const { store } = ctx;
const ahora = store.ahora(), hoy = store.hoyDe(ahora), man = addDays(hoy, 1);
const hora = horaTarea(t);
const hoyNoSirve = t.fixed && hora && hora <= toHHmm(ahora);
const mover = dia => {
const antes = { ...t };
store.updateTask(t.id, cambiosParaReprogramar(t, dia));
hoja.cerrar();
ctx.avisar(dia === hoy ? 'Quedó para hoy' : dia === man ? 'Pasó a mañana' : `Pasó al ${labelDay(dia, hoy)}`, { accion: 'Deshacer', alAccion: () => store.restoreTask(antes) });
};
const hoja = ctx.abrirHoja({
titulo: 'Reprogramar',
cuerpo: [
h('p', { class: 'reprog-tarea', text: t.title }),
h('p', { class: 'suave', text: hora && t.fixed ? `¿Para cuándo? Se queda a las ${hora}.` : '¿Para cuándo?' }),
h('div', { class: 'chips reprog-opciones', role: 'group', 'aria-label': 'Nuevo día' },
hoyNoSirve ? null : h('button', { type: 'button', class: 'chip-opcion', onclick: () => mover(hoy) }, 'Hoy'),
h('button', { type: 'button', class: 'chip-opcion', onclick: () => mover(man) }, 'Mañana'),
h('button', { type: 'button', class: 'chip-opcion', onclick: () => abrirFormulario(ctx, { tarea: t, enfocar: 'dia' }) }, icono('lapiz'), 'Otro día u hora')),
],
});
}
export function grupoSePaso(ctx, tareas, { titulo = 'Se pasó la fecha', abrir, sub = false, id, enHoja = false } = {}) {
const { store } = ctx;
const ahora = store.ahora(), hoy = store.hoyDe(ahora);
const items = (tareas || []).map(x => {
if (x?.tarea) return x;
const p = sePaso(x, hoy, { ahora, bloques: true, settings: store.getState().settings });
return { tarea: x, ...(p || { fecha: diaTarea(x) || x.dueDate || hoy, hora: horaTarea(x), motivo: 'fecha' }) };
}).filter(x => x.tarea);
if (!items.length) return null;
items.forEach(x => pasadasMostradas?.add(x.tarea.id));
const tid = id || `sec-pasadas-${++contador}`;
const alAbrir = abrir || (t => abrirTarea(ctx, t.id));
const enfocarDespues = () => setTimeout(() => {
if (document.activeElement && document.activeElement !== document.body && document.activeElement.isConnected) return;
const cab = document.getElementById(tid);
(cab || document.getElementById(enHoja ? 'hoja-titulo' : '') || document.querySelector('#pantalla h1'))?.focus({ preventScroll: true });
}, 0);
let quedan = items.length;
const quitarFila = fila => {
if (!fila?.isConnected) return;
fila.remove();
quedan -= 1;
const cab = document.getElementById(tid);
if (!quedan) { cab?.closest('.grupo-pasadas')?.remove(); return; }
if (cab) cab.textContent = `${titulo} (${quedan})`;
};
const salida = (t, tipo) => e => {
const b = e.currentTarget;
if (b.disabled || !unToque('se-paso')) return;
const antes = tipo === 'si' ? store.completeTask(t.id, { despues: true }) : store.skipTask(t.id, { anotarMovida: false });
if (!antes) { ctx.avisar('Eso ya estaba resuelto'); return; }
b.closest('.fila-pasada')?.querySelectorAll('button').forEach(x => { x.disabled = true; });
const nombre = tituloCorto(t.title);
avisarJunto(ctx, 'filas', {
tipo, uno: tipo === 'si' ? `Listo: ${nombre}` : `Anotado, no se hizo: ${nombre}`,
deshacer: () => (tipo === 'si' ? store.undoComplete(antes) : store.undoSkip(antes)),
});
if (enHoja) quitarFila(b.closest('.fila-pasada'));
enfocarDespues();
};
const filas = items.map(x => {
const t = x.tarea;
return h('div', { class: 'fila-pasada', dataset: { area: t.area } },
h('button', { type: 'button', class: 'fila-pasada-txt', onclick: () => alAbrir(t) },
h('span', { class: 'titulo', text: t.title }),
h('span', { class: 'meta', text: cuandoEra(x, hoy) })),
h('div', { class: 'fila-pasada-acciones', role: 'group', 'aria-label': `¿Se hizo? ${t.title}` },
h('button', { type: 'button', class: 'btn btn-chico btn-tinta btn-si-se-hizo', onclick: salida(t, 'si') }, icono('check'), 'Sí se hizo'),
h('button', { type: 'button', class: 'btn btn-chico btn-no-se-hizo', onclick: salida(t, 'no') }, 'No se hizo')),
h('button', { type: 'button', class: 'btn btn-chico btn-plano btn-reprogramar', 'aria-label': `Reprogramar: ${t.title}`, onclick: () => elegirDia(ctx, t) }, icono('saltar'), 'Reprogramar'));
});
const cabeza = h(sub ? 'h3' : 'h2', { id: tid, class: sub ? 'panel-sub' : 'tit-seccion', tabindex: '-1', text: `${titulo} (${items.length})` });
return sub ? h('div', { class: 'grupo-pasadas' }, cabeza, h('div', { class: 'pila' }, filas))
: h('section', { class: 'panel-sec grupo-pasadas', 'aria-labelledby': tid }, cabeza, h('div', { class: 'pila' }, filas));
}
function pendientes(ctx, st, hoy, { area, p, abrir, ahora, excluir, titulo = 'Pendientes' }) {
const fuera = id => excluir?.has(id) || pasadasMostradas?.has(id);
const pasadas = atrasadosDeArea(st, hoy, area, { ahora }).filter(x => !fuera(x.tarea.id));
const idsPasadas = new Set(pasadas.map(x => x.tarea.id));
const fila = extra => t => filaTarea(t, { alTocar: abrir, ajustes: st.settings, extra: extra(t), ahora });
const grupos = [
['Para hoy', p.hoy, () => null],
['Sin día', p.sinDia, () => null],
['Próximos días', p.luego, t => labelDay(diaTarea(t))],
].map(([nombre, lista, extra]) => [nombre, lista.filter(t => !fuera(t.id) && !idsPasadas.has(t.id)), extra]).filter(g => g[1].length);
const grupoPasadas = pasadas.length ? grupoSePaso(ctx, pasadas, { abrir, sub: true, titulo: pasadas.every(x => x.motivo === 'hora') ? 'Se pasó la hora' : 'Se pasó la fecha' }) : null;
if (!grupos.length && !grupoPasadas) return excluir ? [] : [seccion(titulo, 'sec-pend', h('p', { class: 'suave', text: 'Nada pendiente aquí. Todo al día.' }))];
return [seccion(titulo, 'sec-pend', grupoPasadas, grupos.map(([nombre, lista, extra]) => [
h('h3', { class: 'panel-sub', text: `${nombre} (${lista.length})` }),
h('div', { class: 'pila' }, lista.map(fila(extra)))]))];
}
function irAPasadas() {
const cab = document.querySelector('#pantalla .grupo-pasadas h2, #pantalla .grupo-pasadas h3');
if (!cab) return;
cab.scrollIntoView({ block: 'start', behavior: movimientoReducido() ? 'auto' : 'smooth' });
cab.focus({ preventScroll: true });
}
function tarjetaSigue(ctx, st, ahora, area, sig, abrir) {
const { store } = ctx;
const t = sig?.now || null;
const frase = explainReason(sig) || '';
const cab = h('p', { class: 'sigue-etq', 'data-fila-titulo': '' }, h('b', { text: 'Sigue' }), frase ? h('span', { text: ` · ${frase}` }) : null);
if (t && sig.reason !== 'luego') {
const hora = horaTarea(t), hoy = store.hoyDe(ahora), paso = sePaso(t, hoy, { ahora, settings: st.settings });
const cuandoEs = paso ? cuandoEra({ tarea: t, ...paso }, hoy) : hora ? (t.fixed ? `A las ${hora}` : `~${hora}`) : '';
const meta = [cuandoEs, duracionQueFalta(t, st.settings, ahora)].filter(Boolean).join(' · ');
const hecho = h('button', { type: 'button', class: 'btn btn-tinta', 'aria-label': `Hecho: ${t.title}`, onclick: e => {
const b = e.currentTarget; if (b.disabled) return; b.disabled = true; terminarTarea(ctx, t.id, b);
} }, icono('check'), 'Hecho');
const llamar = t.kind === 'llamada' ? botonLlamar(t, { clase: 'btn btn-area', alLlamar: x => { if (x.status !== 'en_curso') setTimeout(() => store.startTask(x.id), 400); } }) : null;
const empezar = !llamar && t.status !== 'en_curso' ? h('button', { type: 'button', class: 'btn', onclick: () => { store.startTask(t.id); ctx.avisar('Empezaste. Mido cuánto tardas.'); } }, icono('play'), 'Empezar') : null;
return h('article', { class: 'tarjeta-sigue', dataset: { area, id: t.id }, 'aria-label': 'Lo que sigue en esta área' },
cab,
h('button', { type: 'button', class: 'sigue-txt', onclick: () => abrir(t) },
h('span', { class: 'sigue-titulo', text: t.title }),
meta ? h('span', { class: 'meta', text: meta }) : null,
sig.step?.text ? h('span', { class: 'meta', text: `Primer paso: ${sig.step.text}` }) : null),
h('div', { class: 'sigue-acciones' }, llamar || empezar, hecho));
}
const luego = t || sig?.next?.[0] || null;
const cuandoLuego = luego ? [luego !== t && horaTarea(luego) ? `a las ${horaTarea(luego)}` : '', duracion(luego.durationMin)].filter(Boolean).join(' · ') : '';
const pasadas = luego ? [] : atrasadosDeArea(st, store.hoyDe(ahora), area, { ahora });
if (!luego && pasadas.length) {
const deHora = pasadas.filter(x => x.motivo === 'hora');
const n = pasadas.length;
const texto = deHora.length ? textoSePasoHora(deHora) : `${n} ${n === 1 ? 'cosa' : 'cosas'} con fecha pasada`;
return h('article', { class: 'tarjeta-sigue vacia', dataset: { area }, 'aria-label': 'Lo que sigue en esta área' },
h('p', { class: 'sigue-etq', 'data-fila-titulo': '' }, h('b', { text: 'Sigue' })),
h('p', { class: 'sigue-frase', text: texto }),
h('p', { class: 'meta suave', text: '¿Se hizo? Dime y lo acomodamos.' }),
h('button', { type: 'button', class: 'btn btn-tinta btn-revisar-pasadas', onclick: irAPasadas }, icono('reloj'), 'Revisar'));
}
if (!luego && (!frase || sig?.reason === 'vacio')) return h('article', { class: 'tarjeta-sigue vacia', dataset: { area }, 'aria-label': 'Lo que sigue en esta área' },
h('p', { class: 'sigue-etq', 'data-fila-titulo': '' }, h('b', { text: 'Sigue' })),
vacio({ ilustracion: 'hoja', area, texto: 'Todo al día aquí. Lo nuevo de esta área aparece en esta tarjeta.', compacto: true,
accion: { texto: 'Agregar algo', icono: 'mas', alTocar: () => abrirFormulario(ctx, { area }) } }));
return h('article', { class: 'tarjeta-sigue vacia', dataset: { area }, 'aria-label': 'Lo que sigue en esta área' },
h('p', { class: 'sigue-etq', 'data-fila-titulo': '' }, h('b', { text: 'Sigue' })),
h('p', { class: 'sigue-frase', text: luego || frase ? (frase || 'Más tarde') : 'Nada pendiente aquí. Todo al día.' }),
luego ? h('button', { type: 'button', class: 'sigue-txt sigue-luego', onclick: () => abrir(luego) },
h('span', { class: 'meta', text: 'Luego' }), h('span', { class: 'sigue-titulo', text: luego.title }),
cuandoLuego ? h('span', { class: 'meta', text: cuandoLuego }) : null) : null);
}
function listaAvisos(area, avisos, abiertos, alternar) {
if (!avisos.length) return h('p', { class: 'suave', text: 'Todo en calma por aquí.' });
const resto = avisos.length - AVISOS_VISIBLES;
const visibles = resto > 0 && !abiertos ? avisos.slice(0, AVISOS_VISIBLES) : avisos;
return [
h('ul', { class: 'avisos-area', id: `avisos-${area}`, dataset: { area } }, visibles.map(x => h('li', { dataset: { clave: x.clave } }, h('span', { class: 'punto', 'aria-hidden': 'true' }), x.texto))),
resto > 0 ? h('button', { type: 'button', class: 'btn btn-chico btn-mas-avisos', 'aria-expanded': String(!!abiertos), 'aria-controls': `avisos-${area}`, onclick: alternar },
abiertos ? 'Ver menos' : `+${resto} más`) : null,
];
}
export function montarPanel(el, ctx, area) {
const { store } = ctx;
const nombre = AREA_LABELS[area];
let avisosAbiertos = false, firma = '';
const alternarAvisos = () => {
avisosAbiertos = !avisosAbiertos;
pintar();
el.querySelector('.btn-mas-avisos')?.focus({ preventScroll: true });
};
const abrir = t => abrirTarea(ctx, t.id);
function pintar() {
const ahora = store.ahora();
const st = store.getState(), hoy = store.hoyDe(ahora);
const a = computeLogros(st, hoy).areas[area];
const p = pendientesDeArea(st, hoy, area);
const sig = siguienteDeArea(st, ahora, area);
const avisos = avisosDeArea(st, hoy, area, { ahora });
const kit = {
area, p, ahora, hoy, abrir, seccion, barra, siguiente: sig,
pendientes: o => pendientes(ctx, st, hoy, { ...kit, ...o }),
grupoSePaso: (tareas, o) => grupoSePaso(ctx, tareas, { abrir, ...o }),
};
firma = firmaDe(st, hoy, ahora, sig, avisos);
pasadasMostradas = new Set();
let inventario;
try { inventario = SECCIONES[area] ? SECCIONES[area](ctx, st, hoy, kit) : kit.pendientes({}); } finally { pasadasMostradas = null; }
const deHoy = resumenParaHoy(st, hoy, area, ahora);
vaciar(el).append(
h('header', { class: 'panel-cab panel-cab-compacta', dataset: { area } },
h('div', { class: 'cab-fila' },
h('button', { type: 'button', class: 'btn btn-icono btn-sobre btn-volver', 'aria-label': 'Volver a Áreas', onclick: () => ctx.salirSub('areas') }, icono('flecha')),
h('h1', { class: 'panel-nombre', tabindex: '-1', text: nombre }),
h('span', { class: 'nivel' }, icono('estrella'), `Nivel ${a.level}`)),
h('div', { class: 'cab-fila2' },
h('span', { class: 'area-dato', text: `${deHoy.texto} · ${a.semana} esta semana` }),
barra(a.xpInLevel, a.xpForNext, `Rumbo al nivel ${a.level + 1}: ${a.xpInLevel} de ${a.xpForNext} puntos`, 'barra barra-area'),
h('span', { class: 'area-xp', 'aria-hidden': 'true', text: `${a.xpInLevel}/${a.xpForNext}` }))),
tarjetaSigue(ctx, st, ahora, area, sig, abrir),
h('section', { class: 'panel-sec panel-avisos', 'aria-labelledby': 'sec-avisos' },
h('h2', { id: 'sec-avisos', class: 'tit-seccion', text: 'Avisos' }), listaAvisos(area, avisos, avisosAbiertos, alternarAvisos)),
...inventario,
h('div', { class: 'panel-pie' },
h('button', { type: 'button', class: 'btn btn-volver', onclick: () => ctx.salirSub('areas') }, icono('flecha'), 'Áreas'),
h('button', { type: 'button', class: 'btn btn-area', dataset: { area }, onclick: () => abrirFormulario(ctx, { area }) }, icono('mas'), 'Agregar')));
}
const firmaDe = (st, hoy, ahora, sig = siguienteDeArea(st, ahora, area), avisos = avisosDeArea(st, hoy, area, { ahora })) => JSON.stringify([
hoy, sig?.now?.id || null, sig?.reason || '', sig?.hint || '', sig?.desde || '', avisos.map(x => x.texto), resumenParaHoy(st, hoy, area, ahora).texto,
atrasadosDeArea(st, hoy, area, { ahora }).map(x => x.tarea.id), SECCIONES[area]?.firma?.(st, ahora) || '']);
pintar();
el.querySelector('h1').focus({ preventScroll: true });
const quitar = [store.subscribe(() => repintarConFoco(el, pintar)),
ctx.alTic?.(() => { const ahora = store.ahora(); if (firmaDe(store.getState(), store.hoyDe(ahora), ahora) !== firma) repintarConFoco(el, pintar); })];
return () => quitar.forEach(f => f?.());
}

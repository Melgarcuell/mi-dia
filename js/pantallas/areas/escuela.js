import { h, icono, comoRadios, marcarRadio, errorEnCampo } from '../../ui/dom.js';
import { IEP_TIPO_LABELS, esFecha, nuevoId } from '../../core/modelo.js';
import {
iepsProximos, reportesProgreso, minutosDeSemana, textoCuenta, textoPlan, atrasadosEscuela, diaServicioValido,
primerDiaServicio, reportesDeLineas, lunesDe, REPORTES_LOTE, SERVICIO,
} from '../../core/escuela.js';
import { reunionesProximas, diaTarea } from '../../core/areas.js';
import { labelDay, addDays } from '../../core/tiempo.js';
import { filaTarea } from '../../ui/componentes/tarea.js';
import { filaInfo } from '../../ui/componentes/contacto.js';
import { abrirFormulario } from '../tarea-hoja.js';
import { vacio } from '../../ui/componentes/vacio.js';
import { listaDiasSinEscuela } from '../dias-sin-escuela.js';
import * as panel from './panel.js';
const RAPIDOS = [15, 30, 45];
const METAS = [60, 90, 120, 180, 240];
const DESHACER_MS = 10 * 60000;
const ANTIRREBOTE_MS = 600;
const recientes = new Map();
const toques = new Map();
const dia = { modo: 'hoy', otro: null };
const barra = (valor, max, etiqueta) => h('span', { class: 'barra', role: 'progressbar', 'aria-label': etiqueta, 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.min(valor, max)), 'aria-valuetext': `${valor} de ${max}` },
h('i', { style: { width: (max ? Math.min(100, Math.round(100 * valor / max)) : 0) + '%' } }));
const agregar = (ctx, area, kind, texto) => h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirFormulario(ctx, { area, kind }) }, icono('mas'), texto);
const hoyDe = ctx => ctx.store.hoyDe(ctx.store.ahora());
function filaIep(x, abrir, hoy) {
const t = x.tarea, p = x.pasos;
const cuando = x.fecha ? [`${labelDay(x.fecha)} · `, h('b', { text: textoCuenta(x.faltan) })]
: `Sin fecha límite${x.plan ? ' · ' + textoPlan(x.plan, hoy) : ''}`;
const de = x.estudiante && !t.title.toLowerCase().includes(x.estudiante.toLowerCase()) ? `IEP de ${x.estudiante}` : null;
return h('button', { type: 'button', class: 'fila-tarea fila-iep' + (x.cerca ? ' cerca' : ''), dataset: { area: t.area }, onclick: () => abrir(t) },
h('span', { class: 'mosaico' }, icono('iep')),
h('span', { class: 'txt' },
h('span', { class: 'titulo', text: t.title }),
de || x.tipo ? h('span', { class: 'meta', text: [de, x.tipo ? IEP_TIPO_LABELS[x.tipo] : null].filter(Boolean).join(' · ') }) : null,
h('span', { class: 'meta' }, cuando),
p.total ? h('span', { class: 'grupo-avance' }, barra(p.hechos, p.total, `Pasos ${p.hechos} de ${p.total}`),
h('span', { text: `Pasos ${p.hechos} de ${p.total}` })) : null,
p.siguiente ? h('span', { class: 'meta', text: `Sigue: ${p.siguiente}` }) : null),
icono('flecha', 'ico suave'));
}
function periodo(p, st, abrir, principal, hoy) {
const faltan = p.total - p.hechos;
const que = `${p.hechos} de ${p.total} hechos`;
const lista = h('div', { class: 'pila' }, p.pendientes.map(t => filaTarea(t, { alTocar: abrir, ajustes: st.settings })));
if (!principal) {
return h('details', { class: 'periodo' },
h('summary', { text: `${p.fecha ? labelDay(p.fecha, hoy) : 'Sin fecha'} · ${faltan} por hacer` }), lista);
}
return h('article', { class: 'grupo-edicion', dataset: { area: 'escuela' } },
h('h3', { class: 'grupo-tit', text: `Próximo: ${labelDay(p.fecha, hoy)}` }),
h('p', { class: 'grupo-meta' }, h('b', { text: textoCuenta(p.faltan) }), ` · ${faltan} por hacer`),
h('div', { class: 'grupo-avance' }, barra(p.hechos, p.total, que), h('span', { text: que })),
lista);
}
function abrirLote(ctx) {
const hoy = hoyDe(ctx);
const fecha = h('input', { type: 'date', class: 'entrada', autofocus: true, min: hoy });
const lineas = h('textarea', { class: 'entrada', rows: '7', autocomplete: 'off', spellcheck: 'false', placeholder: 'Estudiante A\nEstudiante B\nEstudiante C' });
const cuenta = h('p', { class: 'suave panel-nota', 'aria-live': 'polite' });
const notaFecha = h('p', { class: 'nota-ajuste', role: 'alert', hidden: true });
const botonCrear = h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => crear() }, icono('mas'), h('span', { text: 'Agregar' }));
const revisarFecha = () => {
const pasada = esFecha(fecha.value) && fecha.value < hoy;
notaFecha.hidden = !pasada;
notaFecha.textContent = pasada ? `Esa fecha ya pasó: ${labelDay(fecha.value, hoy)}. Si es la correcta, toca «Crear con esa fecha».` : '';
botonCrear.querySelector('span').textContent = pasada ? 'Crear con esa fecha' : 'Agregar';
};
fecha.addEventListener('input', revisarFecha);
fecha.addEventListener('change', revisarFecha);
lineas.addEventListener('input', () => {
const n = reportesDeLineas(lineas.value, '2000-01-03').tareas.length;
cuenta.textContent = n ? `Se van a agregar ${n} reporte${n > 1 ? 's' : ''}.` : '';
});
function crear() {
if (!esFecha(fecha.value)) { fecha.focus(); ctx.avisar('Elige la fecha de entrega del periodo'); return; }
if (fecha.value < hoy && notaFecha.hidden) {
revisarFecha(); botonCrear.focus(); return;
}
const { tareas, omitidas } = ctx.store.agregarReportes(fecha.value, lineas.value);
if (!tareas.length) { lineas.focus(); ctx.avisar('Escribe una línea por estudiante'); return; }
hoja.cerrar();
const n = tareas.length, extra = omitidas ? ` (${omitidas} línea${omitidas > 1 ? 's' : ''} repetida${omitidas > 1 ? 's' : ''} o de más)` : '';
ctx.avisar(`${n} reporte${n > 1 ? 's' : ''} para el ${labelDay(fecha.value, hoy)}${extra}`, {
accion: 'Deshacer', alAccion: () => { ctx.store.quitarTareas(tareas.map(t => t.id)); ctx.avisar(n > 1 ? 'Quitaste esos reportes' : 'Quitaste ese reporte'); },
});
}
const hoja = ctx.abrirHoja({
titulo: 'Agregar reportes del periodo',
cuerpo: [
h('label', { class: 'campo' }, h('span', { text: 'Fecha de entrega' }), fecha),
notaFecha,
h('label', { class: 'campo' }, h('span', { text: 'Una línea por estudiante' }), lineas),
h('p', { class: 'suave panel-nota', text: `Como tú los llamas (hasta ${REPORTES_LOTE.lineas}). Se quedan solo en este teléfono.` }),
cuenta,
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'), botonCrear],
});
}
const seccionAtrasados = (ctx, tareas, abrir) => (tareas.length ? panel.grupoSePaso(ctx, tareas, { abrir, id: 'sec-pasado-escuela' }) : null);
const nombreDia = (d, hoy) => (d === hoy ? 'hoy' : d === addDays(hoy, -1) ? 'ayer' : `el ${labelDay(d)}`);
function diaElegido(ctx, eleccion = dia) {
const hoy = hoyDe(ctx);
if (eleccion.modo === 'ayer') return addDays(hoy, -1);
if (eleccion.modo === 'otro' && diaServicioValido(eleccion.otro, hoy)) return eleccion.otro;
return hoy;
}
const vigente = (rec, registros) => !!rec && Date.now() - rec.ms < DESHACER_MS && registros.some(r => r.id === rec.r.id);
function registrar(ctx, g, min, d = diaElegido(ctx)) {
const hoy = hoyDe(ctx);
if (!diaServicioValido(d, hoy)) { ctx.avisar(`Elige hoy o un día desde el ${labelDay(primerDiaServicio(hoy))}`); return null; }
const previo = recientes.get(g.id), id = nuevoId('r');
recientes.set(g.id, { r: { id, grupo: g.id, dia: d, min }, ms: Date.now() });
const r = ctx.store.sumarMinutosServicio(g.id, min, d, id);
if (!r) {
if (previo) recientes.set(g.id, previo); else recientes.delete(g.id);
ctx.avisar(d === hoy ? 'No se pudo sumar. Prueba otra vez.' : `${g.nombre} todavía no contaba ${nombreDia(d, hoy)}. Elige otro día.`); return null; }
recientes.set(g.id, { r, ms: Date.now() });
const cuando = d === hoy ? '' : ` (${nombreDia(d, hoy)}${lunesDe(d) !== lunesDe(hoy) ? ', semana pasada' : ''})`;
ctx.avisar(`+${min} min a ${g.nombre}${cuando}`, { accion: 'Deshacer', alAccion: () => quitar(ctx, g, r) });
return r;
}
function quitar(ctx, g, r) {
const quitado = ctx.store.deshacerMinutosServicio(r.id);
if (recientes.get(g.id)?.r.id === r.id) recientes.delete(g.id);
if (!quitado) return;
const hoy = hoyDe(ctx);
ctx.avisar(`Quitaste ${quitado.min} min${quitado.dia === hoy ? '' : nombreDia(quitado.dia, hoy).replace(/^el /, ' del ').replace(/^ayer$/, ' de ayer')} a ${g.nombre}`, {
accion: 'Deshacer', alAccion: () => {
recientes.set(g.id, { r: quitado, ms: Date.now() });
if (!ctx.store.restaurarMinutosServicio(quitado)) { recientes.delete(g.id); ctx.avisar('No se pudo volver a poner'); return; }
ctx.avisar(`Volvieron ${quitado.min} min a ${g.nombre}`);
},
});
}
function selectorDia(ctx, hoy, eleccion, alCambiar, { foco = false } = {}) {
const minimo = primerDiaServicio(hoy);
const fecha = h('input', { type: 'date', class: 'entrada', min: minimo, max: hoy });
fecha.value = diaServicioValido(eleccion.otro, hoy) ? eleccion.otro : addDays(hoy, -2);
const campo = h('label', { class: 'campo', hidden: eleccion.modo !== 'otro' }, h('span', { text: '¿Qué día fue?' }), fecha);
const botones = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['otro', 'Otro día']].map(([k, txt]) =>
h('button', { type: 'button', class: 'chip-opcion', 'aria-pressed': String(eleccion.modo === k), dataset: { k }, onclick: () => elegir(k) }, txt));
const grupoDia = comoRadios(h('div', { class: 'chips' }, botones), '¿De qué día son los minutos?');
function elegir(k) {
eleccion.modo = k;
if (k === 'otro' && !diaServicioValido(eleccion.otro, hoy)) eleccion.otro = fecha.value;
marcarRadio(grupoDia, k);
campo.hidden = k !== 'otro';
alCambiar();
if (k === 'otro' && foco) fecha.focus();
}
fecha.addEventListener('change', () => {
if (diaServicioValido(fecha.value, hoy)) eleccion.otro = fecha.value;
else { ctx.avisar(`Elige un día entre el ${labelDay(minimo)} y hoy`); fecha.value = diaServicioValido(eleccion.otro, hoy) ? eleccion.otro : hoy; }
alCambiar();
});
return [grupoDia, campo];
}
function abrirOtro(ctx, g) {
const hoy = hoyDe(ctx), eleccion = { ...dia };
const campo = h('input', { type: 'number', inputmode: 'numeric', class: 'entrada entrada-grande', min: '1', max: String(SERVICIO.minMax), step: '1', autofocus: true, placeholder: 'Ej. 20' });
const pregunta = h('span');
const pintarPregunta = () => { pregunta.textContent = `¿Cuántos minutos de servicio diste ${nombreDia(diaElegido(ctx, eleccion), hoy)}?`; };
pintarPregunta();
const sumar = () => {
const n = Math.round(Number(campo.value));
if (!campo.value.trim() || !(n >= 1 && n <= SERVICIO.minMax)) { errorEnCampo(campo, `Escribe minutos de 1 a ${SERVICIO.minMax}`); return; }
if (registrar(ctx, g, n, diaElegido(ctx, eleccion))) hoja.cerrar();
};
campo.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sumar(); } });
const hoja = ctx.abrirHoja({
titulo: `Minutos de ${g.nombre}`,
cuerpo: [h('label', { class: 'campo' }, pregunta, campo), ...selectorDia(ctx, hoy, eleccion, pintarPregunta, { foco: true })],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: sumar }, icono('mas'), 'Sumar')],
});
}
function abrirGrupo(ctx, g) {
const nombre = h('input', { class: 'entrada entrada-grande', maxlength: SERVICIO.nombre, autocomplete: 'off', autofocus: true, placeholder: 'Ej. Grupo 1' });
nombre.value = g?.nombre || '';
const min = h('input', { type: 'number', inputmode: 'numeric', class: 'entrada', min: '1', max: String(SERVICIO.metaMax), step: '5', placeholder: 'Ej. 180' });
min.value = g ? String(g.meta) : '';
const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Minutos comunes' }, METAS.map(m => h('button', { type: 'button', class: 'chip-opcion', onclick: () => { min.value = String(m); } }, `${m} min`)));
const guardar = () => {
const n = nombre.value.trim(), m = Math.round(Number(min.value));
if (!n) { errorEnCampo(nombre, 'Escribe cómo llamas al grupo'); return; }
if (!(m >= 1 && m <= SERVICIO.metaMax)) { errorEnCampo(min, 'Escribe los minutos por semana'); return; }
const r = ctx.store.guardarGrupoServicio({ id: g?.id, nombre: n, minSemana: m });
if (!r) { ctx.avisar('No se pudo guardar el grupo', { tipo: 'error' }); return; }
hoja.cerrar(); ctx.avisar(g ? 'Grupo guardado' : 'Grupo agregado');
};
const hoja = ctx.abrirHoja({
titulo: g ? 'Editar grupo' : 'Nuevo grupo de servicio',
cuerpo: [
h('label', { class: 'campo' }, h('span', { text: 'Cómo lo llamas' }), nombre),
h('p', { class: 'suave panel-nota', text: 'Un nombre corto, como «Grupo 1». Se queda solo en este teléfono.' }),
h('label', { class: 'campo' }, h('span', { text: 'Minutos por semana' }), min),
chips,
g ? h('div', { class: 'chips' }, h('button', { type: 'button', class: 'chip-opcion', onclick: () => {
const antes = ctx.store.quitarGrupoServicio(g.id); hoja.cerrar();
if (antes) ctx.avisar('Grupo quitado', { accion: 'Deshacer', alAccion: () => ctx.store.restaurarGrupoServicio(antes) });
} }, icono('basura'), 'Quitar este grupo')) : null,
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: guardar }, 'Guardar')],
});
}
function tarjetaGrupo(ctx, g, registros, hoy, notasDia) {
const que = `${g.hechos} de ${g.meta} min esta semana`;
const rec = recientes.get(g.id), puedeDeshacer = vigente(rec, registros);
const notaDia = h('p', { class: 'suave panel-nota', 'aria-hidden': 'true' });
notasDia.push(notaDia);
const sumar = m => {
const ms = Date.now();
if (ms - (toques.get(g.id) || 0) < ANTIRREBOTE_MS) return;
toques.set(g.id, ms);
registrar(ctx, g, m);
};
return h('article', { class: 'grupo-servicio', dataset: { area: 'escuela' } },
h('div', { class: 'fila entre' },
h('button', { type: 'button', class: 'btn-plano grupo-nombre', 'aria-label': `${g.nombre}, editar`, onclick: () => abrirGrupo(ctx, g) }, h('span', { text: g.nombre }), icono('lapiz', 'ico suave')),
h('span', { class: 'servicio-cifra', text: g.faltan ? `faltan ${g.faltan} min` : 'completo' })),
h('div', { class: 'grupo-avance' }, barra(g.hechos, g.meta, que), h('span', { text: que })),
notaDia,
h('div', { class: 'botones-servicio', role: 'group', 'aria-label': `Sumar minutos a ${g.nombre}` },
RAPIDOS.map(m => h('button', { type: 'button', class: 'btn btn-chico', onclick: () => sumar(m) }, `+${m}`)),
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => abrirOtro(ctx, g) }, 'Otro')),
puedeDeshacer ? h('button', { type: 'button', class: 'btn btn-chico btn-plano btn-deshacer-min', onclick: () => {
if (!vigente(recientes.get(g.id), ctx.store.getState().servicio?.registros || [])) return;
quitar(ctx, g, rec.r);
if (!document.activeElement || document.activeElement === document.body) {
[...document.querySelectorAll('.botones-servicio')].find(x => x.getAttribute('aria-label') === `Sumar minutos a ${g.nombre}`)?.querySelector('button')?.focus({ preventScroll: true });
}
} }, icono('saltar'), `Deshacer +${rec.r.min} (${nombreDia(rec.r.dia, hoy)})`) : null);
}
export function secciones(ctx, st, hoy, { area, abrir, seccion, pendientes, ahora }) {
const ieps = iepsProximos(st, hoy, { area });
const rep = reportesProgreso(st, hoy, { area });
const sem = minutosDeSemana(st.servicio, hoy);
const juntas = reunionesProximas(st, hoy, { area, ahora });
const pasados = atrasadosEscuela(st, hoy, { area });
const idsPasados = new Set(pasados.map(t => t.id));
const vistas = new Set([...ieps.map(x => x.tarea), ...[rep.proximo, ...rep.luego].filter(Boolean).flatMap(p => p.pendientes), ...juntas, ...pasados].map(t => t.id));
const enLista = ieps.filter(x => !idsPasados.has(x.tarea.id));
const iep = seccion('IEP', 'sec-iep',
enLista.length ? h('div', { class: 'pila' }, enLista.map(x => filaIep(x, abrir, hoy)))
: vacio({ ilustracion: 'nota', area, compacto: true, texto: ieps.length ? 'Tus IEP pendientes están arriba, en «Se pasó la fecha».' : 'No hay IEP pendientes. Todo en orden.' }),
agregar(ctx, area, 'iep', 'Agregar IEP'));
const reportes = seccion('Reportes de progreso', 'sec-reportes',
rep.proximo ? periodo(rep.proximo, st, abrir, true, hoy) : null,
rep.luego.length ? [h('h3', { class: 'panel-sub', text: rep.proximo ? 'Después' : 'Por hacer' }), rep.luego.map(p => periodo(p, st, abrir, false, hoy))] : null,
!rep.proximo && !rep.luego.length ? vacio({ ilustracion: 'calendario', area, compacto: true, texto: rep.pasados.length ? 'Lo que queda está arriba, en «Se pasó la fecha».' : 'No hay reportes pendientes.' }) : null,
h('div', { class: 'chips' },
agregar(ctx, area, 'reporte', 'Agregar reporte'),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirLote(ctx) }, icono('mas'), 'Agregar reportes del periodo')));
const notasDia = [], notaGeneral = h('p', { class: 'suave panel-nota', 'aria-live': 'polite' });
const pintarDia = () => {
const hoyAhora = hoyDe(ctx), d = diaElegido(ctx);
const aDia = d === addDays(hoyAhora, -1) ? `a ayer (${labelDay(d)})` : `al ${labelDay(d)}`;
notaGeneral.textContent = d === hoyAhora ? 'Los minutos se suman a hoy.' : `Los minutos se suman ${aDia}. Toca «Hoy» para volver.`;
notasDia.forEach(n => { n.textContent = d === hoyAhora ? '' : `Van ${d === addDays(hoyAhora, -1) ? 'a ayer' : `al ${labelDay(d)}`}`; n.hidden = d === hoyAhora; });
};
const capado = sem.total.hechos, totalTxt = `${capado} de ${sem.total.meta} min${sem.total.faltan ? ` · faltan ${sem.total.faltan} min` : ' · completo'}`;
const servicio = seccion('Minutos de servicio', 'sec-servicio',
h('p', { class: 'suave panel-nota', text: `Semana del ${labelDay(sem.inicio)} al ${labelDay(sem.fin)}` }),
sem.grupos.length ? [
h('div', { class: 'grupo-avance servicio-total', dataset: { area } }, h('b', { text: 'Total' }),
barra(capado, sem.total.meta, `Total: ${totalTxt}`), h('span', { text: totalTxt })),
...selectorDia(ctx, hoy, dia, pintarDia), notaGeneral,
h('div', { class: 'pila' }, sem.grupos.map(g => tarjetaGrupo(ctx, g, st.servicio?.registros || [], hoy, notasDia)))]
: h('p', { class: 'suave', text: 'Agrega tus grupos y los minutos que piden por semana.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirGrupo(ctx, null) }, icono('mas'), 'Agregar grupo'));
pintarDia();
const reuniones = seccion('Juntas', 'sec-juntas',
juntas.length ? h('div', { class: 'pila' }, juntas.map(t => {
const d = diaTarea(t), hora = t.start ? t.start.slice(11, 16) : '';
return filaInfo(t, [(d ? labelDay(d) : 'Sin fecha') + (hora ? ` · ${hora}` : ''), t.lugar ? `En ${t.lugar}` : ''], abrir);
})) : vacio({ ilustracion: 'calendario', area, compacto: true, texto: 'No hay juntas próximas.' }),
agregar(ctx, area, 'reunion', 'Agregar junta'));
const sinEscuela = seccion('Días sin escuela', 'sec-sin-escuela', ...listaDiasSinEscuela(ctx, st.settings));
return [seccionAtrasados(ctx, pasados, abrir), iep, reportes, servicio, reuniones, sinEscuela,
...pendientes({ excluir: vistas, titulo: 'Otras cosas de Escuela' })].filter(Boolean);
}
secciones.firma = st => [...recientes].filter(([, rec]) => vigente(rec, st?.servicio?.registros || [])).map(([id]) => id).join(',');

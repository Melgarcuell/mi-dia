import { h, icono, vaciar, devolverFoco, comoRadios, marcarRadio } from '../ui/dom.js';
import { quickPick, replan, dayLoad, tasksForDay, pickNow } from '../core/planner.js';
import { weekday } from '../core/tiempo.js';
import { textoParaManana } from '../core/personal.js';
import { duracion, duracionQueFalta, horaDe } from '../ui/componentes/tarea.js';
import { abrirTarea } from './tarea-hoja.js';
import { grupoSePaso } from './areas/panel.js';
import { unToque, avisarJunto, tituloCorto } from '../ui/toques.js';
export const RATOS = [5, 15, 30, 60];
export const ratoPara = libres => [...RATOS].reverse().find(m => m <= libres) || RATOS[0];
const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export function nombreDia(store, dia, hoy) {
if (!dia) return 'sin día';
if (dia === hoy) return 'hoy';
if (dia === store.sumarDias(hoy, 1)) return 'mañana';
const [y, m, d] = dia.split('-').map(Number);
const f = new Date(y, m - 1, d);
for (let i = 2; i < 7; i++) if (store.sumarDias(hoy, i) === dia) return `el ${SEMANA[f.getDay()]}`;
return `el ${SEMANA[f.getDay()]} ${d}`;
}
function buscar(st, id, hoy) {
return st.tasks.get(id) || tasksForDay(st, hoy, hoy).find(t => t.id === id) || null;
}
const aMin = hhmm => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '')); return m ? +m[1] * 60 + +m[2] : null; };
function protegidasDe(settings, dia, sumarDias) {
const out = [];
const ventanas = Array.isArray(settings?.protectedWindows) ? settings.protectedWindows : [];
const juntar = (d, corrimiento) => {
const wd = weekday(d);
for (const w of ventanas) {
if (!w || (Array.isArray(w.days) && w.days.length && !w.days.includes(wd))) continue;
const a = aMin(w.start); let b = aMin(w.end);
if (a === null || b === null || a === b) continue;
if (b < a) b += 1440;
if (corrimiento && b <= 1440) continue;
out.push([a + corrimiento, b + corrimiento]);
}
};
juntar(dia, 0); juntar(sumarDias(dia, -1), -1440);
return out;
}
export function huecoLibre(store, st = store.getState(), now = store.ahora()) {
const r = pickNow(st, now) || {};
if (r.reason === 'dormir') return 0;
const ahoraMin = now.getHours() * 60 + now.getMinutes();
let fin = ahoraMin + Math.max(0, Number(r.freeMin) || 0);
for (const [a, b] of protegidasDe(st.settings, store.hoyDe(now), store.sumarDias)) {
if (a <= ahoraMin && ahoraMin < b) return 0;
if (a > ahoraMin && a < fin) fin = a;
}
return Math.max(0, fin - ahoraMin);
}
export function ratoDeAhora(store, st = store.getState(), now = store.ahora()) {
const hueco = huecoLibre(store, st, now);
if (hueco < RATOS[0]) return { hueco, rato: RATOS[0], items: [] };
const rato = ratoPara(hueco);
const r = quickPick(st, now, rato) || {};
return { hueco, rato, items: (r.items || []).filter(i => i?.task) };
}
const conDuracion = txt => String(txt || '').replace(/(\d+) minutos?/g, (_, n) => duracion(+n));
const tituloRato = i => (i.parcial ? `Avanza ${duracion(i.min)} en: ${i.task.title}` : i.task.title);
export function abrirTengoUnRato(ctx, { minutos, maxMin } = {}) {
const { store } = ctx;
const hueco = Number.isFinite(maxMin) ? maxMin : huecoLibre(store);
const tope = Math.max(RATOS[0], hueco);
let elegido = RATOS.includes(minutos) ? minutos : ratoPara(hueco);
if (elegido > tope) elegido = ratoPara(tope);
const resultado = h('div', { class: 'pila rato-resultado', 'aria-live': 'polite' });
const chips = comoRadios(h('div', { class: 'chips' },
RATOS.map(m => h('button', { type: 'button', class: 'chip-opcion chip-rato', dataset: { k: String(m) }, 'aria-pressed': String(m === elegido), disabled: m > tope, onclick: () => elegir(m) }, duracion(m)))), 'Cuánto tiempo tienes');
const pistaHueco = hueco < RATOS.at(-1)
? h('p', { class: 'suave rato-hueco', text: hueco >= RATOS[0] ? `Ahora tienes ~${duracion(hueco)} libres.` : 'Ahora mismo no tienes un rato libre.' }) : null;
function elegir(m) {
elegido = m;
marcarRadio(chips, m);
pintar();
}
function pintar() {
const st = store.getState(), now = store.ahora(), hoy = store.hoyDe(now);
const r = quickPick(st, now, elegido) || { items: [], totalMin: 0, message: '' };
const items = (r.items || []).filter(i => i?.task);
vaciar(resultado);
if (!items.length) {
resultado.append(h('p', { class: 'rato-vacio', text: conDuracion(r.message) || 'Nada cabe en ese rato. Está bien descansar.' }));
return;
}
const avance = items[0].parcial || items[0].step;
resultado.append(h('p', { class: 'suave', text: r.message ? conDuracion(r.message) : avance ? `En ${duracion(elegido)} te da para avanzar en algo.` : `En ${duracion(elegido)} te da para ${items.length === 1 ? '1 cosa' : `${items.length} cosas`}.` }));
const [primero, ...resto] = items;
const t = primero.task;
const enCurso = t.status === 'en_curso';
const meta = primero.parcial ? `de ${duracion(t.durationMin)} en total` : primero.min < (t.durationMin || 0) ? `te faltan ~${duracion(primero.min)} de ${duracion(t.durationMin)}` : duracion(t.durationMin || primero.min);
resultado.append(h('article', { class: 'rato-primero', dataset: { area: t.area } },
h('p', { class: 'rato-titulo', text: tituloRato(primero) }),
h('p', { class: 'rato-meta', text: `${meta}${horaDe(t) ? ` · ~${horaDe(t)}` : ''}` }),
primero.step?.text ? h('p', { class: 'rato-paso' }, h('span', { class: 'oculto-visual', text: 'Paso: ' }), '→ ', primero.step.text) : null,
h('button', { type: 'button', class: 'btn btn-hecho rato-empezar', onclick: () => empezar(buscar(store.getState(), t.id, hoy) || t) },
icono('play'), enCurso ? 'Seguir' : 'Empezar')));
if (resto.length) {
resultado.append(h('p', { class: 'etiqueta', text: 'Si te sobra tiempo' }),
h('div', { class: 'pila' }, resto.map(i => h('button', { type: 'button', class: 'rato-fila', dataset: { area: i.task.area }, onclick: () => abrirTarea(ctx, i.task.id) },
h('span', { class: 'punto' }),
h('span', { class: 'rato-fila-txt' },
h('b', { text: tituloRato(i) }),
h('span', { class: 'suave', text: i.parcial ? `de ${duracion(i.task.durationMin)} en total` : duracion(i.task.durationMin || i.min) }),
i.step?.text ? h('span', { class: 'rato-fila-paso', text: `→ ${i.step.text}` }) : null),
icono('flecha', 'ico suave')))));
}
if (r.totalMin) resultado.append(h('p', { class: 'suave rato-total', text: `En total: ${duracion(r.totalMin)} de ${duracion(elegido)}` }));
}
function empezar(t) {
if (t.status !== 'en_curso') store.startTask(t.id);
hoja.cerrar();
ctx.avisar('Empezaste. Mido cuánto tardas.');
ctx.navegar('ahora');
}
const hoja = ctx.abrirHoja({
titulo: 'Tengo un rato',
cuerpo: [h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: '¿Cuánto tiempo tienes?' }), chips, pistaHueco), resultado],
});
pintar();
return hoja;
}
function cuidarFoco() {
const revisar = () => { const a = document.activeElement; if (!a || a === document.body || !a.isConnected) devolverFoco(null); };
setTimeout(revisar, 0); setTimeout(revisar, 300);
}
export function avisarDeshacerAcomodo(ctx, texto = 'Listo, acomodado') {
ctx.avisar(texto, { accion: 'Deshacer', ms: 25000, alAccion: () => {
ctx.avisar(ctx.store.deshacerUltimoAcomodo() ? 'Quedó como estaba' : 'Ya no hay nada que deshacer');
cuidarFoco();
} });
}
function aplicarMovidas(ctx, move, { shortPlan = false } = {}) {
const { store } = ctx;
const st = store.getState();
const validas = (move || []).filter(m => { const t = st.tasks.get(m.id); return t && t.status !== 'hecha' && t.status !== 'saltada' && !t.recurrence; });
if (!validas.length && !shortPlan) { ctx.avisar('No hubo nada que mover'); cuidarFoco(); return; }
store.applyReplan({ move: validas, shortPlan });
avisarDeshacerAcomodo(ctx);
cuidarFoco();
}
const itemTarea = (t, extra, nota, ajustes) => h('li', { dataset: { area: t.area } }, h('span', { class: 'punto' }),
h('span', {}, h('b', { text: t.title }), h('span', { class: 'suave', text: ` · ${duracionQueFalta(t, ajustes)}${extra ? ` · ${extra}` : ''}` }),
nota ? h('span', { class: 'nota-movida', text: nota }) : null));
const fechaCorta = dia => dia.split('-').reverse().slice(0, 2).join('/');
function notaVence(m, t, hoy) {
if (!m.vence) return null;
if (t?.dueDate && t.dueDate < hoy) return `Venció el ${fechaCorta(t.dueDate)} y hoy no alcanzó`;
return 'Vence hoy y no alcanzó';
}
function listaMovidas(store, st, move, hoy) {
const grupos = new Map();
for (const m of move) {
const t = buscar(st, m.id, hoy); if (!t) continue;
const dia = m.toDay || null;
if (!grupos.has(dia)) grupos.set(dia, []);
grupos.get(dia).push([t, m]);
}
return [...grupos].sort(([a], [b]) => String(a).localeCompare(String(b))).map(([dia, ts]) => h('div', { class: 'grupo-movidas' },
h('h3', { class: 'dia-grupo', text: `Para ${nombreDia(store, dia, hoy)}` }),
h('ul', { class: 'lista-simple' }, ts.map(([t, m]) => itemTarea(t, null, notaVence(m, t, hoy), st.settings)))));
}
function listaElegir(store, st, move, hoy, elegidas, alCambiar) {
const grupos = new Map();
for (const m of move) {
const t = buscar(st, m.id, hoy); if (!t) continue;
const dia = m.toDay || null;
if (!grupos.has(dia)) grupos.set(dia, []);
grupos.get(dia).push(t);
}
return [...grupos].sort(([a], [b]) => String(a).localeCompare(String(b))).map(([dia, ts]) => h('div', { class: 'grupo-movidas' },
h('h3', { class: 'dia-grupo', text: `Para ${nombreDia(store, dia, hoy)}` }),
h('ul', { class: 'lista-simple lista-elegir' }, ts.map(t => h('li', { dataset: { area: t.area } },
h('label', { class: 'interruptor elegir-movida' },
h('input', { type: 'checkbox', checked: elegidas.has(t.id), onchange: e => { if (e.target.checked) elegidas.add(t.id); else elegidas.delete(t.id); alCambiar(); } }),
h('span', {}, h('b', { text: t.title }), h('span', { class: 'suave', text: ` · ${duracionQueFalta(t, st.settings)}` }))))))));
}
const DESHACER_MS = 25000;
function listaSoltar(ctx, ids, info, hoy) {
const { store } = ctx;
const st = store.getState();
const repiteDe = new Map((Array.isArray(info) ? info : []).filter(x => x?.id).map(x => [x.id, !!x.repite]));
const repite = t => (repiteDe.has(t.id) ? repiteDe.get(t.id) : !!t.recurrence);
const tareas = (ids || []).map(id => buscar(st, id, hoy)).filter(t => t && t.status !== 'hecha' && t.status !== 'saltada');
if (!tareas.length) return null;
const fila = t => {
const rep = repite(t);
const estado = h('span', { class: 'suave soltar-estado' });
const pista = h('span', { class: 'nota-movida soltar-pista' });
const li = h('li', { class: 'fila-soltar', dataset: { area: t.area } }, h('span', { class: 'punto' }),
h('span', { class: 'soltar-txt' }, h('b', { text: t.title }), h('span', { class: 'suave', text: ` · ${duracionQueFalta(t, st.settings)}` }), estado, pista));
const boton = h('button', { type: 'button', class: 'btn btn-chico' });
const accion = rep ? 'Hoy no' : 'Para mañana';
let snap = null;
const pintarBoton = () => {
boton.textContent = snap ? 'Deshacer' : accion;
boton.setAttribute('aria-label', snap ? `Deshacer: ${t.title} vuelve a hoy` : `${accion}: ${t.title}`);
estado.textContent = snap ? (rep ? ' · hoy no' : ' · mañana') : '';
pista.textContent = rep ? 'Vuelve cuando le toque' : 'Pasa a mañana';
li.classList.toggle('soltada', !!snap);
};
const deshacer = este => {
if (rep) store.undoSkip(este); else store.undoReplan([este]);
snap = null; pintarBoton();
};
boton.addEventListener('click', () => {
if (!unToque('soltar')) return;
if (snap) { deshacer(snap); ctx.avisar(`${t.title}: vuelve a hoy`); }
else {
snap = rep ? store.skipTask(t.id) : store.moveToTomorrow(t.id);
if (!snap) { ctx.avisar('Ya no estaba pendiente'); return; }
const este = snap;
avisarJunto(ctx, 'filas', {
tipo: rep ? 'hoy-no' : 'manana', ms: DESHACER_MS,
uno: rep ? `Hoy no: ${tituloCorto(t.title)}. Vuelve cuando le toque.` : `${tituloCorto(t.title)}: pasa ${textoParaManana(store.getState().tasks.get(t.id)?.day, store.hoyDe(store.ahora()))}.`,
deshacer: () => {
if (snap !== este) return;
deshacer(este);
if (!li.isConnected) cuidarFoco();
},
});
}
pintarBoton();
boton.focus({ preventScroll: true });
});
pintarBoton();
li.append(boton);
return li;
};
const cuantasRepiten = tareas.filter(repite).length;
const intro = cuantasRepiten === tareas.length
? 'Esto se repite y hoy no cabe. Si quieres, déjalo por hoy: vuelve solo cuando le toque.'
: cuantasRepiten === 0
? `Hoy no ${tareas.length === 1 ? 'cabe' : 'caben'}. Si quieres, ${tareas.length === 1 ? 'pásala' : 'pásalas'} a mañana: nada se pierde.`
: 'Hoy no cabe todo. Lo que se repite puede quedarse en "hoy no" (vuelve cuando le toque); lo demás puede pasar a mañana.';
return h('section', { class: 'soltar', 'aria-labelledby': 'tit-soltar' },
h('h3', { id: 'tit-soltar', class: 'dia-grupo', text: 'Si no te da tiempo hoy' }),
h('p', { class: 'suave', text: intro }),
h('ul', { class: 'lista-simple' }, tareas.map(fila)));
}
export function abrirReacomodar(ctx) {
const { store } = ctx;
const st = store.getState(), now = store.ahora(), hoy = store.hoyDe(now);
const r = replan(st, now) || { keep: [], move: [], letGo: [], shortPlan: false, message: '' };
const quedan = (r.keep || []).map(id => buscar(st, id, hoy)).filter(t => t && t.status !== 'hecha');
const move = r.move || [];
const hayCambio = move.length > 0;
const soltar = listaSoltar(ctx, r.letGo, r.letGoInfo, hoy);
const pasadas = (r.pasadas || []).map(id => buscar(st, id, hoy)).filter(t => t && t.status !== 'hecha' && t.status !== 'saltada')
.sort((x, y) => String(x.start || '').localeCompare(String(y.start || '')));
const soloDeOtrosDias = pasadas.every(t => String(t.start || '').slice(0, 10) < hoy);
const grupoPasadas = pasadas.length ? grupoSePaso(ctx, pasadas, { titulo: soloDeOtrosDias ? 'Se pasó la fecha' : 'Se pasó la hora', sub: true, enHoja: true, id: 'tit-pasadas-hoy' }) : null;
const hoja = ctx.abrirHoja({
titulo: 'Se me movió el día',
cuerpo: [
h('p', { class: 'mensaje-plan', text: conDuracion(r.message) || 'Así quedaría lo que falta.' }),
h('section', { 'aria-label': 'Se queda hoy' },
h('h3', { class: 'dia-grupo', text: 'Se queda hoy' }),
quedan.length ? h('ul', { class: 'lista-simple' }, quedan.map(t => itemTarea(t, horaDe(t) ? (t.fixed ? `a las ${horaDe(t)}` : `~${horaDe(t)}`) : null, null, st.settings)))
: h('p', { class: 'suave', text: 'Nada más por hoy. A tomar aire.' })),
grupoPasadas,
hayCambio ? h('section', { 'aria-label': 'Pasa a otro día' }, listaMovidas(store, st, move, hoy)) : null,
hayCambio ? h('p', { class: 'suave', text: 'Nada se pierde: solo cambia de día. Puedes deshacerlo.' }) : null,
soltar,
],
pie: hayCambio ? [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Dejarlo así'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: e => { e.currentTarget.disabled = true; hoja.cerrar(); aplicarMovidas(ctx, move, { shortPlan: !!r.shortPlan }); } }, 'Acomodar'),
] : [h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => hoja.cerrar() }, 'Entendido')],
});
return hoja;
}
export const nivelDe = c => (!c || c.dormido ? null : c.nivel || (c.over ? 'cargado' : null));
export const textoCarga = c => `${nivelDe(c) === 'justo' ? 'Va justo' : 'Va cargado'}: ${duracion(c.neededMin)} de tareas para ${duracion(c.capacidadMin ?? c.freeMin) || '0 min'} libres`;
export const movidasDe = c => ((c?.suggestMove || []).length ? c.suggestMove : (Array.isArray(c?.alivio) ? c.alivio : []));
export function fraseCarga(c, hoy) {
if (c?.noCabeTodo && String(c.message || '').trim()) return conDuracion(String(c.message).trim());
const m = /\bva (cargado|justo)\b(.*)$/.exec(String(c.message || ''));
const base = m ? `Va ${m[1]}${m[2]}` : hoy && nivelDe(c) === 'cargado' && c.overMin > 0 ? `Va cargado: hay ${duracion(c.overMin)} de tareas que ya no caben.` : textoCarga(c);
return hoy ? base.replace(/^Va /, 'Hoy va ') : base;
}
const soltablesDe = c => (Array.isArray(c?.letGo) ? c.letGo.length : 0);
const textoSoltar = n => `Hoy no cabe todo: hay ${n === 1 ? '1 cosa' : `${n} cosas`} que puedes dejar por hoy.`;
export function notaCarga(ctx, carga, { hoy = false } = {}) {
if (!carga || carga.dormido) return null;
const nivel = nivelDe(carga);
const soltar = soltablesDe(carga);
const movidas = movidasDe(carga);
const sinMovidas = !movidas.length;
if (soltar && (sinMovidas || hoy)) {
const texto = sinMovidas ? (String(carga.message || '').trim() || textoSoltar(soltar)) : fraseCarga(carga, hoy);
return h('div', { class: 'nota-carga' + (nivel === 'cargado' ? '' : ' justo'), role: 'note' },
h('p', { text: texto }),
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => abrirReacomodar(ctx) }, 'Ver opciones'));
}
if (nivel !== 'cargado' && nivel !== 'justo') return null;
const texto = fraseCarga(carga, hoy);
if (carga.noCabeTodo) {
return h('div', { class: 'nota-carga' + (nivel === 'justo' ? ' justo' : ''), role: 'note' },
h('p', { text: texto }),
movidas.length ? h('button', { type: 'button', class: 'btn btn-chico', onclick: () => abrirRepartir(ctx, carga.date) }, 'Elegir') : null);
}
return h('div', { class: 'nota-carga' + (nivel === 'justo' ? ' justo' : ''), role: 'note' },
h('p', { text: texto }),
nivel === 'cargado' ? h('button', { type: 'button', class: 'btn btn-chico', onclick: () => abrirRepartir(ctx, carga.date) }, 'Repartir') : null);
}
export function abrirRepartir(ctx, dia) {
const { store } = ctx;
const st = store.getState(), now = store.ahora(), hoy = store.hoyDe(now);
const c = dayLoad(st, dia, now) || { suggestMove: [], message: '' };
const move = movidasDe(c);
const soltar = !move.length ? soltablesDe(c) : 0;
const elegir = !!c.noCabeTodo && move.length > 0;
const elegidas = new Set(move.map(m => m.id));
const btnPasar = h('button', { type: 'button', class: 'btn btn-tinta', onclick: e => {
e.currentTarget.disabled = true; hoja.cerrar();
aplicarMovidas(ctx, elegir ? move.filter(m => elegidas.has(m.id)) : move);
} }, elegir ? 'Pasar' : 'Repartir');
const alElegir = () => { btnPasar.disabled = elegidas.size === 0; };
const hoja = ctx.abrirHoja({
titulo: elegir ? '¿Qué pasa a otro día?' : `Repartir ${nombreDia(store, dia, hoy)}`,
cuerpo: [
h('p', { class: 'mensaje-plan', text: conDuracion(c.message) || (nivelDe(c) ? textoCarga(c) : 'Este día va bien.') }),
move.length ? h('p', { class: 'suave', text: elegir ? 'Te propongo pasar esto. Quita la marca a lo que prefieras dejar:' : 'Te propongo pasar esto a días con espacio:' }) : null,
move.length ? (elegir ? listaElegir(store, st, move, hoy, elegidas, alElegir) : listaMovidas(store, st, move, hoy))
: soltar ? h('p', { class: 'suave', text: textoSoltar(soltar) })
: h('p', { class: 'suave', text: 'No encontré días con espacio. Puedes mover algo a mano desde su detalle.' }),
],
pie: move.length ? [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Dejarlo así'),
btnPasar,
] : soltar ? [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Dejarlo así'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => abrirReacomodar(ctx) }, 'Ver opciones'),
] : [h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => hoja.cerrar() }, 'Entendido')],
});
return hoja;
}

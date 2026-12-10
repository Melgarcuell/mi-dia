import { sonar } from '../plataforma/sonidos.js';
import { h, icono, vaciar } from '../ui/dom.js';
import { hayVoz, escuchar, mensajeError } from '../plataforma/voz.js';
import { partirCompartido } from '../core/compartir.js';
import { interpretar, tareaDeCaptura, textoCuando, textoVence, textoFecha, ofreceSinFecha } from '../core/interpretar.js';
import { AREA_LABELS, KIND_LABELS } from '../core/modelo.js';
import { labelDuration } from '../core/tiempo.js';
export function abrirCaptura(ctx, { texto: inicial = '' } = {}) {
const { store } = ctx;
let via = 'texto', detener = null, listo = false;
const ignorar = new Set();
let meridiano = null, fechaAlterna = false, sinFecha = false;
const olvidar = () => { ignorar.clear(); meridiano = null; fechaAlterna = false; sinFecha = false; };
const campo = h('textarea', { class: 'entrada entrada-grande', rows: 3, maxlength: 500, placeholder: 'Ej.: llamar a la novia mañana 5pm', autofocus: true, 'aria-label': 'Qué hay que hacer',
oninput: () => { if (!campo.value.trim()) olvidar(); pintarChips(); },
onkeydown: e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); guardar(); } } });
if (inicial) campo.value = String(inicial);
const estado = h('p', { class: 'suave estado-voz', role: 'status' });
const mic = hayVoz() ? h('button', { type: 'button', class: 'btn btn-mic', 'aria-label': 'Dictar por voz', 'aria-pressed': 'false', onclick: alternarVoz }, icono('mic')) : null;
const chips = h('div', { class: 'chips captura-chips', role: 'group', 'aria-label': 'Lo que entendí' });
const hoja = ctx.abrirHoja({
titulo: 'Anota rápido',
cuerpo: [
h('div', { class: 'captura-fila' }, campo, mic),
estado,
chips,
h('button', { type: 'button', class: 'btn btn-chico btn-plano captura-mas', onclick: masDetalles }, icono('lapiz'), 'Más detalles'),
],
pie: [
h('button', { type: 'button', class: 'btn', onclick: soloNota }, icono('nota'), 'Solo nota'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: guardar }, icono('check'), 'Guardar'),
],
alCerrar: () => {
detener?.();
const texto = campo.value.trim();
if (!listo && texto) { store.capture(texto.slice(0, 500), via); ctx.avisar('Lo guardé en Notas sin ordenar', { accion: 'Ver', alAccion: () => ctx.navegar('areas') }); }
},
});
pintarChips();
function leer() {
const now = store.ahora(), hoy = store.hoyDe(now);
const { titulo, notas } = partirCompartido(campo.value);
return { hoy, notas, r: interpretar(titulo, { hoy, ahoraMin: now.getHours() * 60 + now.getMinutes(), ignorar, meridiano, fechaAlterna }) };
}
function pintarChips() {
const { hoy, r } = leer();
const quitar = clave => {
ignorar.add(clave);
if (clave === 'cuando') meridiano = null;
if (clave === 'cuando' || clave === 'vence') fechaAlterna = false;
pintarChips(); campo.focus();
};
const cambiar = (clave, hacer) => () => { hacer(); pintarChips(); chips.querySelector(`[data-clave="${clave}"]`)?.focus(); };
const chip = (clave, texto, area) => h('button', { type: 'button', class: 'chip chip-captura' + (area ? ' chip-area' : ''), dataset: area ? { area } : null,
'aria-label': `${texto}: quitar`, onclick: () => quitar(clave) }, h('span', { text: texto }), icono('cerrar'));
const fijo = (texto, area) => h('span', { class: 'chip chip-fijo' + (area ? ' chip-area' : ''), dataset: area ? { area } : null, text: texto });
const conHora = texto => {
const pm = Number(r.hora.slice(0, 2)) >= 12, mer = pm ? 'p. m.' : 'a. m.';
return h('span', { class: 'chip-doble' },
h('button', { type: 'button', class: 'chip chip-captura chip-cambia', dataset: { clave: 'hora' }, 'aria-label': `${texto} ${mer}, cambiar a la ${pm ? 'mañana' : 'tarde'}`,
onclick: cambiar('hora', () => { meridiano = pm ? 'am' : 'pm'; }) }, h('span', { text: texto }), h('span', { class: 'chip-meridiano', text: mer })),
h('button', { type: 'button', class: 'chip chip-captura chip-quitar', 'aria-label': `${texto}: quitar`, onclick: () => quitar('cuando') }, icono('cerrar')));
};
const sinDia = () => !ofreceSinFecha(r) ? fijo('Hoy')
: h('button', { type: 'button', class: 'chip chip-captura chip-cambia', dataset: { clave: 'sinfecha' }, 'aria-label': sinFecha ? 'Sin fecha, cambiar a hoy' : 'Hoy, cambiar a sin fecha',
onclick: cambiar('sinfecha', () => { sinFecha = !sinFecha; }) }, h('span', { text: sinFecha ? 'Sin fecha' : 'Hoy' }));
const alterna = r.alterna && h('button', { type: 'button', class: 'chip chip-captura chip-cambia', dataset: { clave: 'alterna' },
'aria-label': `¿${textoFecha(r.alterna)}?, usar esa fecha`, onclick: cambiar('alterna', () => { fechaAlterna = !fechaAlterna; }) }, h('span', { text: `¿${textoFecha(r.alterna)}?` }));
vaciar(chips).append(...[
r.kind && chip('kind', KIND_LABELS[r.kind]),
r.day ? (r.hora ? conHora(textoCuando(r.day, r.hora, hoy)) : chip('cuando', textoCuando(r.day, null, hoy))) : sinDia(),
r.vence && chip('vence', textoVence(r.vence, hoy)),
alterna,
r.area ? chip('area', AREA_LABELS[r.area], r.area) : fijo(AREA_LABELS.personal, 'personal'),
r.durationMin && chip('dur', labelDuration(r.durationMin))].filter(Boolean));
}
function alternarVoz() {
if (detener) { detener(); return; }
via = 'voz';
mic.setAttribute('aria-pressed', 'true'); mic.classList.add('escuchando');
estado.textContent = 'Te escucho…';
const base = campo.value.trim();
detener = escuchar({
lang: store.getState().settings.voiceLang || 'es-MX',
alTexto: t => { campo.value = (base ? base + ' ' : '') + t; pintarChips(); },
alFin: err => {
detener = null; mic.setAttribute('aria-pressed', 'false'); mic.classList.remove('escuchando');
estado.textContent = err ? mensajeError(err) : '';
if (err) campo.focus();
},
});
}
function guardar() {
if (!campo.value.trim()) { campo.focus(); return; }
const { hoy, notas, r } = leer();
const t = store.addTask({ ...tareaDeCaptura(r, hoy, { sinFecha }), notes: notas });
sonar('captura');
listo = true;
hoja.cerrar();
const cuando = t.day ? textoCuando(t.day, r.hora, hoy) : '';
const vence = r.vence ? `, ${textoVence(r.vence, hoy).replace('Vence:', 'vence')}` : '';
ctx.avisar((t.day ? `Anotado para ${cuando[0].toLowerCase() + cuando.slice(1)}` : 'Anotado sin fecha') + vence, { accion: 'Deshacer', alAccion: () => {
store.deleteTask(t.id); ctx.avisar('Listo, no se guardó');
} });
}
function soloNota() {
const texto = campo.value.trim();
if (!texto) { campo.focus(); return; }
store.capture(texto.slice(0, 500), via);
sonar('captura');
listo = true;
hoja.cerrar();
ctx.avisar('Anotado en Notas sin ordenar', { accion: 'Ver', alAccion: () => ctx.navegar('areas') });
}
async function masDetalles() {
const { notas, r } = leer();
listo = true;
const { abrirFormulario } = await import('./tarea-hoja.js');
const day = sinFecha && ofreceSinFecha(r) ? null : r.day || undefined;
abrirFormulario(ctx, { texto: r.titulo, notas, area: r.area || undefined, kind: r.kind || undefined, day, hora: r.hora || undefined,
durationMin: r.durationMin || undefined, dueDate: r.vence || undefined });
}
}

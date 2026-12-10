import { h, icono, errorEnCampo } from '../ui/dom.js';
import { agregarSinEscuela, quitarSinEscuelaPorValor, normalizarSinEscuela, textoSinEscuela } from '../core/escuela.js';
const ponerLista = (ctx, lista) => ctx.store.updateSettings({ diasSinEscuela: lista });
const nombreDe = (e, hoy) => e.nombre || textoSinEscuela(e, hoy);
const tituloLista = () => document.getElementById('tit-sin-escuela') || document.getElementById('sec-sin-escuela');
export function enfocarTituloSinEscuela() {
const t = tituloLista();
if (!t) return false;
if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
try { t.scrollIntoView({ block: 'nearest' }); t.focus({ preventScroll: true }); } catch {}
return true;
}
export function abrirDiaSinEscuela(ctx) {
const hoy = ctx.store.hoyDe(ctx.store.ahora());
const nombre = h('input', { type: 'text', class: 'entrada', maxlength: 40, autocomplete: 'off', placeholder: 'Vacaciones de invierno, puente…' });
const desde = h('input', { type: 'date', class: 'entrada', value: hoy, autofocus: true });
const hasta = h('input', { type: 'date', class: 'entrada', 'aria-describedby': 'pista-hasta-sin-escuela' });
const guardar = () => {
const r = agregarSinEscuela(ctx.store.getState().settings.diasSinEscuela, { desde: desde.value, hasta: hasta.value, nombre: nombre.value }, hoy);
if (!r.ok) { errorEnCampo(hasta.value && desde.value ? hasta : desde, r.error); return; }
ponerLista(ctx, r.lista);
hoja.cerrar();
ctx.avisar(hasta.value && hasta.value !== desde.value ? 'Listo: esos días no cuento con escuela' : 'Listo: ese día no cuento con escuela');
};
const hoja = ctx.abrirHoja({
titulo: 'Días sin escuela',
cuerpo: [
h('label', { class: 'campo' }, h('span', { text: 'Nombre (opcional)' }), nombre),
h('label', { class: 'campo' }, h('span', { text: 'Desde' }), desde),
h('label', { class: 'campo' }, h('span', { text: 'Hasta (si son varios días)' }), hasta),
h('p', { class: 'suave pista-campo', id: 'pista-hasta-sin-escuela', text: 'Déjalo vacío si es un solo día.' }),
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: guardar }, icono('mas'), 'Agregar')],
conCambios: () => !!(nombre.value.trim() || hasta.value || (desde.value && desde.value !== hoy)),
});
}
function quitar(ctx, quitado) {
const antes = normalizarSinEscuela(ctx.store.getState().settings.diasSinEscuela);
const lista = quitarSinEscuelaPorValor(antes, quitado);
if (lista.length === antes.length) return;
ponerLista(ctx, lista);
enfocarTituloSinEscuela();
const hoy = ctx.store.hoyDe(ctx.store.ahora());
ctx.avisar(`Quitaste ${nombreDe(quitado, hoy)}`, { accion: 'Deshacer', ms: 8000, alAccion: () => { ponerLista(ctx, normalizarSinEscuela([...(ctx.store.getState().settings.diasSinEscuela || []), quitado])); } });
}
export function listaDiasSinEscuela(ctx, settings) {
const hoy = ctx.store.hoyDe(ctx.store.ahora());
const lista = normalizarSinEscuela(settings?.diasSinEscuela);
return [
lista.length
? h('ul', { class: 'lista-sin-escuela' }, lista.map(e => h('li', { class: e.hasta < hoy ? 'ya-paso' : '' },
h('span', { class: 'sin-escuela-txt' },
h('b', { text: e.nombre || textoSinEscuela(e, hoy) }),
e.nombre ? h('span', { class: 'suave', text: textoSinEscuela(e, hoy) }) : null,
e.hasta < hoy ? h('span', { class: 'suave', text: 'ya pasó' }) : null),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': `Quitar ${nombreDe(e, hoy)}`, onclick: () => quitar(ctx, e) }, icono('basura')))))
: h('p', { class: 'suave', text: 'Sin días libres anotados. Aquí van las vacaciones y los puentes.' }),
h('button', { type: 'button', class: 'btn btn-ancho btn-agregar-sin-escuela', onclick: () => abrirDiaSinEscuela(ctx) }, icono('mas'), 'Agregar días sin escuela'),
];
}

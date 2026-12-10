import { h } from '../ui/dom.js';
import { hojaAbierta } from '../ui/componentes/hoja.js';
export function hojaBorrados(ctx, lista, txt, alElegir) {
if (hojaAbierta()) return false;
const n = lista.length;
const elegir = borrar => async ev => { ev.currentTarget.disabled = true; hoja.cerrar(); await alElegir(borrar); };
const hoja = ctx.abrirHoja({
titulo: txt.titulo,
cuerpo: [
h('p', { text: `¿${n === 1 ? 'La borro' : 'Las borro'} también aquí?` }),
h('ul', { class: 'lista-borradas' }, txt.titulos.map(t => h('li', { text: t })), txt.mas ? h('li', { class: 'suave', text: txt.mas }) : null),
h('p', { class: 'suave', text: `Si ${n === 1 ? 'la mantienes, la vuelvo' : 'las mantienes, las vuelvo'} a subir a Google. Si ${n === 1 ? 'la borras, va' : 'las borras, van'} a la Papelera por 30 días.` }),
],
pie: [
h('button', { type: 'button', class: 'btn', onclick: elegir(true) }, 'Borrarlas aquí'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: elegir(false) }, 'Mantenerlas'),
],
});
return !hoja.bloqueada;
}
export function hojaRespaldo(ctx, alElegir) {
if (hojaAbierta()) return false;
const opcion = (decision, titulo, texto) => h('button', { type: 'button', class: 'btn btn-ancho opcion-sync', onclick: async ev => {
ev.currentTarget.disabled = true; hoja.cerrar(); await alElegir(decision);
} }, h('span', { text: titulo }), h('span', { class: 'suave', text: texto }));
const hoja = ctx.abrirHoja({
titulo: 'Restauraste un respaldo. ¿Qué manda?',
cuerpo: [
h('p', { class: 'suave', text: 'Mientras no elijas, no sincronizo nada con Google.' }),
opcion('telefono', 'Esta copia del teléfono', 'Se sube a Google. Lo que solo esté en Google se queda allá.'),
opcion('google', 'Lo que hay en Google', 'Se combinan las dos. Nada se borra.'),
],
});
return !hoja.bloqueada;
}
export function hojaCalendario(ctx, info, alElegir) {
if (hojaAbierta()) return false;
const opcion = (decision, titulo, texto) => h('button', { type: 'button', class: 'btn btn-ancho opcion-sync', onclick: async ev => {
ev.currentTarget.disabled = true; hoja.cerrar(); await alElegir(decision);
} }, h('span', { text: titulo }), h('span', { class: 'suave', text: texto }));
const c = info?.cuenta;
const hoja = ctx.abrirHoja({
titulo: 'No encuentro tu calendario "Mi Día" en esta cuenta de Google. ¿Es la cuenta correcta?',
cuerpo: [
c ? h('p', { text: `Antes usabas ${c.antes}. Ahora estás en ${c.ahora}.` }) : null,
h('p', { class: 'suave', text: 'Mientras no elijas, no sincronizo nada. Tus tareas siguen aquí.' }),
opcion('cuenta', 'Cambiar de cuenta', 'Abro Google para que elijas la cuenta donde está tu "Mi Día".'),
opcion('crear', 'Crear uno nuevo aquí', 'Creo "Mi Día" en esta cuenta y subo ahí tus tareas.'),
],
});
return !hoja.bloqueada;
}

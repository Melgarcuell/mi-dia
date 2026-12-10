import { h, vaciar, devolverFoco, icono, fondoInerte } from '../dom.js';
import { regionAvisos, moverAviso } from './aviso.js';
let actual = null;
let atrasPendientes = 0;
const trasAtras = [];
window.addEventListener('popstate', () => {
if (atrasPendientes > 0) {
atrasPendientes--;
if (atrasPendientes === 0) {
if (actual && !history.state?.hoja) history.pushState({ hoja: true }, '');
trasAtras.splice(0).forEach(f => f());
}
return;
}
if (actual) actual.cerrar(false, true);
});
export function cuandoQuieto(fn) { atrasPendientes > 0 ? trasAtras.push(fn) : fn(); }
export function abrirHoja({ titulo, cuerpo = [], pie = [], alCerrar, antesDeCerrar, conCambios, etiqueta } = {}) {
if (actual && actual.antesDeCerrar && actual.antesDeCerrar() === false) return { hoja: null, cerrar() {}, forzarCierre() {}, bloqueada: true };
const reemplaza = !!actual;
const previo = reemplaza ? actual.previo : document.activeElement;
if (actual) actual.cerrar(true);
const capa = document.getElementById('capa-hoja');
const velo = h('div', { class: 'velo' });
const asa = h('div', { class: 'hoja-asa', 'aria-hidden': 'true' });
const tituloEl = titulo ? h('h2', { id: 'hoja-titulo', tabindex: '-1', text: titulo }) : null;
const cuerpoEl = h('div', { class: 'hoja-cuerpo' }, tituloEl, cuerpo);
const pieEl = pie.length ? h('div', { class: 'hoja-pie' }, pie) : null;
const btnCerrar = h('button', { type: 'button', class: 'btn btn-icono btn-plano hoja-cerrar', 'aria-label': 'Cerrar', onclick: () => cerrar() }, icono('cerrar'));
const hoja = h('section', { class: 'hoja', role: 'dialog', tabindex: '-1', 'aria-modal': 'true', 'aria-labelledby': titulo ? 'hoja-titulo' : null, 'aria-label': titulo ? null : (etiqueta || 'Hoja') },
btnCerrar, asa, cuerpoEl, pieEl, regionAvisos());
vaciar(capa).append(velo, hoja);
void hoja.offsetHeight;
velo.classList.add('visible'); hoja.classList.add('visible');
fondoInerte(true);
moverAviso();
let cerrada = false;
function cerrar(inmediato = false, porAtras = false, forzar = false) {
if (cerrada) return;
if (!inmediato && !forzar && antesDeCerrar && antesDeCerrar() === false) {
if (porAtras) history.pushState({ hoja: true }, '');
return;
}
cerrada = true;
fondoInerte(false);
document.removeEventListener('keydown', teclas);
if (!porAtras && !inmediato && history.state?.hoja) { atrasPendientes++; history.back(); }
velo.classList.remove('visible'); hoja.classList.remove('visible');
moverAviso();
const fin = () => { velo.remove(); hoja.remove(); };
inmediato ? fin() : setTimeout(fin, 260);
if (actual?.hoja === hoja) actual = null;
if (!inmediato) devolverFoco(previo);
alCerrar?.();
}
function teclas(e) {
if (e.key === 'Escape') { e.preventDefault(); cerrar(); }
if (e.key === 'Tab') {
const f = [...hoja.querySelectorAll('button,[href],input,select,textarea,summary,[tabindex]')].filter(x => !x.disabled && x.tabIndex >= 0 && x.offsetParent);
if (!f.length) return;
if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
}
}
if (atrasPendientes === 0 && !history.state?.hoja) history.pushState({ hoja: true }, '');
document.addEventListener('keydown', teclas);
velo.addEventListener('click', () => cerrar());
let y0 = null, dy = 0;
hoja.addEventListener('pointerdown', e => { if (e.target === asa || (e.clientY - hoja.getBoundingClientRect().top < 40)) { y0 = e.clientY; hoja.style.transition = 'none'; } });
hoja.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); hoja.style.transform = `translateY(${dy}px)`; });
const soltar = () => { if (y0 == null) return; hoja.style.transition = ''; hoja.style.transform = ''; if (dy > 90) cerrar(); y0 = null; dy = 0; };
hoja.addEventListener('pointerup', soltar); hoja.addEventListener('pointercancel', soltar);
const enfocar = () => { if (cerrada || !hoja.isConnected || hoja.contains(document.activeElement)) return; (hoja.querySelector('[autofocus]') || tituloEl || hoja)?.focus({ preventScroll: true }); };
enfocar(); setTimeout(enfocar, 260);
actual = { hoja, previo, antesDeCerrar, conCambios, cerrar: (inm, atr) => cerrar(inm, atr), forzarCierre: () => cerrar(false, false, true) };
return actual;
}
export const hojaAbierta = () => !!actual;
export const hojaConCambios = () => !!actual?.conCambios?.();
export function cerrarHoja() { actual?.cerrar(); }

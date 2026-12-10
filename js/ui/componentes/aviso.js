import { h, vaciar, devolverFoco, modalesAbiertos } from '../dom.js';
let actual = null, quitarActual = null, soltarActual = null;
export const MIN_CON_ACCION = 10000;
export function textoDeshecho(texto) {
const t = String(texto || '').split(' · ')[0].replace(/[.\s]+$/, '').trim();
let m;
if (/^nota borrada$/i.test(t)) return 'Listo, la nota volvió';
if (/^borrada$/i.test(t)) return 'Listo, la tarea volvió';
if ((m = t.match(/^Quitaste (.+)$/))) return `Deshecho: volvió «${m[1]}»`;
if ((m = t.match(/^(?:Listo|Anotado, no se hizo): (.+)$/))) return `Deshecho: «${m[1]}» sigue pendiente`;
if ((m = t.match(/^(\d+) hechas$/))) return `Deshecho: esas ${m[1]} siguen pendientes`;
return 'Deshecho: todo quedó como antes';
}
export const regionAvisos = () => h('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' });
function region() {
const modal = [...document.querySelectorAll('.hoja.visible, .logro-capa:not(.sale)')].at(-1);
return modal?.querySelector(':scope > .avisos') || document.getElementById('avisos');
}
export function moverAviso() {
if (!actual?.isConnected) return;
const dest = region();
if (!dest || dest.contains(actual)) return;
if (actual.dataset.soloUna && dest.closest('.hoja')) { quitarActual?.(); return; }
const tenia = actual.contains(document.activeElement);
dest.setAttribute('aria-live', 'off');
vaciar(dest).append(actual);
setTimeout(() => dest.setAttribute('aria-live', 'polite'), 150);
if (tenia) actual.querySelector('button')?.focus({ preventScroll: true });
}
export function avisar(texto, { accion, alAccion, ms, tipo } = {}) {
const caja = region();
const anterior = actual, teniaFoco = !!anterior?.contains(document.activeElement);
soltarActual?.();
anterior?.remove();
const boton = accion ? h('button', { type: 'button', text: accion, onclick: () => {
quitar(); alAccion?.();
if (!actual && /^Deshacer/.test(accion)) avisar(textoDeshecho(texto));
setTimeout(() => { if (document.activeElement === document.body) devolverFoco(null); }, 0);
} }) : null;
const el = h('div', { class: 'aviso' + (tipo === 'error' ? ' aviso-error' : ''), dataset: /^Deshacer/.test(accion || '') ? null : { soloUna: '1' } }, h('span', { text: texto }), boton);
caja.setAttribute('aria-live', tipo === 'error' ? 'assertive' : 'polite');
vaciar(caja).append(el);
actual = el;
void el.offsetHeight; el.classList.add('visible');
if (teniaFoco) { if (boton) boton.focus({ preventScroll: true }); else devolverFoco(null); }
let quedan = accion ? Math.max(ms || 0, MIN_CON_ACCION) : (ms || 4000), desde = 0, pausas = 0, fuera = false, porModal = false, reloj = null;
const nacio = modalesAbiertos();
function soltar() {
if (fuera) return; fuera = true;
document.removeEventListener('midia:modales', alModal);
clearTimeout(reloj);
if (actual === el) { actual = null; quitarActual = soltarActual = null; }
}
function quitar() {
if (fuera) return;
soltar();
const conFoco = el.contains(document.activeElement);
el.classList.remove('visible');
setTimeout(() => { el.remove(); if (conFoco && document.activeElement === document.body) devolverFoco(null); }, 250);
}
const correr = () => { desde = Date.now(); reloj = setTimeout(quitar, quedan); };
const pausar = () => { if (fuera || pausas++) return; clearTimeout(reloj); quedan -= Date.now() - desde; };
const seguir = () => { if (fuera || !pausas || --pausas) return; quedan = Math.max(quedan, 3000); correr(); };
el.addEventListener('pointerenter', pausar); el.addEventListener('pointerleave', seguir);
el.addEventListener('focusin', pausar); el.addEventListener('focusout', seguir);
const alModal = e => {
if (fuera) { document.removeEventListener('midia:modales', alModal); return; }
const tapado = e.detail > nacio;
if (tapado && !porModal) { porModal = true; pausar(); } else if (!tapado && porModal) { porModal = false; seguir(); }
};
document.addEventListener('midia:modales', alModal);
correr();
quitarActual = quitar; soltarActual = soltar;
quitar.visible = () => !fuera;
return quitar;
}
document.addEventListener('keydown', e => {
if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
const b = actual?.isConnected ? actual.querySelector('button') : null;
if (b && /^Deshacer/.test(b.textContent)) { e.preventDefault(); b.click(); }
});

const SVGNS = 'http://www.w3.org/2000/svg';
export function h(tag, props, ...hijos) {
const el = document.createElement(tag);
aplicar(el, props);
agregar(el, hijos);
return el;
}
export function aplicar(el, props) {
if (!props) return el;
for (const [k, v] of Object.entries(props)) {
if (v == null || v === false) continue;
if (k === 'class') el.className = v;
else if (k === 'text') el.textContent = v;
else if (k === 'style' && typeof v === 'object') for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; }
else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
else if (k === 'dataset') Object.assign(el.dataset, v);
else if (k in el && typeof v !== 'string') el[k] = v;
else el.setAttribute(k, v === true ? '' : String(v));
}
return el;
}
export function agregar(el, hijos) {
for (const c of hijos.flat(Infinity)) {
if (c == null || c === false) continue;
el.append(c instanceof Node ? c : document.createTextNode(String(c)));
}
return el;
}
export function vaciar(el) { while (el.firstChild) el.firstChild.remove(); return el; }
export function icono(nombre, clase = 'ico') {
const s = document.createElementNS(SVGNS, 'svg');
s.setAttribute('class', clase);
s.setAttribute('aria-hidden', 'true');
const u = document.createElementNS(SVGNS, 'use');
u.setAttribute('href', `icons/iconos.svg#${nombre}`);
s.append(u);
return s;
}
export function vibrar(ms = 12) { try { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return; navigator.vibrate?.(ms); } catch {} }
export const movimientoReducido = () =>
document.documentElement.dataset.movimiento === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export function devolverFoco(previo) {
const igual = previo && !previo.isConnected && previo.tagName
? [...document.querySelectorAll(`#pantalla ${previo.tagName}`)].find(n => claveDe(n) === claveDe(previo)) : null;
const candidatos = [previo, igual, destinoSeguro(ultimoRastro), document.querySelector('#pantalla h1'), document.getElementById('pantalla')];
for (const c of candidatos) {
if (!c?.isConnected || c === document.body || c.closest('[inert]')) continue;
if (enfocar(c)) return;
}
}
export function comoRadios(cont, nombre) {
cont.setAttribute('role', 'radiogroup');
if (nombre) cont.setAttribute('aria-label', nombre);
if (!cont.dataset.radios) {
cont.dataset.radios = '1';
cont.addEventListener('keydown', e => {
const ops = radiosDe(cont).filter(b => !b.disabled);
const i = ops.indexOf(document.activeElement);
const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
const j = i < 0 ? -1 : e.key === 'Home' ? 0 : e.key === 'End' ? ops.length - 1 : paso ? (i + paso + ops.length) % ops.length : -1;
if (j < 0) return;
e.preventDefault();
const b = ops[j], et = cont.getAttribute('aria-label');
b.click();
const mismo = x => (b.dataset.k ? x.dataset.k === b.dataset.k : x.textContent === b.textContent);
const enfocar = () => {
const g = cont.isConnected ? cont : [...document.querySelectorAll('[role="radiogroup"]')].find(x => x.getAttribute('aria-label') === et);
(b.isConnected ? b : g && radiosDe(g).find(mismo))?.focus();
};
enfocar();
requestAnimationFrame(() => { if (document.activeElement?.closest('[role="radiogroup"]')?.getAttribute('aria-label') === et) enfocar(); });
});
}
ordenarRadios(cont);
return cont;
}
const radiosDe = cont => [...cont.querySelectorAll('button')].filter(b => b.closest('[role="radiogroup"]') === cont);
function ordenarRadios(cont) {
const ops = radiosDe(cont);
for (const b of ops) {
const si = b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-pressed') === 'true';
b.removeAttribute('aria-pressed');
b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(si));
}
const foco = ops.find(b => b.getAttribute('aria-checked') === 'true' && !b.disabled) || ops.find(b => !b.disabled);
for (const b of ops) b.tabIndex = b === foco ? 0 : -1;
}
export function marcarRadio(cont, k) {
for (const b of radiosDe(cont)) b.setAttribute('aria-checked', String(b.dataset.k === String(k)));
ordenarRadios(cont);
}
let ids = 0;
export function errorEnCampo(campo, mensaje) {
if (!campo.id) campo.id = `campo-${++ids}`;
const id = `${campo.id}-error`;
let p = document.getElementById(id);
if (!p) { p = h('p', { id, class: 'error-campo' }); (campo.closest('label') || campo).after(p); }
p.textContent = mensaje;
const desc = (campo.getAttribute('aria-describedby') || '').split(/\s+/).filter(x => x && x !== id);
campo.setAttribute('aria-describedby', [...desc, id].join(' '));
campo.setAttribute('aria-invalid', 'true');
campo.addEventListener('input', () => {
p.remove(); campo.removeAttribute('aria-invalid');
if (desc.length) campo.setAttribute('aria-describedby', desc.join(' ')); else campo.removeAttribute('aria-describedby');
}, { once: true });
try { campo.focus(); } catch {}
}
const FILA = '[data-fila], li, article, .fila-pasada, .llamada-compacta, .rutina-fila';
const SECCION = 'section, article[aria-label], .grupo-pasadas';
const INTERACTIVO = 'button, a[href], input, select, textarea, summary, [role="button"], [role="link"], [role="radio"], [role="checkbox"], [role="switch"], [role="tab"], [contenteditable]';
const sinCuenta = t => (t || '').replace(/\s*\(\d+\)\s*$/, '').replace(/\s+/g, ' ').trim();
const tituloDeSeccion = s => (s.matches('article[aria-label]') ? s.getAttribute('aria-label') : sinCuenta(s.querySelector('h1, h2, h3')?.textContent) || s.getAttribute('aria-label') || '');
const tituloDeFila = f => f.querySelector('[data-fila-titulo]') || f.querySelector('h1, h2, h3, .titulo, .nota-txt');
const tipoDe = f => `${f.tagName}.${f.classList[0] || ''}`;
const filasDe = (cont, tipo) => [...cont.querySelectorAll(FILA)].filter(f => tipoDe(f) === tipo);
export const esControl = el => !!el?.closest?.(INTERACTIVO);
function claveDe(n) {
const grupo = n.closest('[aria-label], section, .campo');
const g = grupo && grupo !== n ? (grupo.getAttribute('aria-label') || grupo.querySelector('h2, .etiqueta')?.textContent || '') : '';
const fila = n.closest(FILA);
const quien = fila ? (fila.dataset.id || tituloDeFila(fila)?.textContent || '').trim().slice(0, 60) : '';
return `${n.tagName}|${n.getAttribute('aria-label') || n.textContent.trim().slice(0, 40)}|${g}|${quien}`;
}
export function rastroDe(n, raiz = document.getElementById('pantalla')) {
if (!n || !raiz?.contains(n)) return null;
const fila = n.closest(FILA), filaDentro = fila && raiz.contains(fila) && fila !== raiz ? fila : null;
const secs = [];
for (let s = (filaDentro?.parentElement || n).closest(SECCION); s && s !== raiz && raiz.contains(s); s = s.parentElement?.closest(SECCION)) secs.push(tituloDeSeccion(s));
secs.push('');
const tipo = filaDentro ? tipoDe(filaDentro) : null;
const ambito = filaDentro ? (filaDentro.parentElement.closest(SECCION) || raiz) : raiz;
return { raiz, secs, tipo, idx: tipo ? Math.max(0, filasDe(raiz.contains(ambito) ? ambito : raiz, tipo).indexOf(filaDentro)) : 0 };
}
export function destinoSeguro(rastro, sin = null) {
const raiz = rastro?.raiz?.isConnected ? rastro.raiz : document.getElementById('pantalla');
if (!rastro || !raiz) return null;
const vale = x => !sin || !sin.contains(x);
for (const nombre of rastro.secs) {
const sec = nombre === '' ? raiz : [...raiz.querySelectorAll(SECCION)].find(s => vale(s) && tituloDeSeccion(s) === nombre);
if (!sec) continue;
if (rastro.tipo) {
const filas = filasDe(sec, rastro.tipo).filter(vale);
const t = filas.length ? tituloDeFila(filas[Math.min(rastro.idx, filas.length - 1)]) : null;
if (t && !esControl(t)) return t;
}
const cab = sec === raiz ? null : sec.querySelector('[data-fila-titulo], h1, h2, h3');
if (cab && vale(cab) && !esControl(cab)) return cab;
}
return null;
}
export function destinoSiSeQuita(control) {
const raiz = control.closest('[aria-modal="true"]') || document.getElementById('pantalla');
const r = rastroDe(control, raiz);
if (!r) return null;
const fila = control.closest(FILA);
const sin = fila && raiz.contains(fila) && fila !== raiz ? fila : null;
return destinoSeguro(r, sin) || [...raiz.querySelectorAll('h1, h2')].find(x => !sin?.contains(x)) || null;
}
function enfocar(el) {
if (!el) return false;
if (!esControl(el) && !el.hasAttribute('tabindex') && el.id !== 'pantalla') el.setAttribute('tabindex', '-1');
try { el.focus({ preventScroll: true }); } catch {}
if (document.activeElement !== el) return false;
const r = el.getBoundingClientRect();
if (r.bottom < 0 || r.top > innerHeight) try { el.scrollIntoView({ block: 'nearest' }); } catch {}
return true;
}
export function repintarConFoco(cont, pintar) {
const a = document.activeElement;
const dentro = a && a !== document.body && cont.contains(a);
const clave = dentro ? claveDe(a) : null;
const rastro = dentro ? rastroDe(a, cont) : null;
const scroll = window.scrollY;
pintar();
if (!clave || a.isConnected) return;
const igual = [...cont.querySelectorAll(a.tagName)].find(n => claveDe(n) === clave);
if (igual) { try { igual.focus({ preventScroll: true }); } catch {} window.scrollTo(0, scroll); return; }
enfocar(destinoSeguro(rastro)) || enfocar(cont.querySelector('h1'));
}
let modales = 0;
export const modalesAbiertos = () => modales;
export function fondoInerte(abre) {
modales = Math.max(0, modales + (abre ? 1 : -1));
for (const el of document.querySelectorAll('body > main, body > nav, body > .saltar-contenido')) el.inert = modales > 0;
document.dispatchEvent(new CustomEvent('midia:modales', { detail: modales }));
}
function revisarLetra() {
const r = document.documentElement, px = parseFloat(getComputedStyle(r).fontSize) || 16;
const grande = px >= 24 || innerWidth / px < 20;
if (grande) r.dataset.letra = 'grande'; else delete r.dataset.letra;
}
let ultimoRastro = null;
if (typeof window !== 'undefined' && typeof document?.addEventListener === 'function') {
document.addEventListener('focusin', e => { const r = rastroDe(e.target); if (r) ultimoRastro = r; });
try {
revisarLetra();
addEventListener('resize', revisarLetra);
const sonda = h('span', { 'aria-hidden': 'true', class: 'sonda-letra' });
Object.assign(sonda.style, { position: 'absolute', width: '1rem', height: '0', overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' });
const poner = () => { document.body.append(sonda); new ResizeObserver(revisarLetra).observe(sonda); };
document.body ? poner() : addEventListener('DOMContentLoaded', poner, { once: true });
} catch {}
}

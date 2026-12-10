import { h, icono, movimientoReducido, vibrar, devolverFoco, fondoInerte } from '../dom.js';
import { sonar } from '../../plataforma/sonidos.js';
import { regionAvisos, moverAviso } from './aviso.js';
const PALETAS = [
['var(--azul)', 'var(--sol)', 'var(--coral)'], ['var(--verde)', 'var(--sol)', 'var(--lila)'],
['var(--coral)', 'var(--sol)', 'var(--lila)'], ['var(--lila)', 'var(--azul)', 'var(--verde)'],
];
const ENTRADAS = ['entra-pop', 'entra-gira'];
const MOVIMIENTOS = ['estallido', 'lluvia', 'fuente', 'anillos', 'espiral', 'chispas', 'cohetes', 'burbujas', 'rayos', 'ola'];
export const TOTAL_ANIMACIONES = ENTRADAS.length * MOVIMIENTOS.length;
const azar = (a, b) => a + Math.random() * (b - a);
function hash(s) { let n = 0; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; }
export function animacionDe(id) { return hash(id) % TOTAL_ANIMACIONES; }
export function colorDeInsignia(badges, id) { return PALETAS[varianteDeInsignia(badges, id) % PALETAS.length][0]; }
export function varianteDeInsignia(badges, id) {
const i = (badges || []).findIndex(b => b.id === id);
return i < 0 ? animacionDe(id) : (i * 7) % TOTAL_ANIMACIONES;
}
let cerrarActual = null;
export function cerrarFestejo() { cerrarActual?.(); }
export function festejarLogro(logro) {
const v = logro.variante ?? animacionDe(logro.id || logro.name);
const entrada = ENTRADAS[Math.floor(v / MOVIMIENTOS.length) % ENTRADAS.length];
const mov = MOVIMIENTOS[v % MOVIMIENTOS.length];
const colores = PALETAS[v % PALETAS.length];
vibrar([20, 40, 30]);
sonar(logro.sonido || 'logro');
return new Promise(resolve => {
const capa = h('div', { class: 'logro-capa', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'logro-nombre', 'aria-describedby': 'logro-titulo logro-desc', dataset: { mov } });
const piezas = h('div', { class: 'logro-piezas', 'aria-hidden': 'true' });
const medalla = h('div', { class: `logro-medalla ${movimientoReducido() ? '' : entrada}`, style: { '--c1': colores[0], '--c2': colores[1] } },
h('div', { class: 'logro-icono' }, icono(logro.icon || 'estrella', 'ico ico-xl')),
h('p', { id: 'logro-titulo', class: 'logro-titulo', text: logro.titulo || 'Insignia nueva' }),
h('h2', { id: 'logro-nombre', class: 'logro-nombre', text: logro.name }),
h('p', { id: 'logro-desc', class: 'logro-desc', text: logro.desc || '' }),
h('button', { type: 'button', class: 'btn btn-tinta logro-ok', text: 'Sigo' }));
capa.append(piezas, medalla, regionAvisos());
const previo = document.activeElement;
document.body.append(capa);
fondoInerte(true);
moverAviso();
const ok = medalla.querySelector('.logro-ok');
ok.focus({ preventScroll: true });
if (!movimientoReducido()) lanzar(mov, piezas, colores);
const abiertoEn = Date.now();
history.pushState({ logro: true }, '');
let cerrado = false;
const alAtras = () => cerrar(true);
window.addEventListener('popstate', alAtras);
cerrarActual = () => cerrar();
function cerrar(porAtras = false) {
if (cerrado) return; cerrado = true;
cerrarActual = null;
window.removeEventListener('popstate', alAtras);
document.removeEventListener('keydown', tecla);
const historialListo = new Promise(ok => {
if (porAtras || !history.state?.logro) return ok();
const listo = () => { clearTimeout(t); ok(); };
const t = setTimeout(() => { window.removeEventListener('popstate', listo); ok(); }, 600);
window.addEventListener('popstate', listo, { once: true });
history.back();
});
capa.classList.add('sale');
fondoInerte(false);
moverAviso();
const animacion = new Promise(ok => setTimeout(ok, movimientoReducido() ? 0 : 220));
Promise.all([historialListo, animacion]).then(() => {
capa.remove();
devolverFoco(previo);
resolve();
});
}
const enAviso = e => !!e.target?.closest?.('.avisos');
const tecla = e => {
if (e.key === 'Escape' || (e.key === 'Enter' && !enAviso(e))) { e.preventDefault(); cerrar(); }
if (e.key === 'Tab') {
const f = [...capa.querySelectorAll('button')].filter(b => b.offsetParent);
const i = f.indexOf(document.activeElement);
e.preventDefault();
f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length]?.focus();
}
};
document.addEventListener('keydown', tecla);
capa.addEventListener('click', e => { if (!enAviso(e) && Date.now() - abiertoEn > 450) cerrar(); });
});
}
function pieza(cont, estilo, colores, i, extra = '') {
const p = document.createElement('i');
p.className = `lp lp-${estilo}`;
p.style.cssText = `background:${colores[i % colores.length]};${extra}`;
cont.append(p);
}
function lanzar(mov, cont, colores) {
const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2 - 40;
const n = { estallido: 36, lluvia: 40, fuente: 34, anillos: 4, espiral: 30, chispas: 22, cohetes: 3, burbujas: 18, rayos: 12, ola: 24 }[mov];
for (let i = 0; i < n; i++) {
switch (mov) {
case 'estallido': {
const a = (Math.PI * 2 * i) / n, d = azar(140, 260);
pieza(cont, 'vuela', colores, i, `left:${cx}px;top:${cy}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--r:${azar(-360, 360)}deg;animation-delay:${azar(0, 80)}ms`);
break;
}
case 'lluvia':
pieza(cont, 'cae', colores, i, `left:${azar(0, W)}px;top:-20px;--y:${H + 40}px;--r:${azar(-540, 540)}deg;animation-delay:${azar(0, 900)}ms;animation-duration:${azar(1400, 2200)}ms`);
break;
case 'fuente': {
const x = azar(-W / 2.5, W / 2.5);
pieza(cont, 'fuente', colores, i, `left:${cx}px;top:${H}px;--x:${x}px;--y:${-azar(H * .45, H * .8)}px;--r:${azar(-360, 360)}deg;animation-delay:${azar(0, 500)}ms`);
break;
}
case 'anillos':
pieza(cont, 'anillo', colores, i, `left:${cx}px;top:${cy}px;animation-delay:${i * 260}ms;border-color:${colores[i % colores.length]};background:none`);
break;
case 'espiral': {
const a = i * 0.55, d = 30 + i * 8;
pieza(cont, 'vuela', colores, i, `left:${cx}px;top:${cy}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--r:${a * 60}deg;animation-delay:${i * 28}ms;border-radius:50%`);
break;
}
case 'chispas':
pieza(cont, 'chispa', colores, i, `left:${azar(W * .1, W * .9)}px;top:${azar(H * .1, H * .75)}px;animation-delay:${azar(0, 1400)}ms`);
break;
case 'cohetes': {
const x = W * (0.25 + i * 0.25), y = azar(H * .15, H * .3);
pieza(cont, 'cohete', colores, i, `left:${x}px;top:${H}px;--y:${y - H}px;animation-delay:${i * 350}ms`);
for (let k = 0; k < 14; k++) {
const a = (Math.PI * 2 * k) / 14, d = azar(50, 90);
pieza(cont, 'vuela', colores, k + i, `left:${x}px;top:${y}px;--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d}px;--r:0deg;opacity:0;animation-delay:${i * 350 + 650}ms;border-radius:50%;width:8px;height:8px`);
}
break;
}
case 'burbujas': {
const s = azar(12, 30);
pieza(cont, 'burbuja', colores, i, `left:${azar(0, W)}px;top:${H + 30}px;width:${s}px;height:${s}px;--y:${-H - 60}px;animation-delay:${azar(0, 1400)}ms;animation-duration:${azar(1800, 2800)}ms`);
break;
}
case 'rayos':
pieza(cont, 'rayo', colores, i, `left:${cx}px;top:${cy}px;--a:${(360 / n) * i}deg`);
break;
case 'ola':
pieza(cont, 'ola', colores, i, `left:${(W / n) * i + 6}px;top:${H * .78}px;animation-delay:${i * 45}ms;border-radius:50%`);
break;
}
}
setTimeout(() => cont.replaceChildren(), 3600);
}

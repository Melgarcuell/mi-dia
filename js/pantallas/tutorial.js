import { h, icono } from '../ui/dom.js';
import { hojaAbierta } from '../ui/componentes/hoja.js';
import { getKv, setKv } from '../data/storage.js';
import { CLAVE_TUTORIAL, CLAVE_NOVEDAD, queMostrar } from '../core/bienvenida.js';
const fichaAhora = ({ area = 'mdg', tipo = 'llamada', chip = 'MDG · Llamada', titulo, min }) =>
h('div', { class: 'tarjeta-ahora', dataset: { area } },
h('span', { class: 'chip chip-sobre-area' }, icono(tipo), chip),
h('p', { class: 'tarjeta-titulo', text: titulo }),
h('p', { class: 'cifra' }, h('span', { class: 'cifra-num', text: String(min) }), h('span', { class: 'cifra-min', text: ' min' })),
h('span', { class: 'btn btn-hecho' }, icono('check'), 'Hecho'));
const fichaHecho = () =>
h('div', { class: 'tarjeta-ahora demo-hecho', dataset: { area: 'mdg' } },
h('span', { class: 'btn btn-hecho' }, icono('check'), 'Hecho'),
h('span', { class: 'btn btn-chico btn-sobre', text: 'Detalles' }));
const aviso = (txt, accion) => h('div', { class: 'aviso' }, h('span', { text: txt }), h('span', { class: 'btn btn-chico', text: accion }));
const TARJETAS = [
{ tit: 'Una cosa a la vez', txt: 'Ahora te muestra una sola tarjeta: lo que toca y cuánto dura.',
demo: () => [fichaAhora({ titulo: 'Llamar a cliente de boda (ejemplo)', min: 10 }), h('p', { class: 'ejemplo', text: 'Ejemplo: tus tareas salen aquí.' })] },
{ tit: 'Hecho suma puntos', txt: 'Al terminar, toca Hecho. ¿No se puede? El botón de abajo trae más opciones. Sin culpa.',
demo: () => [fichaHecho(), h('p', { class: 'demo-puntos', text: '+10 puntos' })] },
{ tit: 'Anota desde cualquier lado', txt: 'El botón + de abajo guarda una idea en 3 segundos.',
demo: () => [h('div', { class: 'demo-fila' }, h('span', { class: 'pestana-captura' }, icono('mas')), h('b', { text: 'Captura rápida' }))] },
{ tit: 'Tu día y tu semana', txt: 'Camino: todo lo de hoy. Semana: lo que viene y tu racha. Claude te ayuda con el plan: Ajustes → Claude.',
demo: () => [h('div', { class: 'demo-pestanas' }, h('span', {}, icono('camino'), 'Camino'), h('span', {}, icono('semana'), 'Semana'), h('span', {}, icono('areas'), 'Áreas'))] },
{ tit: 'Nada se pierde', txt: 'Si te equivocas, el aviso trae «Deshacer». En Ajustes (el engrane arriba a la derecha) eliges tema y guardas respaldo.',
demo: () => [aviso('Listo: Llamar a cliente (ejemplo)', 'Deshacer')] },
];
const marcarVisto = como => setKv(CLAVE_TUTORIAL, { visto: true, como }).catch(() => {});
export function abrirTutorial(ctx) {
let i = 0;
const caja = h('div', { class: 'tutorial', 'aria-roledescription': 'carrusel' });
const puntos = h('div', { class: 'tutorial-puntos', 'aria-hidden': 'true' }, TARJETAS.map(() => h('i')));
const atras = h('button', { type: 'button', class: 'btn', onclick: () => ir(-1) }, 'Atrás');
const saltar = h('button', { type: 'button', class: 'btn btn-plano', onclick: () => hoja.cerrar() }, 'Saltar');
const sig = h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => (i === TARJETAS.length - 1 ? empezar() : ir(1)) });
const hoja = ctx.abrirHoja({ etiqueta: 'Cómo funciona Mi Día', cuerpo: [caja, puntos], pie: [atras, saltar, sig], alCerrar: () => marcarVisto('tutorial') });
const irAhora = () => { if (!/^#?ahora/.test(location.hash)) setTimeout(() => ctx.navegar('ahora'), 320); };
function empezar() {
const st = ctx.store.getState();
const vacia = ![...st.tasks.values()].some(t => t.status !== 'hecha' && t.status !== 'saltada');
if (vacia) {
marcarVisto('tutorial');
import('./tarea-hoja.js').then(m => m.abrirFormulario(ctx, { day: ctx.store.hoyDe(ctx.store.ahora()), alGuardar: irAhora })).catch(() => hoja.cerrar());
return;
}
hoja.cerrar();
irAhora();
}
function pintar(dir = 0) {
const { tit, txt, demo } = TARJETAS[i];
const titulo = h('h2', { id: 'tutorial-titulo', tabindex: '-1', text: tit });
caja.replaceChildren(h('div', { class: 'tutorial-tarjeta' + (dir ? (dir > 0 ? ' desde-der' : ' desde-izq') : ''), role: 'group', 'aria-labelledby': 'tutorial-titulo' },
h('div', { class: 'demo', 'aria-hidden': 'true' }, demo()), titulo, h('p', { text: txt }),
h('p', { class: 'oculto-visual', text: `Paso ${i + 1} de ${TARJETAS.length}` })));
[...puntos.children].forEach((p, j) => p.classList.toggle('activo', j === i));
sig.textContent = i === TARJETAS.length - 1 ? 'Empezar' : 'Siguiente';
if (i === 0 && document.activeElement === atras) sig.focus({ preventScroll: true });
atras.hidden = i === 0;
if (dir) titulo.focus({ preventScroll: true });
return titulo;
}
function ir(d) { const n = i + d; if (n < 0 || n >= TARJETAS.length) return; i = n; pintar(d); }
let x0 = null, y0 = 0;
caja.addEventListener('pointerdown', e => { x0 = e.clientX; y0 = e.clientY; });
caja.addEventListener('pointerup', e => {
if (x0 == null) return;
const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(dx < 0 ? 1 : -1);
});
caja.addEventListener('pointercancel', () => { x0 = null; });
hoja.hoja?.addEventListener?.('keydown', e => {
if (e.target.matches?.('input, textarea')) return;
if (e.key === 'ArrowRight') { e.preventDefault(); ir(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(-1); }
});
const titulo = pintar();
setTimeout(() => { if (titulo.isConnected) titulo.focus({ preventScroll: true }); }, 30);
return hoja;
}
export async function revisarBienvenida(ctx, { enlace = false } = {}) {
let visto;
try { visto = await getKv(CLAVE_TUTORIAL); } catch { return; }
const st = ctx.store.getState();
const que = queMostrar({ visto, tareas: st.tasks.size, enlace, ajustes: st.settings });
if (que === 'tutorial' && !hojaAbierta()) abrirTutorial(ctx);
else if (que === 'novedad') {
marcarVisto('novedad');
setKv(CLAVE_NOVEDAD, { desde: ctx.store.hoyDe(ctx.store.ahora()), cerrada: false }).catch(() => {});
ctx.avisar('Novedad: temas de color en Ajustes', { accion: 'Ver', ms: 8000, alAccion: () => ctx.navegar('ajustes/apariencia') });
}
}

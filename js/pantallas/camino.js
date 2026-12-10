import { h, icono, vaciar, repintarConFoco, devolverFoco } from '../ui/dom.js';
import { dayLoad } from '../core/planner.js';
import { paradasDeHoy } from '../core/paradas.js';
import { filaTarea, duracion } from '../ui/componentes/tarea.js';
import { abrirTarea, abrirFormulario } from './tarea-hoja.js';
import { vacio } from '../ui/componentes/vacio.js';
import { copiarMiDia, abrirImportar } from './importar.js';
import { festejar } from '../ui/componentes/festejo.js';
import { abrirTengoUnRato, abrirReacomodar, notaCarga } from './piensa.js';
const ICONOS = { manana: 'personal', escuela: 'escuela', tarde: 'reloj', noche: 'luna' };
const SVGNS = 'http://www.w3.org/2000/svg';
export function montar(el, ctx) {
const { store } = ctx;
let hechasPrevias = null;
let ro = null;
let primeraVez = true;
function pintar() {
const st = store.getState(), now = store.ahora();
const dia = store.hoyDe(now);
const stops = paradasDeHoy(st, dia, now);
const total = stops.reduce((s, x) => s + (x.total || 0), 0);
const hechas = stops.reduce((s, x) => s + (x.done || 0), 0);
vaciar(el);
el.append(h('header', { class: 'cab-pantalla' },
h('h1', { text: 'Camino de hoy' }),
h('p', { class: 'suave', text: total ? `${hechas} de ${total} tareas` : 'Sin tareas hoy' }),
h('div', { class: 'barra', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total || 1, 'aria-valuenow': hechas, 'aria-valuetext': `${hechas} de ${total} tareas`, 'aria-label': 'Avance del día' },
h('i', { style: { width: total ? `${(hechas / total) * 100}%` : '0' } }))));
if (!total) el.append(vacio({ ilustracion: 'camino', texto: 'Tu camino de hoy está libre. Agrega algo o pide tu plan a Claude.', compacto: true,
accion: { texto: 'Agregar algo', icono: 'mas', alTocar: () => abrirFormulario(ctx, {}) } }));
const carga = total > hechas ? dayLoad(st, dia, now) : null;
const nota = carga ? notaCarga(ctx, carga, { hoy: true }) : null;
const acomodo = typeof store.ultimoAcomodo === 'function' ? store.ultimoAcomodo() : null;
if (nota || acomodo) el.append(h('div', { class: 'avisos-camino' }, nota,
acomodo ? h('button', { type: 'button', class: 'btn btn-chico btn-deshacer-acomodo', onclick: () => {
ctx.avisar(store.deshacerUltimoAcomodo() ? 'Quedó como estaba' : 'Ya no hay nada que deshacer');
setTimeout(() => { const a = document.activeElement; if (!a || a === document.body || !a.isConnected) devolverFoco(null); }, 0);
} }, icono('saltar'), 'Deshacer el último acomodo') : null));
const svg = document.createElementNS(SVGNS, 'svg');
svg.setAttribute('class', 'sendero'); svg.setAttribute('aria-hidden', 'true');
const lista = h('ol', { class: 'camino' }, svg);
stops.forEach((s, i) => {
const area = s.area || 'nada';
const estado = s.status || 'pendiente';
const nodo = h('button', { type: 'button', class: `nodo nodo-${estado}`, dataset: { area: estado === 'pendiente' || estado === 'vacia' ? 'nada' : area },
'aria-label': `${s.nombre}: ${s.done || 0} de ${s.total || 0}${estado === 'actual' ? ', vas aquí' : ''}`, onclick: () => verParada(s) },
icono(estado === 'hecha' ? 'check' : s.nombre === 'Mediodía' ? 'reloj' : ICONOS[s.id] || 'otro'));
lista.append(h('li', { class: 'parada ' + (i % 2 ? 'der' : 'izq'), dataset: { area } },
nodo,
h('div', { class: 'parada-txt' },
h('p', { class: 'parada-nombre', text: s.nombre }),
h('p', { class: 'suave parada-hora', text: `${s.start}–${s.end}` }),
estado === 'actual' ? h('p', { class: 'vas-aqui', text: 'Vas aquí' }) : null,
h('p', { class: 'parada-avance', text: s.total ? `${s.done} de ${s.total}` : 'Sin tareas' }),
s.titulos.length ? h('ul', { class: 'parada-titulos' }, s.titulos.map(t => h('li', { text: t })), s.mas ? h('li', { class: 'suave', text: `y ${s.mas} más` }) : null) : null)));
});
el.append(lista);
const resumen = h('p', { class: 'suave pie-camino', text: hechas && hechas === total ? 'Camino completo. Buen día.' : 'Toca una parada para ver sus tareas.' });
el.append(resumen);
el.append(h('section', { class: 'piensa', 'aria-label': 'Ayuda con el día' },
h('button', { type: 'button', class: 'btn', onclick: () => abrirTengoUnRato(ctx) }, icono('reloj'), h('span', { text: 'Tengo un rato' })),
h('button', { type: 'button', class: 'btn', onclick: () => abrirReacomodar(ctx) }, icono('saltar'), h('span', { text: 'Se me movió el día' }))));
el.append(h('section', { class: 'fila claude-fila', 'aria-label': 'Claude' },
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => copiarMiDia(ctx) }, icono('copiar'), 'Copiar mi día'),
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => abrirImportar(ctx, '') }, icono('pegar'), 'Pegar plan')));
const dibujar = () => dibujarSendero(svg, lista, stops);
ro?.disconnect(); ro = new ResizeObserver(dibujar); ro.observe(lista);
requestAnimationFrame(dibujar);
if (primeraVez) { primeraVez = false; requestAnimationFrame(() => verActual(el)); }
if (hechasPrevias != null && hechas > hechasPrevias) {
const enc = lista.querySelector('.nodo-hecha:last-of-type') || lista.querySelector('.nodo-actual');
enc?.classList.add('salta'); if (enc) festejar(enc, { piezas: 10 });
}
hechasPrevias = hechas;
}
function verParada(s) {
const st = store.getState();
const tareas = (s.taskIds || []).map(id => st.tasks.get(id)).filter(Boolean);
ctx.abrirHoja({
titulo: `${s.nombre} · ${s.start}–${s.end}`,
cuerpo: tareas.length ? [h('div', { class: 'pila' }, tareas.map(t => filaTarea(t, { alTocar: x => abrirTarea(ctx, x.id) })))]
: [h('p', { class: 'suave', text: 'Nada en este bloque.' })],
});
}
pintar();
const repintar = () => repintarConFoco(el, pintar);
const quitar = [store.subscribe(repintar), ctx.alTic(repintar)];
return () => { quitar.forEach(f => f()); ro?.disconnect(); };
}
function verActual(el) {
const nodo = el.querySelector('.nodo-actual');
if (!nodo || !nodo.isConnected) return;
const parada = nodo.closest('.parada') || nodo;
const r = parada.getBoundingClientRect();
const fija = el.querySelector('.piensa')?.getBoundingClientRect();
const pestanas = document.getElementById('pestanas')?.getBoundingClientRect();
const limite = Math.min(fija && fija.top > 0 ? fija.top : innerHeight, pestanas?.top || innerHeight) - 16;
if (r.bottom > limite) window.scrollBy(0, r.bottom - limite);
else if (r.top < 0) window.scrollBy(0, r.top - 16);
}
function dibujarSendero(svg, lista, stops) {
const base = lista.getBoundingClientRect();
const nodos = [...lista.querySelectorAll('.nodo')];
if (!nodos.length) return;
svg.setAttribute('viewBox', `0 0 ${base.width} ${base.height}`);
svg.setAttribute('width', base.width); svg.setAttribute('height', base.height);
while (svg.firstChild) svg.firstChild.remove();
const pts = nodos.map(n => { const r = n.getBoundingClientRect(); return [r.left - base.left + r.width / 2, r.top - base.top + r.height / 2]; });
const actual = Math.max(0, stops.findIndex(s => s.status === 'actual'));
const ultimoHecho = stops.reduce((m, s, i) => (s.status === 'hecha' ? i : m), -1);
const recorrido = Math.max(actual, ultimoHecho);
for (let i = 0; i < pts.length - 1; i++) {
const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
const my = (y1 + y2) / 2;
const p = document.createElementNS(SVGNS, 'path');
p.setAttribute('d', `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`);
p.setAttribute('class', i < recorrido ? 'tramo hecho' : 'tramo');
svg.append(p);
}
}

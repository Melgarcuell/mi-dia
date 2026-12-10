import { h, icono, vaciar, repintarConFoco } from '../ui/dom.js';
import { computeStreak, weekView } from '../core/racha.js';
import { filaTarea } from '../ui/componentes/tarea.js';
import { abrirTarea, abrirFormulario } from './tarea-hoja.js';
import { vacio } from '../ui/componentes/vacio.js';
import { abrirResumen } from './resumen-dia.js';
import { computeLogros } from '../core/logros.js';
import { marcador, insignias } from '../ui/componentes/marcador.js';
import { weekLoad } from '../core/planner.js';
import { notaCarga, nivelDe } from './piensa.js';
import { loImportante } from '../core/avisos.js';
import { diaCorto, toDay } from '../core/tiempo.js';
import { montar as montarRevision } from './revision.js';
const POR_DIA = 4;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function etiquetaDia(dia, hoy, manana) {
if (dia === hoy) return 'Hoy';
if (dia === manana) return 'Mañana';
const [y, m, d] = dia.split('-').map(Number);
const f = new Date(y, m - 1, d);
return `${DIAS[f.getDay()].replace(/^./, c => c.toUpperCase())} ${d}`;
}
export function montar(el, ctx) {
const { store } = ctx;
if (ctx.sub === 'revision') return montarRevision(el, { ...ctx, volverA: 'semana' });
let verTodo = false, verPasadas = false, verInsignias = false;
const abiertos = new Set();
function pintar() {
const st = store.getState(), now = store.ahora();
const hoy = store.hoyDe(now), manana = store.sumarDias(hoy, 1), limite = store.sumarDias(hoy, 7);
const racha = computeStreak(st.days, hoy);
const mejor = racha.best || 0;
const semana = weekView(st.days, [...st.tasks.values()], hoy);
vaciar(el);
const tarjeta = h('section', { class: 'racha', dataset: { area: 'personal' }, 'aria-label': 'Racha' },
h('div', { class: 'racha-fuego' }, icono('fuego', 'ico ico-fuego')),
h('div', {},
h('p', { class: 'racha-num' }, h('span', { text: String(racha.current) }), h('small', { text: racha.current === 1 ? ' día' : ' días' })),
h('p', { class: 'racha-sub', text: racha.current ? `${racha.current === 1 ? 'con avance' : 'seguidos con avance'}. ${racha.todayHasProgress ? 'Hoy ya cuenta.' : 'Una tarea hoy y sigue.'}` : 'Hoy empieza una nueva racha.' }),
mejor > racha.current ? h('p', { class: 'racha-mejor', text: `Mejor racha: ${mejor} ${mejor === 1 ? 'día' : 'días'}` }) : null));
const tira = h('ol', { class: 'tira-semana', 'aria-label': 'Esta semana' }, semana.map(d =>
h('li', { class: 'dia' + (d.withProgress ? ' con-avance' : '') + (d.isToday ? ' hoy' : '') + (d.isFuture ? ' futuro' : ''), 'aria-label': `${d.label}: ${d.withProgress ? 'con avance' : d.isFuture ? 'por venir' : 'sin avance'}` },
h('span', { class: 'dia-letra', text: d.label }),
h('span', { class: 'dia-ficha' }, d.withProgress ? icono('check') : h('span', { text: String(Number(d.date.slice(8))) })))));
const viene = [...st.tasks.values()]
.filter(t => t.status !== 'hecha' && ((t.day && t.day > hoy && t.day <= limite) || (t.dueDate && t.dueDate >= hoy && t.dueDate <= limite)));
const clave = t => (t.day && t.day > hoy && t.day <= limite ? t.day : t.dueDate);
viene.sort((a, b) => clave(a).localeCompare(clave(b)) || (a.start || '').localeCompare(b.start || ''));
const grupos = new Map();
for (const t of viene) { const k = clave(t); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(t); }
const cargados = new Map((weekLoad(st, now, 8) || []).filter(c => c?.date > hoy && ['cargado', 'justo'].includes(nivelDe(c))).map(c => [c.date, c]));
const { proximas, pasadas } = loImportante({ tareas: [...st.tasks.values()], ahoraMs: now.getTime(), dias: 7, ajustes: st.settings });
const vis = verTodo || proximas.length <= 4 ? proximas : proximas.slice(0, 3);
const linea = (x, cuando) => h('li', {}, h('button', { type: 'button', class: 'linea-viene', dataset: { area: x.tarea.area }, onclick: () => abrirTarea(ctx, x.tarea.id) },
h('span', { class: 'titulo', text: x.tarea.title }), h('span', { class: 'suave', text: cuando })));
const mas = (n, clase, abrir, que) => h('button', { type: 'button', class: `btn btn-chico btn-plano mas-importante ${clase}`, 'aria-expanded': 'false', 'aria-label': `y ${n} más ${que}`, onclick: () => {
abrir(); pintar(); el.querySelector(`.${clase}-lista > li:nth-child(${clase === 'mas-pasadas' ? 3 : 4}) .linea-viene`)?.focus();
} }, `y ${n} más`);
const visP = verPasadas ? pasadas : pasadas.slice(0, 2);
const importante = proximas.length || pasadas.length ? h('section', { class: 'lo-que-viene', 'aria-labelledby': 'tit-importante' },
h('h2', { id: 'tit-importante', class: 'tit-seccion etiqueta' }, icono('estrella'), 'Lo importante'),
pasadas.length ? h('div', { class: 'ya-paso' }, h('p', { class: 'suave ya-paso-tit', text: 'Ya pasó la fecha · ¿Se hizo?' }),
h('ul', { class: 'pila mas-pasadas-lista' }, visP.map(x => linea(x, diaCorto(toDay(new Date(x.ms)))))),
visP.length < pasadas.length ? mas(pasadas.length - 2, 'mas-pasadas', () => { verPasadas = true; }, 'que ya pasaron') : null) : null,
vis.length ? h('ul', { class: 'pila mas-prox-lista' }, vis.map(x => linea(x, x.cuando))) : null,
vis.length < proximas.length ? mas(proximas.length - 3, 'mas-prox', () => { verTodo = true; }, 'importantes') : null)
: h('section', { class: 'lo-que-viene', 'aria-labelledby': 'tit-importante' },
h('h2', { id: 'tit-importante', class: 'tit-seccion etiqueta' }, icono('estrella'), 'Lo importante'),
vacio({ ilustracion: 'estrella', texto: 'Nada importante en los próximos 7 días. Semana en calma.', compacto: true }));
const seViene = h('section', { 'aria-labelledby': 'tit-viene' },
h('h2', { id: 'tit-viene', class: 'tit-seccion', text: 'Se viene' }),
grupos.size ? h('div', { class: 'pila' }, [...grupos].map(([dia, ts]) => h('div', { class: 'pila', dataset: { dia } },
h('h3', { class: 'dia-grupo', text: etiquetaDia(dia, hoy, manana) }),
cargados.has(dia) ? notaCarga(ctx, cargados.get(dia)) : null,
(abiertos.has(dia) ? ts : ts.slice(0, POR_DIA)).map(t => filaTarea(t, { alTocar: x => abrirTarea(ctx, x.id), extra: t.dueDate && t.dueDate === dia && t.day !== dia ? 'vence' : null })),
!abiertos.has(dia) && ts.length > POR_DIA ? h('button', { type: 'button', class: 'btn btn-chico btn-plano mas-importante', 'aria-expanded': 'false', onclick: () => {
abiertos.add(dia); pintar(); el.querySelectorAll(`[data-dia="${dia}"] .fila-tarea`)[POR_DIA]?.focus();
}, 'aria-label': `y ${ts.length - POR_DIA} más · ${etiquetaDia(dia, hoy, manana)}` }, `y ${ts.length - POR_DIA} más`) : null)))
: vacio({ ilustracion: 'calendario', texto: 'Nada agendado en los próximos 7 días.', accion: { texto: 'Agregar algo', icono: 'mas', alTocar: () => abrirFormulario(ctx, {}) } }));
const l = computeLogros(st, hoy);
const resumenBtn = h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => abrirResumen(ctx, hoy) }, icono('luna'), 'Resumen de hoy');
const ganadas = l.badges.filter(b => b.earned).length;
const filaInsignias = h('section', { class: 'fila-insignias', 'aria-label': 'Insignias' },
h('button', { type: 'button', class: 'btn btn-ancho btn-plano', 'aria-expanded': String(verInsignias), onclick: () => { verInsignias = !verInsignias; pintar(); el.querySelector('.fila-insignias > .btn')?.focus(); } },
icono('estrella'), verInsignias ? `${ganadas} de ${l.badges.length} insignias · Ocultar` : `${ganadas} de ${l.badges.length} insignias · Ver`),
verInsignias ? insignias(l, ctx) : null);
el.append(h('header', { class: 'cab-pantalla fila' }, h('h1', { text: 'Tu semana' }),
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => ctx.abrirSub('semana/revision') }, icono('grafica'), 'Mi semana y mi mes')), importante, seViene, tarjeta, tira, resumenBtn, ...marcador(l, { diasCompletos: l.daysCompleted ?? st.stats.daysCompleted ?? 0 }), filaInsignias);
}
pintar();
const repintar = () => repintarConFoco(el, pintar);
const quitar = [store.subscribe(repintar), ctx.alTic(repintar)];
return () => quitar.forEach(f => f());
}

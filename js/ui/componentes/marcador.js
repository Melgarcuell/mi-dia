import { h, icono } from '../dom.js';
import { festejarLogro, varianteDeInsignia, colorDeInsignia } from './logro-anim.js';
export function marcador(l, { diasCompletos = 0 } = {}) {
const w = l.weekly;
return [
h('div', { class: 'datos-semana marcador' },
dato(String(l.today.points), 'puntos hoy'),
dato(String(l.points), 'puntos en total'),
dato(String(diasCompletos), diasCompletos === 1 ? 'día completo' : 'días completos')),
h('section', { class: 'meta-semana', 'aria-labelledby': 'tit-meta' },
h('h2', { id: 'tit-meta', class: 'meta-tit' }, 'Meta de la semana', w.met ? h('span', { class: 'meta-cumplida', text: ' · cumplida' }) : w.recorded ? h('span', { class: 'meta-cumplida', text: ' · ya cumplida con la meta anterior' }) : null),
fila('Días con avance', w.days, w.goalDays, w.pctDays),
fila('Tareas hechas', w.tasks, w.goalTasks, w.pctTasks)),
];
}
function dato(n, txt) { return h('div', { class: 'dato' }, h('p', { class: 'dato-num', text: n }), h('p', { class: 'dato-txt suave', text: txt })); }
function fila(txt, n, meta, pct) {
const p = Math.max(0, Math.min(100, Math.round(pct)));
return h('div', { class: 'meta-fila' },
h('span', { text: txt }), h('b', { text: `${n} / ${meta}` }),
h('span', { class: 'barra', role: 'progressbar', 'aria-label': txt, 'aria-valuemin': '0', 'aria-valuemax': String(meta), 'aria-valuenow': String(Math.min(n, meta)), 'aria-valuetext': `${n} de ${meta}` }, h('i', { style: { width: p + '%' } })));
}
export function insignias(l, ctx) {
const ganadas = l.badges.filter(b => b.earned).length;
return h('section', { 'aria-labelledby': 'tit-insignias' },
h('h2', { id: 'tit-insignias', class: 'tit-seccion', text: `Insignias ${ganadas} de ${l.badges.length}` }),
h('div', { class: 'insignias' }, ordenar(l.badges).map(b =>
h('button', { type: 'button', class: 'insignia', dataset: { ganada: b.earned ? 'si' : 'no' }, 'aria-label': `${b.name}. ${b.earned ? 'Ganada' : `Avance ${Math.round(b.progress * 100)}%`}. ${b.desc}`,
onclick: () => b.earned ? festejarLogro({ id: b.id, name: b.name, desc: b.desc, icon: b.icon, titulo: fechaBonita(b.earnedOn), variante: varianteDeInsignia(l.badges, b.id) }) : detalle(ctx, b) },
h('span', { class: 'disco', style: b.earned ? { '--c1': colorDeInsignia(l.badges, b.id) } : null }, icono(b.icon)),
h('span', { class: 'nombre', text: b.name }),
b.earned ? null : h('span', { class: 'barra prog', 'aria-hidden': 'true' }, h('i', { style: { width: Math.round(b.progress * 100) + '%' } }))))));
}
function ordenar(bs) { return [...bs].sort((a, b) => (b.earned - a.earned) || (b.progress - a.progress)); }
function fechaBonita(d) {
if (!d) return 'Insignia';
const [y, m, dd] = d.split('-').map(Number);
return `Ganada el ${dd} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][m - 1]}`;
}
function detalle(ctx, b) {
ctx.abrirHoja({
titulo: b.name,
cuerpo: [
h('p', { text: b.desc }),
h('div', { class: 'meta-fila' }, h('span', { text: 'Avance' }), h('b', { text: `${Math.round(b.progress * 100)}%` }),
h('span', { class: 'barra' }, h('i', { style: { width: Math.round(b.progress * 100) + '%' } }))),
],
});
}

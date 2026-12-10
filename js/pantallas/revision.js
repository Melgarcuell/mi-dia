import { h, icono, vaciar, repintarConFoco, comoRadios } from '../ui/dom.js';
import { calcularRevision, moverPeriodo, DIAS_SEMANA, TEXTO_PRIVACIDAD_MOVIDAS, MIN_MOVIDAS, MIN_ESPERA } from '../core/estadisticas.js';
import { AREA_LABELS, KIND_LABELS } from '../core/modelo.js';
import { labelDuration } from '../core/tiempo.js';
import { vacio } from '../ui/componentes/vacio.js';
import { abrirTarea, abrirFormulario } from './tarea-hoja.js';
import { abrirExportarCsv, recordatorioRespaldo } from './respaldo.js';
import { fijasQueNoSonaran, TEXTO_SIN_GOOGLE } from '../core/ajustes.js';
const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...hijos) {
const e = document.createElementNS(NS, tag);
for (const [k, v] of Object.entries(attrs || {})) if (v != null) e.setAttribute(k, String(v));
for (const c of hijos.flat()) if (c) e.append(c);
return e;
}
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const MARCA = 'mejor rato';
const veces = n => `${n} ${n === 1 ? 'hecha' : 'hechas'}`;
const vez = n => `${n} ${n === 1 ? 'vez' : 'veces'}`;
const decimal = x => String(Math.round(x * 10) / 10).replace('.', ',');
const plural = d => (d.endsWith('s') ? d : `${d}s`);
const vista = { tipo: 'semana', ref: null };
const columna = (x, w, alto, H, r = 4) => {
const y = H - alto, q = Math.min(r, alto / 2, w / 2);
return `M${x},${H}V${y + q}Q${x},${y} ${x + q},${y}H${x + w - q}Q${x + w},${y} ${x + w},${y + q}V${H}Z`;
};
const calculosAbiertos = new Set();
const comoLoCalculo = (de, ...hijos) => h('details', { class: 'mas-opciones como-calculo', open: calculosAbiertos.has(de),
ontoggle: e => { if (e.currentTarget.open) calculosAbiertos.add(de); else calculosAbiertos.delete(de); } },
h('summary', {}, 'Cómo lo calculo', h('span', { class: 'oculto-visual', text: ` ${de}` })), ...hijos.flat().filter(Boolean).map(t => h('p', { class: 'rev-nota', text: t })));
const barra = (frac, svgClase = 'barra-svg') => s('svg', { class: svgClase, 'aria-hidden': 'true', focusable: 'false' },
frac > 0 ? s('rect', { width: `${Math.max(1, frac * 100)}%`, height: 14, rx: 4 }) : null, frac > 0 ? s('rect', { width: 4, height: 14 }) : null);
export function montar(el, ctx) {
const { store } = ctx;
const tablas = new Set(), abiertas = new Set();
let elegida = { horas: null, dias: null };
function tablaConBoton(id, titulo, cab, filas) {
const abierta = tablas.has(id);
return [
h('button', { type: 'button', class: 'btn btn-chico btn-plano ver-tabla', 'aria-expanded': String(abierta), 'aria-controls': abierta ? id : null,
onclick: () => { if (abierta) tablas.delete(id); else tablas.add(id); repintar(); } }, abierta ? 'Ocultar la tabla' : 'Ver como tabla'),
abierta ? h('table', { id, class: 'tabla-rev' }, h('caption', { class: 'oculto-visual', text: titulo }),
h('thead', {}, h('tr', {}, cab.map(c => h('th', { scope: 'col', text: c })))),
h('tbody', {}, filas.map(f => h('tr', {}, f.map((c, i) => (i ? h('td', { text: String(c) }) : h('th', { scope: 'row', text: String(c) }))))))) : null,
];
}
function columnas({ clave, valores, ejes, destacar, marcas = [], nombre, leer }) {
const n = valores.length, max = Math.max(...valores) || 1, W = n * 24, H = 112;
const sel = elegida[clave];
const svg = s('svg', { class: 'grafica-col', viewBox: `0 0 ${W} ${H + 2}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': nombre },
sel != null ? s('rect', { class: 'sel-marco', x: sel * 24 + 1, y: 1, width: 22, height: H - 1, rx: 4, 'vector-effect': 'non-scaling-stroke' }) : null,
s('line', { class: 'base', x1: 0, x2: W, y1: H + 1, y2: H + 1, 'vector-effect': 'non-scaling-stroke' }),
valores.map((v, i) => (v ? s('path', { class: `col${destacar(i) ? ' mejor' : ''}`, d: columna(i * 24 + 4, 16, Math.max(3, Math.round((v / max) * (H - 6))), H), 'vector-effect': 'non-scaling-stroke' }) : null)));
const lectura = h('p', { class: 'rev-lectura', 'aria-live': 'polite', text: sel == null ? 'Toca una columna para ver su número.' : leer(sel) });
svg.addEventListener('click', e => {
const r = svg.getBoundingClientRect();
elegida = { ...elegida, [clave]: Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n))) };
repintar();
});
const rejilla = { gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
const eje = h('div', { class: 'eje', 'aria-hidden': 'true', style: rejilla },
ejes.map(([i, txt, menor]) => h('span', { class: menor ? 'menor' : null, style: { gridColumn: String(i + 1) }, text: txt })));
const marcasEl = marcas.length ? h('div', { class: 'marcas-rev', 'aria-hidden': 'true', style: rejilla }, marcas.map((m, k) => [
h('span', { class: 'marca-llave', style: { gridColumn: `${m.desde + 1} / ${m.hasta + 1}`, gridRow: '1' } }),
h('span', { class: 'marca-txt', style: { gridColumn: `${m.desde + 1} / ${m.hasta + 1}`, gridRow: String(k + 2), justifySelf: m.desde + m.hasta > n ? 'end' : 'start' }, text: MARCA })])) : null;
return h('figure', { class: 'figura-rev' }, svg, eje, marcasEl, lectura);
}
function pintar() {
const st = store.getState(), ahora = store.ahora(), hoy = store.hoyDe(ahora);
const r = calcularRevision(st, { tipo: vista.tipo, ref: vista.ref || hoy, hoy, movidas: store.movidas(), ahoraMs: ahora.getTime() });
const p = r.periodo, mes = p.tipo === 'mes', cual = mes ? 'Mes' : 'Semana';
const fijas = fijasQueNoSonaran(st, ahora);
vaciar(el);
const tipos = comoRadios(h('div', { class: 'chips' }, [['semana', 'Semana'], ['mes', 'Mes']].map(([k, txt]) =>
h('button', { type: 'button', class: 'chip-opcion', dataset: { k }, 'aria-pressed': String(vista.tipo === k),
onclick: () => { if (vista.tipo !== k) { vista.tipo = k; elegida = { horas: null, dias: null }; repintar(); } } }, txt))), 'Ver por');
const mover = n => () => { vista.ref = moverPeriodo(p, n).desde; elegida = { horas: null, dias: null }; repintar(); };
const navega = h('div', { class: 'rev-periodo' },
h('button', { type: 'button', class: 'btn btn-icono btn-plano btn-volver', 'aria-label': `${cual} anterior`, disabled: !p.puedeAntes, onclick: mover(-1) }, icono('flecha')),
h('p', { class: 'rev-periodo-txt', 'aria-live': 'polite' }, h('b', { text: p.etiqueta }),
h('span', { class: 'suave', text: p.enCurso ? (mes ? ' · este mes' : ' · esta semana') : '' })),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': `${cual} siguiente`, disabled: p.enCurso || p.desde > hoy, onclick: mover(1) }, icono('flecha')));
const z = r.resumen;
const dato = (n, txt) => h('div', { class: 'dato' }, h('p', { class: 'dato-num', text: n }), h('p', { class: 'dato-txt suave', text: txt }));
const resumen = h('section', { class: 'rev-resumen', 'aria-labelledby': 'rev-tit-resumen' },
h('h2', { id: 'rev-tit-resumen', class: 'oculto-visual', text: 'En resumen' }),
h('div', { class: 'datos-rev' },
dato(String(z.hechas), z.hechas === 1 ? 'tarea hecha' : 'tareas hechas'),
dato(labelDuration(z.minutos), 'en lo que hiciste'),
dato(`${z.diasConAvance} de ${z.dias}`, `días con avance${z.racha ? ` · racha de ${z.racha}` : ''}`),
dato(String(z.puntos), 'puntos')));
const t = r.tiempo, mayor = Math.max(1, ...t.areas.map(a => a.min));
const antesCab = p.enCurso ? `${cual} pasad${mes ? 'o' : 'a'}` : `${cual} anterior`;
const filasArea = t.areas.map(a => {
const abierta = abiertas.has(a.area);
return h('li', { dataset: { area: a.area } }, h('button', { type: 'button', class: 'barra-fila', 'aria-expanded': String(abierta),
onclick: () => { if (abierta) abiertas.delete(a.area); else abiertas.add(a.area); repintar(); } },
h('span', { class: 'barra-txt' }, h('span', { class: 'punto-area', 'aria-hidden': 'true' }), h('b', { text: a.nombre }),
h('span', { text: `${labelDuration(a.min)} · ${a.pct} %` })),
barra(a.min / mayor),
a.compara ? h('span', { class: 'barra-delta', text: a.compara }) : null,
abierta ? h('span', { class: 'barra-detalle', text: `${veces(a.hechas)} · ${labelDuration(a.medidos)} medido con Empezar · ${labelDuration(a.min - a.medidos)} según lo planeado${a.enCurso ? ` · ${labelDuration(a.enCurso)} en curso` : ''}` }) : null));
});
const conAntes = !!p.anterior;
const tiempo = h('section', { class: 'rev-sec', 'aria-labelledby': 'rev-tit-tiempo' },
h('h2', { id: 'rev-tit-tiempo', class: 'tit-seccion', text: t.titulo }),
h('p', { class: 'suave rev-pregunta', text: t.pregunta }),
h('p', { class: 'rev-nota rev-nota-arriba', text: t.detalle }),
t.contexto ? h('p', { class: 'rev-nota', text: t.contexto }) : null,
h('p', { class: 'rev-titular', text: t.titular }),
t.areas.length ? tablaConBoton('rev-tabla-tiempo', 'Tiempo por área', ['Área', 'Tiempo', '%', 'Hechas', ...(conAntes ? [antesCab] : [])],
t.areas.map(a => [a.nombre, labelDuration(a.min), `${a.pct} %`, a.hechas, ...(conAntes ? [labelDuration(a.antes)] : [])])) : null,
filasArea.length ? h('ul', { class: 'barras-area', 'aria-label': 'Tiempo por área. Toca un área para ver el detalle.' }, filasArea) : null,
t.enCursoTxt ? h('p', { class: 'rev-nota-area', text: t.enCursoTxt }) : null,
t.comparaCon ? h('p', { class: 'rev-nota', text: t.comparaCon }) : null,
comoLoCalculo('el tiempo', t.nota));
const m = r.movido;
const fila = (x, extra) => {
const accion = x.accion === 'pasos' ? () => abrirTarea(ctx, x.tarea) : x.accion === 'hora' ? () => abrirFormulario(ctx, { tarea: st.tasks.get(x.tarea), enfocar: 'hora' }) : null;
return h('li', { class: 'movida', dataset: { area: x.area } },
h('p', { class: 'movida-tit', 'data-fila-titulo': '' }, h('span', { class: 'punto-area', 'aria-hidden': 'true' }), x.titulo ?? 'Algo que ya no está'),
extra, h('p', { class: 'suave', text: `${AREA_LABELS[x.area]} · ${KIND_LABELS[x.kind] || 'Otro'}. ${x.frase}${x.frase.endsWith('.') ? '' : '.'}` }),
accion && x.ayuda ? h('button', { type: 'button', class: 'btn btn-chico', 'aria-label': `${x.ayuda} ${x.titulo ?? ''}`.trim(), onclick: accion }, x.ayuda) : null);
};
const movido = h('section', { class: 'rev-sec', 'aria-labelledby': 'rev-tit-movido' },
h('h2', { id: 'rev-tit-movido', class: 'tit-seccion', text: 'Lo que más se movió' }),
m.estado === 'hay' ? [
h('p', { class: 'rev-titular', text: m.titular }),
tablaConBoton('rev-tabla-movidas', 'Lo que más se movió', ['Tarea', 'Veces', 'Cómo'], m.lista.map(x => [x.titulo ?? 'Algo que ya no está', x.veces, x.frase])),
m.lineaHistoria ? h('p', { class: 'rev-nota-area', text: m.lineaHistoria }) : null,
m.lineaPeriodo ? h('p', { class: 'rev-nota', text: m.lineaPeriodo }) : null,
h('ol', { class: 'pila lista-movidas', 'aria-label': 'Las que más se movieron, de más a menos' }, m.lista.map(x => fila(x,
h('div', { class: 'barra-mov' }, barra(x.veces / m.max), h('b', { text: vez(x.veces) }))))),
] : [
vacio({ ilustracion: m.estado === 'nada' || m.estado === 'pocas' ? 'hoja' : 'calendario', texto: m.titular, compacto: true }),
m.lineaHistoria ? h('p', { class: 'rev-nota-area', text: m.lineaHistoria }) : null,
m.lineaPeriodo ? h('p', { class: 'rev-nota', text: m.lineaPeriodo }) : null,
],
comoLoCalculo('lo que se movió', `Cuento lo que tú decides: «Para mañana», «Hoy no», Reprogramar (de hoy en adelante) y lo que pasa a otro día al acomodar el día, una vez por tarea y día. Nombro una tarea desde ${MIN_MOVIDAS} veces.`, TEXTO_PRIVACIDAD_MOVIDAS));
const ep = r.esperando;
const espera = h('section', { class: 'rev-sec', 'aria-labelledby': 'rev-tit-espera' },
h('h2', { id: 'rev-tit-espera', class: 'tit-seccion', text: 'Lo que lleva más tiempo esperando' }),
ep.lista.length ? h('ol', { class: 'pila lista-movidas', 'aria-label': 'Lo que lleva más días hábiles esperando, de más a menos' }, ep.lista.map(x => fila(x)))
: h('p', { class: 'rev-titular', text: ep.titular }),
comoLoCalculo('lo que espera', `Desde ${MIN_ESPERA} días hábiles: de su día hasta ayer, sin tus días de descanso (en Escuela, solo días de escuela). Lo fijo cuya fecha ya pasó no entra.`));
const hr = r.horas, horas = [];
for (let i = hr.ini; i <= hr.fin; i++) horas.push(i);
const enMejor = i => hr.ratos.some(x => horas[i] >= x.desde && horas[i] < x.hasta);
const hora = h('section', { class: 'rev-sec', 'aria-labelledby': 'rev-tit-hora' },
h('h2', { id: 'rev-tit-hora', class: 'tit-seccion', text: 'Mi mejor hora del día' }),
h('p', { class: 'rev-titular', text: hr.titular }),
hr.total ? [
tablaConBoton('rev-tabla-horas', 'Hechas por hora', ['Hora', 'Hechas'], horas.map((x, i) => [`${x}:00${enMejor(i) ? ` (${MARCA})` : ''}`, hr.cuenta[x]])),
hr.ratos.length ? h('p', { class: 'leyenda' }, h('span', {}, h('i', { class: 'muestra-mejor', 'aria-hidden': 'true' }), hr.ratos.length > 1 ? 'Tus mejores ratos' : 'Tu mejor rato'), h('span', {}, h('i', { class: 'muestra-resto', 'aria-hidden': 'true' }), 'Las demás horas')) : null,
columnas({ clave: 'horas', valores: horas.map(i => hr.cuenta[i]), destacar: enMejor,
marcas: hr.ratos.map(x => ({ desde: x.desde - hr.ini, hasta: x.hasta - hr.ini })),
ejes: horas.map((x, i) => [i, String(x), x % 6 !== 0]).filter((e, i) => horas[i] % 3 === 0),
nombre: `Hechas por hora, de ${hr.ini}:00 a ${hr.fin + 1}:00. ${hr.titular}`,
leer: i => `De ${horas[i]}:00 a ${horas[i] + 1}:00: ${veces(hr.cuenta[horas[i]])}${enMejor(i) ? ` · ${MARCA}` : ''}.` }),
hr.porArea.length ? h('p', { class: 'rev-nota-area', text: `Por área: ${hr.porArea.map(a => `${a.nombre} de ${a.ratos[0].desde}:00 a ${a.ratos[0].hasta}:00`).join(' · ')}.` }) : null,
] : null,
comoLoCalculo('la mejor hora', hr.nota));
const sm = r.semana;
const dias = mes ? h('section', { class: 'rev-sec', 'aria-labelledby': 'rev-tit-dias' },
h('h2', { id: 'rev-tit-dias', class: 'tit-seccion', text: 'Mis días de la semana' }),
h('p', { class: 'rev-titular', text: sm.titular }),
z.hechas ? [
tablaConBoton('rev-tabla-dias', 'Hechas por día de la semana, en promedio', ['Día', 'Hechas', 'Veces que hubo', 'En promedio'],
DIAS_SEMANA.map((d, i) => [d[0].toUpperCase() + d.slice(1), sm.cuenta[i], sm.ocurrencias[i], decimal(sm.promedio[i])])),
columnas({ clave: 'dias', valores: sm.promedio, destacar: i => i === sm.mejor, ejes: LETRAS.map((l, i) => [i, l]),
nombre: `Hechas por día de la semana, en promedio. ${sm.titular}`,
leer: i => `Los ${plural(DIAS_SEMANA[i])}: ${decimal(sm.promedio[i])} en promedio (${veces(sm.cuenta[i])} en ${sm.ocurrencias[i]} ${sm.ocurrencias[i] === 1 ? DIAS_SEMANA[i] : plural(DIAS_SEMANA[i])}).` }),
comoLoCalculo('los días', 'En promedio: lo hecho cada día dividido entre las veces que hubo ese día en el mes (desde que usas Mi Día).'),
] : null) : null;
el.append(
h('header', { class: 'cab-pantalla fila' },
h('button', { type: 'button', class: 'btn btn-chico btn-volver', onclick: () => ctx.salirSub(ctx.volverA || 'semana') }, icono('flecha'), 'Volver'),
h('h1', { text: 'Mi semana y mi mes' })),
recordatorio,
fijas ? h('div', { class: 'nota-ajuste aviso-google', role: 'note' }, h('p', { text: `${TEXTO_SIN_GOOGLE}.` }),
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => ctx.navegar('ajustes/google') }, 'Conectar Google')) : null,
h('div', { class: 'rev-controles' }, tipos, navega, p.puedeAntes ? null : h('p', { class: 'rev-nota rev-antes', text: p.antesTexto })),
resumen, tiempo, movido, espera, hora, ...(dias ? [dias] : []),
h('button', { type: 'button', class: 'btn btn-ancho btn-exportar-rev', onclick: () => abrirExportarCsv(ctx) }, icono('descargar'), 'Exportar a hoja de cálculo'));
}
const repintar = () => repintarConFoco(el, pintar);
const recordatorio = recordatorioRespaldo(ctx);
pintar();
const quitar = [store.subscribe(repintar)];
return () => quitar.forEach(f => f());
}

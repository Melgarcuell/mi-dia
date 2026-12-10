import { h, icono, vaciar, agregar, comoRadios, marcarRadio } from '../ui/dom.js';
import { decodePlan } from '../core/plan-codigo.js';
import { buildSummary, buildClaudePrompt } from '../core/resumen.js';
import { pickNow, freeMinutes } from '../core/planner.js';
import { copiar, copiarDesde, pegar } from '../plataforma/portapapeles.js';
import { duracion, nombreArea } from '../ui/componentes/tarea.js';
export function baseDeLaApp(settings) {
if (settings?.baseUrl) return settings.baseUrl;
return location.origin + location.pathname.replace(/index\.html$/, '');
}
export async function copiarMiDia(ctx) {
const st = ctx.store.getState(), now = ctx.store.ahora();
const texto = buildSummary(st, now, { ...pickNow(st, now), freeMin: freeMinutes(st, now) }, { baseUrl: baseDeLaApp(st.settings) });
if (await copiar(texto)) ctx.avisar('Copiado. Pégalo en un chat de Claude.');
else mostrarTexto(ctx, 'Tu día para Claude', texto);
}
export async function copiarInstrucciones(ctx) {
const st = ctx.store.getState(), now = ctx.store.ahora();
const texto = buildClaudePrompt({ baseUrl: baseDeLaApp(st.settings), date: ctx.store.hoyDe(now), bedtime: st.settings.bedtime });
if (await copiar(texto)) ctx.avisar('Instrucciones copiadas. Pégalas en Claude.');
else mostrarTexto(ctx, 'Instrucciones para Claude', texto);
}
export function mostrarTexto(ctx, titulo, texto) {
const area = h('textarea', { class: 'entrada', readonly: true, rows: 10, 'aria-label': titulo }); area.value = texto;
const hoja = ctx.abrirHoja({ titulo, cuerpo: [area,
h('p', { class: 'suave', text: 'Si no se copia, mantén presionado el texto y elige Copiar.' })],
pie: [h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => {
if (copiarDesde(area)) { hoja.cerrar(); ctx.avisar('Copiado. Pégalo en un chat de Claude.'); } else ctx.avisar('No pude copiar. Mantén presionado el texto y elige Copiar.');
} }, icono('copiar'), 'Copiar')] });
setTimeout(() => { area.select(); area.setSelectionRange(0, area.value.length); }, 100);
}
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function diaBonito(dia, hoy) {
if (dia === hoy) return 'hoy';
const [y, m, d] = dia.split('-').map(Number), f = new Date(y, m - 1, d);
const [hy, hmn, hd] = hoy.split('-').map(Number);
if (Math.round((f - new Date(hy, hmn - 1, hd)) / 864e5) === 1) return 'mañana';
return `${DIAS_SEM[f.getDay()]} ${d} de ${MESES[m - 1]}`;
}
export function abrirImportar(ctx, codigoInicial = '', { roto = false } = {}) {
const { store } = ctx;
const hoy = store.hoyDe(store.ahora());
let resultado = null, modo = 'sumar', usarHoy = false;
const campo = h('textarea', { class: 'entrada', rows: 4, placeholder: 'Pega aquí el enlace, el código MD1… o el JSON que te dio Claude', 'aria-label': 'Plan de Claude', autofocus: !codigoInicial, oninput: revisar });
campo.value = codigoInicial || '';
const vista = h('div', { class: 'pila vista-plan', 'aria-live': 'polite' });
const btnImportar = h('button', { type: 'button', class: 'btn btn-tinta', disabled: true, onclick: importar }, icono('descargar'), 'Importar');
const hoja = ctx.abrirHoja({
titulo: 'Plan de Claude',
cuerpo: [
campo,
h('div', { class: 'chips' },
h('button', { type: 'button', class: 'chip-opcion', onclick: async () => { const t = await pegar(); if (t) { campo.value = t; revisar(); } else { campo.focus(); ctx.avisar('Mantén presionado el campo y elige Pegar'); } } }, icono('pegar'), 'Pegar'),
h('button', { type: 'button', class: 'chip-opcion', onclick: () => copiarInstrucciones(ctx) }, icono('claude'), 'Copiar instrucciones para Claude')),
vista,
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'), btnImportar],
});
if (codigoInicial) revisar();
if (roto) agregar(vista, [h('p', { class: 'error-suave', text: 'El enlace llegó incompleto. Copia el enlace completo de Claude y pégalo aquí.' })]);
function revisar() {
vaciar(vista);
const txt = campo.value.trim();
resultado = txt ? decodePlan(txt, { today: hoy }) : null;
btnImportar.disabled = !resultado?.ok || !(resultado.plan?.tasks?.length);
if (!resultado) return;
if (!resultado.ok) { vista.append(h('p', { class: 'error-suave', text: resultado.error })); return; }
if (!resultado.plan?.tasks?.length) { vista.append(h('p', { class: 'error-suave', text: 'Ese plan no trae tareas.' })); return; }
const p = resultado.plan;
const tareas = p.tasks || [];
const total = tareas.reduce((s, t) => s + (t.m || store.getState().settings.defaultDurations[t.k] || 15), 0);
const esOtroDia = p.date && p.date !== hoy;
agregar(vista, [
h('p', { class: 'plan-titulo' }, h('b', { text: `${tareas.length} tarea${tareas.length === 1 ? '' : 's'}` }), ` · ${duracion(total)}`, p.date ? ` · ${diaBonito(p.date, hoy)}` : ''),
p.nota ? h('p', { class: 'suave', text: p.nota }) : null,
h('ul', { class: 'plan-lista' }, tareas.slice(0, 40).map(t => h('li', { dataset: { area: t.a || 'personal' } },
h('span', { class: 'punto' }), h('span', { class: 'plan-txt' }, h('b', { text: `${t.s ? t.s + ' · ' : ''}${t.t}` }), h('span', { class: 'suave', text: ` · ${nombreArea(t.a || 'personal')}${t.m ? ', ' + t.m + ' min' : ''}` }))))),
resultado.warnings?.length ? h('details', { class: 'avisos-plan' }, h('summary', { text: resultado.warnings.length === 1 ? 'Una nota sobre este plan' : `${resultado.warnings.length} notas sobre este plan` }), h('ul', {}, resultado.warnings.map(w => h('li', { text: w })))) : null,
esOtroDia ? h('p', { class: 'suave', text: `Este plan es para el ${diaBonito(p.date, hoy)}. Se guarda en ese día.` }) : null,
esOtroDia ? h('label', { class: 'interruptor' }, h('input', { type: 'checkbox', onchange: e => { usarHoy = e.target.checked; } }), h('span', { text: 'Mejor usarlo para hoy' })) : null,
comoRadios(h('div', { class: 'chips' },
...[['sumar', 'Sumar a mi día'], ['reemplazar', 'Reemplazar plan de Claude']].map(([k, txt]) => h('button', { type: 'button', class: 'chip-opcion', 'aria-pressed': String(modo === k), dataset: { k }, onclick: e => { modo = k; marcarRadio(e.currentTarget.parentElement, k); } }, txt))), 'Modo')]);
}
let importado = false;
function importar() {
if (!resultado?.ok || importado) return;
importado = true; btnImportar.disabled = true;
const c = store.applyPlan(resultado.plan, modo, { useToday: usarHoy });
const paraHoy = usarHoy || !resultado.plan.date || resultado.plan.date === hoy;
hoja.cerrar();
const partes = [];
if (c.nuevas) partes.push(`${c.nuevas} nueva${c.nuevas === 1 ? '' : 's'}`);
if (c.actualizadas) partes.push(`${c.actualizadas} actualizada${c.actualizadas === 1 ? '' : 's'}`);
if (c.quitadas) partes.push(`${c.quitadas} quitada${c.quitadas === 1 ? '' : 's'}`);
const donde = paraHoy ? '' : ` (${diaBonito(resultado.plan.date, hoy)})`;
ctx.avisar(partes.length ? `Plan importado${donde}: ${partes.join(', ')}` : 'Ese plan ya estaba en tu día');
ctx.navegar(paraHoy ? 'ahora' : 'semana');
}
}

import { h, icono, vaciar, repintarConFoco, devolverFoco, comoRadios } from '../ui/dom.js';
import { META_SEMANAL, HORARIO_LLAMADAS } from '../data/predeterminados.js';
import { KIND_LABELS, AREA_LABELS } from '../core/modelo.js';
import { puedeInstalar, instalar, instalada, alCambiarInstalacion } from '../plataforma/instalar.js';
import { persist, estimate, getKv, setKv } from '../data/storage.js';
import { abrirGuardarRespaldo, campoCargar, abrirExportarCsv, recordatorioRespaldo } from './respaldo.js';
import { TEMAS, TAMANOS, tamanoDe, temaValido } from '../core/temas.js';
import { abrirTutorial } from './tutorial.js';
import { copiarMiDia, copiarInstrucciones, abrirImportar, baseDeLaApp } from './importar.js';
import { VERSION } from '../version.js';
import { activarSonidos, sonar } from '../plataforma/sonidos.js';
import { learnedDuration, suggestDuration, validCallWindow } from '../core/planner.js';
import { duracion } from '../ui/componentes/tarea.js';
import { ajustarHorario, notaHorario as textoAjuste, diasDescansoDe, alternarDiaDescanso } from '../core/personal.js';
import { estadoAvisos, MARGENES_ESCUELA, margenEscuelaDe, wakeFindeDe, margenValido, horaValida } from '../core/ajustes.js';
import { permiso } from '../plataforma/avisos.js';
import { reemplazarRuta } from '../router.js';
import { crearSeccionGoogle } from './ajustes-google.js';
import { seccionAvisos } from './ajustes-avisos.js';
import { listaDiasSinEscuela, enfocarTituloSinEscuela } from './dias-sin-escuela.js';
import { vacio } from '../ui/componentes/vacio.js';
import { CLAVE_NOVEDAD, estadoNovedad } from '../core/bienvenida.js';
import { estadoSync, textoEstado, alCambiarSync } from '../sync/conexion.js';
import { CLAVE_ULTIMO_RESPALDO, textoUltimoRespaldo } from './respaldo.js';
const DIAS = [[1, 'L'], [2, 'M'], [3, 'X'], [4, 'J'], [5, 'V'], [6, 'S'], [7, 'D']];
const NOMBRE_DIA = { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado', 7: 'Domingo' };
const TIPOS_PLURAL = { llamada: 'Llamadas', edicion: 'Ediciones', reunion: 'Reuniones', entrega: 'Entregas', iep: 'IEP', reporte: 'Reportes de progreso', estudio: 'Bloques de estudio', rutina: 'Rutinas', otro: 'Otras cosas' };
const plural = k => TIPOS_PLURAL[k] || KIND_LABELS[k] || k;
const ICONO_SECCION = { 'tit-apariencia': 'estrella', 'tit-avisos': 'campana', 'tit-google': 'semana', 'tit-papelera': 'basura', 'tit-datos': 'descargar',
'tit-ayuda': 'play', 'tit-claude': 'claude', 'tit-meta': 'fuego', 'tit-horario': 'reloj', 'tit-protegidos': 'luna', 'tit-llamadas': 'llamada',
'tit-prioridad': 'arriba', 'tit-duracion': 'rutina', 'tit-aprendido': 'nota', 'tit-instalar': 'mas' };
const DESTINOS = { protegidos: 'tit-protegidos', horario: 'tit-horario', descanso: 'tit-horario', sinescuela: 'tit-horario', google: 'tit-google', claude: 'tit-claude', avisos: 'tit-avisos', apariencia: 'tit-apariencia', datos: 'tit-datos', respaldo: 'tit-datos', ayuda: 'tit-ayuda' };
const MAS_AJUSTES = new Set(['tit-meta', 'tit-horario', 'tit-protegidos', 'tit-llamadas', 'tit-prioridad', 'tit-duracion', 'tit-aprendido', 'tit-instalar']);
const grupoDe = id => (MAS_AJUSTES.has(id) ? 'mas' : 'usado');
const CLAVE_ABIERTAS = 'midia.ajustes-abiertas';
let recordada = (() => { try { const v = JSON.parse(localStorage.getItem(CLAVE_ABIERTAS) || '[]'); return Array.isArray(v) && typeof v.at(-1) === 'string' ? v.at(-1) : null; } catch { return null; } })();
const recordar = id => { recordada = id || null; try { if (recordada) localStorage.setItem(CLAVE_ABIERTAS, JSON.stringify([recordada])); else localStorage.removeItem(CLAVE_ABIERTAS); } catch {} };
export function montar(el, ctx) {
const { store } = ctx;
const set = patch => store.updateSettings(patch);
const borradores = new Map();
let notaHorario = '';
const google = crearSeccionGoogle(ctx);
const abiertas = new Set(recordada ? [recordada] : []);
let ultimoRespaldo = null;
getKv(CLAVE_ULTIMO_RESPALDO).then(v => { ultimoRespaldo = v || null; ponerEstados(); }, () => {});
const partes = sec => {
const h2 = sec.querySelector(':scope > h2');
return { h2, boton: h2?.querySelector('.plegar'), cuerpo: sec.querySelector(':scope > .seccion-cuerpo') };
};
function plegar(sec) {
const { h2 } = partes(sec);
if (!h2?.id || h2.querySelector('.plegar')) return;
const id = h2.id, abierta = abiertas.has(id);
const cuerpo = h('div', { class: 'seccion-cuerpo', id: `cuerpo-${id}`, hidden: !abierta });
cuerpo.append(...[...sec.childNodes].filter(n => n !== h2));
const boton = h('button', { type: 'button', class: 'plegar', 'aria-expanded': String(abierta), 'aria-controls': cuerpo.id, onclick: () => {
abrir(id, !abiertas.has(id), true);
boton.scrollIntoView({ block: 'nearest' });
} },
icono(ICONO_SECCION[id] || 'ajustes'),
h('span', { class: 'plegar-txt' }, h('span', { text: h2.textContent }), h('span', { class: 'plegar-estado', dataset: { estado: id } })),
icono('flecha', 'ico ico-giro'));
h2.replaceChildren(boton);
sec.classList.add('seccion-plegable');
sec.append(cuerpo);
}
const mostrar = (id, si) => {
const sec = el.querySelector(`#${id}`)?.closest('section');
if (!sec) return;
const { boton, cuerpo } = partes(sec);
boton?.setAttribute('aria-expanded', String(si));
if (cuerpo) cuerpo.hidden = !si;
};
function abrir(id, si = true, aMano = false) {
if (si) for (const otra of [...abiertas]) if (otra !== id && grupoDe(otra) === grupoDe(id)) { abiertas.delete(otra); mostrar(otra, false); }
if (si) abiertas.add(id); else abiertas.delete(id);
if (aMano && si) recordar(id);
else if (recordada && !abiertas.has(recordada)) recordar(null);
mostrar(id, si);
}
function ponerEstados() {
const s = store.getState().settings;
const e = estadoSync(), st = textoEstado(e, store.ahora().getTime());
const google = !e.conectado ? 'Sin conectar'
: st.tipo === 'reconectar' ? 'Hay que volver a conectar'
: e.corriendo ? 'Conectado · sincronizando'
: st.tipo === 'ok' ? 'Conectado · al día'
: st.tipo === 'espera' ? (e.pendientes ? 'Conectado · cambios por subir' : 'Conectado · sin internet')
: st.tipo === 'decidir' ? 'Conectado · falta que elijas algo' : 'Conectado · con un problema';
const estados = {
'tit-google': google,
'tit-avisos': estadoAvisos(s, permiso()),
'tit-datos': textoUltimoRespaldo(ultimoRespaldo, store.hoyDe(store.ahora())),
};
for (const sp of el.querySelectorAll('.plegar-estado')) {
const t = estados[sp.dataset.estado] || '';
if (sp.dataset.t === t) continue;
sp.dataset.t = t;
sp.replaceChildren(...(t ? [h('span', { class: 'oculto-visual', text: '. ' }), t] : []));
}
}
function irA(id) {
abrir(id, true);
const t = el.querySelector(`#${id}`);
if (!t) return;
t.scrollIntoView({ block: 'start' });
t.focus({ preventScroll: true });
}
const ranuraNovedad = h('div');
let novedad = null;
getKv(CLAVE_NOVEDAD).then(reg => {
const r = estadoNovedad(reg, store.hoyDe(store.ahora()));
if (r.registro) setKv(CLAVE_NOVEDAD, r.registro).catch(() => {});
novedad = r.mostrar ? (r.registro || reg) : null;
pintarNovedad();
}, () => {});
function pintarNovedad() {
vaciar(ranuraNovedad);
if (!novedad) return;
ranuraNovedad.append(h('div', { class: 'novedad', role: 'note' },
h('button', { type: 'button', class: 'btn btn-chico novedad-ir', onclick: () => irA('tit-apariencia') }, icono('estrella'),
h('span', {}, h('b', { text: 'Novedad: ' }), 'cada tema de color tiene su propio estilo. Pruébalos.')),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': 'Cerrar la novedad', onclick: () => {
setKv(CLAVE_NOVEDAD, { ...novedad, cerrada: true }).catch(() => {});
novedad = null;
pintarNovedad();
el.querySelector('.plegar')?.focus({ preventScroll: true });
} }, icono('cerrar'))));
}
function pintar() {
const s = store.getState().settings;
vaciar(el);
const opciones = (nombre, ops, valor, alElegir) => h('div', { class: 'campo' },
h('span', { class: 'etiqueta', text: nombre }),
comoRadios(h('div', { class: 'chips' },
ops.map(([k, txt]) => h('button', { type: 'button', class: 'chip-opcion', dataset: { k: String(k) }, 'aria-pressed': String(valor === k), onclick: () => alElegir(k) }, txt))), nombre));
const hora = (etq, valor, alCambiar) => h('label', { class: 'campo' }, h('span', { text: etq }),
h('input', { type: 'time', class: 'entrada', value: valor, onchange: e => e.target.value && alCambiar(e.target.value) }));
const horario = (cambio, extra = {}) => {
const r = ajustarHorario(s, cambio);
if (!r.ok) { notaHorario = r.error; ctx.avisar(r.error); repintarConFoco(el, pintar); return; }
notaHorario = textoAjuste(r);
set({ ...r.patch, ...extra });
if (r.notas.length) ctx.avisar(r.notas.join(' · '), { ms: 7000 });
};
const interruptor = (txt, valor, alCambiar) => h('label', { class: 'interruptor' }, h('input', { type: 'checkbox', checked: !!valor, onchange: e => alCambiar(e.target.checked) }), h('span', { text: txt }));
const margen = margenEscuelaDe(s);
const margenes = [...new Set([...MARGENES_ESCUELA, margen])].sort((a, b) => a - b);
const finde = wakeFindeDe(s);
const libres = diasDescansoDe(s);
const prio = s.priorityOrder || [];
const nombrePrio = p => p.kind ? plural(p.kind) : `Todo lo de ${AREA_LABELS[p.area] || p.area}`;
const mover = (i, d) => {
const n = [...prio]; const j = i + d; if (j < 0 || j >= n.length) return;
const nombre = nombrePrio(n[i]);
[n[i], n[j]] = [n[j], n[i]]; set({ priorityOrder: n });
if (!el.contains(document.activeElement) || document.activeElement.disabled) {
const otro = [...el.querySelectorAll('.lista-prio button')].find(b => b.getAttribute('aria-label') === `${d < 0 ? 'Bajar' : 'Subir'} ${nombre}`);
otro?.focus({ preventScroll: true });
}
};
const st0 = store.getState();
const aprendidos = Object.keys(KIND_LABELS).map(k => [k, learnedDuration(st0, k)]).filter(([, a]) => a && a.avgMin && a.n && !a.olvidado);
const minAprendido = (k, a) => { const m = Math.round(Number(suggestDuration(st0, k))); return m >= 1 ? m : Math.max(5, Math.round(a.avgMin / 5) * 5); };
const olvidar = (k, boton) => {
const fila = boton.closest('li');
const siguiente = fila?.nextElementSibling?.querySelector('button') || fila?.previousElementSibling?.querySelector('button');
const etiqueta = siguiente?.getAttribute('aria-label');
const previo = store.olvidarDuracion(k);
const enfocar = () => {
const igual = etiqueta && [...el.querySelectorAll('.lista-aprendido button')].find(b => b.getAttribute('aria-label') === etiqueta);
const destino = igual || el.querySelector('#tit-aprendido');
if (destino) { try { destino.focus({ preventScroll: true }); } catch {} } else devolverFoco(null);
};
enfocar();
ctx.avisar(`Olvidé cuánto tardas en ${plural(k).toLowerCase()}`, { accion: 'Deshacer', ms: 8000, alAccion: () => { store.restaurarDuracion(k, previo); ctx.avisar('Lo recuerdo otra vez'); } });
};
const ventanas = Array.isArray(s.protectedWindows) ? s.protectedWindows : [];
const ponerVentanas = lista => set({ protectedWindows: lista });
const cambiarVentana = (i, cambio) => ponerVentanas(ventanas.map((w, j) => (j === i ? { ...w, ...cambio } : w)));
const quitarVentana = i => {
const quitada = ventanas[i];
const nombre = quitada?.label || `${quitada?.start}–${quitada?.end}`;
ponerVentanas(ventanas.filter((_, j) => j !== i));
borradores.clear();
el.querySelector('#tit-protegidos')?.focus({ preventScroll: true });
ctx.avisar(`Quitaste ${nombre}`, { accion: 'Deshacer', ms: 8000, alAccion: () => {
const ahora = store.getState().settings.protectedWindows || [];
ponerVentanas([...ahora.slice(0, i), quitada, ...ahora.slice(i)]);
} });
};
const agregarVentana = () => {
ponerVentanas([...ventanas, { label: '', days: [1, 2, 3, 4, 5, 6, 7], start: '13:00', end: '14:00' }]);
const nuevo = [...el.querySelectorAll('.protegido input[type="text"]')].at(-1);
nuevo?.focus({ preventScroll: true }); nuevo?.scrollIntoView({ block: 'center' });
};
const horaDe = (etq, aria, valor, alCambiar) => h('label', { class: 'campo' }, h('span', { text: etq }),
h('input', { type: 'time', class: 'entrada', value: valor, 'aria-label': aria, onchange: e => e.target.value && alCambiar(e.target.value) }));
const tarjetaVentana = (w, i) => {
const nombre = `Horario protegido ${i + 1}`;
const dias = Array.isArray(w.days) && w.days.length ? w.days : DIAS.map(([n]) => n);
return h('li', { class: 'protegido', 'aria-label': nombre },
h('label', { class: 'campo' }, h('span', { text: 'Nombre (opcional)' }),
h('input', { type: 'text', class: 'entrada', maxlength: 40, 'aria-label': `Nombre (opcional) de ${nombre}`, value: borradores.get(i) ?? (w.label || ''), placeholder: 'Comida, gimnasio, familia…', autocomplete: 'off',
oninput: e => borradores.set(i, e.target.value),
onchange: e => { borradores.delete(i); cambiarVentana(i, { label: e.target.value.trim().slice(0, 40) }); } })),
h('div', { class: 'dos' },
horaDe('Empieza', `Empieza ${nombre}`, w.start || '13:00', v => cambiarVentana(i, { start: v })),
horaDe('Termina', `Termina ${nombre}`, w.end || '14:00', v => cambiarVentana(i, { end: v }))),
h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Días' }),
h('div', { class: 'chips', role: 'group', 'aria-label': `Días de ${nombre}` }, DIAS.map(([n, l]) => h('button', { type: 'button', class: 'chip-opcion', 'aria-pressed': String(dias.includes(n)), 'aria-label': `${NOMBRE_DIA[n]} en ${nombre}`, onclick: () => {
const d = dias.includes(n) ? dias.filter(x => x !== n) : [...dias, n].sort();
if (!d.length) { ctx.avisar('Deja al menos un día (o quita el horario)'); return; }
cambiarVentana(i, { days: d });
} }, l)))),
(w.end && w.start && w.end < w.start) ? h('p', { class: 'suave', text: 'Cruza la medianoche: termina al día siguiente.' }) : null,
(w.start || '13:00') === (w.end || '14:00') ? h('p', { class: 'nota-ajuste', role: 'note', text: 'Empieza y termina a la misma hora: no protege nada.' }) : null,
h('button', { type: 'button', class: 'btn btn-chico', 'aria-label': `Quitar ${w.label || nombre}`, onclick: () => quitarVentana(i) }, icono('basura'), 'Quitar'));
};
const llamadas = Array.isArray(s.callWindow) && s.callWindow.length === 2 ? s.callWindow : HORARIO_LLAMADAS;
const llamadasVacias = s.callWindow !== null && String(llamadas[0]) >= String(llamadas[1]);
const efectivo = validCallWindow(s);
const instalarBtn = h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: async () => { if (await instalar()) ctx.avisar('Instalada'); } }, icono('descargar'), 'Instalar en el teléfono');
const estadoInstalar = h('p', { class: 'suave' });
const pintarInstalar = () => {
instalarBtn.hidden = !puedeInstalar();
estadoInstalar.textContent = instalada() ? 'Ya está instalada.' : puedeInstalar() ? '' : 'En Chrome: menú ⋮ → "Agregar a la pantalla principal".';
};
pintarInstalar();
const estadoDatos = h('p', { class: 'suave', text: 'Revisando…' });
Promise.all([persist(), estimate()]).then(([p, e]) => {
estadoDatos.textContent = `${p ? 'Tus datos están protegidos contra la limpieza del navegador.' : 'El navegador podría borrar tus datos si le falta espacio: guarda un respaldo de vez en cuando.'} Usas ${Math.round((e.usage || 0) / 1024)} KB.`;
});
const archivo = campoCargar(ctx);
const btnPrevio = h('button', { type: 'button', class: 'btn btn-ancho', hidden: true, onclick: () => {
const hoja = ctx.abrirHoja({
titulo: '¿Volver a lo de antes?',
cuerpo: [h('p', { text: 'Regresa tus datos a como estaban antes de cargar el último respaldo. Lo de ahora queda guardado por si te arrepientes.' })],
pie: [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: async ev => {
ev.currentTarget.disabled = true;
try { await store.restaurarPrevio(); hoja.cerrar(); ctx.avisar('Listo, volviste a lo de antes'); }
catch (err) { hoja.cerrar(); ctx.avisar(`No se pudo. Tus datos siguen igual. (${err.message || 'error'})`, { ms: 7000, tipo: 'error' }); }
} }, 'Volver'),
],
});
} }, icono('saltar'), 'Volver a lo de antes del respaldo');
if (typeof store.hayRespaldoPrevio === 'function') store.hayRespaldoPrevio().then(si => { btnPrevio.hidden = !si; }).catch(() => {});
el.append(
h('header', { class: 'cab-pantalla fila entre' }, h('h1', { text: 'Ajustes' }), h('a', { href: '#ahora', class: 'btn btn-chico', onclick: e => { e.preventDefault(); ctx.navegar('ahora'); } }, 'Listo')),
recordatorio, ranuraNovedad,
h('p', { class: 'ajustes-grupo', text: 'Lo más usado' }),
seccionId('tit-apariencia', 'Apariencia',
h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Tema de color' }),
comoRadios(h('div', { class: 'temas' }, TEMAS.map(t => h('button', {
type: 'button', class: 'tema-opcion', dataset: { tema: t.id, k: t.id }, 'aria-pressed': String(temaValido(s.palette) === t.id), onclick: () => set({ palette: t.id }) },
h('span', { class: 'muestra', 'aria-hidden': 'true' },
h('span', { class: 'muestra-ficha', dataset: { area: 'escuela' } }, h('i'), h('i', { class: 'corta' }), h('i', { class: 'm-hecho' })),
h('span', { class: 'muestra-barra' }, h('i', { class: 'm-activa' }), h('i'), h('i', { class: 'm-mas' }), h('i'), h('i'))),
h('span', { class: 'tema-txt' }, h('b', { text: t.nombre }), h('span', { class: 'suave', text: t.desc })),
h('span', { class: 'tema-marca', 'aria-hidden': 'true' }, icono('check'))))), 'Tema de color')),
opciones('Modo', [['auto', 'Como el teléfono'], ['oscuro', 'Oscuro'], ['claro', 'Claro']], s.theme, k => set({ theme: k })),
opciones('Tamaño de letra', TAMANOS, tamanoDe(s), k => set({ textSize: k, largeText: k !== 'normal' })),
interruptor('Animaciones', s.motion !== 'off', v => set({ motion: v ? 'auto' : 'off' })),
interruptor('Sonidos', s.sounds, v => { set({ sounds: v }); if (v) { activarSonidos(true); sonar('logro'); } })),
google.seccion(),
seccionAvisos(ctx, seccionId, () => repintarConFoco(el, pintar)),
seccionId('tit-datos', 'Tus datos',
h('p', { class: 'suave', text: 'Todo vive solo en este teléfono. Haz un respaldo de vez en cuando.' }),
estadoDatos,
h('div', { class: 'pila' },
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => abrirGuardarRespaldo(ctx, v => { ultimoRespaldo = v; ponerEstados(); }) }, icono('descargar'), 'Guardar respaldo'),
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => archivo.click() }, icono('pegar'), 'Cargar respaldo'), archivo, btnPrevio,
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => abrirExportarCsv(ctx) }, icono('grafica'), 'Exportar a hoja de cálculo (CSV)'))),
seccionId('tit-claude', 'Claude',
h('p', { class: 'suave', text: 'Pide tu plan en un chat de Claude y tráelo con un toque.' }),
h('div', { class: 'pila' },
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => copiarInstrucciones(ctx) }, icono('claude'), 'Copiar instrucciones para Claude'),
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => abrirImportar(ctx, '') }, icono('pegar'), 'Pegar plan de Claude'),
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => copiarMiDia(ctx) }, icono('copiar'), 'Copiar mi día')),
h('label', { class: 'campo' }, h('span', { text: 'Dirección de la app (para los enlaces)' }),
h('input', { class: 'entrada', type: 'url', value: s.baseUrl || '', placeholder: baseDeLaApp({}), onchange: e => set({ baseUrl: e.target.value.trim() }) }))),
seccionId('tit-ayuda', 'Ayuda',
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => abrirTutorial(ctx) }, icono('play'), 'Ver el tutorial otra vez')),
h('p', { class: 'ajustes-grupo', text: 'Más ajustes' }),
seccionId('tit-meta', 'Meta de la semana',
opciones('Días con avance (de 7)', [3, 4, 5, 6, 7].map(n => [n, String(n)]), s.weeklyGoal?.days ?? META_SEMANAL.days, k => set({ weeklyGoal: { ...(s.weeklyGoal || META_SEMANAL), days: Number(k) } })),
opciones('Tareas hechas en la semana', [10, 15, 20, 25, 30, 40].map(n => [n, String(n)]), s.weeklyGoal?.tasks ?? META_SEMANAL.tasks, k => set({ weeklyGoal: { ...(s.weeklyGoal || META_SEMANAL), tasks: Number(k) } }))),
seccionId('tit-horario', 'Mi horario',
h('p', { class: 'suave', text: 'Punto de partida deducido de tu semana. Cámbialo cuando quieras.' }),
h('div', { class: 'dos' }, hora('Me despierto', s.wake, v => horario({ wake: v })), hora('Me duermo', s.bedtime, v => horario({ bedtime: v }))),
notaHorario ? h('p', { class: 'nota-ajuste', role: 'note', text: notaHorario }) : null,
h('label', { class: 'campo campo-finde' }, h('span', { text: 'Fin de semana empiezo' }),
h('input', { type: 'time', class: 'entrada', value: finde, 'aria-describedby': 'pista-finde', onchange: e => { const v = horaValida(e.target.value); if (v) set({ wakeFinde: v }); } })),
h('p', { class: 'suave pista-campo', id: 'pista-finde', text: 'Sáb. y dom., nada antes de esa hora (lo fijo, sí).' }),
h('div', { class: 'dos' },
hora('Escuela empieza', s.school.start, v => horario({ blocks: { manana: [s.blocks.manana[0], v], escuela: [v, s.blocks.escuela[1]] } }, { school: { ...s.school, start: v } })),
hora('Escuela termina', s.school.end, v => horario({ blocks: { escuela: [s.blocks.escuela[0], v], tarde: [v, s.blocks.tarde[1]] } }, { school: { ...s.school, end: v } }))),
opciones('Margen antes de la escuela', margenes.map(m => [m, m ? `${m} min` : 'Sin margen']), margen, k => { const v = margenValido(k); if (v !== null) set({ margenEscuela: v }); }),
h('p', { class: 'suave pista-campo', text: 'Lo de la mañana acaba antes, para el traslado.' }),
h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Días de escuela' }),
h('div', { class: 'chips', role: 'group', 'aria-label': 'Días de escuela' }, DIAS.map(([n, l]) => h('button', { type: 'button', class: 'chip-opcion', 'aria-pressed': String(s.school.days.includes(n)), 'aria-label': NOMBRE_DIA[n], onclick: () => {
const d = s.school.days.includes(n) ? s.school.days.filter(x => x !== n) : [...s.school.days, n].sort();
set({ school: { ...s.school, days: d } });
} }, l)))),
h('div', { class: 'campo', id: 'campo-sin-escuela' }, h('h3', { class: 'etiqueta', id: 'tit-sin-escuela', tabindex: '-1', text: 'Días sin escuela' }), ...listaDiasSinEscuela(ctx, s)),
hora('La tarde termina (empieza la noche)', s.blocks.tarde[1], v => horario({ blocks: { tarde: [s.blocks.tarde[0], v], noche: [v, s.blocks.noche[1]] } })),
h('div', { class: 'campo', id: 'campo-descanso' }, h('span', { class: 'etiqueta', text: 'Días de descanso' }),
h('div', { class: 'chips', role: 'group', 'aria-label': 'Días de descanso' }, DIAS.map(([n, l]) => h('button', { type: 'button', class: 'chip-opcion', 'aria-pressed': String(libres.includes(n)), 'aria-label': `${NOMBRE_DIA[n]}, día de descanso`, onclick: () => {
const antes = libres, nuevos = alternarDiaDescanso(s, n), nombre = NOMBRE_DIA[n].toLowerCase();
set({ diasDescanso: nuevos });
ctx.avisar(nuevos.includes(n) ? `El ${nombre} es día de descanso` : `El ${nombre} ya no es día de descanso`, { accion: 'Deshacer', alAccion: () => set({ diasDescanso: antes }) });
} }, l)))),
h('p', { class: 'suave', text: 'En tus días de descanso solo te propongo lo personal y lo que tiene hora.' })),
seccionId('tit-protegidos', 'Horarios protegidos',
h('p', { class: 'suave', text: 'Ratos que son tuyos (comer, familia, descanso). No te pongo nada ahí y "Tengo un rato" no los cuenta como libres.' }),
ventanas.length ? h('ul', { class: 'lista-protegidos' }, ventanas.map(tarjetaVentana)) : vacio({ ilustracion: 'reloj', texto: 'Aún no tienes horarios protegidos.', compacto: true }),
h('button', { type: 'button', class: 'btn btn-ancho btn-agregar-protegido', onclick: agregarVentana }, icono('mas'), 'Agregar horario protegido')),
seccionId('tit-llamadas', 'Horario de llamadas',
h('p', { class: 'suave', text: 'Las llamadas te las sugiero solo dentro de este horario.' }),
h('div', { class: 'dos' },
hora('Desde', llamadas[0], v => set({ callWindow: [v, llamadas[1]] })),
hora('Hasta', llamadas[1], v => set({ callWindow: [llamadas[0], v] }))),
llamadasVacias && efectivo ? h('p', { class: 'nota-ajuste', role: 'note', text: `Así no queda ninguna hora para llamar; uso ${efectivo[0]}–${efectivo[1]} mientras tanto.` }) : null),
seccionId('tit-prioridad', 'Cuando no alcanza el tiempo',
h('p', { class: 'suave', text: 'Lo primero de esta lista va antes en Ahora. Cambia el orden con las flechas. Lo que tiene hora fija va siempre primero, y lo que vence hoy se adelanta.' }),
h('ol', { class: 'lista-prio' }, prio.map((p, i) => h('li', {},
h('span', { class: 'prio-num', text: String(i + 1) }), h('span', { class: 'prio-nombre', text: nombrePrio(p) }),
h('button', { type: 'button', class: 'btn btn-icono btn-chico', 'aria-label': `Subir ${nombrePrio(p)}`, disabled: i === 0, onclick: () => mover(i, -1) }, icono('arriba')),
h('button', { type: 'button', class: 'btn btn-icono btn-chico', 'aria-label': `Bajar ${nombrePrio(p)}`, disabled: i === prio.length - 1, onclick: () => mover(i, 1) }, icono('abajo')))))),
seccionId('tit-duracion', 'Duración normal por tipo',
h('div', { class: 'rejilla-dur' }, Object.entries(KIND_LABELS).map(([k, n]) => h('label', { class: 'campo' }, h('span', { text: `${n} (min)` }),
h('input', { type: 'number', class: 'entrada', min: 1, max: 600, inputmode: 'numeric', value: s.defaultDurations[k], onchange: e => { const v = Math.min(600, Math.max(1, +e.target.value || 15)); set({ defaultDurations: { ...s.defaultDurations, [k]: v } }); } }))))),
seccionId('tit-aprendido', 'Lo que he aprendido',
aprendidos.length ? h('ul', { class: 'lista-aprendido' }, aprendidos.map(([k, a]) => h('li', {},
h('span', { class: 'aprendido-txt' }, h('b', { text: `${plural(k)}: ` }), `~${duracion(minAprendido(k, a))} `, h('span', { class: 'suave', text: `(${a.n} ${a.n === 1 ? 'vez' : 'veces'})` })),
h('button', { type: 'button', class: 'btn btn-chico', 'aria-label': `Olvidar ${plural(k).toLowerCase()}`, onclick: e => olvidar(k, e.currentTarget) }, 'Olvidar'))))
: h('p', { text: 'Aún estoy aprendiendo cuánto tardas.' }),
h('p', { class: 'suave', text: 'Lo mido cuando tocas Empezar y luego Hecho. Con eso te sugiero cuánto dura algo nuevo.' })),
seccionId('tit-instalar', 'Instalar', instalarBtn, estadoInstalar),
h('p', { class: 'suave version', text: `Mi Día ${VERSION}` }));
el.querySelectorAll('section.seccion-ajustes').forEach(plegar);
ponerEstados();
pintarNovedad();
quitarInstalar?.(); quitarInstalar = alCambiarInstalacion(pintarInstalar);
}
let quitarInstalar = null;
const recordatorio = recordatorioRespaldo(ctx, { alGuardar: v => { ultimoRespaldo = v; ponerEstados(); } });
pintar();
const destino = DESTINOS[ctx.sub];
if (destino) setTimeout(() => { irA(destino); if (ctx.sub === 'sinescuela') enfocarTituloSinEscuela(); }, 0);
if (ctx.sub === 'google' && ctx.consulta) { reemplazarRuta('ajustes/google'); setTimeout(() => google.ofrecerCliente(ctx.consulta), 50); }
const quitar = store.subscribe((_, c) => { if (c.tipo === 'ajustes' || c.tipo === 'importado' || c.tipo === 'duraciones') repintarConFoco(el, pintar); });
const quitarEstados = [alCambiarSync(ponerEstados), ctx.alTic(ponerEstados)];
return () => { quitar(); quitarInstalar?.(); google.desmontar(); quitarEstados.forEach(f => f()); };
}
const seccionId = (id, titulo, ...hijos) => h('section', { class: 'seccion-ajustes', 'aria-labelledby': id }, h('h2', { id, class: 'tit-seccion', tabindex: '-1', text: titulo }), ...hijos);

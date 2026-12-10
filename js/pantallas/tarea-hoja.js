import { h, icono, vaciar, comoRadios, marcarRadio, errorEnCampo } from '../ui/dom.js';
import { AREA_LABELS as AREAS, KIND_LABELS as KINDS, LIMITES, IEP_TIPO_LABELS, esImportante, importanteAuto } from '../core/modelo.js';
import { duracion, duracionQueFalta, conAvance, nombreArea, nombreTipo, horaDe } from '../ui/componentes/tarea.js';
import { terminarTarea } from '../ui/juego.js';
import { learnedDuration, suggestDuration } from '../core/planner.js';
import { eventosConocidos } from '../core/areas.js';
import { entregasEstudios, fechaEntrega } from '../core/estudios.js';
import { labelDay } from '../core/tiempo.js';
import { textoParaManana } from '../core/personal.js';
import { textoContacto, textoEvento, botonLlamar } from '../ui/componentes/contacto.js';
import { momentoAviso, textoAvisos, YA_PASO, HOY_PASO, MUY_PRONTO } from '../core/avisos.js';
import { estadoAvisos, comparteAvisos, COMPARTE_DIA } from '../core/sync.js';
import { colaSync } from '../data/sync-cola.js';
import { diasEsperando, textoEsperando } from '../core/estadisticas.js';
const DURACIONES = [5, 10, 15, 30, 45, 60, 90, 120];
const ESTADO_AVISOS = {
listo: () => 'Avisos: en Google, listos',
falta: () => 'Avisos: falta sincronizar con Google',
'sin-google': () => 'Avisos: solo con la app en pantalla (Google no conectado)',
area: t => `Avisos: solo con la app en pantalla (${AREAS[t.area] || 'esta área'} no sube a Google)`,
pasado: () => 'Avisos: ya no quedan por delante',
};
const zonaTel = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
function textosAvisos(store, t, enlace) {
const st = store.getState(), now = store.ahora(), hoy = store.hoyDe(now);
if (t.status === 'hecha' || t.status === 'saltada') return ['', ''];
const m = momentoAviso(t, st.settings, hoy, new Set(st.tasks.keys()));
if (!m) return ['Para avisarte, ponle un día, una hora fija o una fecha límite.', ''];
const o = { tareas: [...st.tasks.values()], ajustes: st.settings, enlace, zona: zonaTel(), hoy, ahoraMs: now.getTime() };
const txt = textoAvisos(m, hoy, o.ahoraMs);
if (txt === YA_PASO || txt === MUY_PRONTO) return [txt, ''];
if (txt === HOY_PASO(m.hora)) return [txt, '', true];
const junto = st.settings.sync?.conectado && comparteAvisos(t, o) ? ` ${COMPARTE_DIA}` : '';
return [txt + junto, enlace ? ESTADO_AVISOS[estadoAvisos(t, o)]?.(t) || '' : ''];
}
const leerEnlace = () => colaSync().leerEstado().then(e => e.enlaceAvisos || {}, () => ({}));
export function abrirTarea(ctx, id) {
const { store } = ctx;
const t = store.getState().tasks.get(id);
if (!t) return;
const hecha = t.status === 'hecha';
const lista = h('div', { class: 'pila' }, (t.steps || []).map((p, i) => {
const b = h('button', { type: 'button', class: 'paso' + (p.done ? ' hecho' : ''), 'aria-pressed': String(!!p.done), onclick: () => {
store.toggleStep(id, i); const ok = b.getAttribute('aria-pressed') !== 'true';
b.setAttribute('aria-pressed', String(ok)); b.classList.toggle('hecho', ok);
} }, h('span', { class: 'caja' }, icono('check')), h('span', { text: p.text }));
return b;
}));
const datos = [nombreArea(t.area), nombreTipo(t.kind), t.iep?.tipo && IEP_TIPO_LABELS[t.iep.tipo], t.iep?.estudiante, duracion(t.durationMin)].filter(Boolean);
if (conAvance(t, store.ahora())) datos.push(duracionQueFalta(t, store.getState().settings, store.ahora()));
if (horaDe(t)) datos.push((t.fixed ? 'fija a las ' : 'cerca de las ') + horaDe(t));
if (t.dueDate) datos.push('vence ' + t.dueDate.split('-').reverse().slice(0, 2).join('/'));
if (esImportante(t)) datos.push('importante');
const avisoQue = h('p', { class: 'suave pista-importante' }), avisoEstado = h('p', { class: 'suave pista-importante', role: 'status' });
const avisoHora = h('button', { type: 'button', class: 'btn btn-chico', hidden: true, onclick: () => abrirFormulario(ctx, { tarea: t, enfocar: 'hora' }) }, icono('reloj'), 'Ponerle hora');
const pintarAvisos = enlace => { const [a, b, hora] = textosAvisos(store, t, enlace); avisoQue.textContent = a; avisoEstado.textContent = b; avisoEstado.hidden = !b; avisoHora.hidden = !hora; };
const conAvisos = esImportante(t) && !hecha && t.status !== 'saltada';
const st = store.getState(), hoy = store.hoyDe(store.ahora());
const espera = conAvisos && textosAvisos(store, t, null)[0] === YA_PASO ? null : textoEsperando(diasEsperando(t, hoy, st.settings));
if (conAvisos) { pintarAvisos(null); leerEnlace().then(pintarAvisos); }
const hoja = ctx.abrirHoja({
titulo: t.title,
cuerpo: [
h('div', { dataset: { area: t.area } }, h('span', { class: 'chip chip-area' }, icono(t.kind || 'otro'), datos.join(' · '))),
espera ? h('p', { class: 'suave espera-tarea', text: `${espera} su momento.` }) : null,
conAvisos ? h('div', { class: 'avisos-tarea' }, avisoQue, avisoEstado, avisoHora) : null,
(t.steps || []).length ? lista : null,
[textoContacto(t), textoEvento(t), t.lugar && `En ${t.lugar}`].filter(Boolean).map(x => h('p', { class: 'dato-mdg', text: x })),
t.notes ? h('p', { class: 'nota-tarea', text: t.notes }) : null,
h('div', { class: 'chips' },
hecha ? null : botonLlamar(t, { clase: 'chip-opcion' }),
!hecha && t.status !== 'en_curso' ? h('button', { type: 'button', class: 'chip-opcion', onclick: () => { store.startTask(id); hoja.cerrar(); ctx.avisar('Empezaste. Mido cuánto tardas.'); } }, icono('play'), 'Empezar') : null,
!hecha && !t.recurrence ? h('button', { type: 'button', class: 'chip-opcion', onclick: () => { store.moveToTomorrow(id); hoja.cerrar(); ctx.avisar(`Pasa ${textoParaManana(store.getState().tasks.get(id)?.day, store.hoyDe(store.ahora()))}`); } }, icono('saltar'), 'Para mañana') : null,
h('button', { type: 'button', class: 'chip-opcion', onclick: () => abrirFormulario(ctx, { tarea: t }) }, icono('lapiz'), 'Editar'),
h('button', { type: 'button', class: 'chip-opcion', onclick: () => {
const borrada = store.deleteTask(id); hoja.cerrar();
ctx.avisar('Borrada', { accion: 'Deshacer', alAccion: () => store.restoreTask(borrada) });
} }, icono('basura'), 'Borrar')),
],
pie: hecha ? [h('button', { type: 'button', class: 'btn', onclick: () => { store.undoComplete({ ...t, status: 'pendiente', doneAt: null, muestra: t.actualMin && t.kind ? { kind: t.kind, min: t.actualMin } : null }); hoja.cerrar(); } }, 'Marcar como no hecha')]
: [h('button', { type: 'button', class: 'btn btn-tinta', onclick: e => { const b = e.currentTarget; if (b.disabled) return; b.disabled = true; terminarTarea(ctx, id, b, { alCerrar: () => hoja.cerrar() }); } }, icono('check'), 'Hecho')],
});
}
const PASOS_IEP = ['Borrador', 'Junta', 'Finalizar'];
export function abrirFormulario(ctx, { tarea, nota, area, kind, texto, titulo: sugerido, day, curso, paraEntrega,
contacto, evento, dueDate, hora: horaDada, durationMin, estudiante, enfocar, notas: notasDadas, alGuardar } = {}) {
const { store } = ctx;
const st = store.getState();
const hoy = store.hoyDe(store.ahora());
const man = store.sumarDias(hoy, 1);
const areaDada = AREAS[area] ? area : null, kindDado = KINDS[kind] ? kind : null;
const durDada = Number.isInteger(durationMin) && durationMin >= 1 && durationMin <= 600 ? durationMin : null;
const v = {
title: tarea?.title || nota?.text || texto || sugerido || '',
area: tarea?.area || areaDada || 'personal',
kind: tarea?.kind || kindDado || 'otro',
durationMin: tarea?.durationMin || durDada,
day: tarea ? tarea.day : day !== undefined ? day : hoy,
hora: tarea ? horaDe(tarea) : (typeof horaDada === 'string' && /^\d\d:\d\d$/.test(horaDada) ? horaDada : ''),
fixed: tarea?.fixed || false,
dueDate: tarea?.dueDate || (typeof dueDate === 'string' ? dueDate : ''),
steps: (tarea?.steps || []).map(s => s.text).join('\n'),
repite: tarea?.recurrence ? (tarea.recurrence.freq === 'diaria' ? 'diaria' : 'semana') : 'no',
ev: tarea?.evento?.id || (typeof evento === 'string' ? evento : evento?.id) || '',
iepTipo: tarea?.iep?.tipo || '',
curso: tarea?.curso || curso || '',
para: tarea?.paraEntrega || paraEntrega || '',
importante: typeof tarea?.importante === 'boolean' ? tarea.importante : undefined,
};
const nuevaLlamada = !tarea && !v.title && v.area === 'mdg' && v.kind === 'llamada';
const alDia = enfocar === 'dia', alHora = enfocar === 'hora';
const titulo = h('input', { class: 'entrada entrada-grande', id: 'f-titulo', maxlength: 120, value: v.title, autofocus: !nuevaLlamada && !alDia && !alHora, placeholder: '¿Qué hay que hacer?', autocomplete: 'off', 'aria-required': 'true' });
const marcar = (cont, valor) => marcarRadio(cont, valor);
const grupo = (nombre, opciones, valor, alElegir, conArea) => {
const cont = h('div', { class: 'chips' });
cont.append(...opciones.map(([k, txt, ico]) => h('button', { type: 'button', class: 'chip-opcion', dataset: conArea ? { area: k, k } : { k }, 'aria-pressed': String(k === valor()),
onclick: () => { alElegir(k); marcar(cont, k); } }, ico ? icono(ico) : null, txt)));
return comoRadios(cont, nombre);
};
const compactos = (nombre, opciones, valor, alElegir, visibles) => {
const cont = h('div', { class: 'chips' });
const radios = h('div', { class: 'chips-radios' });
let todas = false;
cont.repintar = () => {
const ops = opciones();
const vis = todas ? ops : visibles(ops);
const ver = vis.length >= ops.length - 1 ? ops : vis;
const botones = ver.map(([k, txt]) => h('button', { type: 'button', class: 'chip-opcion', dataset: { k: String(k) }, 'aria-pressed': String(k === valor()),
onclick: () => { alElegir(k); marcar(radios, valor()); } }, txt));
vaciar(radios).append(...botones);
comoRadios(radios, nombre);
const mas = ver.length < ops.length ? h('button', { type: 'button', class: 'chip-opcion', 'aria-label': `Más: ${nombre.toLowerCase()}`, onclick: () => {
const primera = ops.find(o => !ver.includes(o));
todas = true; cont.repintar();
cont.querySelector(`button[data-k="${CSS.escape(String(primera?.[0]))}"]`)?.focus();
} }, 'Más') : null;
vaciar(cont).append(radios, mas || '');
};
cont.repintar();
return cont;
};
let areaTocada = !!tarea || !!areaDada;
const areas = grupo('Área', Object.entries(AREAS).map(([k, n]) => [k, n, k]), () => v.area, k => { v.area = k; areaTocada = true; pintarExtras(); }, true);
const sugerida = k => { const m = Math.round(Number(suggestDuration(st, k))); return m >= 1 && m <= 600 ? m : (st.settings.defaultDurations[k] || 15); };
const ponerArea = k => { v.area = k; marcar(areas, k); };
const tipos = grupo('Tipo', Object.entries(KINDS).map(([k, n]) => [k, n, k]), () => v.kind, k => {
v.kind = k; if (!durTocada) { v.durationMin = sugerida(k); dur.repintar(); } pintarAprendido();
if (!areaTocada && (k === 'iep' || k === 'reporte') && v.area !== 'escuela') ponerArea('escuela');
if (!areaTocada && k === 'estudio' && v.area !== 'estudios') ponerArea('estudios');
pintarExtras();
try { campoDur.scrollIntoView({ block: 'nearest' }); } catch { campoDur.scrollIntoView(false); }
});
const elegirArea = h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Área' }), areas);
const elegirTipo = h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Tipo' }), tipos);
const areaOculta = !!(tarea || areaDada), tipoOculto = !!(tarea || kindDado);
elegirArea.hidden = areaOculta; elegirTipo.hidden = tipoOculto;
const resumenTxt = h('span');
const resumenIco = h('span', { class: 'chip chip-area' });
const btnCambiar = h('button', { type: 'button', class: 'btn btn-chico btn-plano', onclick: () => {
elegirArea.hidden = false; elegirTipo.hidden = false; resumen.hidden = true;
(areas.querySelector('[aria-checked="true"]') || areas.querySelector('button'))?.focus();
} }, 'Cambiar');
const resumen = h('div', { class: 'fila entre', hidden: !(areaOculta || tipoOculto) }, resumenIco, btnCambiar);
function pintarResumen() {
const partes = [areaOculta && AREAS[v.area], tipoOculto && KINDS[v.kind]].filter(Boolean);
resumenTxt.textContent = partes.join(' · ');
resumen.dataset.area = v.area;
vaciar(resumenIco).append(icono(tipoOculto ? v.kind : v.area), resumenTxt);
btnCambiar.setAttribute('aria-label', `Cambiar ${areaOculta && tipoOculto ? 'área y tipo' : areaOculta ? 'área' : 'tipo'} (ahora ${partes.join(', ')})`);
}
let durTocada = !!tarea || !!durDada;
if (!v.durationMin) v.durationMin = sugerida(v.kind);
const dur = compactos('Duración', () => [...new Set([...DURACIONES, v.durationMin].filter(Boolean))].sort((a, b) => a - b).map(m => [m, duracion(m)]),
() => v.durationMin, m => { v.durationMin = m; durTocada = true; pintarImportante(); },
ops => { const i = Math.max(0, ops.findIndex(o => o[0] === v.durationMin)); const d = Math.min(Math.max(0, i - 1), Math.max(0, ops.length - 3)); return ops.slice(d, d + 3); });
const aprendido = h('p', { class: 'suave pista-aprendida', 'aria-live': 'polite' });
function pintarAprendido() {
const a = learnedDuration(st, v.kind);
aprendido.textContent = a && a.avgMin && !a.olvidado ? `Sueles tardar ~${duracion(sugerida(v.kind))}` : '';
aprendido.hidden = !aprendido.textContent;
}
pintarAprendido();
const campoDur = h('div', { class: 'campo campo-dur' }, h('span', { class: 'etiqueta', text: 'Cuánto dura' }), aprendido, dur);
const diaSel = grupo('Día', [[hoy, 'Hoy'], [man, 'Mañana'], ['', 'Sin día']], () => (v.day ?? ''), k => { v.day = k || null; fechaOtra.value = ''; pintarImportante(); });
const fechaOtra = h('input', { type: 'date', class: 'entrada', 'aria-label': 'Otra fecha', autofocus: alDia, value: v.day && v.day !== hoy && v.day !== man ? v.day : '', onchange: e => { if (e.target.value) { v.day = e.target.value; marcarRadio(diaSel, null); pintarImportante(); } } });
const hora = h('input', { type: 'time', class: 'entrada', value: v.hora, 'aria-label': 'Hora' });
const fija = h('input', { type: 'checkbox', checked: v.fixed, id: 'f-fija' });
const vence = h('input', { type: 'date', class: 'entrada', value: v.dueDate });
const venceTxt = h('span', { text: 'Vence' });
const campoVence = h('label', { class: 'campo' }, venceTxt, vence);
const pasos = h('textarea', { class: 'entrada', placeholder: 'Un paso por línea', value: v.steps });
pasos.value = v.steps;
const campoPasos = h('label', { class: 'campo' }, h('span', { text: 'Pasos exactos (uno por línea, hasta 20)' }), pasos);
const notasIni = tarea ? tarea.notes || '' : String(notasDadas || '');
const notas = h('textarea', { class: 'entrada', rows: 3, maxlength: LIMITES.notas, placeholder: 'Enlaces o detalles', value: notasIni });
notas.value = notasIni;
const campoNotas = h('label', { class: 'campo' }, h('span', { text: 'Notas' }), notas);
const autoImp = () => importanteAuto({ area: v.area, kind: v.kind, day: v.day, dueDate: vence.value || null, evento: v.area === 'mdg' && v.ev ? { fecha: evFecha.value || null } : null });
const efImp = () => (typeof v.importante === 'boolean' ? v.importante : autoImp());
const pistaImp = h('p', { class: 'suave pista-importante', id: 'f-pista-imp' });
const estadoImp = h('p', { class: 'suave pista-importante' });
const ponerHora = () => { masOpciones.open = true; fija.checked = true; pintarImportante(); hora.focus(); };
const btnHora = h('button', { type: 'button', class: 'btn btn-chico', hidden: true, onclick: ponerHora }, icono('reloj'), 'Ponerle hora');
let enlace = null;
const btnImp = h('button', { type: 'button', class: 'chip-opcion chip-importante', 'aria-describedby': 'f-pista-imp', onclick: () => {
const nuevo = !efImp(); v.importante = nuevo === autoImp() ? undefined : nuevo; pintarImportante();
} }, icono('estrella'), 'Importante');
const borrador = () => {
const day = v.day || null, start = hora.value && day ? `${day}T${hora.value}` : null;
return { ...(tarea || { id: 'nueva', status: 'pendiente' }), title: titulo.value, area: v.area, kind: v.kind, durationMin: v.durationMin, day, start,
fixed: !!(fija.checked && start), dueDate: vence.value || null, importante: efImp(), evento: v.area === 'mdg' && v.ev ? { fecha: evFecha.value || null } : null,
recurrence: v.repite === 'diaria' ? { freq: 'diaria', days: [], until: null } : v.repite === 'semana' ? { freq: 'semanal', days: [1, 2, 3, 4, 5], until: null } : null };
};
function pintarImportante() {
const si = efImp();
btnImp.setAttribute('aria-pressed', String(si));
const [que, estado, sinHora] = si ? textosAvisos(store, borrador(), enlace) : ['', ''];
pistaImp.textContent = que + (si && typeof v.importante !== 'boolean' ? ' Se marcó solo por su tipo.' : '');
pistaImp.hidden = !si;
estadoImp.textContent = estado; estadoImp.hidden = !estado;
btnHora.hidden = !sinHora || (fija.checked && !!hora.value);
}
const campoImp = h('div', { class: 'campo' }, h('div', { class: 'chips' }, btnImp), pistaImp, estadoImp, btnHora);
vence.addEventListener('change', () => pintarImportante());
hora.addEventListener('change', () => pintarImportante());
fija.addEventListener('change', () => pintarImportante());
leerEnlace().then(e => { enlace = e; if (campoImp.isConnected) pintarImportante(); });
const repite = grupo('Se repite', [['no', 'No'], ['diaria', 'Diario'], ['semana', 'Lun a vie']], () => v.repite, k => { v.repite = k; pintarImportante(); });
const entrada = (props, valor) => { const x = h('input', { class: 'entrada', autocomplete: 'off', ...props }); x.value = valor || ''; return x; };
const cNombre = entrada({ maxlength: LIMITES.nombre, placeholder: 'Nombre', autofocus: nuevaLlamada && !alDia, oninput: () => refrescarTitulo() }, tarea?.contacto?.nombre ?? contacto?.nombre);
const cTel = entrada({ type: 'tel', inputmode: 'tel', maxlength: LIMITES.telefono, placeholder: 'Ej. 555-0100' }, tarea?.contacto?.telefono ?? contacto?.telefono);
const lugar = entrada({ maxlength: LIMITES.lugar, placeholder: 'Ej. Café del centro' }, tarea?.lugar);
const eventos = eventosConocidos(st, hoy);
if (tarea?.evento && !eventos.some(e => e.id === tarea.evento.id)) eventos.unshift(tarea.evento);
if (v.ev && !eventos.some(e => e.id === v.ev)) v.ev = '';
const evNombre = entrada({ maxlength: LIMITES.nombre, placeholder: 'Ej. Boda de ejemplo', oninput: () => refrescarTitulo() });
const evFecha = entrada({ type: 'date', onchange: () => pintarImportante() });
const evLugar = entrada({ maxlength: LIMITES.lugar, placeholder: 'Salón o ciudad' });
const evCampos = h('div', { class: 'pila' },
h('label', { class: 'campo' }, h('span', { text: 'Nombre del evento' }), evNombre),
h('label', { class: 'campo' }, h('span', { text: 'Fecha del evento' }), evFecha),
h('label', { class: 'campo' }, h('span', { text: 'Lugar del evento' }), evLugar));
const llenarEv = () => { const e = eventos.find(x => x.id === v.ev); evNombre.value = e?.nombre || ''; evFecha.value = e?.fecha || ''; evLugar.value = e?.lugar || ''; evCampos.hidden = !v.ev; };
const evSel = compactos('Evento', () => [['', 'Ninguno'], ...eventos.map(e => [e.id, e.nombre + (e.fecha ? ' · ' + labelDay(e.fecha) : '')]), ['nuevo', 'Nuevo evento']],
() => v.ev, k => { v.ev = k; llenarEv(); refrescarTitulo(); if (k === 'nuevo') evNombre.focus(); },
ops => ops.filter((o, i) => i <= 2 || o[0] === 'nuevo' || o[0] === v.ev));
llenarEv();
const campoLugar = h('label', { class: 'campo' }, h('span', { text: 'Dónde es la reunión' }), lugar);
const filaContacto = h('div', { class: 'dos' },
h('label', { class: 'campo' }, h('span', { text: 'Cliente' }), cNombre),
h('label', { class: 'campo' }, h('span', { text: 'Teléfono' }), cTel));
const campoEvento = h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Evento' }), evSel);
const tituloAuto = () => {
if (v.area !== 'mdg') return '';
if (v.kind === 'llamada' && cNombre.value.trim()) return `Llamar a ${cNombre.value.trim()}`.slice(0, 120);
if (v.kind === 'edicion' && v.ev && evNombre.value.trim()) return `Editar ${evNombre.value.trim()}`.slice(0, 120);
return '';
};
let autoTitulo = tarea && tarea.title === tituloAuto() ? tarea.title : '';
function refrescarTitulo() {
if (titulo.value.trim() && titulo.value !== autoTitulo) return;
autoTitulo = tituloAuto();
titulo.value = autoTitulo;
}
const cEst = entrada({ name: 'iep.estudiante', maxlength: LIMITES.estudiante || 40, placeholder: 'Iniciales o un apodo' }, tarea?.iep?.estudiante ?? estudiante);
const campoEstudiante = h('label', { class: 'campo' }, h('span', { text: 'Estudiante (opcional)' }), cEst);
const tiposIep = grupo('Tipo de IEP', [['', 'Sin tipo'], ...Object.entries(IEP_TIPO_LABELS)], () => v.iepTipo, k => { v.iepTipo = k; });
const campoIep = h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Tipo de IEP' }), tiposIep);
const btnPasosIep = h('button', { type: 'button', class: 'chip-opcion', onclick: () => {
if (!pasos.value.trim()) pasos.value = PASOS_IEP.join('\n');
masOpciones.open = true; filaPasosIep.hidden = true; ctx.avisar(`Pasos: ${PASOS_IEP.join(', ').toLowerCase()}`);
} }, icono('mas'), 'Pasos: borrador, junta, finalizar');
const filaPasosIep = h('div', { class: 'chips' }, btnPasosIep);
const cCurso = entrada({ maxlength: LIMITES.curso, placeholder: 'Ej. curso de doctorado' }, v.curso);
const campoCurso = h('label', { class: 'campo' }, h('span', { text: 'Curso (opcional)' }), cCurso);
const entregas = entregasEstudios(st, hoy).map(e => e.tarea);
const ligada = v.para && st.tasks.get(v.para);
if (ligada && !entregas.some(t => t.id === ligada.id)) entregas.unshift(ligada);
const paraSel = grupo('Para qué entrega', [['', 'Ninguna'], ...entregas.filter(t => t.id !== tarea?.id).slice(0, 8)
.map(t => [t.id, t.title + (fechaEntrega(t) ? ' · ' + labelDay(fechaEntrega(t)) : '')])], () => v.para, k => { v.para = k; });
const campoPara = h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Para qué entrega' }), paraSel);
const zona = h('div', { class: 'pila' });
const resumenMas = h('summary');
function pintarExtras() {
const k = v.kind, mdg = v.area === 'mdg', esc = v.area === 'escuela', est = v.area === 'estudios';
const conContacto = mdg && (k === 'llamada' || k === 'reunion');
const escolar = esc && (k === 'iep' || k === 'reporte'), entregaEst = est && k === 'entrega', edicionMdg = mdg && k === 'edicion';
const venceArriba = escolar || entregaEst || edicionMdg;
venceTxt.textContent = escolar && k === 'iep' ? 'Fecha límite del IEP' : venceArriba ? 'Fecha de entrega' : 'Vence';
const arriba = [];
if (conContacto) arriba.push(filaContacto);
if (k === 'reunion') arriba.push(campoLugar);
if (mdg) arriba.push(campoEvento, evCampos);
if (esc && k === 'iep') arriba.push(campoEstudiante, campoIep);
if (est) arriba.push(campoCurso);
if (venceArriba) arriba.push(campoVence);
if (est && k === 'estudio') arriba.push(campoPara);
if (esc && k === 'iep') { filaPasosIep.hidden = !!pasos.value.trim(); arriba.push(filaPasosIep); }
vaciar(zona).append(...arriba);
zona.hidden = !arriba.length;
if (!venceArriba) campoPasos.before(campoVence);
if (mdg && !conContacto) campoPasos.before(filaContacto);
else if (!conContacto) filaContacto.remove();
pintarImportante();
resumenMas.textContent = `Más opciones: hora, ${venceArriba ? '' : 'fecha límite, '}${mdg && !conContacto ? 'cliente, ' : ''}pasos, notas y repetir`;
titulo.placeholder = mdg && k === 'llamada' ? 'Se llena con el cliente' : mdg && k === 'edicion' ? 'Se llena con el evento' : '¿Qué hay que hacer?';
pintarResumen();
}
const masOpciones = h('details', { class: 'mas-opciones', open: !!(tarea && (v.hora || v.dueDate || v.steps || v.repite !== 'no')) || !!notasIni },
resumenMas,
h('label', { class: 'campo' }, h('span', { text: 'Hora' }), hora),
h('label', { class: 'interruptor' }, fija, h('span', { text: 'Hora fija: es un compromiso, no se mueve' })),
campoPasos,
campoNotas,
h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Se repite' }), repite));
pintarExtras();
if (!tarea) refrescarTitulo();
const hoja = ctx.abrirHoja({
titulo: tarea ? 'Editar' : 'Nueva tarea',
cuerpo: [
resumen,
h('label', { class: 'campo' }, h('span', { text: 'Qué' }), titulo),
elegirArea,
elegirTipo,
zona,
campoDur,
h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Cuándo' }), diaSel, fechaOtra),
campoImp,
masOpciones,
],
antesDeCerrar: () => {
if (guardado || !cambio()) return true;
ctx.avisar('Tienes cambios sin guardar', { accion: 'Descartar', alAccion: () => hoja.forzarCierre(), ms: 6000 });
return false;
},
conCambios: () => !guardado && cambio(),
pie: [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.forzarCierre() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: guardar }, 'Guardar'),
],
});
if (alDia) setTimeout(() => { if (fechaOtra.isConnected) fechaOtra.closest('.campo')?.scrollIntoView({ block: 'center' }); }, 280);
if (alHora) {
masOpciones.open = true; fija.checked = true; pintarImportante();
setTimeout(() => { if (hora.isConnected) { hora.focus({ preventScroll: true }); hora.closest('.campo')?.scrollIntoView({ block: 'center' }); } }, 280);
}
let guardado = false;
const foto = () => JSON.stringify([titulo.value, v.area, v.kind, v.durationMin, v.day, fechaOtra.value, hora.value, fija.checked, vence.value, pasos.value, v.repite,
cNombre.value, cTel.value, lugar.value, v.ev, evNombre.value, evFecha.value, evLugar.value, v.iepTipo, cEst.value, cCurso.value, v.para, v.importante ?? null, notas.value]);
const inicial = foto();
const traeTexto = !tarea && !!(texto || nota || notasDadas);
const cambio = () => traeTexto || foto() !== inicial;
function guardar() {
const title = (titulo.value.trim() || tituloAuto()).slice(0, 120);
if (!title) {
const llamada = v.area === 'mdg' && v.kind === 'llamada';
errorEnCampo(llamada && !cNombre.value.trim() ? cNombre : titulo, llamada ? 'Escribe a quién llamas o qué hay que hacer' : 'Escribe qué hay que hacer');
return;
}
const mdg = v.area === 'mdg';
if (mdg && v.ev && !evNombre.value.trim()) { errorEnCampo(evNombre, 'Escribe el nombre del evento'); return; }
const day = v.day || null;
const start = hora.value && day ? `${day}T${hora.value}` : null;
const est = cEst.value.trim().slice(0, LIMITES.estudiante || 40);
const iep = v.area === 'escuela' && v.kind === 'iep' && (v.iepTipo || est) ? { ...(v.iepTipo ? { tipo: v.iepTipo } : {}), ...(est ? { estudiante: est } : {}) } : null;
const cambios = {
title, area: v.area, kind: v.kind, durationMin: v.durationMin, day, start,
fixed: !!(fija.checked && start), dueDate: vence.value || null,
steps: pasos.value.split('\n').map(s => s.trim().slice(0, 120)).filter(Boolean).slice(0, 20).map((text, i) => ({ text, done: !!tarea?.steps?.[i]?.done && tarea.steps[i].text === text })),
contacto: mdg ? { nombre: cNombre.value, telefono: cTel.value } : null,
evento: mdg && v.ev ? { id: v.ev === 'nuevo' ? undefined : v.ev, nombre: evNombre.value, fecha: evFecha.value || null, lugar: evLugar.value } : null,
lugar: v.kind === 'reunion' ? lugar.value : null,
iep,
curso: v.area === 'estudios' ? cCurso.value : null,
paraEntrega: v.kind === 'estudio' && v.para ? v.para : null,
importante: v.importante,
notes: notas.value.trim() === notasIni.trim() ? notasIni : notas.value.trim(),
recurrence: v.repite === 'diaria' ? { freq: 'diaria', days: [], until: null } : v.repite === 'semana' ? { freq: 'semanal', days: [1, 2, 3, 4, 5], until: null } : null,
};
if (tarea) store.updateTask(tarea.id, cambios);
else if (nota) store.noteToTask(nota.id, cambios);
else store.addTask(cambios);
guardado = true;
hoja.cerrar();
ctx.avisar(tarea ? 'Guardado' : 'Agregada a tu día');
alGuardar?.();
}
}

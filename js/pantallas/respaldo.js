import { h, icono, errorEnCampo, movimientoReducido, comoRadios, marcarRadio } from '../ui/dom.js';
import * as storage from '../data/storage.js';
import { cifrar, descifrar, esCifrado } from '../core/cifrado.js';
import { csvTareas, csvTiempo, separadorDe, AVISO_CSV, NOTA_APOSTROFO } from '../core/csv.js';
import { recordatorioRespaldo as debeRecordar, posponerHasta, CLAVE_POSPUESTO } from '../core/ajustes.js';
const MIN_CLAVE = 6;
export const CLAVE_ULTIMO_RESPALDO = 'ultimo-respaldo';
export function textoUltimoRespaldo(reg, hoy) {
const dia = reg?.dia;
if (typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia) || typeof hoy !== 'string') return '';
const d = Math.round((Date.parse(`${hoy}T12:00Z`) - Date.parse(`${dia}T12:00Z`)) / 864e5);
if (!Number.isFinite(d) || d < 0) return '';
return `Último respaldo: ${d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`}`;
}
const MAX_ARCHIVO = 20 * 1024 * 1024;
function descargar(texto, nombre, tipo = 'application/json') {
const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
const a = h('a', { href: url, download: nombre });
document.body.append(a); a.click(); a.remove();
setTimeout(() => URL.revokeObjectURL(url), 5000);
}
let idsClave = 0;
function campoClave(etiqueta, { auto, alEnter, describe, mostrar = [] } = {}) {
const id = `clave-${++idsClave}`;
const campo = h('input', { type: 'password', class: 'entrada', id, autocomplete: auto, 'aria-labelledby': `${id}-etq`, 'aria-describedby': describe || null,
maxlength: 200, autocapitalize: 'off', spellcheck: 'false',
onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); alEnter?.(); } } });
const ver = h('button', { type: 'button', class: 'btn btn-chico btn-ver-clave', 'aria-label': 'Mostrar contraseña', 'aria-controls': id, onclick: () => {
const si = campo.type === 'password';
for (const c of [campo, ...mostrar]) c.type = si ? 'text' : 'password';
ver.textContent = si ? 'Ocultar' : 'Mostrar';
ver.setAttribute('aria-label', si ? 'Ocultar contraseña' : 'Mostrar contraseña');
ver.classList.toggle('viendo', si);
} }, 'Mostrar');
const fila = h('label', { class: 'campo' }, h('span', { id: `${id}-etq`, text: etiqueta }), h('span', { class: 'clave-fila' }, campo, ver));
return { fila, campo, ver };
}
function errorClave(campo, mensaje) {
errorEnCampo(campo, mensaje);
try { document.getElementById(`${campo.id}-error`)?.scrollIntoView({ block: 'nearest', behavior: movimientoReducido() ? 'auto' : 'smooth' }); } catch {}
}
export function recordatorioRespaldo(ctx, { alGuardar } = {}) {
const { store } = ctx;
const caja = h('div', { class: 'ranura-recordatorio' });
const hoy = store.hoyDe(store.ahora());
Promise.all([storage.getKv(CLAVE_ULTIMO_RESPALDO), storage.getKv(CLAVE_POSPUESTO)]).then(([reg, pospuesto]) => {
const r = debeRecordar({ reg, pospuesto, hoy, tareas: store.getState().tasks.size });
if (!r || !caja.isConnected) return;
const quitar = enfocar => { caja.replaceChildren(); if (enfocar) document.querySelector('#pantalla h1')?.focus({ preventScroll: true }); };
caja.append(h('div', { class: 'recordatorio', role: 'note' }, icono('descargar'),
h('p', { text: r.texto }),
h('button', { type: 'button', class: 'btn btn-chico btn-tinta', onclick: () => abrirGuardarRespaldo(ctx, reg2 => { quitar(false); alGuardar?.(reg2); }) }, 'Guardar ahora'),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': 'Recordármelo en una semana', onclick: () => {
storage.setKv(CLAVE_POSPUESTO, posponerHasta(hoy)).catch(() => {});
quitar(true);
ctx.avisar('Te lo recuerdo en una semana');
} }, icono('cerrar'))));
}, () => {});
return caja;
}
export function abrirGuardarRespaldo(ctx, alGuardar) {
const { store } = ctx;
const aviso = h('p', { class: 'aviso-clave', id: 'aviso-clave' }, h('b', { text: 'Si la olvidas, no hay forma de abrirlo.' }), ' No la guardo en ningún lado: anótala donde la encuentres.');
const otra = campoClave('Repítela', { auto: 'new-password', alEnter: () => guardar() });
const clave = campoClave(`Contraseña (${MIN_CLAVE} letras o más)`, { auto: 'new-password', alEnter: () => otra.campo.focus(), describe: 'aviso-clave', mostrar: [otra.campo] });
otra.ver.remove();
const error = h('p', { class: 'error-campo', role: 'alert', hidden: true });
const campos = h('div', { class: 'pila', hidden: true }, aviso, clave.fila, otra.fila);
const proteger = h('input', { type: 'checkbox', onchange: e => { campos.hidden = !e.target.checked; error.hidden = true; if (e.target.checked) clave.campo.focus(); } });
const btn = h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => guardar() }, icono('descargar'), 'Guardar');
const hoja = ctx.abrirHoja({
titulo: 'Guardar respaldo',
cuerpo: [
h('p', { class: 'nota-ajuste', text: 'El respaldo tiene tus tareas y notas. Guárdalo en un lugar privado.' }),
h('label', { class: 'interruptor' }, proteger, h('span', { text: 'Proteger con contraseña' })),
campos, error,
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'), btn],
alCerrar: () => { clave.campo.value = ''; otra.campo.value = ''; },
});
async function guardar() {
if (btn.disabled) return;
const fecha = store.hoyDe(store.ahora());
const anotar = () => { const reg = { dia: fecha }; storage.setKv(CLAVE_ULTIMO_RESPALDO, reg).catch(() => {}); alGuardar?.(reg); };
if (!proteger.checked) {
descargar(store.exportar(), `mi-dia-respaldo-${fecha}.json`);
anotar();
hoja.cerrar(); ctx.avisar('Respaldo guardado en Descargas'); return;
}
if (clave.campo.value.length < MIN_CLAVE) { errorClave(clave.campo, `La contraseña necesita ${MIN_CLAVE} letras o más.`); return; }
if (clave.campo.value !== otra.campo.value) { errorClave(otra.campo, 'Las dos contraseñas no son iguales. Escríbela otra vez aquí.'); return; }
btn.disabled = true; btn.lastChild.textContent = 'Protegiendo…';
try {
const texto = await cifrar(store.exportar(), clave.campo.value);
descargar(texto, `mi-dia-respaldo-${fecha}-protegido.json`);
anotar();
hoja.cerrar(); ctx.avisar('Respaldo protegido guardado en Descargas. Para abrirlo pide la contraseña.', { ms: 7000 });
} catch {
btn.disabled = false; btn.lastChild.textContent = 'Guardar';
error.textContent = 'Este navegador no pudo protegerlo. Puedes guardarlo sin contraseña.'; error.hidden = false;
try { error.scrollIntoView({ block: 'nearest' }); } catch {}
}
}
}
export function abrirExportarCsv(ctx) {
const { store } = ctx;
const aviso = h('p', { class: 'nota-ajuste', text: `El archivo tiene tus tareas. ${AVISO_CSV}` });
const notas = h('input', { type: 'checkbox', onchange: e => { aviso.textContent = `El archivo tiene tus tareas${e.target.checked ? ' y sus notas' : ''}. ${AVISO_CSV}`; } });
let sep = separadorDe(store.getState().settings);
const seps = comoRadios(h('div', { class: 'chips' }, [[',', 'Coma'], [';', 'Punto y coma']].map(([k, txt]) =>
h('button', { type: 'button', class: 'chip-opcion', dataset: { k }, 'aria-pressed': String(sep === k), onclick: () => {
sep = k; marcarRadio(seps, k);
if (separadorDe(store.getState().settings) !== k) store.updateSettings({ csvSeparador: k });
} }, txt))), 'Separador');
const guardar = (que, texto) => {
descargar(texto, `mi-dia-${que}-${store.hoyDe(store.ahora())}.csv`, 'text/csv;charset=utf-8');
ctx.avisar(que === 'tareas' ? 'Tareas guardadas en Descargas' : 'Tiempo por día guardado en Descargas');
};
const hoja = ctx.abrirHoja({
titulo: 'Exportar a hoja de cálculo',
cuerpo: [
aviso,
h('p', { class: 'suave', text: 'Archivos CSV que abren Excel y Google Sheets. Sin notas, a menos que lo pidas.' }),
h('label', { class: 'interruptor' }, notas, h('span', { text: 'Incluir notas' })),
h('div', { class: 'campo' }, h('span', { class: 'etiqueta', text: 'Separador' }), seps),
h('p', { class: 'suave', text: 'Si todo sale en una sola columna, prueba con punto y coma.' }),
h('div', { class: 'pila' },
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => guardar('tareas', csvTareas(store.getState(), store.movidas(), { notas: notas.checked, sep })) }, icono('descargar'), 'Mis tareas (CSV)'),
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => guardar('tiempo', csvTiempo(store.getState(), { sep, ahoraMs: store.ahora().getTime() })) }, icono('descargar'), 'Tiempo por día y área (CSV)')),
h('p', { class: 'suave', text: NOTA_APOSTROFO }),
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Listo')],
});
}
export function campoCargar(ctx) {
return h('input', { type: 'file', accept: 'application/json,.json', class: 'oculto-visual', tabindex: '-1', 'aria-hidden': 'true', onchange: async e => {
const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
if (f.size > MAX_ARCHIVO) { ctx.avisar('Ese archivo es demasiado grande para ser un respaldo. Tus datos siguen igual.', { ms: 7000, tipo: 'error' }); return; }
let texto;
try { texto = await f.text(); } catch { ctx.avisar('No pude leer ese archivo. Tus datos siguen igual.', { ms: 7000, tipo: 'error' }); return; }
if (esCifrado(texto)) pedirClave(ctx, texto); else confirmarCarga(ctx, texto);
} });
}
function pedirClave(ctx, cifrado) {
let abriendo = 0;
const clave = campoClave('Contraseña', { auto: 'off', alEnter: () => abrir() });
clave.campo.setAttribute('autofocus', '');
const btn = h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => abrir() }, 'Abrir');
const cancelar = h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar');
const hoja = ctx.abrirHoja({
titulo: 'Este respaldo tiene contraseña',
cuerpo: [h('p', { text: 'Escribe la contraseña con la que lo guardaste.' }), clave.fila],
pie: [cancelar, btn],
alCerrar: () => { abriendo++; clave.campo.value = ''; },
});
async function abrir() {
if (btn.disabled) return;
if (!clave.campo.value) { errorClave(clave.campo, 'Escribe la contraseña para abrirlo.'); return; }
const yo = ++abriendo;
btn.disabled = true; btn.textContent = 'Abriendo…';
let plano;
try { plano = await descifrar(cifrado, clave.campo.value); } catch (err) {
if (yo !== abriendo) return;
btn.disabled = false; btn.textContent = 'Abrir';
if (err.codigo === 'clave') { errorClave(clave.campo, 'Esa contraseña no lo abre. Revisa mayúsculas y vuelve a intentar. Tus datos siguen igual.'); clave.campo.select(); return; }
hoja.cerrar(); ctx.avisar(`${err.message} Tus datos siguen igual.`, { ms: 7000, tipo: 'error' }); return;
}
if (yo !== abriendo) return;
clave.campo.value = '';
confirmarCarga(ctx, plano);
}
}
function confirmarCarga(ctx, texto) {
const { store } = ctx;
const v = storage.validarRespaldo(texto);
if (!v.ok) { ctx.cerrarHoja(); ctx.avisar(`Ese archivo no sirve como respaldo: ${(v.errores || [])[0] || 'formato desconocido'}`, { ms: 7000, tipo: 'error' }); return; }
const n = v.datos?.tasks?.length;
const hoja = ctx.abrirHoja({
titulo: '¿Cargar este respaldo?',
cuerpo: [
h('p', { text: `Reemplaza todo lo que hay ahora en el teléfono${n != null ? ` por ${n} tarea${n === 1 ? '' : 's'} del respaldo` : ''}.` }),
h('p', { class: 'suave', text: 'Antes de cargarlo guardo una copia de lo que tienes ahora, por si acaso.' }),
],
pie: [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: async ev => {
ev.currentTarget.disabled = true;
try { await store.importar(texto, 'reemplazar'); hoja.cerrar(); ctx.avisar('Respaldo cargado'); }
catch (err) { hoja.cerrar(); ctx.avisar(`No se cargó. Tus datos siguen igual. (${err.message || 'error'})`, { ms: 7000, tipo: 'error' }); }
} }, 'Reemplazar todo'),
],
});
}

import { h, icono, vaciar, agregar, repintarConFoco, devolverFoco, comoRadios } from '../ui/dom.js';
import { AREAS, AREA_LABELS } from '../core/modelo.js';
import { vacio } from '../ui/componentes/vacio.js';
import { copiar } from '../plataforma/portapapeles.js';
import { mostrarTexto, baseDeLaApp } from './importar.js';
import { clienteDeEnlace, enlaceParaTelefono, ALCANCES_GUIA } from '../core/ajustes.js';
import { CONTRATO_CLAUDE } from '../sync/contrato.js';
import {
estadoSync, textoEstado, alCambiarSync, clientIdValido, areasQueSuben, conectar, desconectar, intentar, mensajeError,
calendariosParaElegir, cambiarCalendario, cambiarArea, enGoogleDeArea, quitarDeGoogle, cambiosRecientes, hace, cuantasSubirian,
preguntarBorrados, preguntarRespaldo, preguntarCalendario, papelera, recuperar, haceDias,
} from '../sync/conexion.js';
export function crearSeccionGoogle(ctx) {
const { store } = ctx;
let cont = null, linea = null, borrador = null, nota = '', cals = null, buscando = false, errorCals = '', pap = [], secPap = null, contPap = null;
const sync = () => store.getState().settings.sync || {};
const repintar = () => { if (cont?.isConnected) repintarConFoco(cont, pintar); };
const repintarPap = () => { if (contPap?.isConnected) repintarConFoco(contPap, pintarPapelera); };
const leerPapelera = () => papelera().then(l => { if (JSON.stringify(l) !== JSON.stringify(pap)) { pap = l; repintarPap(); } }).catch(() => {});
const quitar = [alCambiarSync(() => { repintar(); leerPapelera(); }), store.subscribe((_, c) => { if (c.tipo === 'sync' || c.tipo === 'importado' || c.tipo === 'restaurada') leerPapelera(); }), ctx.alTic(() => {
const t = textoEstado(estadoSync(), store.ahora().getTime()).texto;
if (linea?.isConnected && linea.tagName === 'P' && linea.textContent !== t) linea.textContent = t;
})];
const interruptor = (txt, valor, alCambiar) => h('label', { class: 'interruptor' }, h('input', { type: 'checkbox', checked: !!valor, onchange: e => alCambiar(e.target.checked, e.target) }), h('span', { text: txt }));
async function alConectar(ev, { lectura = false } = {}) {
const b = ev?.currentTarget; if (b) b.disabled = true;
const r = await conectar({ lectura });
if (b?.isConnected) b.disabled = false;
if (r.error) { ctx.avisar(r.error === 'config' ? 'Primero pega un ID de cliente que termine en .apps.googleusercontent.com' : mensajeError(r.error), { ms: 6000, tipo: 'error' }); return false; }
if (!lectura) ctx.avisar('Conectado con Google');
else if (r.lectura) cargarCalendarios();
else { errorCals = 'Sin el permiso de solo lectura no puedo ver tus otros calendarios.'; repintar(); }
return true;
}
const abiertos = {};
const plegable = (titulo, porDefecto, ...hijos) => h('details', { class: 'mas-opciones', open: abiertos[titulo] ?? porDefecto, ontoggle: e => { abiertos[titulo] = e.currentTarget.open; } }, h('summary', { text: titulo }), ...hijos);
const buscarCalendarios = ev => (estadoSync().lectura ? cargarCalendarios() : alConectar(ev, { lectura: true }));
async function cargarCalendarios() {
buscando = true; errorCals = ''; repintar();
const r = await calendariosParaElegir();
buscando = false;
if (r.error) errorCals = r.error === 'token' ? 'Vuelve a conectar para ver tus calendarios.' : mensajeError(r.error);
else cals = r.lista;
repintar();
}
async function copiarContrato() {
if (await copiar(CONTRATO_CLAUDE)) ctx.avisar('Instrucciones copiadas. Pégalas en un chat de Claude.');
else mostrarTexto(ctx, 'Instrucciones para Claude', CONTRATO_CLAUDE);
}
function confirmar({ titulo, texto, boton, alAceptar, alCerrar }) {
const hoja = ctx.abrirHoja({ titulo, alCerrar, cuerpo: [texto].flat().map(x => (typeof x === 'string' ? h('p', { text: x }) : x)), pie: [
h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: async ev => { ev.currentTarget.disabled = true; await alAceptar(); hoja.cerrar(); } }, boton),
] });
}
function campoCliente(s) {
const valor = borrador ?? s.clientId ?? '';
return h('div', { class: 'campo' },
h('label', { class: 'campo' }, h('span', { text: 'ID de cliente de Google' }),
h('input', { class: 'entrada', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false, value: valor, placeholder: '….apps.googleusercontent.com', 'aria-describedby': 'nota-cliente',
oninput: e => { borrador = e.target.value; },
onchange: e => {
const v = e.target.value.trim();
if (v && !clientIdValido(v)) { borrador = v; nota = 'Ese no parece un ID de cliente: debe terminar en .apps.googleusercontent.com'; repintar(); return; }
borrador = null; nota = '';
store.updateSettings({ sync: { ...sync(), clientId: v } });
} })),
h('p', { id: 'nota-cliente', class: nota ? 'nota-ajuste' : 'suave', role: nota ? 'note' : null, text: nota || 'Se guarda solo en este teléfono. No es una contraseña.' }));
}
const copiable = (texto, nombre) => h('div', { class: 'copiable' }, h('code', { text: texto }),
h('button', { type: 'button', class: 'btn btn-chico', 'aria-label': `Copiar ${nombre}`, onclick: async () => {
if (await copiar(texto)) ctx.avisar('Copiado'); else mostrarTexto(ctx, nombre, texto);
} }, icono('copiar'), 'Copiar'));
function abrirGuia() {
const paso = (...x) => h('li', {}, ...x);
const hoja = ctx.abrirHoja({ titulo: 'Conectar Google, paso a paso', cuerpo: [
h('p', { class: 'suave', text: 'Una sola vez, gratis, unos 15 minutos. Más cómodo en la computadora. Los menús pueden salir en inglés.' }),
h('ol', { class: 'pasos-google' },
paso('En console.cloud.google.com: Proyecto nuevo → «Mi Día» → Crear.'),
paso('APIs y servicios → Biblioteca → Google Calendar API → Habilitar.'),
paso('Google Auth Platform → Comenzar. Público: Externo. Deja el estado en Prueba y agrega tu Gmail en Usuarios de prueba.'),
paso('Acceso a los datos → Agregar o quitar permisos. Pega el primero; los otros dos, solo si quieres ver tus otros calendarios. Luego Actualizar → Guardar.',
ALCANCES_GUIA.map(a => [copiable(a.texto, `el permiso para ${a.nota}`), h('p', { class: 'suave', text: `Para ${a.nota}.` })])),
paso('Clientes → Crear cliente → Aplicación web. En «Orígenes de JavaScript autorizados» pega:', copiable(location.origin, 'la dirección de la app')),
paso('Copia el ID de cliente (termina en .apps.googleusercontent.com). El «secreto» no hace falta: no lo pegues en ningún lado.'),
paso('Pégalo en «ID de cliente de Google» y toca Conectar con Google. ¿Estás en la computadora? Pega el ID ahí, toca «Copiar enlace para el teléfono» y abre ese enlace en el teléfono.')),
], pie: [h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => hoja.cerrar() }, 'Listo')] });
}
const botonGuia = () => h('button', { type: 'button', class: 'btn btn-ancho', onclick: abrirGuia }, icono('nota'), 'Cómo conseguir el ID (guía)');
const botonEnlace = id => (clientIdValido(id) ? h('button', { type: 'button', class: 'btn btn-ancho', onclick: async () => {
const enlace = enlaceParaTelefono(baseDeLaApp(store.getState().settings), id);
if (await copiar(enlace)) ctx.avisar('Enlace copiado. Ábrelo en el teléfono (mándatelo por correo o mensaje).', { ms: 7000 });
else mostrarTexto(ctx, 'Enlace para el teléfono', enlace);
} }, icono('copiar'), 'Copiar enlace para el teléfono') : null);
function ofrecerCliente(consulta) {
const id = clienteDeEnlace(consulta), s = sync();
if (!id) { ctx.avisar('Ese enlace no trae un ID de cliente válido. No cambié nada.', { ms: 7000, tipo: 'error' }); return; }
if (s.clientId === id) { ctx.avisar('Ese ID de cliente ya está puesto. Toca Conectar con Google.'); return; }
if (s.conectado) { ctx.avisar('Ya estás conectado con otro ID. Para cambiarlo, primero desconecta.', { ms: 7000 }); return; }
confirmar({ titulo: '¿Usar este ID de cliente?', boton: 'Guardar', texto: [
'Llegó por un enlace. Es público (no es una contraseña) y se guarda solo en este teléfono.',
h('p', { class: 'copiable' }, h('code', { text: id })),
], alAceptar: () => {
borrador = null; nota = '';
store.updateSettings({ sync: { ...sync(), clientId: id } });
ctx.avisar('Listo. Ahora toca Conectar con Google.', { ms: 6000 });
} });
}
async function encenderArea(a, input) {
input.checked = false;
const n = await cuantasSubirian(a), nombre = AREA_LABELS[a];
confirmar({
titulo: `¿Subir ${nombre} a Google?`,
texto: [n ? `Se ${n === 1 ? 'va a subir 1 tarea' : `van a subir ${n} tareas`} de ${nombre} a tu Google Calendar (título, día, pasos y notas). ¿Subir?`
: `Lo que agregues en ${nombre} se va a subir a tu Google Calendar (título, día, pasos y notas). ¿Subir?`,
h('p', { class: 'nota-ajuste', role: 'note', text: 'Las notas también viajan: no escribas en ellas teléfonos ni nada que no quieras en Google.' })],
boton: 'Subir', alAceptar: () => cambiarArea(a, true), alCerrar: () => setTimeout(repintar, 0),
});
}
function areas(s) {
const suben = areasQueSuben(s);
const quitables = AREAS.filter(a => !suben.includes(a)).map(a => [a, enGoogleDeArea(a).length]).filter(([, n]) => n > 0);
return h('div', { class: 'campo', role: 'group', 'aria-labelledby': 'tit-suben' },
h('span', { id: 'tit-suben', class: 'etiqueta', text: 'Qué sube a Google' }),
AREAS.map(a => interruptor(AREA_LABELS[a], suben.includes(a), (v, input) => (v ? encenderArea(a, input) : cambiarArea(a, false)))),
h('p', { class: 'nota-ajuste', role: 'note', text: suben.includes('escuela')
? 'Escuela sube: lo que escribas en sus tareas (títulos, pasos y notas) queda en tu Google Calendar.'
: 'Lo de Escuela no se sube a Google a menos que lo actives.' }),
h('p', { class: 'suave', text: 'Si apagas un área, lo que ya subiste se queda en Google pero ya no se actualiza.' }),
quitables.map(([a, n]) => h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => confirmar({
titulo: `¿Quitar también de Google ${n === 1 ? 'la tarea' : `las ${n} tareas`} de ${AREA_LABELS[a]}?`,
texto: 'Se borran del calendario "Mi Día" de Google. En el teléfono no cambia nada.',
boton: 'Quitar de Google',
alAceptar: async () => { const k = await quitarDeGoogle(a); ctx.avisar(`${k === 1 ? 'La quito' : 'Las quito'} de Google al sincronizar`); },
}) }, icono('basura'), `Quitar de Google ${n === 1 ? 'la tarea' : `las ${n} tareas`} de ${AREA_LABELS[a]}`)));
}
function calendarios(s, e) {
const elegidos = s.calendarios || [];
const lista = [...new Map([...elegidos, ...(cals || [])].map(c => [c.id, { id: c.id, nombre: c.nombre }])).values()];
return plegable('Calendarios de solo lectura', elegidos.length > 0,
h('p', { class: 'suave', text: 'Sus citas llegan como compromisos fijos. Nunca escribo en ellos, y cuando pasan se quitan solas.' }),
e.lectura ? null : h('p', { class: 'nota-ajuste', role: 'note', text: 'Para ver tus otros calendarios necesito permiso de solo lectura.' }),
lista.length ? h('ul', { class: 'lista-cals' }, lista.map(cal => {
const sel = elegidos.find(c => c.id === cal.id);
return h('li', {}, interruptor(cal.nombre, !!sel, v => cambiarCalendario(cal, { leer: v })),
sel ? comoRadios(h('div', { class: 'chips' }, AREAS.map(a => h('button', {
type: 'button', class: 'chip-opcion', dataset: { k: a }, 'aria-pressed': String(sel.area === a), onclick: () => cambiarCalendario(cal, { leer: true, area: a }),
}, AREA_LABELS[a]))), `Área de ${cal.nombre}`) : null);
})) : null,
cals && !lista.length ? h('p', { class: 'suave', text: 'No encontré otros calendarios en tu cuenta. Si acabas de crear uno, vuelve a buscar.' }) : null,
errorCals ? h('p', { class: 'nota-ajuste', role: 'note', text: errorCals }) : null,
h('button', { type: 'button', class: 'btn btn-ancho', disabled: buscando || !e.enLinea, 'aria-describedby': e.enLinea ? null : 'razon-sync', onclick: buscarCalendarios }, buscando ? 'Buscando…' : cals ? 'Volver a buscar' : 'Elegir calendarios'));
}
async function alRecuperar(ev, x) {
ev.currentTarget.disabled = true;
await recuperar(x.id);
ctx.avisar('Volvió a tu lista');
pap = await papelera().catch(() => pap.filter(p => p.id !== x.id));
repintarPap();
devolverFoco(contPap?.querySelector('.lista-papelera button') || contPap?.querySelector('.pap-sum') || document.getElementById(pap.length ? 'tit-papelera' : 'tit-google'));
}
function pintarPapelera() {
secPap.hidden = !pap.length && !sync().conectado;
vaciar(contPap);
if (!pap.length) { contPap.append(vacio({ ilustracion: 'caja', texto: 'La papelera está vacía. Lo que se borre en Google espera aquí 30 días.', compacto: true })); return; }
const ms = store.ahora().getTime();
agregar(contPap, [h('details', { class: 'mas-opciones', open: abiertos.papelera ?? false, ontoggle: e => { abiertos.papelera = e.currentTarget.open; } },
h('summary', { class: 'pap-sum', text: `${pap.length === 1 ? '1 tarea' : `${pap.length} tareas`} que se borraron en Google` }),
h('ul', { class: 'lista-papelera' }, pap.map(x => h('li', {},
h('div', { class: 'pap-txt' }, h('span', { text: x.title }), h('span', { class: 'suave', text: `${AREA_LABELS[x.area] || 'Sin área'} · se borró en Google ${haceDias(ms - x.borradaMs)}` })),
h('button', { type: 'button', class: 'btn btn-chico', 'aria-label': `Recuperar ${x.title}`, onclick: ev => alRecuperar(ev, x) }, 'Recuperar')))),
h('p', { class: 'suave', text: 'Se vacía sola a los 30 días.' }))]);
}
function recientes() {
const ul = h('ul', { class: 'lista-recientes' });
cambiosRecientes().then(lista => {
const ms = store.ahora().getTime();
vaciar(ul).append(...(lista.length ? lista.map(x => h('li', {}, h('span', { class: 'suave', text: `${hace(Math.max(0, ms - x.ms))} · ` }), x.texto)) : [h('li', {}, vacio({ ilustracion: 'reloj', texto: 'Aún no hay cambios. Aquí verás lo que llegue de Google.', compacto: true }))]));
});
return plegable('Cambios recientes', false, ul);
}
function pintar() {
const s = sync(), e = estadoSync(), st = textoEstado(e, store.ahora().getTime());
linea = st.tipo === 'reconectar'
? h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: ev => alConectar(ev) }, st.texto)
: h('p', { class: `estado-sync estado-${st.tipo}`, text: st.texto });
const nb = e.respaldo ? 0 : e.porBorrar.length;
agregar(vaciar(cont), [h('div', { role: 'status' }, linea),
e.conectado && e.respaldo ? h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: () => preguntarRespaldo({ siempre: true }) }, 'Elegir qué manda') : null,
e.conectado && !e.respaldo && e.calendario ? h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: () => preguntarCalendario({ siempre: true }) }, 'Elegir qué hago') : null,
e.conectado && nb ? [h('p', { class: 'nota-ajuste', role: 'note', text: `En Google se ${nb === 1 ? 'borró 1 tarea que espera' : `borraron ${nb} tareas que esperan`} que decidas.` }),
h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: () => preguntarBorrados({ siempre: true }) }, 'Decidir')] : null,
e.conectado && e.conToken ? h('p', { class: 'suave', text: `Permiso: el calendario "Mi Día"${e.lectura ? ' y leer tus otros calendarios' : ''}.` }) : null,
e.conectado
? h('div', { class: 'pila' },
h('button', { type: 'button', class: 'btn btn-ancho', disabled: e.corriendo || !e.enLinea, 'aria-describedby': e.enLinea ? null : 'razon-sync', onclick: ev => (e.conToken ? intentar({ manual: true }) : alConectar(ev)) }, e.corriendo ? 'Sincronizando…' : 'Sincronizar ahora'),
e.enLinea ? null : h('p', { id: 'razon-sync', class: 'suave', text: 'Necesita internet. Sincronizo solo cuando vuelva la red.' }),
h('button', { type: 'button', class: 'btn btn-ancho', onclick: copiarContrato }, icono('claude'), 'Copiar instrucciones para Claude'))
: [h('p', { class: 'suave', text: 'Tus tareas van y vienen con un calendario "Mi Día" en tu Google Calendar. Así Claude también las ve.' }),
campoCliente(s),
h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: alConectar }, 'Conectar con Google'),
botonGuia(), botonEnlace(borrador ?? s.clientId)],
areas(s),
e.conectado ? [calendarios(s, e), recientes(), botonGuia(),
h('button', { type: 'button', class: 'btn btn-ancho', onclick: () => confirmar({
titulo: '¿Desconectar de Google?',
texto: ['Dejo de sincronizar y olvido la conexión en este teléfono. Tus tareas se quedan aquí, y lo que ya subiste se queda en Google.',
h('p', {}, 'Para quitar el permiso de Google del todo: ', h('a', { href: 'https://myaccount.google.com/permissions', target: '_blank', rel: 'noopener', text: 'myaccount.google.com/permissions' }))],
boton: 'Desconectar', alAceptar: async () => { await desconectar(); cals = null; ctx.avisar('Desconectado de Google'); },
}) }, 'Desconectar de Google')] : null]);
}
return {
seccion() {
cont = h('div', { class: 'pila' });
contPap = h('div', { class: 'pila' });
secPap = h('section', { class: 'seccion-ajustes', 'aria-labelledby': 'tit-papelera', hidden: true },
h('h2', { id: 'tit-papelera', class: 'tit-seccion', tabindex: '-1', text: 'Papelera' }), contPap);
pintar(); pintarPapelera(); leerPapelera();
const f = document.createDocumentFragment();
f.append(h('section', { class: 'seccion-ajustes', 'aria-labelledby': 'tit-google' }, h('h2', { id: 'tit-google', class: 'tit-seccion', tabindex: '-1', text: 'Conexión con Google' }), cont), secPap);
return f;
},
ofrecerCliente,
desmontar: () => quitar.forEach(f => f()),
};
}

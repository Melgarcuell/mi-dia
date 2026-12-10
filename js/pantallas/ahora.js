import { h, icono, vaciar, devolverFoco } from '../ui/dom.js';
import { pickNow, explainReason, isDayComplete, remainingMin, validCallWindow, tasksForDay, freeMinutes, fijaPasada, pasoLoPlaneado, repartirPasadas, saludoDelDia, nombresQueVencen } from '../core/planner.js';
import { weekday, toDay } from '../core/tiempo.js';
import { hayEscuela } from '../core/escuela.js';
import { esDiaDescanso } from '../core/personal.js';
import { filaTarea, duracion, nombreArea, nombreTipo, conAvance } from '../ui/componentes/tarea.js';
import { terminarTarea } from '../ui/juego.js';
import { abrirTarea, abrirFormulario } from './tarea-hoja.js';
import { textoContacto, textoEvento, botonLlamar } from '../ui/componentes/contacto.js';
import { abrirTengoUnRato, ratoDeAhora } from './piensa.js';
import { grupoSePaso } from './areas/panel.js';
import { toqueAhora, tocarToque, descartarToque, alCambiarSync } from '../sync/conexion.js';
import { loImportante } from '../core/avisos.js';
import { getKv, setKv } from '../data/storage.js';
import { ilustracion } from '../ui/componentes/vacio.js';
import { fijasQueNoSonaran, TEXTO_SIN_GOOGLE } from '../core/ajustes.js';
const CLAVE_IMP = 'importante-linea';
let vistoImp;
const CLAVE_SALUDO = 'saludo-dia';
let saludoVisto;
let saludo = null;
const CLAVE_SIN_GOOGLE = 'sin-google-linea';
let sinGoogleCerrada;
let adelantarDia = null;
const MENSAJES = {
dormir: ['A dormir', 'Mañana seguimos. Lo que quedó te espera.'],
vacio: ['Día libre', 'No hay nada pendiente. Agrega algo con el botón + o pide tu plan a Claude.'],
descanso: ['Respira un momento', 'Lo que queda ya no cabe completo ahora.'],
completo: ['Día completo', 'Hiciste todo lo de hoy. Lo que hagas ahora es extra.'],
};
const enFrase = x => (/^\p{Lu}\p{Ll}/u.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
function mensajeDescanso(r) {
const d = r.detalle || {};
switch (r.hint) {
case 'protegido': return [d.label ? `Es tu rato de ${enFrase(d.label)}` : 'Es tu rato protegido', d.hasta ? `Hasta las ${d.hasta}. Lo demás puede esperar.` : 'Lo demás puede esperar.'];
case 'casi-dormir': return ['Ya casi es hora de dormir', 'Lo que quedó te espera mañana. A bajar el ritmo.'];
case 'llamada-fuera-de-horario': return [explainReason(r) || 'Las llamadas, en su horario', `${d.manana ? 'Fuera de su horario' : 'Antes de esa hora'} no te propongo llamadas. Ahora, un respiro.`];
case 'antes-de-compromiso': return ['Respira un momento', 'Falta poco para tu compromiso: nada más cabe antes.'];
case 'antes-de-escuela': return ['Respira un momento', `Lo que queda no cabe antes de la escuela${d.hora ? ` (entras a las ${d.hora.replace(/^0/, '')})` : ''}. Sigue después.`];
case 'finde-compromiso': return [explainReason(r), `Prepárate con calma${d.titulo ? ` para «${d.titulo}»` : ''}. Lo demás empieza después.`];
case 'finde-temprano': return ['Es fin de semana', `Empezamos a las ${(d.desde || '08:00').replace(/^0/, '')}. Lo que tiene hora sí aparece aquí.`];
case 'descanso-dia': {
const v = r.descansoDia?.vencen || [];
const vence = v.length === 1 ? ` «${v[0].title}» tiene fecha ${v[0].dueDate === r.today ? 'para hoy' : 'de antes'}: tú decides si la adelantas.`
: v.length ? ` ${v.length} cosas tienen fecha para hoy o antes: tú decides si adelantas alguna.` : '';
return ['Hoy es tu día de descanso', `Hoy no te propongo trabajo: lo demás espera.${vence || ' Lo personal y lo que tiene hora sí aparecen aquí.'}`];
}
case 'sin-escuela': {
const n = r.sinEscuelaDia?.esperan || 0;
return ['Hoy no hay escuela', `Lo de Escuela espera a que vuelvas${n ? `: ${n === 1 ? '1 cosa' : `${n} cosas`}` : ''}. Lo que tiene hora o vence pronto sí aparece aquí.`];
}
default: return MENSAJES.descanso;
}
}
const cosas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;
const pasadasDeHoy = (st, now, hoy) => (hoy ? tasksForDay(st, hoy, hoy).filter(x => fijaPasada(x, now, st.settings)) : []);
function despuesVacio(st, now, r, t) {
const hoy = r.today || null;
const quedan = hoy ? tasksForDay(st, hoy, hoy).filter(x => x.id !== t?.id && x.status !== 'hecha' && x.status !== 'saltada' && !fijaPasada(x, now, st.settings)) : [];
if (!quedan.length) return t ? 'Nada más por hoy después de esto.' : 'Todo libre.';
const descanso = !r.descansoDia?.adelantando && Array.isArray(st.settings.diasDescanso) && st.settings.diasDescanso.includes(weekday(hoy));
const deEscuela = new Set(r.sinEscuelaDia && !r.sinEscuelaDia.adelantando ? r.sinEscuelaDia.ids : []);
const propia = x => !deEscuela.has(x.id) && (!descanso || x.area === 'personal' || (x.fixed && x.start) || x.status === 'en_curso');
const espera = descanso || deEscuela.size ? quedan.filter(x => !propia(x)).length : 0;
if (espera === quedan.length) return descanso ? `Lo demás espera a otro día: ${cosas(espera, 'cosa', 'cosas')}.` : `Lo de Escuela espera a que haya escuela: ${cosas(espera, 'cosa', 'cosas')}.`;
if (espera) quedan.splice(0, quedan.length, ...quedan.filter(propia));
const llamadas = quedan.filter(x => x.kind === 'llamada' && !x.fixed).length;
const resto = quedan.filter(x => !(x.kind === 'llamada' && !x.fixed));
const otras = resto.length;
const tarde = r.reason === 'dormir' || r.hint === 'casi-dormir';
const libre = freeMinutes(st, now);
const otrasCaben = resto.some(x => x.fixed || remainingMin(x, st.settings, now) <= libre);
const cw = validCallWindow(st.settings);
const partes = [];
if (llamadas) {
const cuando = tarde || (cw && hm(now) >= cw[0]) ? 'Mañana' : cw ? `Desde las ${cw[0]}` : 'Más tarde';
partes.push(`${cuando}: ${cosas(llamadas, 'llamada', 'llamadas')}`);
}
if (otras) partes.push(`${tarde || !otrasCaben ? 'Mañana' : 'Más tarde'}: ${cosas(otras, 'cosa', 'cosas')}`);
const vencen = nombresQueVencen(resto, hoy);
if (vencen) partes.push(vencen);
if (espera) partes.push(`Otro día: ${cosas(espera, 'cosa', 'cosas')}`);
return partes.join(' · ') + '.';
}
function enEscuela(st, now) {
const e = st.settings.school;
if (!e || !Array.isArray(e.days)) return null;
const h = hm(now);
return hayEscuela(toDay(now), st.settings) && e.start <= h && h < e.end ? e.end : null;
}
const fecha = d => d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const agrandada = () => { const d = document.documentElement.dataset; return !!(d.letra || d.texto); };
export function montar(el, ctx) {
const { store } = ctx;
let ultimoId = null, ranura = null, agrandadaAl = false, cupoImportante = true;
if (vistoImp === undefined) getKv(CLAVE_IMP).then(v => { vistoImp = v?.dia ? { dia: v.dia, cerrada: !!v.cerrada } : null; pintarToque(); }, () => { vistoImp = null; });
const probarSaludo = () => {
const now = store.ahora(), hoy = store.hoyDe(now);
if (saludoVisto === undefined || saludoVisto === hoy || saludo?.dia === hoy) return;
const texto = saludoDelDia(store.getState(), now);
if (!texto) return;
saludo = { dia: hoy, texto };
};
if (saludoVisto === undefined) getKv(CLAVE_SALUDO).then(v => { saludoVisto = v?.dia || null; probarSaludo(); if (saludo && el.isConnected) pintar(); }, () => {});
else probarSaludo();
if (sinGoogleCerrada === undefined) getKv(CLAVE_SIN_GOOGLE).then(v => { sinGoogleCerrada = v?.dia || null; if (el.isConnected) pintar(); }, () => { sinGoogleCerrada = null; });
const cerrarSinGoogle = () => { sinGoogleCerrada = store.hoyDe(store.ahora()); setKv(CLAVE_SIN_GOOGLE, { dia: sinGoogleCerrada }).catch(() => {}); };
const faltaGoogle = (st, now, r) => (sinGoogleCerrada === undefined || sinGoogleCerrada === store.hoyDe(now) || r.reason === 'dormir' ? 0 : fijasQueNoSonaran(st, now));
const cerrarSaludo = () => { saludo = null; pintar(); devolverFoco(null); };
function lineaImportante() {
const st = store.getState(), now = store.ahora(), hoy = store.hoyDe(now);
if (vistoImp === undefined || (vistoImp?.dia === hoy && vistoImp.cerrada)) return null;
const n = loImportante({ tareas: [...st.tasks.values()], ahoraMs: now.getTime(), dias: 3, ajustes: st.settings }).proximas.length;
if (!n) return null;
if (vistoImp?.dia !== hoy) { vistoImp = { dia: hoy, cerrada: false }; setKv(CLAVE_IMP, vistoImp).catch(() => {}); }
return `Lo importante: ${n} en los próximos días`;
}
function cerrarImportante() {
vistoImp = { dia: store.hoyDe(store.ahora()), cerrada: true };
setKv(CLAVE_IMP, vistoImp).catch(() => {});
pintarToque();
}
function pintarToque() {
const sync = toqueAhora(), imp = sync ? null : cupoImportante ? lineaImportante() : null;
const txt = sync ? `s:${sync}` : imp ? `i:${imp}` : '';
if (!ranura?.isConnected || ranura.dataset.t === txt) return;
const tenia = ranura.contains(document.activeElement);
ranura.dataset.t = txt;
vaciar(ranura);
const linea = (ico, texto, ir, cerrar) => h('div', { class: `toque-linea ${sync ? 'toque-sync' : 'linea-importante'}` },
h('button', { type: 'button', class: 'btn btn-chico toque-ir', onclick: ir }, icono(ico), h('span', { text: texto })),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': 'Ahora no', onclick: cerrar }, icono('cerrar')));
if (sync) ranura.append(linea('semana', sync, tocarToque, descartarToque));
else if (imp) ranura.append(linea('estrella', `${imp} · Ver`, () => { cerrarImportante(); ctx.navegar('semana'); }, cerrarImportante));
if (tenia && !ranura.contains(document.activeElement)) devolverFoco(null);
}
function pintar() {
const st = store.getState(), now = store.ahora();
const r = elegir(st, now);
const t = r.now;
const pasadas = r.reason === 'dormir' ? [] : pasadasDeHoy(st, now, r.today || store.hoyDe(now));
vaciar(el);
const cab = h('header', { class: 'cab-ahora' },
h('p', { class: 'cab-fecha', text: fecha(now).replace(/^./, c => c.toUpperCase()) }));
let tarjeta;
if (t) {
const pasos = t.steps || [];
const siguientePaso = pasos.find(p => !p.done);
const trozo = r.hint === 'avance' && r.detalle?.min ? r.detalle : null;
const llamaAhora = r.hint === 'llama-ahora';
const corriendo = t.status === 'en_curso';
const avance = !trozo && (corriendo || conAvance(t));
const minutos = trozo ? trozo.min : avance ? remainingMin(t, st.settings, now) : (t.durationMin || 0);
const paso = avance ? pasoLoPlaneado(t, st.settings, now) : null;
const btnMas = !paso ? null : paso.sesion
? h('button', { type: 'button', class: 'btn btn-chico btn-sobre btn-detalle', onclick: () => {
const min = store.cerrarSesion(t.id, false);
if (min) ctx.avisar(`Anotado: ${duracion(min)} en «${t.title}». Quedó en pausa.`);
} }, icono('reloj'), 'Dejarla en pausa')
: h('button', { type: 'button', class: 'btn btn-chico btn-sobre btn-detalle', onclick: () => {
const antes = t.durationMin;
store.updateTask(t.id, { durationMin: Math.min(600, Math.ceil(paso.trabajadoMin / 5) * 5 + 30) });
ctx.avisar('Va: 30 min más', { accion: 'Deshacer', alAccion: () => store.updateTask(t.id, { durationMin: antes }) });
} }, icono('reloj'), 'Le falta ~30 min');
const btnAvance = trozo && !corriendo ? h('button', { type: 'button', class: 'btn btn-chico btn-sobre btn-detalle btn-avance', onclick: () => {
const antes = store.anotarAvance(t.id, trozo.min);
if (antes) ctx.avisar(`Anotado: ${duracion(trozo.min)} en «${t.title}»`, { accion: 'Deshacer', alAccion: () => store.deshacerAvance(antes) });
} }, icono('check'), `Avancé ${duracion(trozo.min)}`) : null;
const fin = new Date(now.getTime() + minutos * 60000);
const hasta = r.hasta || hm(fin);
const btnEmpezar = t.kind !== 'llamada' && !paso?.sesion && (corriendo || (t.durationMin || minutos) >= 20)
? h('button', { type: 'button', class: `btn ${trozo ? 'btn-llamar-ahora' : 'btn-sobre'} btn-empezar-ahora`, onclick: () => {
if (corriendo) {
const min = store.cerrarSesion(t.id, true);
if (min) ctx.avisar(`Anotado: ${duracion(min)} en «${t.title}». Quedó en pausa.`);
} else { store.startTask(t.id); ctx.avisar('Empezaste. Mido cuánto tardas.'); }
el.querySelector('.btn-empezar-ahora')?.focus({ preventScroll: true });
} }, icono(corriendo ? 'reloj' : 'play'), corriendo ? 'Pausa' : 'Empezar') : null;
const btnReprogramar = llamaAhora
? h('button', { type: 'button', class: 'btn btn-chico btn-sobre btn-detalle', onclick: () => abrirFormulario(ctx, { tarea: t, enfocar: 'dia' }) }, icono('saltar'), 'Reprogramar') : null;
const btnHecho = h('button', { type: 'button', class: trozo ? 'btn btn-sobre btn-termine' : 'btn btn-hecho', onclick: () => hecho(t, btnHecho) }, icono('check'), paso && !paso.sesion ? 'Terminé' : trozo ? 'Terminé todo' : 'Hecho');
bloquearSiHaceFalta(btnHecho);
const llamar = t.kind === 'llamada' ? botonLlamar(t, { clase: 'btn btn-llamar-ahora', alLlamar: x => { if (x.status !== 'en_curso') setTimeout(() => store.startTask(x.id), 400); } }) : null;
const quien = llamar ? [textoContacto(t), textoEvento(t)].filter(Boolean) : [];
tarjeta = h('article', { class: 'tarjeta-ahora' + (t.id !== ultimoId && ultimoId ? ' entra' : '') + (quien.length ? ' con-llamada' : ''), dataset: { area: t.area }, 'aria-label': 'Lo que toca ahora' },
h('div', { class: 'fila entre' },
h('span', { class: 'chip chip-sobre-area' }, icono(t.kind || 'otro'), `${nombreArea(t.area)} · ${nombreTipo(t.kind)}`),
h('span', { class: 'razon', text: explainReason(r) })),
h('h1', { class: 'tarjeta-titulo' }, h('span', { class: 'oculto-visual', text: 'Ahora: ' }), t.title),
llamaAhora ? [h('p', { class: 'cifra-min', text: '¿Llamas ahora?' }),
h('p', { class: 'cifra-pre', text: `Era a las ${(r.detalle?.hora || '').replace(/^0/, '')}. Si ya hablaron, toca Hecho.` })]
: paso ? [h('p', { class: 'cifra-min', text: 'Ya pasaste lo planeado' }),
h('p', { class: 'cifra-pre', text: paso.sesion ? '¿La terminamos o la dejamos en pausa?' : '¿Ya la terminaste o le falta?' })]
: trozo ? h('p', { class: 'cifra-min cifra-avance', text: `Avanza ${duracion(trozo.min)} · hasta ${trozo.hasta}` })
: h('p', { class: 'cifra' }, avance ? h('span', { class: 'cifra-pre', text: 'Te faltan' }) : null,
h('span', { class: 'cifra-num', text: avance ? `~${minutos}` : String(minutos) }), h('span', { class: 'cifra-min', text: ' min' }),
r.hint === 'fija-tarde' ? null : h('span', { class: 'cifra-hasta', text: corriendo ? ' · empezaste' : ` · hasta ${hasta}` })),
quien.length ? h('div', { class: 'quien' }, quien.map(x => h('p', { text: x }))) : null,
siguientePaso && !llamar ? h('p', { class: 'paso-sig' }, h('span', { class: 'oculto-visual', text: 'Siguiente paso: ' }), '→ ', siguientePaso.text) : null,
llamar ? h('div', { class: 'acciones-llamada' }, llamar, btnHecho)
: btnEmpezar ? h('div', { class: 'acciones-llamada acciones-ahora' }, ...(trozo ? [btnHecho, btnEmpezar] : [btnEmpezar, btnHecho])) : btnHecho,
btnReprogramar,
btnAvance,
btnMas,
h('button', { type: 'button', class: 'btn btn-chico btn-sobre btn-detalle', onclick: () => abrirTarea(ctx, t.id) }, pasos.length ? `Pasos ${pasos.filter(p => p.done).length} de ${pasos.length}` : 'Detalles'));
} else {
const soloPasadas = r.reason === 'vacio' ? pasadas : [];
const completo = r.reason === 'vacio' && !soloPasadas.length && isDayComplete(st, store.hoyDe(now));
const salida = !completo && !soloPasadas.length && (r.reason === 'descanso' || r.reason === 'vacio') ? enEscuela(st, now) : null;
const clave = completo ? 'completo' : r.reason;
const hoyDescanso = clave === 'vacio' && !soloPasadas.length && esDiaDescanso(st.settings, r.today || store.hoyDe(now));
const [tit, sub] = soloPasadas.length
? ['Nada más por ahora', `${soloPasadas.length === 1 ? `«${soloPasadas[0].title}» ya pasó su hora` : `${soloPasadas.length} cosas con hora fija ya pasaron`}. Solo dime abajo si se hizo.`]
: salida
? ['En la escuela', `Hasta las ${salida}. ${r.next?.length ? 'Al salir sigue lo de abajo.' : 'Al salir, tarde libre.'}`]
: hoyDescanso ? ['Hoy es tu día de descanso', 'No hay nada pendiente. A tomar aire.']
: clave === 'descanso' ? mensajeDescanso(r) : MENSAJES[clave] || MENSAJES.vacio;
const descansoDia = r.hint === 'descanso-dia' || hoyDescanso || r.hint === 'sin-escuela';
const rato = r.reason === 'descanso' && !salida && r.hint !== 'casi-dormir' && !descansoDia ? ratoDeAhora(store, st, now) : null;
const adelantar = (r.hint === 'descanso-dia' && r.descansoDia?.esperan) || (r.hint === 'sin-escuela' && r.sinEscuelaDia?.esperan)
? h('button', { type: 'button', class: 'btn btn-ancho btn-adelantar', onclick: () => { adelantarDia = store.hoyDe(now); pintar(); devolverFoco(null); } }, icono('play'), 'Quiero adelantar algo')
: null;
const dibujo = soloPasadas.length ? 'reloj' : salida ? 'calendario' : clave === 'completo' ? 'estrella' : clave === 'vacio' && !hoyDescanso ? 'sol' : 'hoja';
tarjeta = h('article', { class: 'tarjeta-ahora vacia', dataset: { area: 'nada' } },
ilustracion(dibujo, 'ilus ilus-ahora'),
h('h1', { class: 'tarjeta-titulo' }, h('span', { class: 'oculto-visual', text: 'Ahora: ' }), tit),
h('p', { class: 'suave', text: rato?.items[0]?.parcial || rato?.items[0]?.step ? `Nada cabe completo ${r.hint === 'antes-de-compromiso' ? 'antes de tu compromiso' : 'ahora'}, pero puedes avanzar un poco.` : sub }),
rato?.items.length ? h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: () => abrirTengoUnRato(ctx, { minutos: rato.rato, maxMin: rato.hueco }) }, icono('reloj'), `Tengo un rato · ${duracion(rato.rato)}`) : null,
adelantar,
r.reason !== 'dormir' && !salida ? h('button', { type: 'button', class: 'btn btn-ancho' + (rato?.items.length || soloPasadas.length || descansoDia ? '' : ' btn-tinta'), onclick: () => abrirFormulario(ctx, {}) }, icono('mas'), 'Agregar algo') : null);
}
ultimoId = t?.id || null;
const despues = h('section', { class: 'despues', 'aria-labelledby': 'tit-despues' },
h('h2', { id: 'tit-despues', class: 'tit-seccion', text: 'Después' }),
r.next?.length ? h('div', { class: 'pila' }, r.next.slice(0, 2).map(n => (n.id === r.llamadaEspera?.id
? h('div', { class: 'fila llamada-espera-fila' },
h('button', { type: 'button', class: 'btn llamada-espera', onclick: () => abrirTarea(ctx, n.id) }, icono('llamada'),
h('span', { text: `Llamada de las ${r.llamadaEspera.hora.replace(/^0/, '')}: ¿la hiciste?` })),
h('button', { type: 'button', class: 'btn btn-chico btn-hecho-espera', 'aria-label': `Hecho: ${n.title}`, onclick: e => {
const b = e.currentTarget;
if (b.disabled) return;
b.disabled = true;
terminarTarea(ctx, n.id, b);
} }, icono('check'), 'Hecho'))
: filaTarea(n, { alTocar: x => abrirTarea(ctx, x.id), ajustes: st.settings, ahora: now, avance: r.avances?.[n.id] }))))
: h('p', { class: 'suave', text: despuesVacio(st, now, r, t) }));
const rp = repartirPasadas(pasadas, r.today || store.hoyDe(now));
const filasPasadas = rp.visibles.length ? grupoSePaso(ctx, rp.visibles, { titulo: '¿Se hizo?', id: 'tit-se-hizo' }) : null;
const masPasadas = rp.grupo.length ? h('button', { type: 'button', class: 'btn btn-chico btn-ancho pasadas-mas', onclick: () => {
const hoja = ctx.abrirHoja({
titulo: 'De días pasados',
cuerpo: [
h('p', { class: 'suave', text: 'Solo dime qué pasó con cada una. Nada se pierde.' }),
grupoSePaso(ctx, rp.grupo, { titulo: '¿Se hicieron?', sub: true, enHoja: true, id: 'tit-pasadas-viejas' }),
],
pie: [h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => hoja.cerrar() }, 'Listo')],
});
} }, icono('reloj'), h('span', { text: rp.texto })) : null;
const seHizo = filasPasadas || masPasadas ? h('div', { class: 'pila se-hizo-ahora' }, filasPasadas, masPasadas) : null;
const volver = r.descansoDia?.adelantando ? h('div', { class: 'fila entre volver-descanso' },
h('p', { class: 'suave', text: 'Hoy es tu día de descanso: esto es adelantar.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-plano', onclick: () => { adelantarDia = null; pintar(); devolverFoco(null); } }, 'Volver al descanso'))
: r.sinEscuelaDia?.adelantando ? h('div', { class: 'fila entre volver-descanso' },
h('p', { class: 'suave', text: 'Hoy no hay escuela: esto es adelantar.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-plano', onclick: () => { adelantarDia = null; pintar(); devolverFoco(null); } }, 'Dejar de adelantar')) : null;
ranura = h('div', { role: 'status', class: 'ranura-toque' });
agrandadaAl = agrandada();
if (saludo && saludo.dia !== store.hoyDe(now)) saludo = null;
const lineaSaludo = saludo ? h('div', { class: 'fila entre saludo-dia', role: 'note' },
h('p', { class: 'suave saludo-txt', text: saludo.texto }),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': 'Cerrar el resumen', onclick: cerrarSaludo }, icono('cerrar'))) : null;
const lineaGoogle = faltaGoogle(st, now, r) ? h('div', { class: 'fila entre sin-google-ahora', role: 'note' },
h('p', { class: 'suave', text: `${TEXTO_SIN_GOOGLE}.` }),
h('button', { type: 'button', class: 'btn btn-chico btn-plano', onclick: () => { cerrarSinGoogle(); ctx.navegar('ajustes/google'); } }, 'Conectar Google'),
h('button', { type: 'button', class: 'btn btn-icono btn-plano', 'aria-label': 'Cerrar el aviso de Google', onclick: () => { cerrarSinGoogle(); pintar(); devolverFoco(null); } }, icono('cerrar'))) : null;
const hoyP = store.hoyDe(now);
if (lineaSaludo && saludoVisto !== hoyP) { saludoVisto = hoyP; setKv(CLAVE_SALUDO, { dia: hoyP }).catch(() => {}); }
cupoImportante = !(lineaSaludo && lineaGoogle);
el.append(...[cab, ...(agrandadaAl ? [tarjeta, ranura, lineaSaludo, lineaGoogle] : [lineaSaludo, ranura, tarjeta, lineaGoogle]), volver, ...(t ? [despues, seHizo] : [seHizo, despues])].filter(Boolean));
pintarToque();
firma = firmaDe(r, st);
}
let firma = '';
const elegir = (st, now) => { const hoy = store.hoyDe(now); if (adelantarDia && adelantarDia !== hoy) adelantarDia = null; return pickNow(st, now, { adelantar: adelantarDia === hoy }); };
const firmaPaso = (r, st) => { const p = r.now && (r.now.status === 'en_curso' || conAvance(r.now)) ? pasoLoPlaneado(r.now, st.settings, store.ahora()) : null; return p ? `paso${p.sesion ? 'S' : ''}` : ''; };
const firmaDe = (r, st) => [r.reason, r.hint, r.reason === 'dormir' ? '' : pasadasDeHoy(st, store.ahora(), r.today).map(x => x.id).join(','), firmaPaso(r, st),
r.descansoDia ? `${r.descansoDia.adelantando}:${r.descansoDia.esperan}:${r.descansoDia.vencen.map(x => x.id).join(',')}` : '', r.sinEscuelaDia ? `${r.sinEscuelaDia.adelantando}:${r.sinEscuelaDia.ids.join(',')}` : '', r.now?.durationMin, JSON.stringify(r.detalle || null), JSON.stringify(r.avances || null), r.llamadaEspera?.id, r.now?.id, r.now?.status, r.now?.workedMin, (r.now?.steps || []).filter(p => p.done).length, ...(r.next || []).slice(0, 2).map(n => n.id + n.status), store.hoyDe(store.ahora()), st.settings.bedtime, firmaRato(r, st), faltaGoogle(st, store.ahora(), r) ? 'sg' : '',
r.next?.length ? '' : despuesVacio(st, store.ahora(), r, r.now)].join('|');
const firmaRato = (r, st) => { if (r.reason !== 'descanso') return ''; const x = ratoDeAhora(store, st, store.ahora()); return `${x.rato}:${x.items.length}`; };
function alTic() {
const st = store.getState(), now = store.ahora(), r = elegir(st, now);
if (firmaDe(r, st) !== firma) return pintar();
if (r.hint === 'avance') return;
const hasta = el.querySelector('.cifra-hasta');
if (r.now?.status === 'en_curso') {
const num = el.querySelector('.cifra-num');
if (num) num.textContent = `~${remainingMin(r.now, st.settings, now)}`;
} else if (hasta && r.now) {
const min = conAvance(r.now) ? remainingMin(r.now, st.settings, now) : (r.now.durationMin || 0);
const fin = r.hasta || hm(new Date(now.getTime() + min * 60000));
hasta.textContent = ` · hasta ${fin}`;
}
}
let bloqueoHasta = 0;
function bloquearSiHaceFalta(b) {
const falta = bloqueoHasta - Date.now();
if (falta <= 0) return;
b.disabled = true; b.classList.add('en-espera');
setTimeout(() => { b.disabled = false; b.classList.remove('en-espera'); }, falta);
}
function hecho(t, boton) {
if (boton.disabled || Date.now() < bloqueoHasta) return;
boton.disabled = true;
bloqueoHasta = Date.now() + 900;
terminarTarea(ctx, t.id, boton);
}
pintar();
let obs = null;
try {
obs = new MutationObserver(() => { if (agrandada() !== agrandadaAl) pintar(); });
obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-letra', 'data-texto'] });
} catch {}
const quitar = [store.subscribe(pintar), ctx.alTic(alTic), alCambiarSync(pintarToque), () => obs?.disconnect()];
return () => quitar.forEach(f => f());
}

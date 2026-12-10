import { loadGis, pedirToken, revocar, crearSesion, crearCalendario, ALCANCES, ALCANCE_BASE } from '../plataforma/google.js';
export { ALCANCES };
import { sincronizar, contarPendientes, confirmarBorrados, descartarBorrados, resolverRespaldo, resolverCalendario } from './motor.js';
import { colaSync } from '../data/sync-cola.js';
import { getKv, setKv } from '../data/storage.js';
import { compromisosPasados, esCopia, AREAS_SUBEN } from '../core/sync.js';
const VUELTA_MS = 120000, TRAS_CAMBIO_MS = 10000, MAX_REGISTRO = 20, CLAVE_REGISTRO = 'sync-registro';
const RE_CLIENTE = /^[\w-]+\.apps\.googleusercontent\.com$/;
export const clientIdValido = v => RE_CLIENTE.test(String(v || '').trim());
export const areasQueSuben = s => (Array.isArray(s?.areas) ? s.areas : AREAS_SUBEN);
let ctx = null, sesion = null, google = null, oauth2 = null, ventana = false, falso = null;
let espera = null, ultimoIntento = 0, avisoReconectar = false, registro = null, cuenta = null, toqueVisto = null;
let quiereLectura = false, respaldoVisto = false, otraCuenta = false, tokenNuevo = false, calendarioVisto = false;
const avisados = new Set(), borradosVistos = new Set();
const est = { corriendo: false, error: null, ultimoSync: 0, pendientes: 0, enlazado: false, porBorrar: [], respaldo: false, calendario: null, lectura: false };
const oyentes = new Set();
const avisarOyentes = () => oyentes.forEach(fn => { try { fn(); } catch { } });
export const alCambiarSync = fn => { oyentes.add(fn); return () => oyentes.delete(fn); };
const ajustes = () => ctx.store.getState().settings.sync || {};
const ponerAjustes = cambio => ctx.store.updateSettings({ sync: { ...ajustes(), ...cambio } });
const ahoraMs = () => ctx.store.ahora().getTime();
const errorToken = () => Object.assign(new Error('google: token'), { codigo: 'token' });
function prepararSesion(clientId) {
sesion = crearSesion(async () => {
if (!ventana) throw errorToken();
const incluirLectura = quiereLectura || !!(ajustes().calendarios || []).length;
const elegir = otraCuenta || !(est.enlazado || est.ultimoSync);
if (falso && otraCuenta) falso.elegirCuenta?.();
const r = falso ? { token: falso.token, expira: Date.now() + 3600000, lectura: incluirLectura }
: await pedirToken(clientId, ALCANCE_BASE, { oauth2: (oauth2 = await loadGis()), incluirLectura, prompt: elegir ? 'select_account' : '', hint: elegir ? undefined : ajustes().cuenta || undefined });
est.lectura = !!r.lectura;
tokenNuevo = true;
return r;
});
google = crearCalendario({ token: o => sesion.token(o), ...(falso ? { fetch: falso.fetch, esperar: async () => {} } : {}) });
}
export function estadoSync() {
const s = ajustes();
const conToken = !!sesion?.conectada();
return { ...est, lectura: conToken && est.lectura, clientId: s.clientId || '', conectado: !!s.conectado, conToken, enLinea: globalThis.navigator?.onLine !== false };
}
const MENSAJES = {
permisos: 'Google no dio permiso. Revisa que la API de Calendar esté habilitada y vuelve a conectar.',
limite: 'Google pidió una pausa. Lo intento en un rato.',
servidor: 'Google no respondió. Lo intento en un rato.',
calendario: 'No encuentro tu calendario "Mi Día" en esta cuenta de Google.',
bloqueada: 'Toca otra vez para abrir la ventana de Google.',
config: 'Revisa el ID de cliente.',
cancelado: 'Cerraste la ventana de Google sin conectar.',
gis: 'No abrió la ventana de Google. Intenta otra vez.',
otro: 'Algo falló al sincronizar. Lo intento otra vez luego.',
};
export const mensajeError = c => ({ token: 'Google no dejó conectar. Intenta otra vez.', 'sin-red': 'Sin internet. Conecta cuando vuelva la red.' }[c] || MENSAJES[c] || MENSAJES.otro);
export const hace = ms => (ms < 60000 ? 'hace un momento' : ms < 3600000 ? `hace ${Math.round(ms / 60000)} min` : ms < 86400000 ? `hace ${Math.round(ms / 3600000)} h` : `hace ${Math.round(ms / 86400000)} d`);
export function textoEstado(e, ms) {
if (!e.conectado) return { tipo: 'apagado', texto: e.clientId ? 'Sin conectar.' : 'Sin conectar. Primero pega tu ID de cliente.' };
if (e.corriendo) return { tipo: 'ok', texto: 'Sincronizando…' };
if (e.respaldo) return { tipo: 'decidir', texto: 'Esperando que elijas qué manda' };
if (e.calendario) return { tipo: 'decidir', texto: 'No encuentro tu calendario "Mi Día" en esta cuenta' };
if (!e.conToken || e.error === 'token') return { tipo: 'reconectar', texto: 'Toca para volver a conectar' };
const n = e.pendientes, cambios = n ? `${n} ${n === 1 ? 'cambio' : 'cambios'} sin subir` : '';
if (!e.enLinea || e.error === 'sin-red') return { tipo: 'espera', texto: `Sin internet: se sube al volver${n ? ` (${cambios})` : ''}` };
if (e.error) return { tipo: 'error', texto: MENSAJES[e.error] || MENSAJES.otro };
if (n) return { tipo: 'espera', texto: cambios };
return { tipo: 'ok', texto: e.ultimoSync ? `Al día · ${hace(Math.max(0, ms - e.ultimoSync))}` : 'Al día' };
}
export function textoConflicto(c) {
if (c.tipo === 'borrada-alla') return `"${c.title}" se borró en Google, pero la cambiaste aquí: la volví a subir`;
if (c.tipo === 'borrada-aqui') return `Borraste "${c.title}" aquí, pero cambió en Google: volvió con esos cambios`;
return `"${c.title}" cambió aquí y en Google: guardé las dos versiones en las notas`;
}
const ETIQUETA = { subida: 'Subí a Google', quitada: 'Quité de Google', nueva: 'Nueva desde Google', cambio: 'Cambió en Google', borrada: 'Se borró en Google' };
const unaPorTarea = lista => [...new Map(lista.map(c => [c.id, c])).values()];
export const listaAvisos = res => (res.avisos || []).map(a => (typeof a === 'string' ? { texto: a } : { texto: String(a?.texto || ''), id: a?.id || null })).filter(a => a.texto);
const IMPORTANTES = new Set(['descartada', 'calendario']);
export const avisosImportantes = res => (res.avisos || []).filter(a => IMPORTANTES.has(a?.tipo) && a.texto);
export const MAX_TITULOS = 8;
export function textoBorrados(lista) {
const n = lista.length;
return {
titulo: `En Google se ${n === 1 ? 'borró 1 tarea que aquí sigue' : `borraron ${n} tareas que aquí siguen`}`,
titulos: lista.slice(0, MAX_TITULOS).map(x => x.titulo || x.title || 'Sin título'),
mas: n > MAX_TITULOS ? `y ${n - MAX_TITULOS} más` : '',
};
}
export const haceDias = ms => { const d = Math.floor(Math.max(0, ms) / 864e5); return d === 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };
export function entradasDe(res, ms) {
const out = (res.detalle || []).map(d => ({ ms, tipo: d.tipo, texto: `${ETIQUETA[d.tipo] || 'Cambio'}: ${d.title}` }));
for (const c of unaPorTarea(res.conflictos || [])) out.push({ ms, tipo: 'conflicto', texto: textoConflicto(c), id: c.id });
if (res.externos) out.push({ ms, tipo: 'externos', texto: `Tus calendarios: ${res.externos} ${res.externos === 1 ? 'compromiso al día' : 'compromisos al día'}` });
for (const a of listaAvisos(res)) out.push({ ms, tipo: 'aviso', texto: a.texto, ...(a.id ? { id: a.id } : {}) });
return out.reverse();
}
export async function cambiosRecientes() {
if (!registro) { const v = await getKv(CLAVE_REGISTRO).catch(() => null); registro = Array.isArray(v) ? v : []; }
return registro;
}
async function anotar(entradas) {
const prev = await cambiosRecientes();
const nuevas = entradas.filter(e => e.tipo !== 'aviso' || !prev.some(p => p.texto === e.texto && e.ms - p.ms < 6 * 3600000));
if (!nuevas.length) return;
registro = [...nuevas, ...prev].slice(0, MAX_REGISTRO);
await setKv(CLAVE_REGISTRO, registro).catch(() => {});
}
async function contar() {
est.pendientes = await contarPendientes(ctx.store, colaSync()).catch(() => est.pendientes);
avisarOyentes();
}
const contarLuego = () => { clearTimeout(cuenta); cuenta = setTimeout(contar, 400); };
export function programar(ms = TRAS_CAMBIO_MS) { clearTimeout(espera); espera = setTimeout(() => intentar(), ms); }
export async function intentar({ manual = false } = {}) {
clearTimeout(espera); espera = null;
const s = ajustes();
if (!s.conectado || !clientIdValido(s.clientId)) return null;
ultimoIntento = Date.now();
if (!sesion) prepararSesion(s.clientId);
if (!sesion.conectada()) { est.error = 'token'; await contar(); avisarReconectar(); return null; }
est.corriendo = true; avisarOyentes();
const antes = new Map(ctx.store.getState().tasks);
const verificarCuenta = tokenNuevo && est.lectura;
const res = await sincronizar(ctx.store, google, colaSync(), { enLinea: () => globalThis.navigator?.onLine !== false, verificarCuenta });
if (!res.error && verificarCuenta) tokenNuevo = false;
est.corriendo = false;
est.error = res.error || null;
est.pendientes = res.pendientes;
est.respaldo = res.requiereDecision === 'respaldo';
est.calendario = res.requiereDecision === 'calendario' ? { ...(res.cuenta ? { cuenta: res.cuenta } : {}) } : res.error ? est.calendario : null;
if (est.respaldo || est.calendario) est.porBorrar = [];
else if (!res.error) { est.ultimoSync = ahoraMs(); est.porBorrar = res.porBorrar || []; }
if (!res.error && !res.requiereDecision && toqueVisto?.dia === hoyStr()) cerrarToque();
est.enlazado = !!(await colaSync().leerEstado().catch(() => ({ calendarId: est.enlazado })))?.calendarId;
await anotar(entradasDe(res, ahoraMs()));
avisosDe(res, antes);
if (est.respaldo) preguntarRespaldo();
else if (est.calendario) preguntarCalendario();
else if (est.porBorrar.length) preguntarBorrados();
if (res.error === 'token') avisarReconectar();
else if (manual && res.error) ctx.avisar(mensajeError(res.error), { ms: 6000, tipo: 'error' });
avisarOyentes();
return res;
}
function avisosDe(res, antes) {
const quitadas = (res.borradas || []).map(b => antes.get(b.id)).filter(Boolean);
if (quitadas.length) {
const n = quitadas.length;
ctx.avisar(textoBorradasGoogle(quitadas.map(t => t.title)), { accion: 'Deshacer', ms: 10000, alAccion: () => {
quitadas.forEach(t => ctx.store.restoreTask({ ...t, etagRemota: null }));
ctx.avisar(n === 1 ? 'Volvió a tu lista' : 'Volvieron a tu lista');
programar(1000);
} });
return;
}
const ver = id => () => import('../pantallas/tarea-hoja.js').then(m => m.abrirTarea(ctx, id));
const imp = avisosImportantes(res).find(a => !avisados.has(a.texto));
if (imp) {
avisados.add(imp.texto);
ctx.avisar(imp.texto, imp.id && ctx.store.getState().tasks.has(imp.id) ? { accion: 'Ver', ms: 10000, alAccion: ver(imp.id) } : { ms: 9000 });
return;
}
const lista = unaPorTarea(res.conflictos || []);
if (lista.length) {
const c = lista[0], mas = lista.length > 1 ? ` (y ${lista.length - 1} más en Ajustes)` : '';
ctx.avisar(textoConflicto(c) + mas, { accion: 'Ver', ms: 10000, alAccion: ver(c.id) });
return;
}
const a = listaAvisos(res).find(x => x.id && ctx.store.getState().tasks.has(x.id) && !avisados.has(x.texto));
if (a) { avisados.add(a.texto); ctx.avisar(a.texto, { accion: 'Ver', ms: 10000, alAccion: ver(a.id) }); }
}
function avisarReconectar() {
if (avisoReconectar || !est.pendientes || document.querySelector('.toque-sync')) return;
avisoReconectar = true;
const n = est.pendientes;
ctx.avisar(`${n} ${n === 1 ? 'cambio espera' : 'cambios esperan'} para subir a Google`, { accion: 'Conectar', ms: 10000, alAccion: () => conectar() });
}
export async function conectar({ lectura = false, cuenta = false } = {}) {
const s = ajustes();
if (!clientIdValido(s.clientId)) return { error: 'config' };
if (!sesion) prepararSesion(s.clientId);
ventana = true; quiereLectura = lectura; otraCuenta = cuenta;
try { await sesion.token({ renovar: true }); }
catch (e) { est.error = e?.codigo || 'otro'; avisarOyentes(); return { error: est.error }; }
finally { ventana = false; quiereLectura = false; otraCuenta = false; }
avisoReconectar = false; est.error = null;
if (!s.conectado) ponerAjustes({ conectado: true });
intentar({ manual: true });
return { ok: true, lectura: est.lectura };
}
export async function desconectar() {
try {
const tk = sesion?.conectada() ? await sesion.token() : null;
if (tk) await Promise.race([revocar(tk, falso ? { fetch: falso.fetch } : { oauth2 }), new Promise(ok => setTimeout(ok, 4000))]);
} catch { }
sesion?.salir();
sesion = null; google = null; est.error = null; est.enlazado = false; est.lectura = false; est.calendario = null;
await colaSync().guardarEstado({ calendarId: null, syncToken: null }).catch(() => {});
ponerAjustes({ conectado: false });
avisarOyentes();
}
export async function calendariosParaElegir() {
if (!sesion?.conectada()) return { error: 'token' };
try {
const miDia = (await colaSync().leerEstado()).calendarId;
const lista = await google.listarCalendarios();
return { lista: lista.filter(c => c.id && c.id !== miDia && c.summary !== 'Mi Día').map(c => ({ id: c.id, nombre: c.summaryOverride || c.summary || 'Sin nombre' })) };
} catch (e) { return { error: e?.codigo || 'otro' }; }
}
export const enGoogleDeArea = area => [...ctx.store.getState().tasks.values()].filter(t => t.area === area && t.eventoRemoto && !esCopia(t));
export async function quitarDeGoogle(area) {
const ts = enGoogleDeArea(area);
for (const t of ts) await colaSync().agregar({ clave: `ev:${t.eventoRemoto}`, tipo: 'borrar', ev: t.eventoRemoto, etag: null, title: t.title, area });
ctx.store.aplicarSync(ts.map(t => ({ tipo: 'enlace', id: t.id, eventoRemoto: null, etagRemota: null, baseSync: null, syncedAt: null })));
programar(500);
return ts.length;
}
export async function cambiarArea(area, sube) {
const antes = areasQueSuben(ajustes());
ponerAjustes({ areas: sube ? [...new Set([...antes, area])] : antes.filter(a => a !== area) });
if (sube) {
const cola = colaSync();
await cola.quitar((await cola.todas()).filter(o => o.area === area && o.clave.startsWith('ev:')).map(o => o.clave));
}
contarLuego(); programar(2000);
}
export async function cuantasSubirian(area) {
const st = ctx.store.getState(), cola = colaSync();
const con = { ...ctx.store, getState: () => ({ ...st, settings: { ...st.settings, sync: { ...ajustes(), areas: [...areasQueSuben(ajustes()), area] } } }) };
return Math.max(0, (await contarPendientes(con, cola).catch(() => 0)) - (await contarPendientes(ctx.store, cola).catch(() => 0)));
}
const hojas = () => import('../pantallas/sync-decisiones.js');
export async function preguntarBorrados({ siempre = false } = {}) {
const lista = est.porBorrar.filter(x => ctx.store.getState().tasks.has(x.id));
if (!lista.length || (!siempre && lista.every(x => borradosVistos.has(x.id)))) return;
if ((await hojas()).hojaBorrados(ctx, lista, textoBorrados(lista), borrar => decidirBorrados(lista.map(x => x.id), borrar))) lista.forEach(x => borradosVistos.add(x.id));
}
export function textoConfirmados({ borradas = 0, quedan = 0 } = {}) {
if (!quedan) return `${borradas === 1 ? 'La mandé' : 'Las mandé'} a la Papelera (en Ajustes, 30 días)`;
const porque = `${quedan === 1 ? 'se queda porque la' : 'se quedan porque las'} cambiaste después`;
return borradas ? `Borré ${borradas}; ${quedan} ${porque}` : porque.replace(/^s/, 'S');
}
export const textoBorradasGoogle = titulos => (titulos.length === 1 ? `Se borró en Google: ${titulos[0]} · está en la Papelera`
: `Se borraron en Google ${titulos.length} tareas · están en la Papelera`);
export async function decidirBorrados(ids, borrar) {
const r = await (borrar ? confirmarBorrados(ctx.store, ids) : descartarBorrados(ctx.store, ids)).catch(() => (borrar ? { borradas: 0, quedan: 0 } : 0));
est.porBorrar = est.porBorrar.filter(x => !ids.includes(x.id));
ids.forEach(id => borradosVistos.delete(id));
avisarOyentes();
ctx.avisar(borrar ? textoConfirmados(r) : `Se ${r === 1 ? 'queda' : 'quedan'}: ${r === 1 ? 'la vuelvo' : 'las vuelvo'} a subir a Google`, { ms: 6000 });
programar(1000);
return r;
}
export async function preguntarRespaldo({ siempre = false } = {}) {
if (!est.respaldo || (respaldoVisto && !siempre)) return;
if ((await hojas()).hojaRespaldo(ctx, decidirRespaldo)) respaldoVisto = true;
}
export async function decidirRespaldo(decision) {
await resolverRespaldo(ctx.store, decision);
est.respaldo = false; avisarOyentes();
ctx.avisar(decision === 'telefono' ? 'Listo: subo esta copia a Google' : 'Listo: junto esta copia con lo de Google', { ms: 5000 });
programar(800);
}
export async function preguntarCalendario({ siempre = false } = {}) {
if (!est.calendario || (calendarioVisto && !siempre)) return;
if ((await hojas()).hojaCalendario(ctx, est.calendario, decidirCalendario)) calendarioVisto = true;
}
export async function decidirCalendario(decision) {
if (decision === 'cuenta') {
calendarioVisto = false;
const r = await conectar({ cuenta: true });
if (r.error) ctx.avisar(mensajeError(r.error), { ms: 6000, tipo: 'error' });
return r;
}
await resolverCalendario(ctx.store, 'crear');
est.calendario = null; calendarioVisto = false; tokenNuevo = true; avisarOyentes();
ctx.avisar('Listo: creo "Mi Día" en esta cuenta y subo tus tareas', { ms: 5000 });
programar(800);
return { ok: true };
}
export const papelera = () => ctx.store.papelera();
export async function recuperar(id) { const t = await ctx.store.restaurarDePapelera(id); programar(1000); return t; }
export function cambiarCalendario(cal, { leer, area }) {
const lista = (ajustes().calendarios || []).filter(c => c.id !== cal.id);
const pref = `cal:${cal.id}:`;
const suyas = [...ctx.store.getState().tasks.values()].filter(t => t.importKey?.startsWith(pref) && t.status === 'pendiente');
if (leer) {
const a = area || (ajustes().calendarios || []).find(c => c.id === cal.id)?.area || 'personal';
ponerAjustes({ calendarios: [...lista, { id: cal.id, nombre: cal.nombre, area: a }] });
if (suyas.some(t => t.area !== a)) ctx.store.aplicarSync(suyas.map(t => ({ tipo: 'poner', tarea: { ...t, area: a } })));
} else {
ponerAjustes({ calendarios: lista });
if (suyas.length) ctx.store.aplicarSync(suyas.map(t => ({ tipo: 'borrar', id: t.id })));
}
programar(1500);
}
function podar() {
const ids = compromisosPasados([...ctx.store.getState().tasks.values()], ahoraMs());
if (ids.length) ctx.store.aplicarSync(ids.map(id => ({ tipo: 'borrar', id })));
}
const CLAVE_TOQUE = 'sync-toque';
const hoyStr = () => ctx.store.hoyDe(ctx.store.ahora());
export const lineaDeHoy = (visto, hoy) => !visto || visto.dia !== hoy || !visto.cerrada;
export function toqueAhora() {
if (!ctx) return null;
const s = ajustes(), n = est.pendientes, conPermiso = sesion?.conectada() && est.error !== 'token';
if (!s.conectado || !(est.enlazado || est.ultimoSync) || !clientIdValido(s.clientId) || conPermiso || est.corriendo || globalThis.navigator?.onLine === false) return null;
const hoy = hoyStr();
if (!lineaDeHoy(toqueVisto, hoy)) return null;
if (toqueVisto?.dia !== hoy) { toqueVisto = { dia: hoy, cerrada: false }; setKv(CLAVE_TOQUE, toqueVisto).catch(() => {}); }
return n ? `Toca para sincronizar con Google · ${n} ${n === 1 ? 'cambio espera' : 'cambios esperan'}` : 'Toca para sincronizar con Google';
}
function cerrarToque() {
if (!ctx || (toqueVisto?.dia === hoyStr() && toqueVisto.cerrada)) return;
toqueVisto = { dia: hoyStr(), cerrada: true };
setKv(CLAVE_TOQUE, toqueVisto).catch(() => {});
}
export function descartarToque() { cerrarToque(); avisarOyentes(); }
export async function tocarToque() {
const r = await conectar();
if (r.error !== 'bloqueada') descartarToque();
ctx.avisar(r.error ? mensajeError(r.error) : 'Sincronizando con Google…', { ms: r.error ? 6000 : 3000, tipo: r.error ? 'error' : null });
}
export function iniciarSync(c) {
ctx = c;
const leerEstado = () => colaSync().leerEstado().then(e => {
Object.assign(est, { ultimoSync: e.ultimoSync || 0, enlazado: !!e.calendarId, respaldo: !!e.respaldoPendiente, porBorrar: e.respaldoPendiente ? [] : e.porBorrar || [],
calendario: e.calendarioPendiente ? est.calendario || {} : null });
avisarOyentes();
}).catch(() => {});
leerEstado();
getKv(CLAVE_TOQUE).then(v => { toqueVisto = v?.dia ? { dia: v.dia, cerrada: v.cerrada !== false } : null; avisarOyentes(); }).catch(() => {});
podar();
c.alTic(podar);
c.store.subscribe((_, cambio) => {
if (cambio.tipo === 'sync' || cambio.tipo === 'ajustes' || cambio.errorGuardado) return;
contarLuego();
if (cambio.tipo === 'importado') { respaldoVisto = false; setTimeout(() => leerEstado().then(() => ajustes().conectado && preguntarRespaldo()), 700); }
if (ajustes().conectado) programar();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - ultimoIntento > VUELTA_MS) intentar(); });
addEventListener('online', () => { avisarOyentes(); intentar(); });
addEventListener('offline', avisarOyentes);
setTimeout(() => { contar(); intentar(); }, 2500);
}
export function usarFalso(srv) {
falso = srv; sesion = null; google = null; avisoReconectar = false; est.lectura = false; tokenNuevo = false;
return { caducar: () => { sesion = null; avisarOyentes(); }, intentar };
}

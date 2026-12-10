import { SCHEMA, ajustesIniciales, estadisticasIniciales } from './predeterminados.js';
import { migrar } from './migraciones.js';
import { validarTarea, normalizarTarea, esFecha } from '../core/modelo.js';
import { normalizarServicio, combinarServicio, normalizarSinEscuela } from '../core/escuela.js';
import { normalizarMovidas, combinarMovidas } from '../core/estadisticas.js';
const NOMBRE = 'mi-dia';
const ESPERA_MS = 3000;
const CLAVE_PREVIO = 'respaldoPrevio';
const MAX_ELEMENTOS = 20000;
let db = null;
let previoEnMemoria = null;
const conCodigo = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
function abrir(esperaMs) {
return new Promise((ok, mal) => {
if (!('indexedDB' in globalThis) || !globalThis.indexedDB) return mal(conCodigo('sin-indexeddb', 'sin IndexedDB'));
let terminado = false;
const fin = (fn, v) => { if (terminado) return false; terminado = true; clearTimeout(reloj); fn(v); return true; };
const reloj = setTimeout(() => fin(mal, conCodigo('sin-respuesta', 'IndexedDB no respondió')), esperaMs);
let req;
try { req = indexedDB.open(NOMBRE, 1); } catch (e) { return fin(mal, conCodigo('sin-indexeddb', String(e?.message || e))); }
req.onupgradeneeded = () => {
const d = req.result;
if (!d.objectStoreNames.contains('tasks')) {
const t = d.createObjectStore('tasks', { keyPath: 'id' });
t.createIndex('day', 'day'); t.createIndex('status', 'status');
}
if (!d.objectStoreNames.contains('days')) d.createObjectStore('days', { keyPath: 'date' });
if (!d.objectStoreNames.contains('inbox')) d.createObjectStore('inbox', { keyPath: 'id' });
if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
};
req.onsuccess = () => { if (!fin(ok, req.result)) { try { req.result.close(); } catch { } } };
req.onerror = () => {
const e = req.error;
fin(mal, e?.name === 'VersionError' ? conCodigo('version-nueva', 'La base de datos es de una versión más nueva.') : e);
};
req.onblocked = () => fin(mal, conCodigo('otro', 'bloqueada'));
});
}
const prom = req => new Promise((ok, mal) => { req.onsuccess = () => ok(req.result); req.onerror = () => mal(req.error); });
function tx(stores, modo, fn) {
return new Promise((ok, mal) => {
if (!db) return ok();
const t = db.transaction(stores, modo);
let out, fallo = null;
const abortar = e => { if (fallo) return; fallo = e || new Error('abortada'); try { t.abort(); } catch { } mal(fallo); };
t.oncomplete = () => ok(out);
t.onerror = () => mal(fallo || t.error);
t.onabort = () => mal(fallo || t.error || new Error('abortada'));
try { Promise.resolve(fn(t)).then(v => { out = v; }, abortar); } catch (e) { abortar(e); }
});
}
async function leerTodo() {
return tx(['tasks', 'days', 'inbox', 'kv'], 'readonly', async t => {
const [tasks, days, inbox, kvKeys, kvVals] = await Promise.all([
prom(t.objectStore('tasks').getAll()), prom(t.objectStore('days').getAll()), prom(t.objectStore('inbox').getAll()),
prom(t.objectStore('kv').getAllKeys()), prom(t.objectStore('kv').getAll()),
]);
const kv = {}; kvKeys.forEach((k, i) => { kv[k] = kvVals[i]; });
return { tasks, days, inbox, kv };
});
}
async function escribirTodo(data, limpiar = true, extraKv = {}, borrarKv = []) {
return tx(['tasks', 'days', 'inbox', 'kv'], 'readwrite', t => {
const s = n => t.objectStore(n);
if (limpiar) ['tasks', 'days', 'inbox'].forEach(n => s(n).clear());
borrarKv.forEach(k => s('kv').delete(k));
data.tasks.forEach(x => s('tasks').put(x));
data.days.forEach(x => s('days').put(x));
data.inbox.forEach(x => s('inbox').put(x));
for (const [k, v] of Object.entries({ ...(data.kv || {}), ...extraKv })) if (v !== undefined) s('kv').put(v, k);
});
}
const CLAVES_DATOS = ['settings', 'stats', 'meta', 'servicio', 'papelera', 'movidas'];
export function paraReemplazar(datos) {
const kv = { ...(datos.kv || {}) };
kv.servicio = normalizarServicio(kv.servicio).servicio;
return { data: { ...datos, kv }, borrarKv: CLAVES_DATOS.filter(k => kv[k] === undefined) };
}
function aEstado(data) {
const settings = { ...ajustesIniciales(), ...(data.kv.settings || {}) };
if ('diasSinEscuela' in settings) settings.diasSinEscuela = normalizarSinEscuela(settings.diasSinEscuela);
settings.blocks = { ...ajustesIniciales().blocks, ...(settings.blocks || {}) };
settings.defaultDurations = { ...ajustesIniciales().defaultDurations, ...(settings.defaultDurations || {}) };
return {
tasks: new Map(data.tasks.map(t => [t.id, t])),
days: new Map(data.days.map(d => [d.date, d])),
inbox: data.inbox.sort((a, b) => a.createdAt - b.createdAt),
stats: { ...estadisticasIniciales(), ...(data.kv.stats || {}) },
settings,
servicio: normalizarServicio(data.kv.servicio).servicio,
movidas: normalizarMovidas(data.kv.movidas).movidas,
meta: { schema: SCHEMA, ...(data.kv.meta || {}), schema: SCHEMA },
};
}
const MENSAJES_INIT = {
'sin-indexeddb': 'Este navegador no deja guardar datos.',
'sin-respuesta': 'El almacenamiento del teléfono no respondió.',
'version-nueva': 'Tus datos son de una versión más nueva de Mi Día.',
'otro': 'No se pudo abrir el almacenamiento.',
};
export async function init({ esperaMs = ESPERA_MS } = {}) {
try {
db = await abrir(esperaMs);
let data = await leerTodo();
const desde = data.kv.meta?.schema || SCHEMA;
if (desde > SCHEMA) throw conCodigo('version-nueva', 'Los datos son de una versión más nueva de la app.');
if (desde < SCHEMA) {
await tx(['kv'], 'readwrite', t => t.objectStore('kv').put(structuredClone(data), 'respaldo-previo'));
data = migrar(data, desde, SCHEMA);
data.kv.meta = { ...(data.kv.meta || {}), schema: SCHEMA };
await escribirTodo(data);
}
return { estado: aEstado(data), memoria: false };
} catch (e) {
try { db?.close(); } catch { }
db = null;
const codigo = MENSAJES_INIT[e?.codigo] ? e.codigo : 'otro';
return {
estado: aEstado({ tasks: [], days: [], inbox: [], kv: {} }), memoria: true,
error: codigo, mensaje: MENSAJES_INIT[codigo], detalle: String(e?.message || e),
};
}
}
const put = (store, v, k) => tx([store], 'readwrite', t => { k === undefined ? t.objectStore(store).put(v) : t.objectStore(store).put(v, k); });
const del = (store, k) => tx([store], 'readwrite', t => { t.objectStore(store).delete(k); });
export const putTask = t => put('tasks', t);
export const deleteTask = id => del('tasks', id);
export const putDay = d => put('days', d);
export const deleteDay = fecha => del('days', fecha);
export const putInbox = n => put('inbox', n);
export const deleteInbox = id => del('inbox', id);
export const setSettings = s => put('kv', s, 'settings');
export const setStats = s => put('kv', s, 'stats');
export const setMeta = m => put('kv', m, 'meta');
export const setServicio = s => put('kv', s, 'servicio');
const kvMemoria = new Map();
export const getKv = k => (db ? tx(['kv'], 'readonly', t => prom(t.objectStore('kv').get(k))) : Promise.resolve(structuredClone(kvMemoria.get(k))));
export const setKv = (k, v) => (db ? put('kv', v, k) : (kvMemoria.set(k, structuredClone(v)), Promise.resolve()));
export function lote({ tasks = [], deletes = [] }) {
return tx(['tasks'], 'readwrite', t => { const s = t.objectStore('tasks'); tasks.forEach(x => s.put(x)); deletes.forEach(id => s.delete(id)); });
}
export function exportAll(estado, ahoraMs, papelera = []) {
return JSON.stringify({
app: 'mi-dia', schema: SCHEMA, exportedAt: ahoraMs,
data: { tasks: [...estado.tasks.values()], days: [...estado.days.values()], inbox: estado.inbox, kv: { settings: estado.settings, stats: estado.stats, meta: estado.meta, servicio: estado.servicio, papelera, movidas: estado.movidas } },
});
}
export const papeleraValida = l => (Array.isArray(l) ? l.filter(x => esObjeto(x) && esObjeto(x.tarea) && typeof x.tarea.id === 'string' && x.tarea.id
&& typeof x.tarea.title === 'string' && Number.isFinite(x.ms)) : []);
const esObjeto = v => !!v && typeof v === 'object' && !Array.isArray(v);
const OPCIONALES = ['contacto', 'evento', 'lugar', 'iep', 'curso', 'paraEntrega'];
const NOMBRE_CAMPO = { contacto: 'el contacto', evento: 'el evento', lugar: 'el lugar', iep: 'el dato del IEP', curso: 'el curso', paraEntrega: 'la entrega del bloque' };
export function validarRespaldo(json) {
const errores = [], avisos = [];
const fallar = m => ({ ok: false, errores: [...errores, m].filter(Boolean), avisos, datos: null });
let obj = json;
if (typeof json === 'string') {
try { obj = JSON.parse(json); } catch { return fallar('El archivo no es un respaldo válido.'); }
}
if (!esObjeto(obj) || obj.app !== 'mi-dia' || !esObjeto(obj.data)) return fallar('Este archivo no es un respaldo de Mi Día.');
const schema = obj.schema === undefined ? 1 : Number(obj.schema);
if (!Number.isInteger(schema) || schema < 1) return fallar('El respaldo no dice de qué versión es.');
if (schema > SCHEMA) return fallar('Este respaldo es de una versión más nueva de Mi Día. Actualiza la app y vuelve a intentarlo.');
const d = obj.data;
for (const k of ['tasks', 'days', 'inbox']) {
if (!Array.isArray(d[k])) errores.push(`El respaldo está incompleto: falta la lista "${k}".`);
else if (d[k].length > MAX_ELEMENTOS) errores.push(`El respaldo trae demasiados elementos en "${k}".`);
}
const kv = d.kv === undefined ? {} : d.kv;
if (!esObjeto(kv)) errores.push('El respaldo tiene los ajustes dañados.');
else for (const k of ['settings', 'stats', 'meta', 'servicio', 'movidas']) {
if (kv[k] !== undefined && kv[k] !== null && !esObjeto(kv[k])) errores.push(`El respaldo tiene "${k}" dañado.`);
}
if (errores.length) return fallar();
let data;
try {
data = migrar(structuredClone({ tasks: d.tasks, days: d.days, inbox: d.inbox, kv: { settings: kv.settings || undefined, stats: kv.stats || undefined, meta: kv.meta || undefined, servicio: kv.servicio || undefined, movidas: kv.movidas || undefined } }), schema, SCHEMA);
} catch { return fallar('No se pudo actualizar el respaldo a esta versión.'); }
if (data.kv.settings && 'diasSinEscuela' in data.kv.settings) {
const crudo = data.kv.settings.diasSinEscuela;
const limpio = normalizarSinEscuela(crudo);
const n = Array.isArray(crudo) ? crudo.length : 1;
if (limpio.length < n) avisos.push('Días sin escuela: se arregló o se quitó algún dato dañado o repetido.');
data.kv.settings = { ...data.kv.settings, diasSinEscuela: limpio };
}
const settings = { ...ajustesIniciales(), ...(data.kv.settings || {}) };
const tasks = new Map();
data.tasks.forEach((t, i) => {
const ref = `Tarea ${i + 1}`;
if (!esObjeto(t) || typeof t.id !== 'string' || !t.id) { errores.push(`${ref}: no tiene id.`); return; }
let x = t;
if (!validarTarea(x).ok) {
x = normalizarTarea(t, settings);
let v = validarTarea(x);
const campos = v.errors.map(e => e.split(':')[0]);
if (!v.ok && campos.every(c => OPCIONALES.includes(c))) {
x = { ...x, ...Object.fromEntries(campos.map(c => [c, null])) };
v = validarTarea(x);
if (v.ok) avisos.push(`${ref}: ${[...new Set(campos)].map(c => NOMBRE_CAMPO[c]).join(', ')} estaba dañado y se quitó.`);
} else if (v.ok) avisos.push(`${ref}: se arregló algún dato.`);
if (!v.ok) { errores.push(`${ref}: ${v.errors[0]}`); return; }
}
if (tasks.has(x.id)) avisos.push(`${ref}: id repetido, se usa la última.`);
tasks.set(x.id, x);
});
const days = new Map();
data.days.forEach((l, i) => {
if (!esObjeto(l) || !esFecha(l.date)) { avisos.push(`Registro de día ${i + 1}: se omitió.`); return; }
days.set(l.date, l);
});
const inbox = new Map();
data.inbox.forEach((n, i) => {
const ref = `Nota ${i + 1}`;
if (!esObjeto(n) || typeof n.id !== 'string' || !n.id || typeof n.text !== 'string') { errores.push(`${ref}: está dañada.`); return; }
inbox.set(n.id, {
...n,
via: n.via === 'voz' ? 'voz' : 'texto',
createdAt: Number.isFinite(n.createdAt) ? n.createdAt : 0,
processed: !!n.processed,
taskId: typeof n.taskId === 'string' ? n.taskId : null,
});
});
let servicio;
if (data.kv.servicio) {
const ns = normalizarServicio(data.kv.servicio);
if (ns.descartados) avisos.push(ns.descartados === 1 ? 'Minutos de servicio: se omitió 1 dato dañado.' : `Minutos de servicio: se omitieron ${ns.descartados} datos dañados.`);
servicio = ns.servicio;
}
let movidas;
if (data.kv.movidas) {
const nm = normalizarMovidas(data.kv.movidas);
if (nm.descartados) avisos.push(nm.descartados === 1 ? 'Lo que se movió: se omitió 1 dato dañado.' : `Lo que se movió: se omitieron ${nm.descartados} datos dañados.`);
movidas = nm.movidas;
}
if (errores.length) return fallar();
let papelera;
if (kv.papelera !== undefined && kv.papelera !== null) {
papelera = papeleraValida(kv.papelera);
const malas = (Array.isArray(kv.papelera) ? kv.papelera.length : 1) - papelera.length;
if (malas) avisos.push(malas === 1 ? 'Papelera: se omitió 1 dato dañado.' : `Papelera: se omitieron ${malas} datos dañados.`);
}
const kvLimpio = { meta: { ...(data.kv.meta || {}), schema: SCHEMA } };
if (data.kv.settings) kvLimpio.settings = data.kv.settings;
if (data.kv.stats) kvLimpio.stats = data.kv.stats;
if (servicio) kvLimpio.servicio = servicio;
if (papelera) kvLimpio.papelera = papelera;
if (movidas) kvLimpio.movidas = movidas;
return { ok: true, errores: [], avisos, datos: { tasks: [...tasks.values()], days: [...days.values()], inbox: [...inbox.values()], kv: kvLimpio } };
}
const soloDatos = kv => { const o = {}; for (const k of CLAVES_DATOS) if (kv?.[k] !== undefined) o[k] = kv[k]; return o; };
export async function importAll(json, { mode = 'reemplazar', ahoraMs = Date.now(), estadoActual = null, papeleraActual = [] } = {}) {
const v = validarRespaldo(json);
if (!v.ok) throw Object.assign(new Error(v.errores[0]), { errores: v.errores, avisos: v.avisos });
let data = v.datos;
let actual;
if (db) {
const leido = await leerTodo();
actual = { ...leido, kv: soloDatos(leido.kv) };
} else if (estadoActual) {
actual = { tasks: [...estadoActual.tasks.values()], days: [...estadoActual.days.values()], inbox: [...estadoActual.inbox], kv: { settings: estadoActual.settings, stats: estadoActual.stats, meta: estadoActual.meta, servicio: estadoActual.servicio, papelera: papeleraActual, movidas: estadoActual.movidas } };
} else actual = { tasks: [], days: [], inbox: [], kv: {} };
const previo = exportAll(aEstado(structuredClone(actual)), ahoraMs, papeleraValida(actual.kv.papelera));
let borrarKv = [];
if (mode === 'combinar') {
const idx = (arr, k) => new Map(arr.map(x => [x[k], x]));
const t = idx(actual.tasks, 'id'); data.tasks.forEach(x => t.set(x.id, x));
const dd = idx(actual.days, 'date'); data.days.forEach(x => dd.set(x.date, x));
const n = idx(actual.inbox, 'id'); data.inbox.forEach(x => n.set(x.id, x));
const kv = { ...actual.kv, ...data.kv };
if (actual.kv.servicio && data.kv.servicio) kv.servicio = combinarServicio(actual.kv.servicio, data.kv.servicio);
if (actual.kv.movidas && data.kv.movidas) kv.movidas = combinarMovidas(normalizarMovidas(actual.kv.movidas).movidas, data.kv.movidas);
if (data.kv.papelera) kv.papelera = [...new Map([...papeleraValida(actual.kv.papelera), ...data.kv.papelera].sort((a, b) => a.ms - b.ms).map(x => [x.tarea.id, x])).values()].sort((a, b) => b.ms - a.ms);
data = { tasks: [...t.values()], days: [...dd.values()], inbox: [...n.values()], kv };
} else ({ data, borrarKv } = paraReemplazar(data));
if (db) await escribirTodo(data, true, { [CLAVE_PREVIO]: previo }, borrarKv);
else previoEnMemoria = previo;
return Object.assign(aEstado(data), { papelera: papeleraValida(data.kv.papelera) });
}
export async function leerPrevio() {
if (!db) return previoEnMemoria;
const v = await tx(['kv'], 'readonly', t => prom(t.objectStore('kv').get(CLAVE_PREVIO)));
return typeof v === 'string' ? v : null;
}
export async function restaurarPrevio({ ahoraMs = Date.now(), estadoActual = null, papeleraActual = [] } = {}) {
const previo = await leerPrevio();
if (!previo) throw new Error('No hay un respaldo anterior para volver.');
return importAll(previo, { mode: 'reemplazar', ahoraMs, estadoActual, papeleraActual });
}
export async function persist() {
try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch { return false; }
}
export async function estimate() {
try { return (await navigator.storage?.estimate?.()) || { usage: 0, quota: 0 }; } catch { return { usage: 0, quota: 0 }; }
}
export const enMemoria = () => !db;

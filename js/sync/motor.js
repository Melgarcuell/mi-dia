import { combinar, combinarExternos, eventIdDe, eventIdNuevo, avisoIdNuevo, pendientes, sinEnlace, marcaDe, basesViejasDe, MAX_BASES } from '../core/sync.js';
import { AREAS } from '../core/modelo.js';
import { addDays, toDay, parseDay } from '../core/tiempo.js';
import { esperaTras, colaSync } from '../data/sync-cola.js';
const PARAR = new Set(['sin-red', 'limite', 'servidor', 'token']);
const DIAS_EXTERNOS = 14;
const MAX_FALLOS = 5;
const NO_ESTA = new Set(['no-existe', 'permisos']);
let enCurso = null;
export function sincronizar(store, google, cola, opciones = {}) {
return (enCurso ||= correr(store, google, cola, opciones).finally(() => { enCurso = null; }));
}
const lapidasDe = async cola => (await cola.todas()).filter(o => o.tipo === 'borrar').map(o => ({ id: o.clave, ev: o.ev, etag: o.etag }));
export async function contarPendientes(store, cola, zona = zonaDelTelefono()) {
const st = store.getState(), est = await cola.leerEstado().catch(() => ({}));
return pendientes({ tareas: [...st.tasks.values()], lapidas: await lapidasDe(cola), hoy: toDay(store.ahora()), ajustes: st.settings, zona, ahoraMs: store.ahora().getTime(), enlaceAvisos: est.enlaceAvisos });
}
const zonaDelTelefono = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
function juntar(...listas) {
const m = new Map();
for (const e of listas.flat()) { const p = m.get(e?.id); if (e?.id && (!p || String(e.updated) >= String(p.updated))) m.set(e.id, e); }
return [...m.values()];
}
const aviso = (res, tipo, texto, id) => res.avisos.push(id ? { tipo, texto, id } : { tipo, texto });
const enlazadas = store => [...store.getState().tasks.values()].filter(t => t.eventoRemoto || t.baseSync || t.venceRemoto);
function desenlazarTodas(store) {
const ts = enlazadas(store);
if (ts.length) store.aplicarSync(ts.map(t => { const { venceRemoto: _v, ...n } = sinEnlace(t); return { tipo: 'poner', tarea: n }; }));
return ts.filter(t => t.eventoRemoto || t.baseSync).length;
}
async function elegirCalendario(store, google, cola, est, o, zona, res) {
const s = store.getState().settings.sync || {};
const cuenta = o.verificarCuenta && google.cuenta ? await google.cuenta() : null;
if (cuenta && s.cuenta && cuenta !== s.cuenta) return { decidir: { antes: s.cuenta, ahora: cuenta } };
let id = est.calendarId || null;
const enlace = s.calendarioId || est.calEnlace || null;
if (!id && enlace) {
const esta = await google.calendario(enlace).then(c => !!c?.id, e => { if (NO_ESTA.has(e?.codigo)) return false; throw e; });
if (!esta) return { decidir: {} };
id = enlace;
}
if (!id) {
const r = await google.miDia(o.nombre || 'Mi Día', zona);
id = r.id;
if (r.viejos) aviso(res, 'calendario', 'Quedó un calendario "Mi Día" viejo en tu Google: puedes borrarlo o renombrarlo.');
}
const antes = est.calEnlace || s.calendarioId || null;
const otro = !!antes && antes !== id;
if (otro) {
const n = desenlazarTodas(store);
await cola.quitar((await cola.todas()).filter(x => x.tipo === 'borrar').map(x => x.clave));
if (n) aviso(res, 'calendario', 'El calendario "Mi Día" de Google cambió (se borró o es otro): subí tus tareas otra vez.');
}
if (s.calendarioId !== id || (cuenta && !s.cuenta)) store.updateSettings({ sync: { ...(store.getState().settings.sync || {}), calendarioId: id, ...(cuenta ? { cuenta } : {}) } });
return { est: await cola.guardarEstado({ calendarId: id, calEnlace: id, calendarioPendiente: false, ...(id !== est.calendarId ? { syncToken: null } : {}), ...(otro ? { porBorrar: [], enlaceAvisos: {} } : {}) }) };
}
async function correr(store, google, cola, o) {
const ahora = o.ahora || (() => store.ahora().getTime());
const zona = o.zona || zonaDelTelefono();
const res = { subidas: 0, bajadas: 0, conflictos: [], borradas: [], porBorrar: [], externos: 0, avisos: [], pendientes: 0, detalle: [] };
const decidir = async cuenta => {
await cola.guardarEstado({ calendarioPendiente: true });
res.requiereDecision = 'calendario';
if (cuenta?.antes) res.cuenta = cuenta;
return fin();
};
const fin = async (error, mensaje) => {
try {
if (error === 'limite' || error === 'servidor') {
const fallos = ((await cola.leerEstado()).fallos || 0) + 1;
await cola.guardarEstado({ fallos });
await cola.pausar(ahora() + esperaTras(fallos));
} else if (!error) await cola.guardarEstado({ fallos: 0 });
res.pendientes = await contarPendientes(store, cola, zona);
} catch { }
if (error) Object.assign(res, { error, ...(mensaje ? { mensaje } : {}) });
return res;
};
try {
if (o.enLinea && !o.enLinea()) return await fin('sin-red');
if ((await cola.pausaHasta()) > ahora()) { res.error = 'limite'; res.pendientes = await contarPendientes(store, cola, zona); return res; }
let est = await cola.leerEstado();
if (est.respaldoPendiente) { res.requiereDecision = 'respaldo'; res.pendientes = await contarPendientes(store, cola, zona); return res; }
await store.purgarPapelera?.(ahora());
const eleccion = await elegirCalendario(store, google, cola, est, o, zona, res);
if (eleccion.decidir) return await decidir(eleccion.decidir);
est = eleccion.est;
const calId = est.calendarId;
const vivas = new Set(store.getState().tasks.keys());
let espera = (est.porBorrar || []).filter(x => vivas.has(x.id));
let extra = [], desfase = Number.isFinite(est.desfaseMs) ? est.desfaseMs : 0;
for (let vuelta = 0; vuelta < 3; vuelta++) {
let lista, completa = !est.syncToken;
try { lista = await google.listarEventos(calId, completa ? {} : { syncToken: est.syncToken }); }
catch (e) {
if (e.codigo === 'vencido') { completa = true; lista = await google.listarEventos(calId, {}); }
else if (NO_ESTA.has(e.codigo)) return await decidir({});
else throw e;
}
const entera = lista.completo !== false;
if (!entera && vuelta === 0) aviso(res, 'incompleta', 'El calendario "Mi Día" tiene demasiados eventos y no los pude leer todos esta vez; no quité nada por eso.');
const lapidas = await lapidasDe(cola);
const st = store.getState();
const m = combinar({
tareas: [...st.tasks.values()], eventos: juntar(lista.items, extra), completa, entera, lapidas, retenidas: espera.map(x => x.id),
ganaTelefono: !!est.ganaTelefono && completa, hoy: toDay(new Date(ahora())), zona, ahoraMs: ahora(), desfaseMs: desfase, ajustes: st.settings, enlaceAvisos: est.enlaceAvisos, nuevoId: o.nuevoId,
});
store.aplicarSync(m.localCambios);
res.bajadas += m.bajadas; res.conflictos.push(...m.conflictos); res.borradas.push(...m.borradas); res.avisos.push(...m.avisos); res.detalle.push(...(m.detalle || []));
if (m.porBorrar.length) {
espera = [...espera, ...m.porBorrar.filter(x => !espera.some(y => y.id === x.id))];
aviso(res, 'porBorrar', `Se borraron en Google ${m.porBorrar.length} tareas de una vez. No las quité del teléfono: dime si las borro.`);
}
if (m.colaQuitar.length) await cola.quitar(m.colaQuitar);
for (const op of m.colaAgregar) await cola.agregar(op);
est = await cola.guardarEstado({ syncToken: lista.nextSyncToken || null, porBorrar: espera });
const r = await subir(store, google, cola, calId, m, ahora, res);
if (Number.isFinite(r.desfase)) desfase = r.desfase;
est = await cola.guardarEstado({ desfaseMs: desfase, enlaceAvisos: m.enlaceAvisos });
if (r.error) return await fin(r.error, r.mensaje);
if (!r.extra.length && !r.otra) break;
extra = r.extra;
}
res.porBorrar = espera;
await externos(store, google, calId, zona, ahora, res);
await cola.guardarEstado({ ultimoSync: ahora(), ganaTelefono: false });
return await fin();
} catch (e) {
return await fin(e?.codigo || 'otro', String(e?.message || e));
}
}
async function subir(store, google, cola, calId, m, ahora, res) {
const out = { extra: [], desfase: undefined, otra: false };
const ops = new Map((await cola.todas()).map(x => [x.clave, x])), enCola = new Set(ops.keys());
const trabajos = [...m.aBorrar.map(x => ['borrar', x]), ...m.aCrear.map(x => ['crear', x]), ...m.aActualizar.map(x => ['parchar', x])];
const otroId = x => (x.aviso ? avisoIdNuevo(x.aviso, ahora()) : eventIdNuevo(x.id, ahora()));
const enlace = m.enlaceAvisos || {};
async function crear(x) {
const id = x.ev || eventIdDe(x.id);
try { return await google.insertar(calId, { id, ...x.evento }); } catch (e) {
if (e?.codigo !== 'existe') throw e;
const ev = await google.obtener(calId, id).catch(() => null);
if (ev && ev.status !== 'cancelled') return { releer: ev };
return google.insertar(calId, { id: otroId(x), ...x.evento });
}
}
async function parchar(x) {
try { return await google.parchar(calId, x.ev, x.evento, x.etag); } catch (e) {
if (e?.codigo !== 'vencido' && e?.codigo !== 'no-existe') throw e;
return x.cambioLocal || x.aviso ? google.insertar(calId, { id: otroId(x), ...x.evento }) : { seFue: true };
}
}
for (const [tipo, x] of trabajos) {
const clave = tipo === 'borrar' && !x.lapida ? `ev:${x.ev}` : x.aviso ? `aviso:${x.aviso}` : x.id;
if (await cola.enEspera(clave, ahora())) continue;
const t0 = ahora();
const tarea = () => store.getState().tasks.get(x.id);
const nombre = x.evento?.summary || ops.get(clave)?.title || tarea()?.title || 'una tarea';
try {
let r = null;
if (tipo === 'borrar') await google.borrar(calId, x.ev, x.etag);
else r = await (tipo === 'crear' ? crear(x) : parchar(x));
if (r?.releer) { out.extra.push(r.releer); continue; }
if (r && x.aviso) enlace[x.aviso] = { ev: r.id, firma: x.firma, ms: x.ms };
else if (r?.seFue) {
const t = tarea();
if (t && t.status === 'pendiente') { store.aplicarSync([{ tipo: 'borrar', id: t.id, papelera: true }]); res.borradas.push({ id: t.id, title: t.title }); res.detalle.push({ tipo: 'borrada', title: t.title }); }
else if (t) store.aplicarSync([{ tipo: 'poner', tarea: sinEnlace(t) }]);
continue;
}
else if (r && x.id) {
const t = tarea();
const previa = t?.baseSync && JSON.stringify(t.baseSync) !== JSON.stringify(x.base) ? [t.baseSync] : [];
const viejas = [...previa, ...basesViejasDe(t)].slice(0, MAX_BASES);
store.aplicarSync([{ tipo: 'enlace', id: x.id, eventoRemoto: r.id, etagRemota: r.etag, baseSync: x.base, basesViejas: viejas, baseVieja: undefined, syncedAt: ahora() }]);
const srv = Date.parse(r.updated);
if (Number.isFinite(srv)) out.desfase = srv - Math.round((t0 + ahora()) / 2);
}
if (enCola.has(clave)) await cola.quitar(clave);
res.subidas++;
res.detalle.push({ tipo: tipo === 'borrar' ? 'quitada' : 'subida', title: nombre });
} catch (e) {
const c = e?.codigo || 'otro';
if (c === 'cambiado') {
const ev = await google.obtener(calId, x.ev).catch(() => null);
if (ev) out.extra.push(ev);
else if (tipo === 'borrar' && enCola.has(clave)) await cola.quitar(clave);
continue;
}
if (PARAR.has(c)) return { ...out, error: c, mensaje: String(e?.message || '') };
const n = await cola.fallo(clave, c, ahora(), tipo === 'borrar' ? { tipo: 'borrar', ev: x.ev, etag: x.etag, title: nombre } : { tipo: 'subir' });
const quitar = tipo === 'borrar';
if (n < MAX_FALLOS) { aviso(res, 'reintento', `Google no aceptó ${quitar ? 'quitar' : 'guardar'} "${nombre}". Lo intento otra vez luego.`, quitar ? undefined : x.id); continue; }
await cola.quitar(clave);
const t = !quitar && tarea();
if (x.aviso && !quitar) enlace[x.aviso] = { ev: tipo === 'parchar' ? x.ev : null, firma: x.firma, ms: x.ms, fallo: true };
else if (t) store.aplicarSync([{ tipo: 'enlace', id: t.id, noSube: marcaDe(t) }]);
aviso(res, 'descartada', quitar ? `Dejé de intentar quitar "${nombre}" de Google. Puedes borrarlo allá a mano.`
: `"${nombre}" no se pudo guardar en Google después de varios intentos: se queda solo en el teléfono hasta que la cambies.`, t ? t.id : undefined);
}
}
return out;
}
async function externos(store, google, calId, zona, ahora, res) {
const cals = (store.getState().settings.sync?.calendarios || []).filter(c => c?.id && c.id !== calId);
const hoy = toDay(new Date(ahora())), desde = addDays(hoy, -1), hasta = addDays(hoy, DIAS_EXTERNOS);
for (const cal of cals) {
let items;
try {
({ items } = await google.listarEventos(cal.id, { timeMin: parseDay(desde).toISOString(), timeMax: parseDay(addDays(hasta, 1)).toISOString(), singleEvents: true }));
} catch (e) {
if (PARAR.has(e?.codigo)) throw e;
const nombre = cal.nombre || 'elegido';
aviso(res, 'externo', e?.codigo === 'permisos' ? `Falta el permiso para leer el calendario "${nombre}": vuelve a conectar y acepta leer tus calendarios.`
: e?.codigo === 'no-existe' ? `El calendario "${nombre}" ya no está en Google.` : `No pude leer el calendario "${nombre}" esta vez.`);
continue;
}
const st = store.getState();
const r = combinarExternos({ tareas: [...st.tasks.values()], cal: { id: cal.id, area: AREAS.includes(cal.area) ? cal.area : 'personal' }, eventos: items, desde, hasta, zona, ajustes: st.settings, ahoraMs: ahora() });
store.aplicarSync([...r.nuevas, ...r.cambiar].map(tarea => ({ tipo: 'poner', tarea })).concat(r.borrar.map(id => ({ tipo: 'borrar', id }))));
res.externos += r.nuevas.length + r.cambiar.length + r.borrar.length;
}
}
async function quitarDeEspera(cola, ids) {
const est = await cola.leerEstado(), s = new Set(ids);
const lista = est.porBorrar || [];
await cola.guardarEstado({ porBorrar: lista.filter(x => !s.has(x.id)) });
return lista.filter(x => s.has(x.id));
}
export async function confirmarBorrados(store, ids = [], cola = colaSync()) {
const si = [], no = [];
for (const x of await quitarDeEspera(cola, ids)) {
const t = store.getState().tasks.get(x.id);
if (t) (t.status === 'pendiente' && (x.marca === undefined || marcaDe(t) === x.marca) ? si : no).push(t);
}
store.aplicarSync([...si.map(t => ({ tipo: 'borrar', id: t.id, papelera: true })), ...no.map(t => ({ tipo: 'poner', tarea: sinEnlace(t) }))]);
return { borradas: si.length, quedan: no.length };
}
export async function descartarBorrados(store, ids = [], cola = colaSync()) {
const no = (await quitarDeEspera(cola, ids)).map(x => store.getState().tasks.get(x.id)).filter(Boolean);
store.aplicarSync(no.map(t => ({ tipo: 'poner', tarea: sinEnlace(t) })));
return no.length;
}
export async function resolverCalendario(store, decision, cola = colaSync()) {
if (decision !== 'crear') throw new Error('resolverCalendario: "crear"');
desenlazarTodas(store);
await cola.quitar((await cola.todas()).filter(x => x.tipo === 'borrar').map(x => x.clave));
store.updateSettings({ sync: { ...(store.getState().settings.sync || {}), calendarioId: null, cuenta: null } });
return cola.guardarEstado({ calendarId: null, calEnlace: null, syncToken: null, porBorrar: [], calendarioPendiente: false, enlaceAvisos: {} });
}
export async function resolverRespaldo(store, decision, cola = colaSync()) {
if (decision !== 'telefono' && decision !== 'google') throw new Error('resolverRespaldo: "telefono" o "google"');
if (decision === 'telefono') desenlazarTodas(store);
return cola.guardarEstado({ respaldoPendiente: false, syncToken: null, porBorrar: [], ganaTelefono: decision === 'telefono', ...(decision === 'telefono' ? { enlaceAvisos: {} } : {}) });
}

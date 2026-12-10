import { getKv, setKv } from './storage.js';
const CLAVE = 'sync-cola', CLAVE_ESTADO = 'sync-estado';
const MAX_OPS = 5000;
const BASE_MS = 30000, TOPE_MS = 3600000;
export const esperaTras = intentos => Math.min(TOPE_MS, BASE_MS * 2 ** Math.max(0, intentos - 1));
const valida = o => o && typeof o.clave === 'string' && (o.tipo === 'borrar' || o.tipo === 'subir');
export function agregarOp(ops, op) {
const previa = ops.find(o => o.clave === op.clave);
const nueva = { intentos: 0, proximo: 0, ...op };
if (previa?.tipo === 'borrar' && op.tipo === 'subir') return ops;
return [...ops.filter(o => o.clave !== op.clave), nueva].slice(-MAX_OPS);
}
export function crearCola({ kv = { get: getKv, set: setKv } } = {}) {
let ops = [], pausaHasta = 0, carga = null, cadena = Promise.resolve();
const cargar = () => (carga ||= Promise.resolve(kv.get(CLAVE)).catch(() => null).then(v => {
ops = Array.isArray(v?.ops) ? v.ops.filter(valida) : [];
pausaHasta = Number.isFinite(v?.pausaHasta) ? v.pausaHasta : 0;
}));
const guardar = () => (cadena = cadena.then(() => kv.set(CLAVE, { ops, pausaHasta })).catch(() => {}));
const cambiar = async fn => { await cargar(); fn(); await guardar(); };
return {
async todas() { await cargar(); return ops.map(o => ({ ...o })); },
async contar() { await cargar(); return ops.length; },
agregar: op => (valida(op) ? cambiar(() => { ops = agregarOp(ops, op); }) : Promise.resolve()),
quitar: (...claves) => cambiar(() => { const s = new Set(claves.flat()); ops = ops.filter(o => !s.has(o.clave)); }),
async fallo(clave, error, ahoraMs, op = {}) {
let intentos = 0;
await cambiar(() => {
const previa = ops.find(o => o.clave === clave) || { clave, tipo: 'subir', ...op, intentos: 0 };
intentos = (previa.intentos || 0) + 1;
ops = [...ops.filter(o => o.clave !== clave), { ...previa, intentos, proximo: ahoraMs + esperaTras(intentos), error: String(error || '') }];
});
return intentos;
},
async enEspera(clave, ahoraMs) { await cargar(); return (ops.find(o => o.clave === clave)?.proximo || 0) > ahoraMs; },
pausar: hastaMs => cambiar(() => { pausaHasta = hastaMs; }),
async pausaHasta() { await cargar(); return pausaHasta; },
vaciar: () => cambiar(() => { ops = []; pausaHasta = 0; }),
async leerEstado() { const v = await Promise.resolve(kv.get(CLAVE_ESTADO)).catch(() => null); return v && typeof v === 'object' ? v : {}; },
async guardarEstado(cambios) { const v = { ...(await this.leerEstado()), ...cambios }; await kv.set(CLAVE_ESTADO, v); return v; },
};
}
let unica = null;
export const colaSync = () => (unica ||= crearCola());
export const pedirCompleta = (cola = colaSync(), decidir = false) =>
cola.guardarEstado(decidir ? { syncToken: null, respaldoPendiente: true, porBorrar: [] } : { syncToken: null }).catch(() => {});

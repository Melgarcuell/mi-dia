export const ANTIRREBOTE_MS = 600;
const ultimos = new Map();
export function unToque(grupo, ms = ANTIRREBOTE_MS) {
const ahora = Date.now();
if (ahora - (ultimos.get(grupo) || 0) < ms) return false;
ultimos.set(grupo, ahora);
return true;
}
export const tituloCorto = (t, max = 36) => {
const x = String(t ?? '').trim();
return x.length > max ? x.slice(0, max - 1).trimEnd() + '…' : x;
};
const lotes = new Map();
const NOMBRES = { si: ['lista', 'listas'], no: ['anotada', 'anotadas'], 'hoy-no': ['fuera de hoy', 'fuera de hoy'], manana: ['para mañana', 'para mañana'] };
export function textoJunto(items) {
const cuenta = new Map();
for (const x of items) cuenta.set(x.tipo, (cuenta.get(x.tipo) || 0) + 1);
const partes = [...cuenta].map(([tipo, n]) => { const [uno, varios] = NOMBRES[tipo] || ['cambio', 'cambios']; return `${n} ${n === 1 ? uno : varios}`; });
return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}` : partes[0] || '';
}
const VENTANA_MS = 8000;
export function avisarJunto(ctx, clave, { tipo, uno, varios = textoJunto, deshacer, ms = VENTANA_MS }) {
const ahora = Date.now();
let lote = lotes.get(clave);
if (!lote || ahora > lote.hasta) { lote = { items: [] }; lotes.set(clave, lote); }
lote.items.push({ tipo, deshacer });
lote.hasta = ahora + ms;
const items = lote.items.slice();
const n = items.length;
ctx.avisar(n > 1 ? varios(items) : uno, {
accion: n > 1 ? `Deshacer ${n}` : 'Deshacer', ms,
alAccion: () => {
if (lotes.get(clave) === lote) lotes.delete(clave);
for (const x of items.slice().reverse()) { try { x.deshacer?.(); } catch (e) { console.warn('deshacer', e); } }
},
});
}

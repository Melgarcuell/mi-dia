import * as storage from '../data/storage.js';
import { avisosAhora, silencioDe, podarDados, juntarAvisos, avisosVigentes } from '../core/avisos.js';
import { toDay } from '../core/tiempo.js';
import { hojaConCambios } from '../ui/componentes/hoja.js';
const CLAVE = 'avisos-dados';
export const permiso = () => (typeof Notification === 'undefined' ? 'no' : Notification.permission);
export async function pedirPermiso() {
try { return await Notification.requestPermission(); } catch { return permiso(); }
}
const registro = async () => { try { return (await navigator.serviceWorker?.getRegistration?.()) || null; } catch { return null; } };
const icono = nombre => new URL(`icons/${nombre}`, location.href).href;
let corriendo = false;
export async function revisarAvisos(ctx) {
const { store } = ctx;
const s = store.getState()?.settings;
if (corriendo || !s || s.avisos?.app === false) return [];
corriendo = true;
try {
const ahoraMs = store.ahora().getTime();
const guardados = (await storage.getKv(CLAVE).catch(() => null)) || {}, dados = podarDados(guardados, ahoraMs);
const lista = avisosAhora({ tareas: [...store.getState().tasks.values()], ahoraMs, dados: new Set(Object.keys(dados)), silencio: silencioDe(s), ajustes: s });
const junto = juntarAvisos(lista);
let dicho = false;
if (junto) {
if (document.visibilityState === 'visible') { mostrar(ctx, lista); dicho = true; }
const reg = permiso() === 'granted' ? await registro() : null;
if (reg) {
dicho = await reg.showNotification(junto.titulo, {
body: junto.cuerpo, tag: junto.tag, renotify: true, lang: 'es', icon: icono('icon-192.png'), badge: icono('insignia-96.png'),
data: { ruta: junto.ruta, avisos: lista.map(({ id, ms, titulo, cuerpo, frase }) => ({ id, ms, titulo, cuerpo, frase })) },
}).then(() => true, () => dicho);
}
if (dicho) for (const a of lista) a.claves.forEach(k => { dados[k] = ahoraMs; });
}
if (dicho || Object.keys(dados).length !== Object.keys(guardados).length) await storage.setKv(CLAVE, dados).catch(() => {});
return dicho ? lista : [];
} finally { corriendo = false; }
}
export async function cerrarNotificaciones(reg, tags = []) {
let n = 0;
for (const tag of tags) {
const abiertas = await reg.getNotifications({ tag }).catch(() => []);
for (const x of abiertas) { x.close(); n++; }
}
return n;
}
export async function cerrarNotificacionesVencidas(reg, st, hoy) {
const hecho = { cerradas: 0, rehechas: 0 };
const todas = await reg?.getNotifications?.().catch(() => []);
if (!Array.isArray(todas)) return hecho;
const aCerrar = [], aRehacer = [];
for (const n of todas) {
if (typeof n.tag !== 'string' || !n.tag.startsWith('midia-') || !Array.isArray(n.data?.avisos)) continue;
const quedan = avisosVigentes(n.data.avisos, st.tasks, st.settings, hoy);
if (quedan.length === n.data.avisos.length) continue;
if (!quedan.length) aCerrar.push(n); else aRehacer.push([n, quedan]);
}
for (const n of aCerrar) { try { n.close(); hecho.cerradas++; } catch {} }
for (const [n, quedan] of aRehacer) {
const junto = juntarAvisos(quedan);
try { n.close(); } catch {}
const ok = await reg.showNotification(junto.titulo, { body: junto.cuerpo, tag: junto.tag, renotify: false, silent: true, lang: 'es',
...(Number.isFinite(n.timestamp) ? { timestamp: n.timestamp } : {}), icon: n.icon, badge: n.badge, data: { ruta: junto.ruta, avisos: quedan } }).then(() => true, () => false);
if (ok) hecho.rehechas++;
}
return hecho;
}
export function vigilarNotificaciones(ctx) {
let ocupado = false, pendiente = false;
const revisar = async () => {
if (ocupado) { pendiente = true; return; }
ocupado = true;
try {
if (permiso() !== 'granted') return;
const reg = await registro();
if (reg) await cerrarNotificacionesVencidas(reg, ctx.store.getState(), toDay(ctx.store.ahora()));
} catch {} finally { ocupado = false; if (pendiente) { pendiente = false; revisar(); } }
};
return ctx.store.subscribe(() => { revisar(); });
}
let vivo = null;
const soltarVivo = () => { vivo?.desuscribir?.(); vivo = null; };
function mostrar(ctx, lista) {
const junto = juntarAvisos(lista);
soltarVivo();
const quitar = ctx.avisar(junto.texto, { accion: 'Ver', ms: 12000, alAccion: () => { soltarVivo(); abrirDesdeAviso(ctx, junto.ruta); } });
if (typeof quitar !== 'function') return;
vivo = { quitar, lista, desuscribir: ctx.store.subscribe(() => revisarVivo(ctx)) };
}
function revisarVivo(ctx) {
if (!vivo) return;
if (vivo.quitar.visible && !vivo.quitar.visible()) { soltarVivo(); return; }
const st = ctx.store.getState();
const quedan = avisosVigentes(vivo.lista, st.tasks, st.settings, toDay(ctx.store.ahora()));
if (quedan.length === vivo.lista.length) return;
const { quitar } = vivo;
soltarVivo();
if (quedan.length) mostrar(ctx, quedan); else quitar();
}
async function abrirDesdeAviso(ctx, ruta) {
if (hojaConCambios()) { ctx.avisar('Termina o cierra esto primero'); return; }
if (!ruta.startsWith('tarea=')) { ctx.navegar(ruta); return; }
const id = decodeURIComponent(ruta.slice(6));
if (!ctx.store.getState().tasks.has(id)) { ctx.avisar('Esa tarea ya no está'); return; }
const { abrirTarea } = await import('../pantallas/tarea-hoja.js');
abrirTarea(ctx, id);
}
export function escucharNotificaciones(ctx) {
navigator.serviceWorker?.addEventListener?.('message', e => {
if (e.data?.tipo === 'abrir' && typeof e.data.ruta === 'string') abrirDesdeAviso(ctx, e.data.ruta);
});
}

let ultimaRevision = 0;
export function vigilarControlador(sw, recargar) {
const habia = !!sw.controller;
let aceptada = false, hecha = false;
sw.addEventListener('controllerchange', () => {
if (!habia || !aceptada || hecha) return;
hecha = true;
recargar();
});
return { aceptar: () => { aceptada = true; } };
}
export async function registrarSW(ctx) {
if (!('serviceWorker' in navigator)) return;
const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
if (local && localStorage.getItem('midia.sw') !== '1') {
(await navigator.serviceWorker.getRegistrations()).forEach(r => r.unregister());
return;
}
const vigia = vigilarControlador(navigator.serviceWorker, () => location.reload());
let reg;
try { reg = await navigator.serviceWorker.register('sw.js', { scope: './' }); } catch { return; }
const ofrecer = w => ctx.avisar('Hay una versión nueva de Mi Día', { accion: 'Actualizar', alAccion: () => { vigia.aceptar(); w.postMessage('SKIP_WAITING'); } });
if (reg.waiting && navigator.serviceWorker.controller) ofrecer(reg.waiting);
reg.addEventListener('updatefound', () => {
const w = reg.installing;
w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ofrecer(w); });
});
const revisar = () => { const t = Date.now(); if (t - ultimaRevision > 3600e3) { ultimaRevision = t; reg.update().catch(() => {}); } };
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisar(); });
ultimaRevision = Date.now();
}

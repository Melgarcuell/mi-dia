let evento = null;
const oyentes = new Set();
export function prepararInstalacion() {
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); evento = e; oyentes.forEach(f => f()); });
window.addEventListener('appinstalled', () => { evento = null; oyentes.forEach(f => f()); });
}
export const puedeInstalar = () => !!evento;
export const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export function alCambiarInstalacion(f) { oyentes.add(f); return () => oyentes.delete(f); }
export async function instalar() {
if (!evento) return false;
evento.prompt();
const r = await evento.userChoice.catch(() => ({ outcome: 'dismissed' }));
evento = null; oyentes.forEach(f => f());
return r.outcome === 'accepted';
}

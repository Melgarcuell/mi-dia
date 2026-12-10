import { fijaPasada } from './planner.js';
export const activa = t => !!t && (t.status === 'pendiente' || t.status === 'en_curso');
export const todasLasTareas = state => [...(state?.tasks?.values?.() || [])];
export const diaTarea = t => t?.day || (typeof t?.start === 'string' ? t.start.slice(0, 10) : null);
export const horaTarea = t => (typeof t?.start === 'string' ? t.start.slice(11, 16) : '');
export const cuenta = (n, una, varias) => `${n} ${n === 1 ? una : varias}`;
export const cuando = n => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
export function textoDias(n, { hoy = 'es hoy', manana = 'falta 1 día' } = {}) {
if (!Number.isFinite(n)) return '';
if (n < 0) return 'la fecha ya pasó';
if (n === 0) return hoy;
return n === 1 ? manana : `faltan ${n} días`;
}
export const textoFaltan = n => textoDias(n, { hoy: 'se entrega hoy' });
export const textoVence = n => textoDias(n, { hoy: 'vence hoy', manana: 'vence mañana' });
export const textoCuenta = n => textoDias(n);
export function textoSePasoHora(tareas) {
const ts = (tareas || []).map(x => x?.tarea || x).filter(Boolean);
if (!ts.length) return '';
const n = ts.length;
const que = ts.every(t => t.kind === 'llamada') ? ['llamada', 'llamadas'] : ts.every(t => t.kind === 'reunion') ? ['reunión', 'reuniones'] : ['cosa', 'cosas'];
return `${cuenta(n, ...que)} ${n === 1 ? 'se pasó' : 'se pasaron'} de hora`;
}
export function sePaso(t, hoy, { ahora = null, bloques = false, settings } = {}) {
if (!activa(t) || t.recurrence) return null;
const dia = diaTarea(t), hora = horaTarea(t);
if (t.fixed && dia && dia < hoy) {
if (!(ahora instanceof Date) || !hora || fijaPasada(t, ahora, settings)) return { fecha: dia, hora, motivo: 'fecha' };
}
if (t.dueDate && t.dueDate < hoy) return { fecha: t.dueDate, hora: '', motivo: 'fecha' };
if (bloques && t.kind === 'estudio' && dia && dia < hoy) return { fecha: dia, hora, motivo: 'dia' };
if (ahora instanceof Date && t.fixed && dia === hoy && hora && fijaPasada(t, ahora, settings)) return { fecha: dia, hora, motivo: 'hora' };
return null;
}
export function cambiosParaReprogramar(t, dia) {
const c = { day: dia, start: typeof t.start === 'string' && t.start.length >= 16 ? dia + t.start.slice(10) : t.start ?? null, rolled: (t.rolled || 0) + 1 };
if (t.dueDate && t.dueDate < dia) c.dueDate = dia;
return c;
}

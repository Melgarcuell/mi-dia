import { tasksForDay } from './planner.js';
import { toDay, toHHmm, addDays } from './tiempo.js';
const DIA = /^\d{4}-\d{2}-\d{2}$/;
export const DIAS_RESPALDO = 7;
export const CLAVE_POSPUESTO = 'respaldo-pospuesto';
export function recordatorioRespaldo({ reg, pospuesto, hoy, tareas = 0 } = {}) {
if (typeof hoy !== 'string' || !DIA.test(hoy)) return null;
if (DIA.test(pospuesto?.hasta || '') && hoy < pospuesto.hasta) return null;
if (DIA.test(reg?.dia || '')) {
const d = Math.round((Date.parse(`${hoy}T12:00Z`) - Date.parse(`${reg.dia}T12:00Z`)) / 864e5);
return d > DIAS_RESPALDO ? { dias: d, texto: `Tu último respaldo fue hace ${d} días` } : null;
}
return tareas >= 3 ? { dias: null, texto: 'Aún no guardas un respaldo de tus datos' } : null;
}
export const posponerHasta = hoy => ({ hasta: addDays(hoy, DIAS_RESPALDO) });
export function estadoAvisos(settings = {}, permiso = 'default') {
if (settings.avisos?.app === false) return 'Apagados';
return permiso === 'denied' ? 'Bloqueados en el teléfono' : 'Activos';
}
const RE_CLIENTE_ESTRICTO = /^\d{5,20}-[a-z0-9]{8,64}\.apps\.googleusercontent\.com$/;
export function clienteDeEnlace(consulta = '') {
const m = /^cliente=([^&=]+)$/.exec(String(consulta));
if (!m) return null;
let v;
try { v = decodeURIComponent(m[1]); } catch { return null; }
return RE_CLIENTE_ESTRICTO.test(v) ? v : null;
}
export const enlaceParaTelefono = (base, id) => `${String(base).replace(/index\.html$/, '')}#ajustes/google?cliente=${id}`;
const AUTH = 'https://www.googleapis.com/auth/calendar.';
export const ALCANCES_GUIA = Object.freeze([
{ texto: `${AUTH}app.created`, nota: 'el calendario "Mi Día"' },
{ texto: `${AUTH}calendarlist.readonly`, nota: 'ver tus otros calendarios (opcional)' },
{ texto: `${AUTH}events.readonly`, nota: 'leer sus citas (opcional)' },
]);
export const TEXTO_SIN_GOOGLE = 'Con la app cerrada no sonará: conecta Google para que avise';
export function fijasQueNoSonaran(state, now) {
if (state?.settings?.sync?.conectado) return 0;
const hoy = toDay(now), hora = toHHmm(now);
return tasksForDay(state, hoy).filter(t => t.fixed && typeof t.start === 'string' && t.start.slice(0, 10) === hoy
&& t.start.slice(11, 16) > hora && t.status !== 'hecha' && t.status !== 'saltada').length;
}
export const MARGEN_ESCUELA = 15;
export const WAKE_FINDE = '08:00';
export const MARGENES_ESCUELA = Object.freeze([0, 10, 15, 20, 30, 45]);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function margenEscuelaDe(settings) {
const v = settings?.margenEscuela;
return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(120, Math.round(v)) : MARGEN_ESCUELA;
}
export function wakeFindeDe(settings) {
if (HHMM.test(settings?.wakeFinde || '')) return settings.wakeFinde;
const wake = HHMM.test(settings?.wake || '') ? settings.wake : '06:30';
return wake > WAKE_FINDE ? wake : WAKE_FINDE;
}
export const margenValido = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= 120 ? Math.round(n) : null; };
export const horaValida = v => (HHMM.test(String(v || '')) ? String(v) : null);

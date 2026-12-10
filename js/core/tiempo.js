const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const RE_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const RE_HORA = /^(\d{1,2}):(\d{2})$/;
const RE_INICIO = /^(\d{4})-(\d{2})-(\d{2})T(\d{1,2}):(\d{2})/;
const dos = (n) => String(n).padStart(2, '0');
export function toDay(date) {
return `${date.getFullYear()}-${dos(date.getMonth() + 1)}-${dos(date.getDate())}`;
}
export function toHHmm(date) {
return `${dos(date.getHours())}:${dos(date.getMinutes())}`;
}
export function minutesOfDay(date) {
return date.getHours() * 60 + date.getMinutes();
}
export function isDay(text) {
return parseDay(text) !== null;
}
export function isHHmm(text) {
return parseHHmm(text) !== null;
}
export function parseDay(text) {
if (typeof text !== 'string') return null;
const m = RE_DIA.exec(text);
if (!m) return null;
const y = Number(m[1]);
const mo = Number(m[2]);
const d = Number(m[3]);
const date = new Date(y, mo - 1, d);
if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
return date;
}
export function parseHHmm(text) {
if (typeof text !== 'string') return null;
const m = RE_HORA.exec(text.trim());
if (!m) return null;
const h = Number(m[1]);
const min = Number(m[2]);
if (h > 23 || min > 59) return null;
return h * 60 + min;
}
export function formatHHmm(minutes) {
const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
return `${dos(Math.floor(total / 60))}:${dos(total % 60)}`;
}
export function minutesBetween(desde, hasta) {
if (desde instanceof Date && hasta instanceof Date) {
return Math.round((hasta.getTime() - desde.getTime()) / 60000);
}
const a = typeof desde === 'number' ? desde : parseHHmm(desde);
const b = typeof hasta === 'number' ? hasta : parseHHmm(hasta);
if (a === null || b === null) return NaN;
return b - a;
}
export function minutesUntil(desde, hasta) {
const d = minutesBetween(desde, hasta);
return Number.isNaN(d) ? NaN : ((d % 1440) + 1440) % 1440;
}
export function addMinutes(base, n) {
if (base instanceof Date) return new Date(base.getTime() + n * 60000);
const min = parseHHmm(base);
return min === null ? null : formatHHmm(min + n);
}
export function addDays(day, n) {
const base = day instanceof Date ? day : parseDay(day);
if (!base) return null;
return toDay(new Date(base.getFullYear(), base.getMonth(), base.getDate() + n, 12, 0));
}
export function daysBetween(desde, hasta) {
const a = parseDay(desde);
const b = parseDay(hasta);
if (!a || !b) return NaN;
const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
return Math.round((ub - ua) / 86400000);
}
export const diaCorto = day => { const d = parseDay(day); return d ? `${DIAS_CORTOS[d.getDay()]} ${d.getDate()}` : ''; };
export function weekday(day) {
const date = day instanceof Date ? day : parseDay(day);
if (!date) return null;
const js = date.getDay();
return js === 0 ? 7 : js;
}
export function inWindow(minutes, start, end) {
const s = typeof start === 'number' ? start : parseHHmm(start);
const e = typeof end === 'number' ? end : parseHHmm(end);
const m = minutes instanceof Date ? minutesOfDay(minutes) : typeof minutes === 'number' ? minutes : parseHHmm(minutes);
if (s === null || e === null || m === null || s === e) return false;
return s < e ? m >= s && m < e : m >= s || m < e;
}
export function blockOf(blocks, time) {
if (!blocks || typeof blocks !== 'object') return null;
for (const [id, rango] of Object.entries(blocks)) {
if (Array.isArray(rango) && inWindow(time, rango[0], rango[1])) return id;
}
return null;
}
export function parseStart(text) {
const p = splitStart(text);
if (!p) return null;
const d = parseDay(p.day);
return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(p.minutes / 60), p.minutes % 60);
}
export function splitStart(text) {
if (typeof text !== 'string') return null;
const m = RE_INICIO.exec(text);
if (!m) return null;
const day = `${m[1]}-${m[2]}-${m[3]}`;
const h = Number(m[4]);
const min = Number(m[5]);
if (!isDay(day) || h > 23 || min > 59) return null;
return { day, time: `${dos(h)}:${dos(min)}`, minutes: h * 60 + min };
}
export function joinStart(day, time) {
const min = typeof time === 'number' ? time : parseHHmm(time);
if (!isDay(day) || min === null) return null;
return `${day}T${formatHHmm(min)}`;
}
export function labelDay(day, hoy = null) {
const date = day instanceof Date ? day : parseDay(day);
if (!date) return '';
const base = `${DIAS_CORTOS[date.getDay()]} ${date.getDate()} ${MESES_CORTOS[date.getMonth()]}`;
const anio = typeof hoy === 'string' && isDay(hoy) ? Number(hoy.slice(0, 4)) : null;
return anio !== null && date.getFullYear() !== anio ? `${base} ${date.getFullYear()}` : base;
}
export function labelDuration(minutes) {
const total = Math.max(0, Math.round(Number(minutes) || 0));
const h = Math.floor(total / 60);
const m = total % 60;
if (h === 0) return `${m} min`;
if (m === 0) return `${h} h`;
return `${h} h ${m} min`;
}

import { tasksForDay } from './planner.js';
import { toDay, weekday, minutesOfDay, parseHHmm, addDays } from './tiempo.js';
import { ajustesIniciales } from '../data/predeterminados.js';
const todas = state => [...(state?.tasks?.values?.() || [])];
const porCreacion = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);
const horaTarea = t => (typeof t.start === 'string' ? t.start.slice(11, 16) : '');
export function diasDescansoDe(settings) {
const v = settings?.diasDescanso;
return Array.isArray(v) ? [...new Set(v.filter(d => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b) : [];
}
export function alternarDiaDescanso(settings, dia) {
const d = diasDescansoDe(settings);
return d.includes(dia) ? d.filter(x => x !== dia) : [...d, dia].sort((a, b) => a - b);
}
export const esDiaDescanso = (settings, hoy) => diasDescansoDe(settings).includes(weekday(hoy));
export function diaParaManana(settings, hoy, area) {
const manana = addDays(hoy, 1);
if (area === 'personal') return manana;
for (let i = 1; i <= 7; i++) { const d = addDays(hoy, i); if (!esDiaDescanso(settings, d)) return d; }
return manana;
}
const DIA_LARGO = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function textoParaManana(dia, hoy) {
if (dia === addDays(hoy, 1)) return 'a mañana';
const nombre = DIA_LARGO[weekday(dia)];
if (addDays(hoy, 7) >= dia) return `al ${nombre}`;
const [, m, d] = dia.split('-').map(Number);
return `al ${nombre} ${d} ${MES_CORTO[m - 1]}`;
}
const NOMBRES = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const lista = xs => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : xs[0] || '');
export function textoPatron(r) {
if (!r || typeof r !== 'object') return null;
if (r.freq === 'diaria') return 'Todos los días';
const d = Array.isArray(r.days) ? [...new Set(r.days)].sort((a, b) => a - b) : [];
if (!d.length) return 'Cada semana';
if (d.length === 7) return 'Todos los días';
if (d.join() === '1,2,3,4,5') return 'Lun a vie';
if (d.join() === '6,7') return 'Fines de semana';
return lista(d.map(n => NOMBRES[n]));
}
export function rutinasDeHoy(state, hoy, { area = 'personal' } = {}) {
const porId = new Map();
const es = t => t.area === area && t.kind === 'rutina';
for (const t of tasksForDay(state, hoy, hoy)) if (es(t)) porId.set(t.id, t);
for (const t of todas(state)) {
if (es(t) && t.status === 'hecha' && Number.isFinite(t.doneAt) && toDay(new Date(t.doneAt)) === hoy) porId.set(t.id, t);
}
const original = t => {
if (t.recurrence) return t;
const sufijo = '_' + hoy;
return t.id.endsWith(sufijo) ? state.tasks.get(t.id.slice(0, -sufijo.length)) || null : null;
};
const items = [...porId.values()].map(t => ({ tarea: t, estado: t.status, hora: horaTarea(t), patron: textoPatron(original(t)?.recurrence) }));
items.sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99') || porCreacion(a.tarea, b.tarea));
const pendientes = items.filter(x => x.estado === 'pendiente' || x.estado === 'en_curso');
return { todas: items, hechas: items.filter(x => x.estado === 'hecha').length, pendientes: pendientes.length, siguiente: pendientes[0] || null };
}
export function textoMinutos(min) {
const m = Math.max(0, Math.round(min));
if (m < 60) return `${m} min`;
const hh = Math.floor(m / 60), mm = m % 60;
return mm ? `${hh} h ${mm} min` : `${hh} h`;
}
export function cuentaDormir(settings, ahora) {
const dormir = settings?.bedtime || '21:30', despertar = settings?.wake || '06:30';
const bed = parseHHmm(dormir), wake = parseHHmm(despertar), n = minutesOfDay(ahora);
if (bed === null || wake === null) return { dormir, despertar, descansando: false, faltanMin: null, texto: '' };
let descansando;
if (bed === wake) descansando = false;
else if (bed > wake) descansando = n >= bed || n < wake;
else descansando = n >= bed && n < wake;
const faltanMin = descansando ? 0 : ((bed - n) % 1440 + 1440) % 1440;
const t = textoMinutos(faltanMin);
const texto = descansando ? 'Hora de descansar' : `${/^1 (h|min)$/.test(t) ? 'Falta' : 'Faltan'} ${t} para dormir`;
return { dormir, despertar, descansando, faltanMin, texto };
}
const INICIALES = ajustesIniciales();
const BLOQUES = INICIALES.blocks;
const NOMBRE_BLOQUE = { manana: 'la mañana', escuela: 'el bloque de escuela', tarde: 'la tarde', noche: 'la noche' };
const BORDES = [['manana', 1], ['escuela', 0], ['escuela', 1], ['tarde', 0], ['tarde', 1], ['noche', 0]];
const HHMM = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function aMinutos(pedido, W, span) {
const c = pedido.map(x => {
const m = parseHHmm(x);
if (m === null) return null;
const d = (m - W + 1440) % 1440;
if (d > 0 && d < span) return d;
return d === 0 || 1440 - d <= d - span ? 0 : span;
});
for (let i = 0; i < c.length; i++) if (c[i] === null) c[i] = i ? c[i - 1] : Math.min(30, span);
if (c[0] <= 0) c[0] = 30;
for (let i = 1; i < c.length; i++) if (c[i] < c[i - 1]) c[i] = c[i - 1];
const ult = c.length - 1;
if (c[ult] >= span) c[ult] = span - 30;
for (let i = ult - 1; i >= 0; i--) if (c[i] > c[i + 1]) c[i] = c[i + 1];
return c;
}
const hayVacio = (c, span) => c[0] <= 0 || c[2] - c[1] <= 0 || c[4] - c[3] <= 0 || span - c[5] <= 0;
function conMinimo(c, span, m) {
const x = [...c];
x[0] = Math.max(x[0], m); x[1] = Math.max(x[1], x[0]); x[2] = Math.max(x[2], x[1] + m);
x[3] = Math.max(x[3], x[2]); x[4] = Math.max(x[4], x[3] + m); x[5] = Math.max(x[5], x[4]);
x[5] = Math.min(x[5], span - m); x[4] = Math.min(x[4], x[5]); x[3] = Math.min(x[3], x[4] - m);
x[2] = Math.min(x[2], x[3]); x[1] = Math.min(x[1], x[2] - m); x[0] = Math.min(x[0], x[1]);
return x;
}
function bordesBase(s) {
const sc = s?.school, ini = parseHHmm(sc?.start), fin = parseHHmm(sc?.end);
const [a, b] = ini !== null && fin !== null && ini < fin ? [sc.start, sc.end] : [INICIALES.school.start, INICIALES.school.end];
return [a, a, b, b, BLOQUES.tarde[1], BLOQUES.noche[0]];
}
export function ajustarHorario(settings, cambio = {}) {
const s = settings || {};
const wake = cambio.wake ?? s.wake ?? '06:30', bedtime = cambio.bedtime ?? s.bedtime ?? '21:30';
const W = parseHHmm(wake), B = parseHHmm(bedtime);
if (W === null || B === null) return { ok: false, error: 'Escribe la hora completa.' };
const span = (B - W + 1440) % 1440;
if (span < 60) return { ok: false, error: span === 0 ? 'Dormir y despertar no pueden ser a la misma hora.' : 'Deja al menos 1 hora entre despertar y dormir.' };
const base = { ...BLOQUES, ...(s.blocks && typeof s.blocks === 'object' ? s.blocks : {}), ...(cambio.blocks || {}) };
const blocks = {};
for (const [k, r] of Object.entries(base)) blocks[k] = Array.isArray(r) ? [...r] : r;
for (const k of Object.keys(BLOQUES)) if (!Array.isArray(blocks[k]) || blocks[k].length !== 2) blocks[k] = [...BLOQUES[k]];
const pedido = BORDES.map(([k, i]) => blocks[k][i]);
let c = aMinutos(pedido, W, span);
const vacio = hayVacio(c, span);
const rehecho = vacio || (s.bloquesApretados === true && !cambio.blocks);
let apretado = false;
if (rehecho) {
const base = bordesBase(s);
c = conMinimo(aMinutos(base, W, span), span, Math.min(30, Math.floor(span / 20) * 5));
apretado = BORDES.some((_, j) => (W + c[j]) % 1440 !== parseHHmm(base[j]));
}
if (hayVacio(c, span)) return { ok: false, error: 'Así un bloque del día se queda sin tiempo. Prueba otra hora.' };
const movido = new Set();
BORDES.forEach(([k, i], j) => {
const m = (W + c[j]) % 1440;
if (parseHHmm(pedido[j]) !== m) { blocks[k][i] = HHMM(m); movido.add(k); }
});
blocks.manana[0] = wake; blocks.noche[1] = bedtime;
const notas = Object.keys(BLOQUES).filter(k => movido.has(k)).map(k => {
const [a, b] = blocks[k], nombre = NOMBRE_BLOQUE[k];
return `${nombre[0].toUpperCase()}${nombre.slice(1)} ahora va de ${a} a ${b}`;
});
return { ok: true, patch: { wake, bedtime, blocks, bloquesApretados: apretado }, notas, rehecho, vacio: rehecho && vacio };
}
export function notaHorario(r) {
if (!r?.ok || !r.notas?.length) return '';
const lista = r.notas.map(x => x[0].toLowerCase() + x.slice(1)).join('; ');
if (!r.rehecho) return `Para que todo cuadre, ${lista}.`;
return r.vacio ? `Para que ningún bloque quede vacío, armé el día con tu horario de escuela: ${lista}.`
: `Ya hay espacio: volví a armar el día con tu horario de escuela: ${lista}.`;
}
export function ventanasDeHoy(settings, hoy, ahora = null) {
const wd = weekday(hoy);
const n = ahora instanceof Date ? minutesOfDay(ahora) : null;
return (Array.isArray(settings?.protectedWindows) ? settings.protectedWindows : []).map((w, i) => ({ w, i }))
.filter(({ w }) => w && parseHHmm(w.start) !== null && parseHHmm(w.end) !== null && w.start !== w.end
&& (!Array.isArray(w.days) || !w.days.length || w.days.includes(wd)))
.map(({ w, i }) => {
const a = parseHHmm(w.start), b = parseHHmm(w.end), cruza = b < a;
const dentro = n !== null && (cruza ? n >= a || n < b : n >= a && n < b);
return { i, nombre: (typeof w.label === 'string' && w.label.trim()) || '', inicio: w.start, fin: w.end, cruza, ahora: dentro };
})
.sort((x, y) => x.inicio.localeCompare(y.inicio));
}
export function avisosPersonal(state, hoy, ahora = null) {
const out = [];
const poner = (orden, clave, texto) => out.push({ orden, clave, texto });
const s = state?.settings || {};
const c = ahora instanceof Date ? cuentaDormir(s, ahora) : null;
if (c?.descansando) {
const n = minutesOfDay(ahora), bed = parseHHmm(c.dormir);
if (!(bed > parseHHmm(c.despertar) && n < bed)) poner(0.1, 'dormir', 'Ya es tu hora de descansar. Mañana seguimos.');
return out;
}
if (esDiaDescanso(s, hoy)) poner(0, 'descanso', 'Hoy es día de descanso: solo lo personal y lo que tiene hora.');
if (c && c.faltanMin !== null && c.faltanMin <= 120) poner(c.faltanMin <= 60 ? 0.1 : 0.4, 'dormir', `Tu hora de dormir es en ${textoMinutos(c.faltanMin)}`);
const quedan = rutinasDeHoy(state, hoy).pendientes;
if (quedan) poner(0.5, 'rutinas', quedan === 1 ? 'Te queda 1 rutina de hoy' : `Te quedan ${quedan} rutinas de hoy`);
return out;
}

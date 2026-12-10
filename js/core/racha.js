const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const pad = (n) => String(n).padStart(2, '0');
const fechaLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const comoDia = (x) => (x instanceof Date ? fechaLocal(x) : String(x));
const lista = (x) => (x instanceof Map ? [...x.values()] : Array.isArray(x) ? x : []);
export function sumarDias(dia, n) {
const [y, m, d] = dia.split('-').map(Number);
const dt = new Date(Date.UTC(y, m - 1, d + n));
return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
function diaSemana(dia) {
const [y, m, d] = dia.split('-').map(Number);
return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}
function diasConAvance(days, hasta) {
return new Set(lista(days).filter((l) => l && l.withProgress && l.date && l.date <= hasta).map((l) => l.date));
}
export function computeStreak(days, today) {
const hoy = comoDia(today);
const con = diasConAvance(days, hoy);
const todayHasProgress = con.has(hoy);
let current = 0;
let cursor = todayHasProgress ? hoy : sumarDias(hoy, -1);
while (con.has(cursor)) { current++; cursor = sumarDias(cursor, -1); }
const ordenadas = [...con].sort();
let best = 0, run = 0, prev = null;
for (const d of ordenadas) {
run = prev && sumarDias(prev, 1) === d ? run + 1 : 1;
if (run > best) best = run;
prev = d;
}
return {
current,
best: Math.max(best, current),
lastDate: ordenadas.length ? ordenadas[ordenadas.length - 1] : null,
todayHasProgress,
};
}
export function diaConBono(log) {
if (!log || typeof log !== 'object') return false;
if (Number.isFinite(log.bonoAt)) return true;
return log.bonoAt === undefined && !!log.completed && Number(log.done) > 0;
}
export function daysCompleted(days) {
return lista(days).filter(diaConBono).length;
}
export function weekView(days, tasks, today) {
const hoy = comoDia(today);
const registros = new Map(lista(days).filter((l) => l && l.date).map((l) => [l.date, l]));
const tareas = lista(tasks);
const lunes = sumarDias(hoy, -diaSemana(hoy));
return LETRAS.map((label, i) => {
const date = sumarDias(lunes, i);
const log = registros.get(date);
let done, planned;
if (log && date < hoy) {
done = Number(log.done) || 0;
planned = Math.max(Number(log.planned) || 0, done);
} else {
const hechas = tareas.filter((t) => t.status === 'hecha'
&& (Number.isFinite(t.doneAt) ? fechaLocal(new Date(t.doneAt)) : t.day) === date);
const ids = new Set(hechas.map((t) => t.id));
done = hechas.length;
planned = done + tareas.filter((t) => t.day === date && !ids.has(t.id) && t.status !== 'saltada').length;
}
return {
date,
label,
withProgress: !!log?.withProgress || done > 0,
done,
planned,
isToday: date === hoy,
isFuture: date > hoy,
};
});
}

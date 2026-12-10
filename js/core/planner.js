import {
toDay, minutesOfDay, parseHHmm, formatHHmm, addDays, weekday, isDay, labelDuration, daysBetween,
} from './tiempo.js';
import { esCompromiso, minutosSesion, sesionPasada, saltaSinEscuela } from './modelo.js';
import { hayEscuela } from './escuela.js';
const MARGIN = 5;
const LEAD = 5;
const GRACE = 30;
const MIN_STEP_WINDOW = 10;
const SHORT_PLAN_MIN = 30;
const MIN_PARTIAL = 5;
const NEAR_BED = 15;
const LEARN_MIN_N = 3;
const OVER_TOLERANCE = 15;
const USABLE = 0.7;
const TIGHT = 0.85;
const LOOK_AHEAD = 7;
const QUICK_MAX = 3;
const SPLITTABLE = new Set(['edicion', 'entrega']);
const SCHOOL_GAP = 15;
const WEEKEND_START = '08:00';
const CHUNK_MIN = 25;
const URGENT_DAYS = 2;
const CALL_HOLD = 45;
const VIEJA_DIAS = 2;
const PASADAS_MAX = 2;
const DEFAULTS = {
bedtime: '21:30',
wake: '06:30',
school: { days: [1, 2, 3, 4, 5], start: '09:00', end: '15:00' },
blocks: { manana: ['06:30', '09:00'], escuela: ['09:00', '15:00'], tarde: ['15:00', '18:00'], noche: ['18:00', '21:30'] },
protectedWindows: [],
callWindow: ['09:00', '20:30'],
priorityOrder: [{ kind: 'llamada' }, { kind: 'edicion' }, { area: 'estudios' }, { kind: 'iep' }],
defaultDurations: { llamada: 10, edicion: 45, reunion: 60, entrega: 30, iep: 30, rutina: 15, otro: 15 },
};
const KIND_LABEL = { llamada: 'llamadas', edicion: 'edición', reunion: 'reuniones', entrega: 'entregas', iep: 'IEP', rutina: 'rutinas', otro: 'esto' };
const AREA_LABEL = { escuela: 'escuela', mdg: 'MDG', estudios: 'estudios', personal: 'lo personal' };
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY_NAME = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
function cfg(state) {
const s = (state && state.settings) || {};
const school = s.school === null ? { days: [], start: '09:00', end: '15:00' } : { ...DEFAULTS.school, ...(s.school || {}) };
const wake = parseHHmm(s.wake) ?? parseHHmm(DEFAULTS.wake);
const gap = typeof s.margenEscuela === 'number' && s.margenEscuela >= 0 ? Math.min(120, Math.round(s.margenEscuela)) : SCHOOL_GAP;
return {
bedtime: parseHHmm(s.bedtime) ?? parseHHmm(DEFAULTS.bedtime),
wake,
wakeFinde: parseHHmm(s.wakeFinde) ?? Math.max(wake, parseHHmm(WEEKEND_START)),
schoolGap: gap,
school,
blocks: s.blocks && typeof s.blocks === 'object' ? s.blocks : DEFAULTS.blocks,
protectedWindows: Array.isArray(s.protectedWindows) ? s.protectedWindows : [],
priorityOrder: Array.isArray(s.priorityOrder) ? s.priorityOrder : DEFAULTS.priorityOrder,
defaultDurations: { ...DEFAULTS.defaultDurations, ...(s.defaultDurations || {}) },
callWindow: callWindowOf(s.callWindow),
diasDescanso: Array.isArray(s.diasDescanso) ? s.diasDescanso.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7) : [],
diasSinEscuela: Array.isArray(s.diasSinEscuela) ? s.diasSinEscuela : [],
};
}
const isRest = (s, date) => s.diasDescanso.length > 0 && s.diasDescanso.includes(weekday(date));
const corre = (task, nowMs) => task.status === 'en_curso' && !sesionPasada(task, nowMs);
function restOk(task, nowMs) {
return task.area === 'personal' || (!!task.fixed && !!startOf(task)) || corre(task, nowMs);
}
const noSchool = (s, date) => Array.isArray(s.school.days) && s.school.days.length > 0
&& !hayEscuela(date, { school: s.school, diasSinEscuela: s.diasSinEscuela });
function vacOk(task, today, nowMs) {
return task.area !== 'escuela' || (!!task.fixed && !!startOf(task)) || corre(task, nowMs)
|| (isDay(task.dueDate) && task.dueDate <= addDays(today, URGENT_DAYS));
}
function primerDiaEscuela(s, desde, hasta) {
let conDescanso = null;
for (let i = 0, d = desde; i < 370 && d && !(hasta && d > hasta); i += 1, d = addDays(d, 1)) {
if (noSchool(s, d)) continue;
if (!isRest(s, d)) return d;
if (!conDescanso) conDescanso = d;
}
return conDescanso;
}
const landable = (s, days) => days.filter((d) => !isRest(s, d));
export function diaDestinoManana(state, task, today) {
const s = cfg(state);
const lim = isDay(task.dueDate) && task.dueDate > today ? task.dueDate : null;
const dias = daysAfter(today, 1, LOOK_AHEAD, lim);
const normal = landable(s, dias)[0] || dias[0] || addDays(today, 1);
const deEscuela = task.area === 'escuela' && Array.isArray(s.school.days) && s.school.days.length > 0;
if (!deEscuela || (isDay(task.dueDate) && task.dueDate <= today)) return normal;
return primerDiaEscuela(s, addDays(today, 1), lim) || lim || normal;
}
function callWindowOf(raw) {
if (raw === null) return null;
const read = (w) => {
if (!Array.isArray(w)) return null;
const a = parseHHmm(w[0]);
const b = parseHHmm(w[1]);
return a !== null && b !== null && b > a ? { start: a, end: b } : null;
};
return read(raw) || read(DEFAULTS.callWindow);
}
function callOk(task, t, min, s) {
if (task.kind !== 'llamada' || task.fixed || !s.callWindow) return true;
return s.callWindow.start <= t && t + min <= s.callWindow.end;
}
const marginFor = (task, lim, end) => (task.kind === 'rutina' && lim === end ? 0 : MARGIN);
const round5 = (min) => Math.max(5, Math.round(min / 5) * 5);
function learnedFor(state, kind, s) {
const d = state && state.stats && state.stats.durations;
const v = d && typeof d === 'object' ? d[kind] : null;
if (!v || typeof v !== 'object' || v.olvidado === true) return null;
if (Array.isArray(v.samples) && v.samples.length >= LEARN_MIN_N) {
const def = Number(s.defaultDurations[kind]) > 0 ? Number(s.defaultDurations[kind]) : 15;
const ok = v.samples
.map(Number)
.filter((x) => Number.isFinite(x) && x > 0 && x >= def * 0.25 && x <= def * 4)
.sort((x, y) => x - y);
if (ok.length < LEARN_MIN_N) return null;
const mid = ok.length >> 1;
const median = ok.length % 2 ? ok[mid] : (ok[mid - 1] + ok[mid]) / 2;
return { avgMin: median, n: ok.length, mediana: true };
}
const n = Number(v.n);
const avgMin = Number(v.avgMin);
if (Number.isFinite(n) && n >= LEARN_MIN_N && Number.isFinite(avgMin) && avgMin > 0) return { avgMin, n };
return null;
}
function allTasks(state) {
const t = state && state.tasks;
let list;
if (!t) list = [];
else if (t instanceof Map) list = [...t.values()];
else if (Array.isArray(t)) list = t;
else if (typeof t === 'object') list = Object.values(t);
else list = [];
return list.filter((x) => x && typeof x === 'object' && x.id != null);
}
function startOf(task) {
const s = task.start;
if (typeof s !== 'string') return null;
const m = /^(?:(\d{4}-\d{2}-\d{2})T)?(\d{1,2}):(\d{2})/.exec(s);
if (!m) return null;
const h = Number(m[2]);
const mi = Number(m[3]);
if (h > 23 || mi > 59) return null;
const day = m[1] || task.day || null;
return { day, min: h * 60 + mi };
}
function taskDay(task) {
if (isDay(task.day)) return task.day;
const s = startOf(task);
return s && isDay(s.day) ? s.day : null;
}
function isActive(task) {
return task.status !== 'hecha' && task.status !== 'saltada';
}
function durOf(task, s) {
const d = Number(task.durationMin);
const own = Number.isFinite(d) && d > 0 ? Math.round(d) : null;
return own ?? (s.defaultDurations[task.kind] || 15);
}
function fixedEndMs(task, s) {
const st = task.fixed ? startOf(task) : null;
if (!st || !isDay(st.day)) return null;
const [y, m, d] = st.day.split('-').map(Number);
return new Date(y, m - 1, d, 0, st.min + durOf(task, s)).getTime();
}
function pasadaAt(task, nowMs, s) {
if (!isActive(task) || corre(task, nowMs) || task.recurrence || esCompromiso(task)) return false;
const end = fixedEndMs(task, s);
if (end === null) return false;
const hold = task.kind === 'llamada' ? end - durOf(task, s) * 60000 + CALL_HOLD * 60000 : 0;
return Math.max(end + GRACE * 60000, hold) <= nowMs;
}
function horaTarde(task, c) {
if (task.status === 'en_curso' || task.recurrence || esCompromiso(task)) return null;
const end = fixedEndMs(task, c.s);
return end !== null && end <= c.nowMs ? formatHHmm(startOf(task).min) : null;
}
function orderIndex(task, order) {
for (let i = 0; i < order.length; i += 1) {
const e = order[i];
if (!e || (e.kind == null && e.area == null)) continue;
if (e.kind != null && e.kind !== task.kind) continue;
if (e.area != null && e.area !== task.area) continue;
return i;
}
return -1;
}
function rankWith(task, order, today) {
let base;
const p = Number(task.priority);
if (task.priority != null && Number.isFinite(p) && p >= 1) base = p - 0.5;
else {
const i = orderIndex(task, order);
base = i >= 0 ? i + 1 : order.length + 1;
}
if (today && isDay(task.dueDate) && task.dueDate <= today) base -= 100;
return base;
}
function compare(a, b, order, today) {
const ra = rankWith(a, order, today);
const rb = rankWith(b, order, today);
if (ra !== rb) return ra - rb;
const da = isDay(a.dueDate) ? a.dueDate : '9999-99-99';
const db = isDay(b.dueDate) ? b.dueDate : '9999-99-99';
if (da !== db) return da < db ? -1 : 1;
const ca = Number.isFinite(a.createdAt) ? a.createdAt : Infinity;
const cb = Number.isFinite(b.createdAt) ? b.createdAt : Infinity;
if (ca !== cb) return ca < cb ? -1 : 1;
const ia = String(a.id);
const ib = String(b.id);
return ia < ib ? -1 : ia > ib ? 1 : 0;
}
function recurrenceBase(task) {
const d = taskDay(task);
if (d) return d;
if (Number.isFinite(task.createdAt)) return toDay(new Date(task.createdAt));
return null;
}
function occursOn(task, date) {
const r = task.recurrence;
if (!r || typeof r !== 'object') return false;
const base = recurrenceBase(task);
if (base && date < base) return false;
if (isDay(r.until) && date > r.until) return false;
if (r.freq === 'diaria') return true;
if (r.freq === 'semanal') {
const wd = weekday(date);
const days = Array.isArray(r.days) ? r.days : [];
if (days.length) return days.includes(wd);
return base ? weekday(base) === wd : false;
}
return false;
}
function instanceFor(task, date) {
const s = startOf(task);
const start = s ? `${date}T${formatHHmm(s.min)}` : null;
if (task.day === date && (task.start ?? null) === start) return task;
return { ...task, day: date, start };
}
function sleepInfo(s, nowMin) {
const { bedtime: bed, wake } = s;
let asleep;
if (bed === wake) asleep = false;
else if (bed > wake) asleep = nowMin >= bed || nowMin < wake;
else asleep = nowMin >= bed && nowMin < wake;
if (!asleep) {
const left = ((bed - nowMin) % 1440 + 1440) % 1440 || 1440;
return { asleep, from: nowMin, to: nowMin + left };
}
if (bed > wake) {
if (nowMin < wake) return { asleep, from: wake, to: bed };
return { asleep, from: nowMin, to: nowMin };
}
return { asleep, from: wake, to: bed + 1440 };
}
function protectedIntervals(s, date, finde = false) {
const out = [];
const collect = (day, shift) => {
const wd = weekday(day);
for (const w of s.protectedWindows) {
if (!w) continue;
if (Array.isArray(w.days) && w.days.length && !w.days.includes(wd)) continue;
const a = parseHHmm(w.start);
let b = parseHHmm(w.end);
if (a === null || b === null || a === b) continue;
if (b < a) b += 1440;
if (shift && b <= 1440) continue;
out.push({ start: a + shift, end: b + shift, label: typeof w.label === 'string' && w.label.trim() ? w.label.trim() : null });
}
};
collect(date, 0);
const wd = weekday(date);
if (finde && (wd === 6 || wd === 7) && s.bedtime > s.wake && s.wakeFinde > s.wake && s.wakeFinde < s.bedtime) {
out.push({ start: s.wake, end: s.wakeFinde, label: null, finde: true });
}
const prev = addDays(date, -1);
if (prev) collect(prev, -1440);
return out.sort((x, y) => x.start - y.start);
}
function schoolInterval(s, date) {
if (!hayEscuela(date, { school: s.school, diasSinEscuela: s.diasSinEscuela })) return null;
const a = parseHHmm(s.school.start);
const b = parseHHmm(s.school.end);
if (a === null || b === null || b <= a) return null;
return { start: a, end: b };
}
function context(state, now, opts) {
const s = cfg(state);
const today = toDay(now);
const nowMin = minutesOfDay(now);
const win = sleepInfo(s, nowMin);
const dayTasks = tasksForDay(state, today, today);
const nowMs = now.getTime();
const active = [];
const pasadas = [];
for (const t of dayTasks.filter(isActive)) {
if (esCompromiso(t) && (fixedEndMs(t, s) ?? Infinity) <= nowMs) continue;
(pasadaAt(t, nowMs, s) ? pasadas : active).push(t);
}
const fixedAll = [];
const fixed = [];
const flexRaw = [];
const enEspera = [];
for (const t of active) {
const st = startOf(t);
if (t.fixed && st && st.day === today) {
const f = { task: t, start: st.min, end: st.min + durOf(t, s) };
fixedAll.push(f);
if (f.end > nowMin) { fixed.push(f); continue; }
if (t.kind === 'llamada' && t.status !== 'en_curso' && !esCompromiso(t) && nowMin < f.start + CALL_HOLD) { enEspera.push(f); continue; }
}
flexRaw.push(t);
}
enEspera.sort((a, b) => a.start - b.start || (String(a.task.id) < String(b.task.id) ? -1 : 1));
const llamaAhora = enEspera.shift() || null;
for (const f of enEspera) flexRaw.push(f.task);
if (!win.asleep && win.to > 1440) {
const next = addDays(today, 1);
for (const t of next ? tasksForDay(state, next, today).filter(isActive) : []) {
const st = startOf(t);
if (!t.fixed || !st || st.day !== next || st.min + 1440 >= win.to) continue;
const f = { task: t, start: st.min + 1440, end: st.min + 1440 + durOf(t, s) };
fixedAll.push(f);
fixed.push(f);
active.push(t);
}
}
const byStart = (a, b) => a.start - b.start || (String(a.task.id) < String(b.task.id) ? -1 : 1);
fixed.sort(byStart);
fixedAll.sort(byStart);
const restDay = isRest(s, today);
const adelantando = !!(opts && opts.adelantar);
const rest = restDay && !adelantando;
const byRank = (a, b) => compare(a, b, s.priorityOrder, today);
const esperan = restDay ? flexRaw.filter((t) => !restOk(t, nowMs)).sort(byRank) : [];
const sinEscuela = noSchool(s, today);
const delDescanso = new Set(esperan.map((t) => t.id));
const esperaVac = sinEscuela ? flexRaw.filter((t) => !delDescanso.has(t.id) && !vacOk(t, today, nowMs)).sort(byRank) : [];
const vac = !adelantando && esperaVac.length > 0;
const blocked = adelantando ? [] : esperaVac.length ? [...esperan, ...esperaVac].sort(byRank) : esperan;
const frenadas = new Set(blocked.map((t) => t.id));
const flex = (frenadas.size ? flexRaw.filter((t) => !frenadas.has(t.id)) : flexRaw).sort(byRank);
return {
s, today, nowMin, nowMs, win, asleep: win.asleep, dayTasks, active, pasadas, fixed, fixedAll, flex, rest, restDay, blocked, esperan,
sinEscuela, esperaVac, vac, adelantando,
prot: protectedIntervals(s, today, true), school: schoolInterval(s, today), llamaAhora, state, urg: new Map(), todoFlex: flex,
};
}
function remainingOf(task, c) {
const trabajado = Number.isFinite(task.workedMin) && task.workedMin > 0 ? task.workedMin : 0;
const d = durOf(task, c.s);
if (task.status !== 'en_curso' || !Number.isFinite(task.startedAt) || !Number.isFinite(c.nowMs)) {
return trabajado ? Math.max(5, d - trabajado) : d;
}
const elapsed = Math.max(0, Math.floor((c.nowMs - task.startedAt) / 60000));
return Math.max(5, d - trabajado - elapsed);
}
function limitInfo(task, t, c, pendingFixed, end) {
if (c.prot.some((p) => p.start <= t && t < p.end)) return null;
let lim = end;
let tipo = 'dormir';
for (const f of pendingFixed) {
if (f.start - LEAD <= t && t < f.end) return null;
if (f.start > t && f.start < lim) { lim = f.start; tipo = 'fija'; }
}
for (const p of c.prot) if (p.start > t && p.start < lim) { lim = p.start; tipo = 'protegido'; }
if (c.school && c.rato) {
if (task.area !== 'escuela') {
if (c.school.start <= t && t < c.school.end) return null;
if (c.school.start > t && c.school.start < lim) { lim = c.school.start; tipo = 'escuela'; }
}
} else if (c.school) {
if (t < c.school.start) {
const corte = c.school.start - Math.max(0, c.s.schoolGap - MARGIN);
if (corte < lim) { lim = corte; tipo = 'escuela'; }
} else if (task.area !== 'escuela' && t < c.school.end) return null;
}
return { lim, tipo };
}
function limitFor(task, t, c, pendingFixed, end) {
const li = limitInfo(task, t, c, pendingFixed, end);
return li ? li.lim : null;
}
const partible = (task) => !task.fixed && !task.recurrence && task.kind !== 'llamada' && task.kind !== 'reunion' && task.kind !== 'rutina';
function espacioHasta(task, c) {
const { s } = c;
let libre = 0;
if (!c.rest) {
const otros = c.todoFlex.reduce((sum, t) => sum + (t.id === task.id ? 0 : remainingOf(t, c)), 0);
libre += Math.max(0, Math.round(freeOf(c) * USABLE) - otros);
}
for (const d of daysAfter(c.today, 1, LOOK_AHEAD, task.dueDate)) {
if (isRest(s, d)) continue;
const L = fullDayLoad(c.state, s, d, c.today);
loadRemove(L, task);
libre += Math.max(0, L.homeCap - L.homeNeed - Math.max(0, L.schoolNeed - L.schoolCap));
if (usesSchoolPool(L, task)) libre += Math.max(0, L.schoolCap - L.schoolNeed);
}
return libre;
}
function urgente(task, c) {
if (!isDay(task.dueDate)) return false;
if (c.urg.has(task.id)) return c.urg.get(task.id);
let u = task.dueDate <= addDays(c.today, URGENT_DAYS);
if (!u && task.dueDate <= addDays(c.today, LOOK_AHEAD)) u = remainingOf(task, c) > espacioHasta(task, c);
c.urg.set(task.id, u);
return u;
}
function simulate(c) {
const end = c.win.to;
let t = c.win.from;
const pendingFixed = [...c.fixed];
const flex = [...c.flex];
const out = [];
let nowItem = null;
let first = !c.asleep;
const resto = new Map();
const rem = (task) => (resto.has(task.id) ? resto.get(task.id) : remainingOf(task, c));
const pronto = addDays(c.today, 1);
const activeFixed = () => pendingFixed.find((f) => f.start - LEAD <= t && t < f.end);
const nextFixedStart = () => pendingFixed.reduce((m, f) => (f.start > t && f.start < m ? f.start : m), Infinity);
if (first && t < end && !activeFixed()) {
const ec = flex.find((x) => x.status === 'en_curso');
if (ec) {
const rem = remainingOf(ec, c);
if (rem <= Math.min(nextFixedStart(), end) - t - MARGIN) {
nowItem = { task: ec, start: t, end: t + rem, fixed: false };
out.push(nowItem);
flex.splice(flex.indexOf(ec), 1);
t += rem;
first = false;
}
}
}
let guard = 0;
while (t < end && guard < 1000) {
guard += 1;
const af = activeFixed();
if (af) {
pendingFixed.splice(pendingFixed.indexOf(af), 1);
const item = { task: af.task, start: Math.max(t, af.start), end: af.end, fixed: true };
out.push(item);
if (first) nowItem = item;
first = false;
t = Math.max(t, af.end);
continue;
}
const pw = c.prot.find((p) => p.start <= t && t < p.end);
if (pw) {
first = false;
const nf = nextFixedStart();
t = Math.min(pw.end, nf - LEAD > t ? nf - LEAD : pw.end);
continue;
}
let placed = null;
let trozo = 0;
let cede = false;
for (const task of flex) {
const li = limitInfo(task, t, c, pendingFixed, end);
if (li === null) continue;
const min = rem(task);
const cabe = li.lim - t - marginFor(task, li.lim, end);
if (callOk(task, t, min, c.s) && min <= cabe) { placed = task; break; }
if (cabe >= CHUNK_MIN && partible(task) && urgente(task, c)) {
let reservado = 0;
let antes = null;
let otra = null;
for (const x of flex) {
if (x === task || !isDay(x.dueDate) || !(x.dueDate < task.dueDate || x.dueDate <= pronto)) continue;
const lx = limitInfo(x, t, c, pendingFixed, end);
if (lx === null) continue;
const mx = rem(x);
if (!callOk(x, t, mx, c.s) || reservado + mx > Math.min(cabe, lx.lim - t - marginFor(x, lx.lim, end))) continue;
reservado += mx;
if (!otra) otra = x;
if (!antes && x.dueDate < task.dueDate) antes = x;
}
const sobra = Math.floor((cabe - reservado) / 5) * 5;
if (antes) { placed = antes; cede = true; }
else if (sobra >= CHUNK_MIN) { placed = task; trozo = sobra; }
else if (otra) placed = otra;
if (placed) break;
}
}
if (placed) {
const min = trozo || rem(placed);
const item = { task: placed, start: t, end: t + min, fixed: false };
if (cede) item.pronto = true;
if (trozo) { item.avance = true; resto.set(placed.id, rem(placed) - trozo); } else flex.splice(flex.indexOf(placed), 1);
out.push(item);
if (first) nowItem = item;
first = false;
t = item.end;
continue;
}
first = false;
const jumps = [nextFixedStart() - LEAD];
for (const p of c.prot) jumps.push(p.start);
if (c.school) jumps.push(c.school.start, c.school.end);
if (c.s.callWindow) jumps.push(c.s.callWindow.start);
const nextT = jumps.filter((x) => x > t && x < end).reduce((m, x) => Math.min(m, x), Infinity);
if (!Number.isFinite(nextT)) break;
t = nextT;
}
return { out, nowItem, leftFlex: flex, leftFixed: pendingFixed, rem };
}
function siguientes(sim, skipId) {
const seen = new Set(skipId == null ? [] : [skipId]);
const list = [];
for (const i of sim.out) {
if (i === sim.nowItem || seen.has(i.task.id)) continue;
seen.add(i.task.id);
list.push(i.task);
}
return list;
}
function avancesDe(sim, skipId) {
const out = {}, seen = new Set(skipId == null ? [] : [skipId]);
for (const i of sim.out) {
if (i === sim.nowItem || seen.has(i.task.id)) continue;
seen.add(i.task.id);
if (i.avance) out[i.task.id] = { min: i.end - i.start, hasta: formatHHmm(i.end % 1440) };
}
return out;
}
function llamadaArriba(c) {
if (c.asleep || !c.llamaAhora) return null;
return c.fixed.some((f) => f.start - LEAD <= c.nowMin && c.nowMin < f.end) ? null : c.llamaAhora;
}
function llamadaTapada(c) {
return !c.asleep && c.llamaAhora && !llamadaArriba(c) ? c.llamaAhora : null;
}
function firstPendingStep(task) {
if (!SPLITTABLE.has(task.kind) || !Array.isArray(task.steps)) return null;
const index = task.steps.findIndex((st) => st && !st.done && typeof st.text === 'string' && st.text.trim());
return index < 0 ? null : { index, text: task.steps[index].text };
}
function hintFor(task, c, boundIsFixed) {
if (horaTarde(task, c)) return 'fija-tarde';
if (isDay(task.dueDate) && task.dueDate <= c.today) return task.dueDate === c.today ? 'vence-hoy' : 'vence-antes';
if (task.status === 'en_curso') return 'en_curso';
const idx = c.flex.indexOf(task);
const saltadas = c.flex.slice(0, Math.max(0, idx)).filter((t) => callOk(t, c.nowMin, 0, c.s));
if (saltadas.length) {
if (c.school && c.school.start <= c.nowMin && c.nowMin < c.school.end) return 'solo-cabe-clase';
return { dormir: 'solo-cabe-dormir', fija: 'solo-cabe-fija', protegido: 'solo-cabe', escuela: 'solo-cabe-escuela' }[frenoDe(task, c)];
}
if (task.priority != null && Number.isFinite(Number(task.priority))) return 'manual';
const i = c.s.priorityOrder.length ? orderIndex(task, c.s.priorityOrder) : -1;
if (i >= 0) {
const e = c.s.priorityOrder[i];
return e.kind != null ? `kind:${e.kind}` : `area:${e.area}`;
}
return { dormir: 'cabe-dormir', fija: 'cabe-fija', protegido: 'cabe-ahora', escuela: 'cabe-escuela' }[frenoDe(task, c)];
}
function frenoDe(task, c) {
const li = limitInfo(task, c.nowMin, c, c.fixed.filter((f) => f.task.id !== task.id), c.win.to);
return li ? li.tipo : 'dormir';
}
function hintOf(task, c, boundIsFixed) {
const hint = hintFor(task, c, boundIsFixed);
return hint === 'fija-tarde' ? { hint, detalle: { hora: horaTarde(task, c) } } : { hint };
}
function queEs(task) {
if (task.kind === 'llamada') return 'llamada';
if (task.kind === 'reunion') return 'reunión';
return /sesi[oó]n/i.test(String(task.title || '')) ? 'sesión' : 'compromiso';
}
function restHint(c) {
const t = c.nowMin;
const pw = c.prot.find((p) => p.start <= t && t < p.end);
if (pw && pw.finde) {
const f = c.fixed.find((x) => x.start > t && x.start - LEAD < pw.end);
if (f) return { hint: 'finde-compromiso', detalle: { hora: formatHHmm(f.start), que: queEs(f.task), titulo: f.task.title || '' } };
return { hint: 'finde-temprano', detalle: { desde: formatHHmm(pw.end) } };
}
if (pw) return { hint: 'protegido', detalle: { label: pw.label, hasta: formatHHmm(((pw.end % 1440) + 1440) % 1440) } };
if (c.win.to - t < NEAR_BED) return { hint: 'casi-dormir' };
const cw = c.s.callWindow;
const llamadaFuera = (x) => x.kind === 'llamada' && !x.fixed && !callOk(x, t, remainingOf(x, c), c.s);
if (cw && c.flex.length > 0 && c.flex.every(llamadaFuera)) {
return { hint: 'llamada-fuera-de-horario', detalle: { desde: formatHHmm(cw.start), manana: t >= cw.start } };
}
const frenaFija = c.flex.some((x) => {
const lim = limitFor(x, t, c, c.fixed, c.win.to);
return lim !== null && c.fixed.some((f) => f.start === lim);
});
if (frenaFija) return { hint: 'antes-de-compromiso' };
const frenaEscuela = c.flex.some((x) => {
const li = limitInfo(x, t, c, c.fixed, c.win.to);
return li !== null && li.tipo === 'escuela';
});
if (frenaEscuela) return { hint: 'antes-de-escuela', detalle: { hora: formatHHmm(c.school.start) } };
return { hint: 'descanso' };
}
function whyNothing(c) {
const dia = !c.blocked.length ? null : c.rest ? 'descanso-dia' : c.vac ? 'sin-escuela' : null;
if (!dia) return restHint(c);
if (!c.flex.length) return { hint: dia };
const r = restHint(c);
return r.hint === 'descanso' ? { hint: dia } : r;
}
function boundOf(c, nowTask) {
let bound = c.win.to;
let boundIsFixed = false;
for (const f of c.fixed) {
if (nowTask && f.task.id === nowTask.id) continue;
if (f.start > c.nowMin && f.start < bound) { bound = f.start; boundIsFixed = true; }
}
return { bound, boundIsFixed };
}
function stepPick(c) {
for (const task of c.flex) {
const lim = limitFor(task, c.nowMin, c, c.fixed, c.win.to);
if (lim === null || lim - c.nowMin < MIN_STEP_WINDOW) continue;
const step = firstPendingStep(task);
if (step) return { task, step };
}
return null;
}
function areaPlan(state, now, area) {
const c0 = context(state, now);
const mine = (t) => t.area === area;
const c = {
...c0, active: c0.active.filter(mine), flex: c0.flex.filter(mine), blocked: c0.blocked.filter(mine),
pasadas: c0.pasadas.filter(mine),
};
const sim = simulate(c);
return { c, sim, items: sim.out.filter((i) => mine(i.task)) };
}
function laterHint(item, c) {
const t = c.nowMin;
const { task } = item;
if (item.fixed) return 'fija';
if (c.fixed.some((f) => f.start - LEAD <= t && t < f.end)) return 'compromiso';
const pw = c.prot.find((p) => p.start <= t && t < p.end);
if (pw) return pw.finde ? 'finde-temprano' : 'protegido';
if (task.area !== 'escuela' && c.school && c.school.start <= t && t < c.school.end) return 'escuela';
if (!callOk(task, t, remainingOf(task, c), c.s)) return 'llamada-fuera-de-horario';
return 'no-cabe';
}
function spanFree(spans, busy) {
let total = 0;
for (const [from, to] of spans) {
if (to <= from) continue;
const clipped = busy
.map(([a, b]) => [Math.max(a, from), Math.min(b, to)])
.filter(([a, b]) => b > a)
.sort((x, y) => x[0] - y[0]);
let used = 0;
let cursor = from;
for (const [a, b] of clipped) {
const start = Math.max(a, cursor);
if (b > start) { used += b - start; cursor = b; }
}
total += to - from - used;
}
return total;
}
function inTail(c) {
return !c.asleep && c.s.bedtime < c.s.wake && c.nowMin < c.s.bedtime;
}
const fullDaySpan = (s) => [[s.wake, s.bedtime > s.wake ? s.bedtime : s.bedtime + 1440]];
function makeLoad(s, date, spans, fixed, flex) {
const school = schoolInterval(s, date);
const hard = [...fixed.map((f) => [f.start, f.end]), ...protectedIntervals(s, date).map((p) => [p.start, p.end])];
const all = spanFree(spans, []);
const homePool = spanFree(spans, school ? [...hard, [school.start, school.end]] : hard);
const schoolPool = school
? spanFree(spans.map(([a, b]) => [Math.max(a, school.start), Math.min(b, school.end)]), hard)
: 0;
const L = {
date,
hasSchool: !!school,
schoolDays: Array.isArray(s.school.days) && s.school.days.length > 0,
homePool,
schoolPool,
homeCap: Math.round(homePool * USABLE),
schoolCap: Math.round(schoolPool * USABLE),
fixedMin: all - spanFree(spans, fixed.map((f) => [f.start, f.end])),
homeNeed: 0,
schoolNeed: 0,
flex: [],
};
for (const f of flex) loadAdd(L, f.task, f.min);
return L;
}
const usesSchoolPool = (L, task) => L.hasSchool && task.area === 'escuela';
function loadAdd(L, task, min) {
L.flex.push({ task, min });
if (usesSchoolPool(L, task)) L.schoolNeed += min; else L.homeNeed += min;
}
function loadRemove(L, task) {
const i = L.flex.findIndex((f) => f.task.id === task.id);
if (i < 0) return;
const { min } = L.flex[i];
L.flex.splice(i, 1);
if (usesSchoolPool(L, task)) L.schoolNeed -= min; else L.homeNeed -= min;
}
function loadOver(L, extraHome = 0, extraSchool = 0) {
const spill = Math.max(0, L.schoolNeed + extraSchool - L.schoolCap);
return Math.max(0, L.homeNeed + extraHome + spill - L.homeCap);
}
const overWith = (L, task, min) => (usesSchoolPool(L, task) ? loadOver(L, 0, min) : loadOver(L, min, 0));
const canGo = (L, task) => !(task.area === 'escuela' && L.schoolDays && !L.hasSchool);
function hasRoom(L, task, min) {
if (!canGo(L, task)) return false;
if (overWith(L, task, min) === 0) return true;
return usesSchoolPool(L, task) && L.schoolNeed + min <= L.schoolCap;
}
function fullDayLoad(state, s, date, today) {
const fixed = [];
const flex = [];
for (const t of tasksForDay(state, date, today ?? null).filter(isActive)) {
const st = startOf(t);
if (t.fixed && st && st.day === date) fixed.push({ task: t, start: st.min, end: st.min + durOf(t, s) });
else if (t.fixed && st && isDay(st.day) && st.day < date && !t.recurrence && t.status !== 'en_curso') continue;
else flex.push({ task: t, min: durOf(t, s) });
}
return makeLoad(s, date, fullDaySpan(s), fixed, flex);
}
function tailLoad(c) {
const { s } = c;
const spans = [[c.nowMin, s.bedtime], [s.wake, s.bedtime + 1440]];
return makeLoad(s, c.today, spans, c.fixed, c.flex.map((t) => ({ task: t, min: remainingOf(t, c) })));
}
function firstRoom(task, min, days, loadOf) {
for (const day of days) if (hasRoom(loadOf(day), task, min)) return day;
return null;
}
function leastLoaded(task, min, days, loadOf) {
const ok = days.filter((d) => canGo(loadOf(d), task));
const pool = ok.length ? ok : days;
let best = pool[0];
for (const d of pool) if (overWith(loadOf(d), task, min) < overWith(loadOf(best), task, min)) best = d;
return best;
}
function daysAfter(base, from, count, until) {
const out = [];
for (let i = from; i < from + count; i += 1) {
const d = addDays(base, i);
if (!d || (until && d > until)) break;
out.push(d);
}
return out;
}
function dayName(date, today) {
if (today && date === today) return 'Hoy';
if (today && date === addDays(today, 1)) return 'Mañana';
return DAY_NAME[weekday(date)] || 'Ese día';
}
function aproxMin(min) {
const step = min >= 120 ? 15 : 5;
return Math.max(0, Math.round(min / step) * step);
}
const aprox = (min) => labelDuration(aproxMin(min));
const desborda = (r) => r.neededMin > Math.max(r.capacidadMin, aproxMin(r.capacidadMin));
function unas(min) {
const txt = aprox(min);
return `${/ h\b/.test(txt) ? 'unas' : 'unos'} ${txt}`;
}
function loadMessage(name, r) {
if (r.letGo && r.letGo.length && r.suggestMove.length === 0) {
const n = r.letGo.length;
return `${name} no cabe todo: hay ${n === 1 ? '1 cosa' : `${n} cosas`} que puedes dejar por hoy.`;
}
if (r.noCabeTodo) {
const base = `${name} no cabe todo: ${labelDuration(r.neededMin)} para ${unas(r.capacidadMin)}.`;
return r.pasado || !(r.suggestMove.length || (r.alivio && r.alivio.length)) ? base : `${base} ¿Elegimos qué pasa a ${r.esHoy ? 'mañana' : 'otro día'}?`;
}
if (r.nivel === 'cargado') {
return r.noCabe
? `${name} va cargado: hay ${labelDuration(r.overMin)} de tareas que ya no caben.`
: `${name} va cargado: ${labelDuration(r.neededMin)} de tareas para ${unas(r.capacidadMin)} libres.`;
}
if (r.nivel === 'justo' && r.sinHolgura) return `${name} va justo: todo cabe, pero sin holgura.`;
if (r.nivel === 'justo') return `${name} va justo: ${labelDuration(r.neededMin)} de tareas para ${unas(r.capacidadMin)} libres.`;
if (r.nivel === 'ok') {
return r.neededMin > 0
? `${name} va bien: ${labelDuration(r.neededMin)} de tareas y ${unas(r.capacidadMin)} libres.`
: `${name} va bien: lo de la escuela cabe en su horario.`;
}
return r.fixedMin > 0 ? `${name}: solo tus compromisos.` : `${name} va libre.`;
}
function loadReport(state, s, date, today, c) {
const order = today || date;
const L = c ? tailLoad(c) : fullDayLoad(state, s, date, today);
const spill = Math.max(0, L.schoolNeed - L.schoolCap);
const neededMin = L.homeNeed + spill;
const escuelaMin = L.schoolNeed - spill;
const freeMin = L.homePool;
const capacidadMin = L.homeCap;
const overMin = loadOver(L);
let nivel = 'ok';
if (overMin > OVER_TOLERANCE) nivel = 'cargado';
else if (L.flex.length === 0) nivel = 'libre';
else if (neededMin > capacidadMin * TIGHT) nivel = 'justo';
const noCabeTodo = (nivel === 'cargado' || nivel === 'justo') && desborda({ neededMin, capacidadMin });
const meta = nivel === 'cargado' ? OVER_TOLERANCE : 0;
const suggestMove = [];
if ((nivel === 'cargado' || noCabeTodo) && !(today && date < today)) {
const cache = new Map();
const loadOf = (day) => {
if (!cache.has(day)) cache.set(day, fullDayLoad(state, s, day, today));
return cache.get(day);
};
const movable = L.flex
.filter(({ task: t }) => !t.fixed && !t.recurrence && t.kind !== 'rutina' && t.status !== 'en_curso'
&& !(isDay(t.dueDate) && t.dueDate <= date))
.sort((a, b) => compare(b.task, a.task, s.priorityOrder, order));
for (const { task } of movable) {
const current = loadOver(L);
if (current <= meta) break;
const min = durOf(task, s);
if (overWith(L, task, -min) >= current) continue;
const until = isDay(task.dueDate) ? task.dueDate : null;
const target = firstRoom(task, min, landable(s, daysAfter(date, 1, LOOK_AHEAD, until)), loadOf);
if (!target) continue;
loadRemove(L, task);
loadAdd(loadOf(target), task, min);
suggestMove.push({ id: task.id, toDay: target, rolled: (Number(task.rolled) || 0) + 1 });
}
}
const r = {
date, neededMin, freeMin, capacidadMin, overMin, over: nivel === 'cargado', nivel, suggestMove, fixedMin: L.fixedMin, escuelaMin,
letGo: [], letGoMin: 0,
};
if (isRest(s, date)) r.descanso = true;
if (noCabeTodo) r.noCabeTodo = true;
if (noCabeTodo && nivel !== 'cargado') {
if (r.suggestMove.length) r.alivio = r.suggestMove;
r.suggestMove = [];
}
r.message = loadMessage(dayName(date, today), { ...r, esHoy: !!today && date === today, pasado: !!today && date < today });
return r;
}
function freeOf(c) {
const { from, to } = c.win;
if (to <= from) return 0;
const busy = [];
for (const f of c.fixed) busy.push([f.start, f.end]);
for (const p of c.prot) busy.push([p.start, p.end]);
if (c.school) busy.push([c.school.start, c.school.end]);
return Math.max(0, spanFree([[from, to]], busy));
}
function planToday(state, c) {
const { s, today } = c;
const sim = simulate(c);
const keep = [];
const seen = new Set();
const add = (id) => { if (!seen.has(id)) { seen.add(id); keep.push(id); } };
for (const item of sim.out) add(item.task.id);
const move = [];
const letGo = [];
const letGoInfo = [];
let extraKept = 0;
const pendientes = [...c.active].sort((a, b) => compare(a, b, s.priorityOrder, today));
const tail = inTail(c);
const firstOff = tail ? 0 : 1;
const cache = new Map();
if (tail) {
const stay = pendientes
.filter((t) => !seen.has(t.id) && !(t.fixed && startOf(t)) && (t.recurrence || taskDay(t) === today))
.map((t) => ({ task: t, min: durOf(t, s) }));
cache.set(today, makeLoad(s, today, fullDaySpan(s), c.fixed, stay));
}
const loadOf = (day) => {
if (!cache.has(day)) cache.set(day, fullDayLoad(state, s, day, today));
return cache.get(day);
};
for (const t of pendientes) {
if (seen.has(t.id)) continue;
if (t.fixed) { add(t.id); continue; }
if (t.status === 'en_curso') { add(t.id); extraKept += 1; continue; }
const yaEnSuDia = tail && (!!t.recurrence || taskDay(t) === today);
if (t.kind === 'rutina' || t.recurrence) {
if (!yaEnSuDia) { letGo.push(t.id); letGoInfo.push({ id: t.id, repite: !!t.recurrence }); }
continue;
}
if (yaEnSuDia) continue;
const min = durOf(t, s);
const vence = isDay(t.dueDate) && t.dueDate <= today;
let target;
let fueraDeEscuela = false;
if (vence) target = landable(s, daysAfter(today, firstOff, LOOK_AHEAD, null))[0] || addDays(today, firstOff);
else {
const lim = isDay(t.dueDate) ? t.dueDate : null;
const todos = daysAfter(today, firstOff, LOOK_AHEAD, lim);
const sinDescanso = landable(s, todos);
let days = sinDescanso.length ? sinDescanso : todos;
if (t.area === 'escuela' && Array.isArray(s.school.days) && s.school.days.length > 0) {
const conClase = days.filter((d) => !noSchool(s, d));
const primero = conClase.length ? null : primerDiaEscuela(s, addDays(today, firstOff), lim);
if (conClase.length) days = conClase;
else if (primero) days = [primero];
else if (lim) { days = [lim]; fueraDeEscuela = true; }
}
target = firstRoom(t, min, days, loadOf) || leastLoaded(t, min, days, loadOf);
}
loadAdd(loadOf(target), t, min);
const m = { id: t.id, toDay: target, rolled: (Number(t.rolled) || 0) + 1 };
if (fueraDeEscuela) m.sinEscuela = true;
if (vence) m.vence = true;
move.push(m);
}
const sinHueco = sim.leftFlex.some((t) => !(tail && (!!t.recurrence || taskDay(t) === today)));
return { sim, keep, move, letGo, letGoInfo, extraKept, sinHueco };
}
const DORMIDO_MSG = 'Mañana lo acomodamos.';
function alivioHoy(state, c, p, exceso) {
const { s, today } = c;
const cache = new Map();
const loadOf = (day) => {
if (!cache.has(day)) cache.set(day, fullDayLoad(state, s, day, today));
return cache.get(day);
};
const vistos = new Set();
const cand = p.sim.out.map((i) => i.task)
.filter((t) => !vistos.has(t.id) && vistos.add(t.id))
.filter((t) => !t.fixed && !t.recurrence && t.kind !== 'rutina' && t.status !== 'en_curso'
&& !(isDay(t.dueDate) && t.dueDate <= today) && !urgente(t, c))
.sort((a, b) => compare(b, a, s.priorityOrder, today));
const out = [];
let falta = exceso;
for (const task of cand) {
if (falta <= 0) break;
const min = durOf(task, s);
const target = firstRoom(task, min, landable(s, daysAfter(today, 1, LOOK_AHEAD, isDay(task.dueDate) ? task.dueDate : null)), loadOf);
if (!target) continue;
loadAdd(loadOf(target), task, min);
out.push({ id: task.id, toDay: target, rolled: (Number(task.rolled) || 0) + 1 });
falta -= remainingOf(task, c);
}
return out;
}
function todayReport(state, c) {
const date = c.today;
if (c.asleep) {
return {
date, neededMin: 0, freeMin: 0, capacidadMin: 0, overMin: 0, over: false, nivel: 'libre', dormido: true,
suggestMove: [], fixedMin: 0, escuelaMin: 0, letGo: [], letGoMin: 0, message: DORMIDO_MSG,
};
}
if (inTail(c)) return loadReport(state, c.s, date, date, c);
const p = planToday(state, c);
let escuelaMin = 0;
let placed = 0;
for (const i of p.sim.out) {
if (i.fixed) continue;
const enClase = c.school && i.task.area === 'escuela' && i.start >= c.school.start && i.start < c.school.end;
if (enClase) escuelaMin += i.end - i.start; else placed += i.end - i.start;
}
const overMin = p.sim.leftFlex.reduce((sum, t) => sum + p.sim.rem(t), 0);
const soltar = new Set(p.letGo);
const letGoMin = p.sim.leftFlex.reduce((sum, t) => sum + (soltar.has(t.id) ? p.sim.rem(t) : 0), 0);
const neededMin = placed + overMin;
const freeMin = freeOf(c);
const capacidadMin = Math.round(freeMin * USABLE);
const span = [[c.win.from, c.win.to]];
const fixedMin = spanFree(span, []) - spanFree(span, c.fixed.map((f) => [f.start, f.end]));
let nivel = 'ok';
if (overMin - letGoMin > 0) nivel = 'cargado';
else if (letGoMin > 0) nivel = 'justo';
else if (neededMin === 0 && escuelaMin === 0) nivel = 'libre';
else if (neededMin > capacidadMin * TIGHT) nivel = 'justo';
const r = {
date, neededMin, freeMin, capacidadMin, overMin, over: nivel === 'cargado', nivel,
suggestMove: p.move.filter((m) => !m.vence).map((m) => ({ ...m })), fixedMin, escuelaMin,
letGo: [...p.letGo], letGoMin,
};
let sinHolgura = false;
if ((nivel === 'cargado' || nivel === 'justo') && !(p.letGo.length && r.suggestMove.length === 0) && desborda(r)) {
const alivio = r.suggestMove.length ? [] : alivioHoy(state, c, p, neededMin - Math.max(capacidadMin, aproxMin(capacidadMin)));
if (alivio.length) r.alivio = alivio;
if (nivel === 'cargado' || alivio.length) r.noCabeTodo = true;
else sinHolgura = true;
}
r.message = loadMessage('Hoy', { ...r, noCabe: true, esHoy: true, sinHolgura });
if (c.rest) {
r.descanso = true;
if (nivel === 'libre' && c.blocked.length) r.message = 'Hoy es tu día de descanso: lo demás puede esperar.';
}
return r;
}
function destinos(move, today) {
const by = new Map();
for (const m of move) by.set(m.toDay, (by.get(m.toDay) || 0) + 1);
const parts = [...by.keys()].sort().map((d, i) => {
const n = by.get(d);
let donde;
if (d === today) donde = 'para después de dormir';
else if (d === addDays(today, 1)) donde = 'a mañana';
else if (daysBetween(today, d) > 7) donde = `al ${(DAY_NAME[weekday(d)] || 'día').toLowerCase()} ${Number(d.slice(8))} ${MES_CORTO[Number(d.slice(5, 7)) - 1]}`;
else donde = `al ${d === addDays(today, 7) ? 'otro ' : ''}${(DAY_NAME[weekday(d)] || 'otro día').toLowerCase()}`;
const cuanto = i > 0 ? String(n) : n === 1 ? '1 cosa pasa' : `${n} cosas pasan`;
return `${cuanto} ${donde}`;
});
const last = parts.pop();
return parts.length ? `${parts.join(', ')} y ${last}` : last;
}
export function learnedDuration(state, kind) {
return learnedFor(state, kind, cfg(state));
}
export function suggestDuration(state, kind) {
const s = cfg(state);
const l = learnedFor(state, kind, s);
if (l) return round5(l.avgMin);
const d = Number(s.defaultDurations[kind]);
return Number.isFinite(d) && d > 0 ? Math.round(d) : 15;
}
export function tasksForDay(state, date, today = date) {
const all = allTasks(state);
const ids = new Set(all.map((t) => String(t.id)));
const ajustes = (state && state.settings) || {};
const out = [];
for (const t of all) {
if (t.recurrence) {
if (!occursOn(t, date) || saltaSinEscuela(t, date, ajustes)) continue;
if (t.lastDoneDay === date || ids.has(`${t.id}_${date}`)) continue;
out.push(instanceFor(t, date));
continue;
}
const d = taskDay(t);
if (d === date) out.push(t);
else if (d && d < date && date === today && isActive(t) && !esCompromiso(t)) out.push(t);
}
return out;
}
export function rankOf(task, settings, today) {
const order = settings && Array.isArray(settings.priorityOrder) ? settings.priorityOrder : DEFAULTS.priorityOrder;
return rankWith(task || {}, order, today);
}
export function pickNow(state, now, opts) {
const c = context(state, now, opts);
const r = pickIn(c);
if (c.restDay) {
r.descansoDia = {
adelantando: !c.rest, esperan: c.esperan.length,
vencen: c.esperan.filter((t) => isDay(t.dueDate) && t.dueDate <= c.today),
};
}
if (c.esperaVac.length) r.sinEscuelaDia = { adelantando: c.adelantando, esperan: c.esperaVac.length, ids: c.esperaVac.map((t) => t.id) };
return r;
}
function pickIn(c) {
const today = c.today;
if (c.asleep) {
const next = simulate(c).out.slice(0, 2).map((i) => i.task);
return { now: null, next, reason: 'dormir', freeMin: 0, today, hint: 'dormir' };
}
const sim = simulate(c);
const nowTask = sim.nowItem ? sim.nowItem.task : null;
const { bound, boundIsFixed } = boundOf(c, nowTask);
const freeMin = Math.max(0, bound - c.nowMin);
const rest = (skipId) => siguientes(sim, skipId).slice(0, 2);
const avs = (skipId) => avancesDe(sim, skipId);
if (c.active.length === 0) return { now: null, next: [], reason: 'vacio', freeMin, today, hint: 'vacio' };
const arriba = llamadaArriba(c);
if (arriba) {
const next = sim.nowItem ? [sim.nowItem.task, ...rest(sim.nowItem.task.id)].slice(0, 2) : rest(null);
return { now: arriba.task, next, reason: 'fija', freeMin, today, hint: 'llama-ahora', detalle: { hora: formatHHmm(arriba.start) } };
}
if (sim.nowItem) {
const hasta = formatHHmm(sim.nowItem.end % 1440);
if (sim.nowItem.fixed) {
const r = { now: nowTask, next: rest(nowTask.id), avances: avs(nowTask.id), reason: 'fija', freeMin, today, hint: 'fija', hasta };
const tapada = llamadaTapada(c);
if (tapada) {
r.next = [tapada.task, ...r.next].slice(0, 2);
r.llamadaEspera = { id: tapada.task.id, hora: formatHHmm(tapada.start) };
}
return r;
}
const due = isDay(nowTask.dueDate) && nowTask.dueDate <= today;
if (sim.nowItem.avance) {
return {
now: nowTask, next: rest(nowTask.id), avances: avs(nowTask.id), reason: due ? 'vence' : 'prioridad', freeMin, today, hint: 'avance',
detalle: { min: sim.nowItem.end - sim.nowItem.start, hasta }, hasta,
};
}
const h = hintOf(nowTask, c, boundIsFixed);
if (sim.nowItem.pronto && !due && h.hint !== 'en_curso' && h.hint !== 'fija-tarde') h.hint = 'vence-pronto';
return { now: nowTask, next: rest(nowTask.id), avances: avs(nowTask.id), reason: due ? 'vence' : 'prioridad', freeMin, today, ...h, hasta };
}
const sp = stepPick(c);
if (sp) {
const due = isDay(sp.task.dueDate) && sp.task.dueDate <= today;
return { now: sp.task, next: rest(sp.task.id), avances: avs(sp.task.id), reason: due ? 'vence' : 'prioridad', freeMin, today, hint: 'paso', step: sp.step };
}
return { now: null, next: rest(null), avances: avs(null), reason: 'descanso', freeMin, today, ...whyNothing(c) };
}
export function pickForArea(state, now, area) {
const { c, sim, items } = areaPlan(state, now, area);
const today = c.today;
const tasks = items.map((i) => i.task);
if (c.asleep) return { now: null, next: tasks.slice(0, 2), reason: 'dormir', hint: 'dormir', today };
if (c.active.length === 0) return { now: null, next: [], reason: 'vacio', hint: 'vacio', today };
const arriba = llamadaArriba(c);
if (arriba && arriba.task.area === area) {
return { now: arriba.task, next: [...new Set(tasks)].slice(0, 2), reason: 'fija', hint: 'llama-ahora', today, detalle: { hora: formatHHmm(arriba.start) } };
}
const first = items[0] || null;
let next = [...new Set(tasks.slice(1))].filter((t) => !first || t.id !== first.task.id).slice(0, 2);
const tapada = llamadaTapada(c);
if (tapada && tapada.task.area === area && (!first || first.task.id !== tapada.task.id)) next = [tapada.task, ...next].slice(0, 2);
if (first && first === sim.nowItem) {
const task = first.task;
if (first.fixed) return { now: task, next, reason: 'fija', hint: 'fija', today };
const due = isDay(task.dueDate) && task.dueDate <= today;
if (first.avance) {
const hasta = formatHHmm(first.end % 1440);
return { now: task, next, reason: due ? 'vence' : 'prioridad', hint: 'avance', today, detalle: { min: first.end - first.start, hasta } };
}
return { now: task, next, reason: due ? 'vence' : 'prioridad', ...hintOf(task, c, boundOf(c, task).boundIsFixed), today };
}
const sp = sim.nowItem ? null : stepPick(c);
if (sp) {
const due = isDay(sp.task.dueDate) && sp.task.dueDate <= today;
return {
now: sp.task, next: tasks.filter((t) => t.id !== sp.task.id).slice(0, 2), reason: due ? 'vence' : 'prioridad',
hint: 'paso', today, step: sp.step,
};
}
if (first) {
return { now: first.task, next, reason: 'luego', hint: laterHint(first, c), today, desde: formatHHmm(first.start % 1440) };
}
return { now: null, next: [], reason: 'descanso', today, ...whyNothing(c) };
}
export function ordenDeArea(state, now, area) {
const { c, sim, items } = areaPlan(state, now, area);
const out = [];
const seen = new Set();
const add = (t) => { if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); } };
add(pickForArea(state, now, area).now);
for (const i of items) add(i.task);
for (const t of sim.leftFlex) add(t);
const byRank = (a, b) => compare(a, b, c.s.priorityOrder, c.today);
const frenadas = new Set(c.blocked.map((t) => t.id));
for (const t of c.active.filter((x) => !frenadas.has(x.id)).sort(byRank)) add(t);
for (const t of c.blocked) add(t);
for (const t of c.pasadas) add(t);
return out;
}
export function fijaPasada(task, now, settings) {
if (!task || typeof task !== 'object' || !(now instanceof Date)) return false;
return pasadaAt(task, now.getTime(), cfg({ settings }));
}
export function fijaTarde(task, now, settings) {
if (!task || typeof task !== 'object' || !(now instanceof Date) || !isActive(task) || !task.fixed || esCompromiso(task)) return null;
const c = cfg({ settings });
if (task.status === 'en_curso' || task.recurrence) return null;
const end = fixedEndMs(task, c);
return end !== null && end <= now.getTime() ? formatHHmm(startOf(task).min) : null;
}
export function validCallWindow(settings) {
const w = callWindowOf(settings && typeof settings === 'object' ? settings.callWindow : undefined);
return w ? [formatHHmm(w.start), formatHHmm(w.end)] : null;
}
export function remainingMin(task, settings, now) {
if (!task || typeof task !== 'object') return 0;
return remainingOf(task, { s: cfg({ settings }), nowMs: now instanceof Date ? now.getTime() : NaN });
}
export function pasoLoPlaneado(task, settings, now) {
if (!task || typeof task !== 'object' || !isActive(task)) return null;
const planeadoMin = durOf(task, cfg({ settings }));
const nowMs = now instanceof Date ? now.getTime() : NaN;
const enCurso = task.status === 'en_curso' && Number.isFinite(task.startedAt) && Number.isFinite(nowMs);
const previo = Number.isFinite(task.workedMin) && task.workedMin > 0 ? task.workedMin : 0;
const sesion = enCurso && sesionPasada(task, nowMs);
const corrido = enCurso ? Math.max(0, Math.floor((nowMs - task.startedAt) / 60000)) : 0;
if (!sesion && (previo + corrido === 0 || previo + corrido < planeadoMin)) return null;
return { sesion, trabajadoMin: previo + (enCurso ? Math.min(corrido, minutosSesion(task, nowMs)) : 0), planeadoMin };
}
export function freeMinutes(state, now) {
return freeOf(context(state, now));
}
export function fitsIn(state, now, minutes) {
const c = { ...context(state, now), rato: true };
const m = Number(minutes);
if (c.asleep || !Number.isFinite(m) || m <= 0) return [];
return c.flex.filter((task) => {
const lim = limitFor(task, c.nowMin, c, c.fixed, c.win.to);
if (lim === null) return false;
const d = remainingOf(task, c);
return d <= m && callOk(task, c.nowMin, d, c.s) && d <= lim - c.nowMin - marginFor(task, lim, c.win.to);
});
}
export function quickPick(state, now, minutes) {
const c = { ...context(state, now), rato: true };
const m = Math.floor(Number(minutes));
const empty = (message) => ({ items: [], totalMin: 0, message });
if (c.asleep) return empty('Es hora de descansar. Mañana seguimos.');
if (!Number.isFinite(m) || m <= 0) return empty('Dime cuántos minutos tienes y te digo qué cabe.');
const label = m === 1 ? '1 minuto' : `${m} minutos`;
if (c.active.length === 0) return empty(`No hay nada pendiente. Esos ${label} son para ti.`);
if (c.fixed.some((f) => f.start - LEAD <= c.nowMin && c.nowMin < f.end)) {
return empty('Ahora toca tu compromiso. Lo demás, después.');
}
const end = c.win.to;
const ec = c.flex.find((t) => t.status === 'en_curso') || null;
const order = ec ? [ec, ...c.flex.filter((t) => t !== ec)] : c.flex;
const limitAt = (task, t, isFirst) => {
if (task === ec && isFirst) return c.fixed.reduce((lim, f) => (f.start > t && f.start < lim ? f.start : lim), end);
return limitFor(task, t, c, c.fixed, end);
};
const items = [];
let t = c.nowMin;
let left = m;
for (const task of order) {
if (items.length >= QUICK_MAX || left <= 0) break;
if (task.fixed && task !== ec) continue;
const lim = limitAt(task, t, items.length === 0);
if (lim === null) continue;
const min = remainingOf(task, c);
if (task !== ec && !callOk(task, t, min, c.s)) continue;
if (min > left || min > lim - t - marginFor(task, lim, end)) continue;
items.push({ task, min });
t += min;
left -= min;
}
if (items.length === 0) {
for (const task of order) {
const step = firstPendingStep(task);
if (!step && (task.fixed || task.kind === 'llamada' || task.kind === 'reunion')) continue;
const lim = limitAt(task, c.nowMin, true);
if (lim === null || Math.min(m, lim - c.nowMin) < MIN_PARTIAL) continue;
const cabe = Math.min(m, lim - c.nowMin - marginFor(task, lim, end));
const min = Math.max(MIN_PARTIAL, Math.floor(cabe / 5) * 5);
items.push(step ? { task, min, step } : { task, min, parcial: true });
break;
}
}
const totalMin = items.reduce((sum, i) => sum + i.min, 0);
let message;
if (items.length === 0 && c.rest && c.blocked.length && !c.flex.length) message = `Hoy es tu día de descanso. Esos ${label} son para ti.`;
else if (items.length === 0 && c.vac && c.blocked.length && !c.flex.length) message = `Hoy no hay escuela. Esos ${label} son para ti.`;
else if (items.length === 0) message = `Nada cabe en ${label}. Respira o anota algo.`;
else if (items[0].step) message = `En ${label} te da para avanzar un paso.`;
else if (items[0].parcial) message = `En ${label} puedes avanzar un rato.`;
else message = `En ${label} te da para ${items.length === 1 ? '1 cosa' : `${items.length} cosas`}.`;
return { items, totalMin, message };
}
export function dayLoad(state, date, now) {
const hasNow = now instanceof Date;
const today = hasNow ? toDay(now) : null;
if (hasNow && today === date) return todayReport(state, context(state, now));
return loadReport(state, cfg(state), date, today, null);
}
export function weekLoad(state, today, days = 7) {
const now = today instanceof Date ? today : null;
const base = now ? toDay(now) : today;
const n = Math.floor(Number(days));
if (!isDay(base) || !Number.isFinite(n) || n <= 0) return [];
const s = cfg(state);
const out = [];
for (let i = 0; i < n; i += 1) {
out.push(i === 0 && now ? todayReport(state, context(state, now)) : loadReport(state, s, addDays(base, i), base, null));
}
return out;
}
export function replan(state, now) {
const c = context(state, now);
const { sim, keep, move, letGo, letGoInfo, extraKept, sinHueco } = planToday(state, c);
const shortPlan = freeOf(c) < SHORT_PLAN_MIN;
const flexKept = sim.out.filter((i) => !i.fixed).length + extraKept;
const pasadas = c.pasadas.map((t) => t.id);
if (c.active.length === 0) {
const message = pasadas.length ? 'Hoy ya no queda nada por hacer. Solo revisa lo que se pasó de hora.' : 'Hoy ya no queda nada. A disfrutar.';
return { keep, move, letGo, letGoInfo, pasadas, shortPlan, message };
}
const parts = [];
if (c.asleep && sim.out.length === 0) parts.push('Es hora de descansar.');
else if (shortPlan) parts.push(keep.length ? 'Queda poco tiempo: solo lo esencial y a descansar.' : 'Queda poco tiempo: mejor descansa.');
else if (c.rest && c.blocked.length) {
parts.push(flexKept > 0 ? `Hoy es tu día de descanso: solo ${flexKept === 1 ? '1 cosa' : `${flexKept} cosas`}.` : 'Hoy es tu día de descanso.');
} else if (c.vac && !sinHueco) {
parts.push(flexKept > 0 ? `Hoy no hay escuela: solo ${flexKept === 1 ? '1 cosa' : `${flexKept} cosas`}.` : 'Hoy no hay escuela.');
} else if (!sinHueco) {
const flexMin = sim.out.reduce((sum, i) => sum + (i.fixed || (c.school && i.task.area === 'escuela' && i.start >= c.school.start && i.start < c.school.end) ? 0 : i.end - i.start), 0);
parts.push(desborda({ neededMin: flexMin, capacidadMin: Math.round(freeOf(c) * USABLE) }) ? 'Todo cabe hoy, pero apretado.' : 'Todo cabe hoy. Vas bien.');
}
else if (flexKept > 0) parts.push(`Hoy: ${flexKept === 1 ? '1 cosa' : `${flexKept} cosas`} más.`);
else parts.push(c.fixed.length > 0 ? 'Hoy solo tus compromisos.' : 'Hoy ya no cabe nada más.');
if (move.length) parts.push(`${destinos(move, c.today)}.`);
const enSuFecha = move.filter((m) => m.sinEscuela).length;
if (enSuFecha) parts.push(`${enSuFecha === 1 ? '1 cosa de Escuela queda' : `${enSuFecha} cosas de Escuela quedan`} en su fecha límite: no hay escuela antes.`);
if (letGo.length) parts.push(letGo.length === 1 ? 'Una rutina puede esperar: hoy no.' : `${letGo.length} rutinas pueden esperar: hoy no.`);
const message = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
return { keep, move, letGo, letGoInfo, pasadas, shortPlan, message };
}
export function restartPlan(state, date, now = null) {
const s = cfg(state);
const nowMs = now instanceof Date ? now.getTime() : null;
const active = tasksForDay(state, date, date).filter(isActive).filter((t) => nowMs === null || !pasadaAt(t, nowMs, s));
const restMs = nowMs === null ? NaN : nowMs;
const fixed = [];
const flex = [];
for (const t of active) {
const st = startOf(t);
if (t.fixed && st && st.day === date) fixed.push({ task: t, start: st.min });
else flex.push(t);
}
fixed.sort((a, b) => a.start - b.start || (String(a.task.id) < String(b.task.id) ? -1 : 1));
flex.sort((a, b) => compare(a, b, s.priorityOrder, date));
const descanso = isRest(s, date);
const vacas = noSchool(s, date);
const propias = flex.filter((t) => (!descanso || restOk(t, restMs)) && (!vacas || vacOk(t, date, restMs)));
const chosen = [];
let flexMin = 0;
for (const t of propias) {
if (chosen.length >= 3) break;
const d = durOf(t, s);
if (flexMin + d > 60) continue;
chosen.push(t);
flexMin += d;
}
const totalMin = flexMin + fixed.reduce((sum, f) => sum + durOf(f.task, s), 0);
const n = chosen.length;
let message;
if (n > 0) message = `Hoy va corto: ${n === 1 ? '1 cosa' : `${n} cosas`} y listo`;
else if (fixed.length > 0) message = 'Hoy va corto: solo tus compromisos y listo';
else if (propias.length < flex.length) message = descanso ? 'Hoy es tu día de descanso: a tomar aire' : 'Hoy no hay escuela: a tomar aire';
else message = 'Hoy va libre: un día para tomar aire';
return { taskIds: [...fixed.map((f) => f.task.id), ...chosen.map((t) => t.id)], totalMin, message };
}
export function isDayComplete(state, date) {
const tasks = tasksForDay(state, date, date);
const arrastradasHechas = allTasks(state).filter((t) => {
if (t.recurrence || t.status !== 'hecha' || !Number.isFinite(t.doneAt)) return false;
const d = taskDay(t);
return d && d < date && toDay(new Date(t.doneAt)) === date;
});
const todas = [...tasks, ...arrastradasHechas].filter((t) => !esCompromiso(t));
const hechaTarde = (t) => !t.recurrence && t.status === 'hecha' && Number.isFinite(t.doneAt)
&& taskDay(t) === date && toDay(new Date(t.doneAt)) > date;
return todas.length > 0 && todas.every((t) => !isActive(t) && !hechaTarde(t));
}
export function buildDayPath(state, date, now) {
const s = cfg(state);
const hasNow = now instanceof Date;
const today = hasNow ? toDay(now) : date;
const nowMin = hasNow && today === date ? minutesOfDay(now) : null;
const blocks = [];
for (const [id, r] of Object.entries(s.blocks)) {
if (!Array.isArray(r)) continue;
const a = parseHHmm(r[0]);
let b = parseHHmm(r[1]);
if (a === null || b === null || a === b) continue;
if (b < a) b += 1440;
blocks.push({ id, start: r[0], end: r[1], s: a, e: b, tasks: [], used: 0 });
}
blocks.sort((x, y) => x.s - y.s);
if (blocks.length === 0) return { date, stops: [], currentId: null };
const school = schoolInterval(s, date);
const isSchoolBlock = (b) => !!school && b.s < school.end && b.e > school.start;
const blockAt = (min) => {
let found = blocks.find((b) => (b.s <= min && min < b.e) || (b.s <= min + 1440 && min + 1440 < b.e));
if (!found) {
for (const b of blocks) if (b.s <= min) found = b;
}
return found || blocks[0];
};
const put = (b, t, min) => { b.tasks.push({ t, min }); b.used += durOf(t, s); };
const tasks = tasksForDay(state, date, today).filter((t) => t.status !== 'saltada');
const loose = [];
for (const t of tasks) {
const st = startOf(t);
if (t.status === 'hecha' && Number.isFinite(t.doneAt) && toDay(new Date(t.doneAt)) === date) {
const m = minutesOfDay(new Date(t.doneAt));
put(blockAt(m), t, st && st.day === date ? st.min : m);
} else if (st && st.day === date) put(blockAt(st.min), t, st.min);
else loose.push(t);
}
loose.sort((a, b) => compare(a, b, s.priorityOrder, date));
for (const t of loose) {
let cands = blocks;
if (isActive(t) && nowMin !== null) cands = cands.filter((b) => b.e > nowMin);
if (school) {
if (t.area === 'escuela') cands = [...cands.filter(isSchoolBlock), ...cands.filter((b) => !isSchoolBlock(b))];
else {
const outside = cands.filter((b) => !isSchoolBlock(b));
if (outside.length) cands = outside;
}
}
if (cands.length === 0) cands = [blocks[blocks.length - 1]];
const d = durOf(t, s);
const target = cands.find((b) => b.used + d <= b.e - b.s) || cands[cands.length - 1];
put(target, t, Infinity);
}
const stops = blocks.map((b) => {
const ordered = [...b.tasks].sort((x, y) => (x.min === y.min ? compare(x.t, y.t, s.priorityOrder, date) : x.min < y.min ? -1 : 1));
const total = ordered.length;
const done = ordered.filter((x) => x.t.status === 'hecha').length;
const counts = new Map();
for (const x of ordered) counts.set(x.t.area, (counts.get(x.t.area) || 0) + 1);
let area = null;
let best = 0;
for (const [a, n] of counts) if (a && n > best) { area = a; best = n; }
if (!area && isSchoolBlock(b)) area = 'escuela';
return {
id: b.id, start: b.start, end: b.end, area, taskIds: ordered.map((x) => x.t.id), done, total,
status: total === 0 ? 'vacia' : done === total ? 'hecha' : 'pendiente',
};
});
let currentId = null;
if (nowMin !== null) {
const b = blocks.find((x) => x.s <= nowMin && nowMin < x.e);
if (b) currentId = b.id;
}
if (currentId === null) {
const firstOpen = stops.find((st) => st.total > 0 && st.done < st.total);
currentId = firstOpen ? firstOpen.id : null;
}
for (const st of stops) if (st.id === currentId) st.status = 'actual';
return { date, stops, currentId };
}
const horaSuelta = (hhmm) => String(hhmm).replace(/^0/, '');
export function repartirPasadas(pasadas, hoy, max = PASADAS_MAX) {
const cuando = (t) => { const st = startOf(t); return `${(st && st.day) || taskDay(t) || ''}T${st ? formatHHmm(st.min) : ''}`; };
const lista = (Array.isArray(pasadas) ? pasadas : []).filter((t) => t && typeof t === 'object')
.sort((a, b) => (cuando(a) < cuando(b) ? 1 : cuando(a) > cuando(b) ? -1 : 0));
const dias = (t) => { const d = cuando(t).slice(0, 10); return isDay(d) && isDay(hoy) ? daysBetween(d, hoy) : 0; };
const recientes = lista.filter((t) => dias(t) < VIEJA_DIAS);
const visibles = recientes.slice(0, Math.max(0, max));
const grupo = [...recientes.slice(visibles.length), ...lista.filter((t) => dias(t) >= VIEJA_DIAS)];
if (!grupo.length) return { visibles, grupo, texto: null };
const n = grupo.length;
const deAntes = grupo.every((t) => dias(t) >= 1);
const cuantas = `${n === 1 ? '1 cosa' : `${n} cosas`} ${deAntes ? 'de días pasados' : 'más'}`;
return { visibles, grupo, texto: `${cuantas}: ${n === 1 ? '¿se hizo?' : '¿se hicieron?'}` };
}
const DIA_CORTO = ['', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const cortar = (txt, n) => { const t = String(txt || '').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
export function saludoDelDia(state, now) {
if (!(now instanceof Date)) return null;
const s = cfg(state);
const today = toDay(now);
const ayer = addDays(today, -1);
const nowMs = now.getTime();
const nowMin = minutesOfDay(now);
const partes = [];
const hechas = allTasks(state).filter((t) => t.status === 'hecha' && !esCompromiso(t) && Number.isFinite(t.doneAt)
&& toDay(new Date(t.doneAt)) === ayer).length;
if (hechas > 0) partes.push(`Ayer: ${hechas} ${hechas === 1 ? 'hecha' : 'hechas'}`);
const descanso = isRest(s, today);
const sinEscuela = noSchool(s, today);
const deHoy = tasksForDay(state, today, today).filter(isActive)
.filter((t) => !pasadaAt(t, nowMs, s) && !(esCompromiso(t) && (fixedEndMs(t, s) ?? Infinity) <= nowMs))
.filter((t) => !descanso || restOk(t, nowMs))
.filter((t) => !sinEscuela || vacOk(t, today, nowMs));
const fijas = deHoy.map((t) => ({ t, st: startOf(t) }))
.filter((x) => x.t.fixed && x.st && x.st.day === today && x.st.min + durOf(x.t, s) > nowMin)
.sort((a, b) => a.st.min - b.st.min);
if (fijas.length) {
const { t, st } = fijas[0];
const que = t.kind === 'llamada' ? 'llamada' : t.kind === 'reunion' ? 'reunión' : cortar(t.title, 24);
partes.push(`Hoy: ${que} a las ${horaSuelta(formatHHmm(st.min))}${fijas.length > 1 ? ` y ${fijas.length - 1} más con hora` : ''}`);
} else if (deHoy.length) partes.push(`Hoy: ${deHoy.length === 1 ? '1 cosa' : `${deHoy.length} cosas`}`);
const tope = addDays(today, 3);
const vence = allTasks(state)
.filter((t) => isActive(t) && !t.recurrence && !esCompromiso(t) && isDay(t.dueDate) && t.dueDate >= today && t.dueDate <= tope)
.sort((a, b) => (a.dueDate !== b.dueDate ? (a.dueDate < b.dueDate ? -1 : 1) : compare(a, b, s.priorityOrder, today)))[0];
if (vence) {
const cuando = vence.dueDate === today ? 'hoy' : vence.dueDate === addDays(today, 1) ? 'mañana' : DIA_CORTO[weekday(vence.dueDate)];
partes.push(`Vence: ${cortar(vence.title, 28)} (${cuando})`);
}
return partes.length ? partes.join(' · ') : null;
}
export function nombresQueVencen(tasks, today) {
if (!isDay(today)) return null;
const tope = addDays(today, 1);
const lista = (Array.isArray(tasks) ? tasks : [])
.filter((t) => t && typeof t === 'object' && isActive(t) && isDay(t.dueDate) && t.dueDate <= tope);
if (!lista.length) return null;
const hoy = lista.filter((t) => t.dueDate <= today);
const grupo = hoy.length ? hoy : lista;
const nombres = grupo.slice(0, 2).map((t) => cortar(t.title, 28));
const mas = grupo.length - nombres.length;
const texto = mas > 0 ? `${nombres.join(', ')} y ${mas} más` : nombres.join(' y ');
return `Vence ${hoy.length ? 'hoy' : 'mañana'}: ${texto}`;
}
export function explainReason(result) {
if (!result || typeof result !== 'object') return '';
const task = result.now || null;
const hint = result.hint || '';
if (hint === 'avance' && task) {
const due = isDay(task.dueDate) ? task.dueDate : null;
const hoy = result.today || null;
if (!due || !hoy) return 'Avanza lo que cabe ahora';
if (due < hoy) return 'Conviene cerrarla: avanza lo que cabe';
const cuando = due === hoy ? 'hoy' : due === addDays(hoy, 1) ? 'mañana' : `el ${(DAY_NAME[weekday(due)] || 'día').toLowerCase()}`;
return `Vence ${cuando}: avanza lo que cabe`;
}
if ((hint === 'fija-tarde' || hint === 'llama-ahora') && task) {
const st = startOf(task);
const hora = (result.detalle && result.detalle.hora) || (st ? formatHHmm(st.min) : null);
return hora ? `Era a las ${hora}` : 'Ya era su hora';
}
switch (result.reason) {
case 'fija': return 'Compromiso fijo';
case 'dormir': return 'Hora de descansar';
case 'vacio': return 'Nada pendiente por ahora';
case 'descanso': {
const d = result.detalle || {};
if (hint === 'protegido') return d.label ? `Es tu rato de ${d.label}` : 'Es tu rato protegido';
if (hint === 'casi-dormir') return 'Ya casi es hora de dormir';
if (hint === 'llamada-fuera-de-horario') {
return d.desde ? `Las llamadas, ${d.manana ? 'mañana ' : ''}desde las ${d.desde}` : 'Las llamadas, en su horario';
}
if (hint === 'antes-de-compromiso') return 'Falta poco para tu compromiso';
if (hint === 'antes-de-escuela') return 'No cabe antes de la escuela';
if (hint === 'finde-compromiso') return `Tu ${d.que || 'compromiso'} es a las ${horaSuelta(d.hora || '')}`;
if (hint === 'finde-temprano') return d.desde ? `Fin de semana: empezamos a las ${horaSuelta(d.desde)}` : 'Fin de semana: empezamos más tarde';
if (hint === 'descanso-dia') return 'Hoy es tu día de descanso';
if (hint === 'sin-escuela') return 'Hoy no hay escuela';
return 'Un respiro: ahora no cabe nada';
}
case 'descanso-dia': return 'Hoy es tu día de descanso';
case 'luego': {
const a = result.desde ? ` las ${result.desde}` : null;
if (hint === 'fija') return a ? `Compromiso a${a}` : 'Compromiso más tarde';
if (hint === 'compromiso') return 'Después de tu compromiso';
if (hint === 'protegido') return a ? `Después de tu rato protegido, desde${a}` : 'Después de tu rato protegido';
if (hint === 'finde-temprano') return a ? `Fin de semana: desde${a}` : 'Fin de semana: más tarde';
if (hint === 'escuela') return 'Al salir de la escuela';
if (hint === 'llamada-fuera-de-horario') return a ? `Las llamadas, desde${a}` : 'Las llamadas, en su horario';
return a ? `Más tarde, desde${a}` : 'Más tarde';
}
case 'vence':
if (hint === 'paso') return 'Empieza por el primer paso';
if (hint === 'vence-antes') return 'Conviene cerrarla hoy';
if (task && result.today && isDay(task.dueDate) && task.dueDate < result.today) return 'Conviene cerrarla hoy';
return 'Vence hoy';
case 'prioridad': {
if (hint === 'paso') return 'Empieza por el primer paso';
if (hint === 'en_curso') return 'Ya la empezaste: sigue con ella';
if (hint === 'vence-pronto') {
const hoy = result.today || null;
const due = task && isDay(task.dueDate) ? task.dueDate : null;
if (!due || !hoy) return 'Vence pronto: va primero';
return `Vence ${due === addDays(hoy, 1) ? 'mañana' : `el ${(DAY_NAME[weekday(due)] || 'día').toLowerCase()}`}: va primero`;
}
if (hint === 'manual') return 'La marcaste como prioridad';
if (hint.startsWith('kind:')) return `Va primero: ${KIND_LABEL[hint.slice(5)] || hint.slice(5)}`;
if (hint.startsWith('area:')) return `Va primero: ${AREA_LABEL[hint.slice(5)] || hint.slice(5)}`;
if (hint === 'solo-cabe-escuela') return 'Es lo que cabe antes de la escuela';
if (hint === 'solo-cabe-clase') return 'Es lo que va en horario de escuela';
if (hint === 'solo-cabe-fija') return 'Es lo que cabe antes de tu compromiso';
if (hint === 'solo-cabe-dormir') return 'Es lo que cabe antes de dormir';
if (hint === 'solo-cabe') return 'Es lo que cabe ahora';
if (hint === 'cabe-fija') return 'Cabe antes de tu compromiso';
if (hint === 'cabe-escuela') return 'Cabe antes de la escuela';
if (hint === 'cabe-ahora') return 'Cabe ahora';
if (hint === 'cabe-dormir') return 'Cabe antes de dormir';
if (task) {
const i = orderIndex(task, DEFAULTS.priorityOrder);
if (i >= 0) {
const e = DEFAULTS.priorityOrder[i];
return `Va primero: ${e.kind ? KIND_LABEL[e.kind] : AREA_LABEL[e.area]}`;
}
}
return 'Cabe antes de dormir';
}
default: return '';
}
}

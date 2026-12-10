const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const DEFAULT_BASE_URL = 'https://<tu-sitio>/mi-dia/';
const pad = (n) => String(n).padStart(2, '0');
const fechaLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const horaLocal = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const lista = (x) => (x instanceof Map ? [...x.values()] : Array.isArray(x) ? x : []);
export function formatoDuracion(min) {
const m = Math.max(0, Math.round(Number(min) || 0));
const h = Math.floor(m / 60), r = m % 60;
if (!h) return `${r} min`;
return r ? `${h} h ${r} min` : `${h} h`;
}
function fechaCorta(dia) {
const [, mo, d] = String(dia).split('-').map(Number);
return mo >= 1 && mo <= 12 ? `${d} ${MESES[mo - 1]}` : String(dia);
}
function normalizarBase(baseUrl) {
const b = String(baseUrl || DEFAULT_BASE_URL).trim().split('#')[0];
return b.endsWith('/') || /\.html?$/.test(b) ? b : `${b}/`;
}
function diaHecha(t) {
return Number.isFinite(t.doneAt) ? fechaLocal(new Date(t.doneAt)) : t.day;
}
function minutos(t) {
const m = Number.isFinite(t.actualMin) && t.actualMin > 0 ? Math.round(t.actualMin) : t.durationMin;
return Number.isFinite(m) && m > 0 ? m : null;
}
function detalle(t, extra = []) {
const partes = [t.area, t.kind];
if (Number.isFinite(t.durationMin)) partes.push(`${t.durationMin}m`);
return `${t.title} (${[...partes, ...extra].join(', ')})`;
}
function ordenPendientes(a, b) {
const sa = a.start || '', sb = b.start || '';
if (sa && sb && sa !== sb) return sa < sb ? -1 : 1;
if (!!sa !== !!sb) return sa ? -1 : 1;
const pa = a.priority ?? 99, pb = b.priority ?? 99;
if (pa !== pb) return pa - pb;
const da = a.dueDate || '9999-99-99', db = b.dueDate || '9999-99-99';
if (da !== db) return da < db ? -1 : 1;
return (a.createdAt || 0) - (b.createdAt || 0);
}
const LINEA_FORMATO = '{"v":1,"date":"AAAA-MM-DD","tasks":[{"t","a","k","m","s","f","due"}]}';
export function buildSummary(state, now, ahora = {}, opts = {}) {
const hoy = fechaLocal(now);
const settings = state?.settings || {};
const tareas = lista(state?.tasks);
const actual = ahora?.now || null;
const lineas = [];
lineas.push(`MI DÍA · ${DIAS[now.getDay()]} ${now.getDate()} ${MESES[now.getMonth()]} · ${horaLocal(now)}`);
const dormir = settings.bedtime || '21:30';
lineas.push(Number.isFinite(ahora?.freeMin)
? `Duermo ${dormir}. Libre: ${formatoDuracion(ahora.freeMin)}.`
: `Duermo ${dormir}.`);
const hechas = tareas
.filter((t) => t.status === 'hecha' && diaHecha(t) === hoy)
.sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0));
if (hechas.length) {
const txt = hechas.map((t) => (minutos(t) ? `${t.title} ${minutos(t)}m` : t.title)).join('; ');
lineas.push(`HECHO (${hechas.length}): ${txt}`);
}
if (actual) lineas.push(`AHORA: ${detalle(actual)}`);
else if (ahora?.reason === 'dormir') lineas.push('AHORA: hora de dormir');
else if (ahora?.reason === 'descanso') lineas.push('AHORA: descanso');
else lineas.push('AHORA: libre');
const pendientes = tareas
.filter((t) => (t.status === 'pendiente' || t.status === 'en_curso')
&& t.day && t.day <= hoy && (!actual || t.id !== actual.id))
.map((t) => (t.day === hoy ? t : { ...t, start: null, fixed: false }))
.sort(ordenPendientes);
if (pendientes.length) {
lineas.push(`PENDIENTE (${pendientes.length}):`);
for (const t of pendientes) {
const hora = t.start ? `${t.start.slice(11, 16)}${t.fixed ? ' fija' : ''} · ` : '';
const extra = t.dueDate ? [`vence ${fechaCorta(t.dueDate)}`] : [];
lineas.push(`- ${hora}${detalle(t, extra)}`);
}
} else {
lineas.push('PENDIENTE: nada');
}
const notas = lista(state?.inbox).filter((n) => !n.processed && n.text);
if (notas.length) lineas.push(`NOTAS SIN ORDENAR (${notas.length}): ${notas.map((n) => n.text).join('; ')}`);
lineas.push('PIDO: reordena lo pendiente y dame un enlace de Mi Día.');
lineas.push(`FORMATO: ${normalizarBase(opts.baseUrl)}#importar=MD1.<base64url de ${LINEA_FORMATO}>`);
return lineas.join('\n');
}
export function buildClaudePrompt(opts = {}) {
const base = normalizarBase(opts.baseUrl);
const cuando = opts.date ? `del ${opts.date}` : 'de hoy';
const dormir = opts.bedtime || '21:30';
return [
`Lee mi calendario ${cuando} y arma mi plan para la app Mi Día. Sin saludo ni explicación.`,
'Devuélveme dos cosas:',
`1) Un enlace: ${base}#importar=MD1.<código>, donde <código> es el JSON en UTF-8 codificado en base64url sin "=" al final. Si no puedes calcular el base64 con exactitud, omite el enlace.`,
'2) El mismo JSON tal cual, en un bloque de código.',
'JSON v1: {"v":1,"date":"AAAA-MM-DD","nota":"opcional","tasks":[…]}',
'Cada tarea: t título (obligatorio, máx. 80) · a área: escuela|mdg|estudios|personal · k tipo: llamada|edicion|reunion|entrega|iep|reporte|estudio|rutina|otro · m minutos 1–600 · s hora "HH:mm" · f 1 si es fija (necesita s) · due "AAAA-MM-DD" · p prioridad 1–9 · steps ["paso", …] · n notas · id clave estable.',
`Reglas: cada evento del calendario va con s y f:1. Nada termina después de las ${dormir} (hora de dormir). Máximo 40 tareas. Solo esas claves.`,
].join('\n');
}

import { AREAS, AREA_LABELS, KINDS, esCompromiso, esFecha, esInicio, minutosSesion } from './modelo.js';
import { sePaso } from './areas-comun.js';
import { hayEscuela } from './escuela.js';
import { toDay, addDays, weekday, parseHHmm, daysBetween, labelDay, labelDuration } from './tiempo.js';
import { pointsForTask, BONO_DIA_COMPLETO } from './logros.js';
import { computeStreak, diaConBono } from './racha.js';
export const TIPOS_MOVIDA = Object.freeze(['manana', 'hoy-no', 'reprogramar', 'acomodo']);
const PESO = { manana: 3, 'hoy-no': 3, reprogramar: 3, acomodo: 2 };
export const SEMANAS_MOVIDAS = 26;
const MAX_MOVIDAS = 3000;
export const MIN_MOVIDAS = 3;
export const TEXTO_PRIVACIDAD_MOVIDAS = 'Para esto guardo solo el número interno de la tarea (no su título ni sus notas), el tipo de movida, el día, el área y el tipo de tarea. 26 semanas.';
const esObjeto = v => !!v && typeof v === 'object' && !Array.isArray(v);
export const idBase = id => String(id).replace(/_\d{4}-\d{2}-\d{2}$/, '');
const diaDeTarea = t => (esFecha(t?.day) ? t.day : esInicio(t?.start) ? t.start.slice(0, 10) : null);
const porDia = (a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0);
const entrada = (t, tipo, dia) => ({ tarea: String(t.id), tipo, dia, area: AREAS.includes(t.area) ? t.area : 'personal', kind: KINDS.includes(t.kind) ? t.kind : 'otro' });
export function normalizarMovidas(v) {
if (!esObjeto(v)) return { movidas: { desde: null, lista: [] }, descartados: 0 };
const crudas = Array.isArray(v.lista) ? v.lista : [];
const lista = [];
let descartados = 0;
for (const e of crudas) {
if (!esObjeto(e) || typeof e.tarea !== 'string' || !e.tarea || e.tarea.length > 100 || typeof e.tipo !== 'string' || !esFecha(e.dia)) descartados++;
else if (TIPOS_MOVIDA.includes(e.tipo)) lista.push({ tarea: e.tarea, tipo: e.tipo, dia: e.dia, area: AREAS.includes(e.area) ? e.area : 'personal', kind: KINDS.includes(e.kind) ? e.kind : 'otro' });
}
lista.sort(porDia);
const desde = [esFecha(v.desde) ? v.desde : null, lista[0]?.dia].filter(Boolean).sort()[0] || null;
return { movidas: { desde, ...(v.arrastreHasta ? { arrastreHasta: v.arrastreHasta } : {}), lista: lista.slice(-MAX_MOVIDAS) }, descartados };
}
export function podarMovidas(m, hoy) {
const corte = addDays(hoy, -7 * SEMANAS_MOVIDAS);
const lista = m.lista.filter(e => e.dia >= corte && e.dia <= hoy && PESO[e.tipo]).slice(-MAX_MOVIDAS);
if (lista.length === m.lista.length && !('arrastreHasta' in m)) return m;
const { arrastreHasta: _viejo, ...resto } = m;
return { ...resto, lista };
}
export function anotarMovida(m, t, tipo, hoy) {
const base = m && Array.isArray(m.lista) ? m : { desde: hoy, lista: [] };
return podarMovidas({ ...base, desde: [base.desde, hoy].filter(Boolean).sort()[0], lista: [...base.lista, entrada(t, tipo, hoy)] }, hoy);
}
export function quitarMovida(m, tarea, tipos, hoy) {
if (!m?.lista) return m;
for (let i = m.lista.length - 1; i >= 0; i--) {
const e = m.lista[i];
if (e.tarea === tarea && e.dia === hoy && tipos.includes(e.tipo)) return { ...m, lista: m.lista.filter((_, j) => j !== i) };
}
return m;
}
export function combinarMovidas(a, b) {
const clave = e => `${e.tarea}|${e.tipo}|${e.dia}`;
const contar = l => l.reduce((m, e) => m.set(clave(e), [...(m.get(clave(e)) || []), e]), new Map());
const ca = contar(a.lista), cb = contar(b.lista);
const lista = [];
for (const k of new Set([...ca.keys(), ...cb.keys()])) {
const x = ca.get(k) || [], y = cb.get(k) || [];
lista.push(...(x.length >= y.length ? x : y));
}
const desdes = [a.desde, b.desde].filter(esFecha).sort();
return normalizarMovidas({ desde: desdes[0] || null, lista }).movidas;
}
export function movidasUnicas(lista = []) {
const m = new Map();
for (const e of lista) {
if (!PESO[e.tipo]) continue;
const k = `${idBase(e.tarea)}|${e.dia}`, x = m.get(k);
if (!x || PESO[e.tipo] > PESO[x.tipo]) m.set(k, { ...e, tarea: idBase(e.tarea) });
}
return [...m.values()];
}
export function diasEsperando(t, hoy, s = {}) {
const dia = diaDeTarea(t);
if (!dia || t.status !== 'pendiente' || t.recurrence || t.kind === 'rutina' || esCompromiso(t) || sePaso(t, hoy)) return 0;
const creada = Number.isFinite(t.createdAt) ? toDay(new Date(t.createdAt)) : dia;
const descanso = Array.isArray(s?.diasDescanso) ? s.diasDescanso : [];
const escuela = t.area !== 'escuela' ? null : s?.school?.days?.length ? s : { ...s, school: undefined };
let n = 0;
for (let d = dia > creada ? dia : creada; d < hoy; d = addDays(d, 1)) {
const w = weekday(d);
if (!descanso.includes(w) && (!escuela || hayEscuela(d, escuela))) n++;
}
return n;
}
export const MIN_ESPERA = 3;
export const textoEsperando = n => (n >= 1 ? `Lleva ${n} ${n === 1 ? 'día hábil' : 'días hábiles'} esperando` : null);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const DIAS_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const sumarMeses = (dia, n) => { const [y, m] = dia.split('-').map(Number); return toDay(new Date(y, m - 1 + n, 1, 12)); };
export function periodoDe(tipo, ref) {
if (tipo === 'mes') { const desde = `${ref.slice(0, 8)}01`; return { tipo: 'mes', desde, hasta: addDays(sumarMeses(desde, 1), -1) }; }
const desde = addDays(ref, 1 - weekday(ref));
return { tipo: 'semana', desde, hasta: addDays(desde, 6) };
}
export const moverPeriodo = (p, n) => periodoDe(p.tipo, p.tipo === 'mes' ? sumarMeses(p.desde, n) : addDays(p.desde, 7 * n));
const corto = d => { const [, m, dd] = d.split('-').map(Number); return { d: dd, m: MESES_CORTOS[m - 1] }; };
export function etiquetaPeriodo(p, hoy) {
const anio = hoy.slice(0, 4);
if (p.tipo === 'mes') { const n = MESES[Number(p.desde.slice(5, 7)) - 1]; return `${n[0].toUpperCase()}${n.slice(1)}${p.desde.slice(0, 4) === anio ? '' : ` ${p.desde.slice(0, 4)}`}`; }
const a = corto(p.desde), b = corto(p.hasta), y = p.hasta.slice(0, 4) === anio ? '' : ` ${p.hasta.slice(0, 4)}`;
return a.m === b.m ? `${a.d} – ${b.d} ${b.m}${y}` : `${a.d} ${a.m} – ${b.d} ${b.m}${y}`;
}
const may = s => `${s[0].toUpperCase()}${s.slice(1)}`;
const areaDe = t => (AREAS.includes(t.area) ? t.area : 'personal');
const tareasDe = state => (state.tasks instanceof Map ? state.tasks : new Map((state.tasks || []).map(t => [t?.id, t])));
const sesionesDe = t => (Array.isArray(t.sesiones) ? t.sesiones.filter(s => s && esFecha(s.dia) && Number.isFinite(s.min) && s.min > 0) : []);
function minutosDe(t) {
if (Number.isFinite(t.actualMin) && t.actualMin > 0) return { min: Math.round(t.actualMin), medido: true };
const d = Number(t.durationMin);
return { min: Number.isFinite(d) && d > 0 ? Math.round(d) : 0, medido: false };
}
function horaDe(t, f, p) {
const ses = sesionesDe(t).filter(s => Number.isInteger(s.ini));
const dentro = p ? ses.filter(s => s.dia >= p.desde && s.dia <= p.hasta) : [];
let larga = null;
for (const s of dentro.length ? dentro : ses) if (!larga || s.min > larga.min) larga = s;
if (larga) return Math.floor(((larga.ini + larga.min / 2) % 1440) / 60);
return f ? f.getHours() : null;
}
export function hechasConDia(state, p = null) {
const tareas = tareasDe(state);
const out = [];
for (const t of tareas.values()) {
if (!t || t.status !== 'hecha' || esCompromiso(t)) continue;
const f = Number.isFinite(t.doneAt) ? new Date(t.doneAt) : null;
const despues = t.hechaDespues === true && esFecha(t.day);
const dia = despues ? t.day : f ? toDay(f) : esFecha(t.day) ? t.day : null;
if (!dia || (t.recurrence && tareas.has(`${t.id}_${dia}`))) continue;
out.push({ t, dia, hora: despues ? null : horaDe(t, f, p), despues, area: areaDe(t), ...minutosDe(t) });
}
return out;
}
export function trabajo(state, ahoraMs = null, lasHechas = hechasConDia(state)) {
const out = [];
const hechas = new Map(lasHechas.map(x => [x.t.id, x]));
for (const t of tareasDe(state).values()) {
if (!t || esCompromiso(t)) continue;
const x = hechas.get(t.id);
if (t.status === 'hecha' && !x) continue;
const area = areaDe(t), ses = sesionesDe(t);
const corre = Number.isFinite(ahoraMs) ? minutosSesion(t, ahoraMs) : 0;
if (corre >= 1) ses.push({ dia: toDay(new Date(t.startedAt)), min: corre });
let suma = 0;
for (const s of ses) { out.push({ id: t.id, dia: s.dia, area, min: Math.round(s.min), medido: true, hecha: !!x }); suma += Math.round(s.min); }
if (!x) continue;
if (x.medido) { if (x.min > suma) out.push({ id: t.id, dia: x.dia, area, min: x.min - suma, medido: true, hecha: true }); }
else if (!ses.length) out.push({ id: t.id, dia: x.dia, area, min: x.min, medido: false, hecha: true });
}
return out;
}
export function primerDia(state) {
let p = null, msMin = Infinity;
const menor = d => { if (esFecha(d) && (!p || d < p)) p = d; };
for (const t of tareasDe(state).values()) {
if (!t || esCompromiso(t)) continue;
if (Number.isFinite(t.createdAt) && t.createdAt > 1577836800000 && t.createdAt < msMin) msMin = t.createdAt;
if (Number.isFinite(t.doneAt) && t.doneAt < msMin) msMin = t.doneAt;
if (t.sesiones) for (const s of sesionesDe(t)) menor(s.dia);
}
if (msMin < Infinity) menor(toDay(new Date(msMin)));
for (const l of state.days instanceof Map ? state.days.values() : state.days || []) if (l?.withProgress) menor(l.date);
return p;
}
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);
const masUno = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const vez = n => masUno(n, 'vez', 'veces');
const decimal = x => String(Math.round(x * 10) / 10).replace('.', ',');
const ACCION_PASOS = ['edicion', 'entrega', 'estudio', 'iep', 'reporte'];
function ayudaPara(t, hoy) {
if (!t || t.status === 'hecha' || esCompromiso(t) || sePaso(t, hoy)) return null;
if (t.recurrence) return { accion: 'hora', texto: '¿Le cambiamos la hora?' };
if (t.kind === 'reunion') return { accion: 'hora', texto: t.fixed ? '¿Le damos otra hora?' : '¿Le damos hora fija?' };
const sinPasos = !(t.steps || []).length;
if (sinPasos && (ACCION_PASOS.includes(t.kind) || Number(t.durationMin) >= 45)) return { accion: 'pasos', texto: '¿La partimos en pasos?' };
if (!t.fixed) return { accion: 'hora', texto: '¿Le damos hora fija?' };
return sinPasos ? { accion: 'pasos', texto: '¿La partimos en pasos?' } : { accion: 'hora', texto: '¿Le cambiamos la hora?' };
}
const FRASE = {
manana: n => `Dijiste «Para mañana» ${vez(n)}`,
'hoy-no': n => `Dijiste «Hoy no» ${vez(n)}`,
reprogramar: n => `La reprogramaste ${vez(n)}`,
acomodo: n => `Se movió al acomodar el día ${vez(n)}`,
};
export const MIN_PARA_HORA = 8;
export const MIN_HORA_AREA = 6;
export const VENTAJA = 1.3;
export function ratoClaro(cuenta, ini, fin, minimo) {
const total = cuenta.slice(ini, fin + 1).reduce((s, v) => s + v, 0);
if (!total || total < minimo) return { estado: 'pocas', ratos: [] };
const ventanas = [];
for (let h = ini; h < fin; h++) ventanas.push({ desde: h, hasta: h + 2, n: cuenta[h] + cuenta[h + 1] });
const mejorSin = (...fuera) => ventanas.filter(v => fuera.every(f => Math.abs(v.desde - f.desde) >= 2)).reduce((b, v) => (!b || v.n > b.n ? v : b), null);
const a = mejorSin();
const b = mejorSin(a);
if (!b || a.n >= VENTAJA * b.n) return { estado: 'claro', ratos: [a] };
if (a.n === b.n) {
const c = mejorSin(a, b);
if (!c || a.n >= VENTAJA * c.n) return { estado: 'dos', ratos: [a, b].sort((x, y) => x.desde - y.desde) };
}
return { estado: 'repartido', ratos: [] };
}
const rango = r => `de ${r.desde}:00 a ${r.hasta}:00`;
export function calcularRevision(state, { tipo = 'semana', ref, hoy, movidas = null, ahoraMs = null } = {}) {
const p = periodoDe(tipo, ref || hoy);
const mes = p.tipo === 'mes';
const enCurso = p.desde <= hoy && hoy <= p.hasta;
const esta = enCurso ? (mes ? 'este mes' : 'esta semana') : (mes ? 'ese mes' : 'esa semana');
const primer = primerDia(state);
const ini = primer && primer > p.desde ? primer : p.desde, finDias = enCurso ? hoy : p.hasta;
const dias = p.desde > hoy || ini > finDias ? 0 : daysBetween(ini, finDias) + 1;
const ant = moverPeriodo(p, -1);
const corte = enCurso ? addDays(hoy, -1) : p.hasta;
const nComp = p.desde > hoy ? 0 : daysBetween(p.desde, corte) + 1;
const sinComparar = p.desde > hoy ? 'futuro' : nComp <= 0 ? 'primer-dia' : !primer || ant.desde < primer ? 'sin-antes' : null;
const comp = sinComparar ? null : { desde: ant.desde, hasta: [addDays(ant.desde, nComp - 1), ant.hasta].sort()[0] };
const todas = hechasConDia(state, p);
const en = (x, a, b) => x.dia >= a && x.dia <= b;
const cur = todas.filter(x => en(x, p.desde, p.hasta));
const obra = trabajo(state, ahoraMs, todas);
const obraCur = obra.filter(x => en(x, p.desde, p.hasta));
const settings = state.settings || {};
const suma = l => l.reduce((s, x) => s + x.min, 0);
const minutos = suma(obraCur), medidos = suma(obraCur.filter(x => x.medido));
const logs = state.days instanceof Map ? [...state.days.values()] : (state.days || []);
const conAvance = new Set(cur.map(x => x.dia));
let bonos = 0;
for (const l of logs) {
if (!l || !en({ dia: l.date }, p.desde, p.hasta)) continue;
if (l.withProgress) conAvance.add(l.date);
if (diaConBono(l)) bonos++;
}
const resumen = {
hechas: cur.length, minutos, medidos, planeados: minutos - medidos, enCurso: suma(obraCur.filter(x => !x.hecha)),
sinDuracion: cur.filter(x => !x.min && !sesionesDe(x.t).length).length,
diasConAvance: [...conAvance].filter(d => d <= hoy && d >= ini).length, dias,
puntos: cur.reduce((s, x) => s + pointsForTask(x.t, settings), 0) + bonos * BONO_DIA_COMPLETO,
racha: enCurso ? computeStreak(state.days || [], hoy).current : null,
};
const cual = enCurso ? (mes ? 'Mes pasado' : 'Semana pasada') : (mes ? 'Mes anterior' : 'Semana anterior');
const areas = AREAS.map(area => {
const xs = obraCur.filter(x => x.area === area);
const min = suma(xs);
const antes = comp ? suma(obra.filter(x => x.area === area && en(x, comp.desde, comp.hasta))) : null;
const hastaAyer = comp && enCurso ? suma(xs.filter(x => x.dia <= corte)) : null;
const compara = !comp || (!antes && !min) ? null : `${enCurso ? `Hasta ayer: ${labelDuration(hastaAyer)} · ` : ''}${cual}: ${labelDuration(antes)}`;
return { area, nombre: AREA_LABELS[area], min, hechas: cur.filter(x => x.area === area).length, medidos: suma(xs.filter(x => x.medido)),
enCurso: suma(xs.filter(x => !x.hecha)), antes, hastaAyer, compara };
}).filter(a => a.min || a.hechas || a.antes)
.sort((a, b) => b.min - a.min || b.hechas - a.hechas || AREAS.indexOf(a.area) - AREAS.indexOf(b.area))
.map(a => ({ ...a, pct: pct(a.min, minutos) }));
const top = areas[0];
const escuela = settings.school || {};
const horasEscuela = (() => {
const a = parseHHmm(escuela.start), b = parseHHmm(escuela.end);
if (!Array.isArray(escuela.days) || !escuela.days.length || a == null || b == null || b <= a) return 0;
let n = 0;
for (let d = p.desde; d <= p.hasta; d = addDays(d, 1)) if (hayEscuela(d, settings)) n++;
return Math.round((n * (b - a)) / 60);
})();
const tiempo = {
titulo: 'Tiempo en lo que hiciste',
pregunta: '¿A dónde se fue mi tiempo?',
nota: 'Cuenta el tiempo medido con Empezar el día en que trabajaste (lo hayas terminado o no) y, de lo que terminaste sin medir, lo planeado.',
detalle: `${labelDuration(medidos)} medido · ${labelDuration(minutos - medidos)} según lo planeado${resumen.sinDuracion ? ` · ${resumen.sinDuracion} sin duración` : ''}.`,
contexto: horasEscuela ? `Además: horario de escuela ~${horasEscuela} h ${esta} (no se cuenta aquí).` : null,
areas,
titular: !minutos ? (cur.length ? `Terminaste ${masUno(cur.length, 'cosa', 'cosas')}, sin minutos anotados.` : enCurso ? `Aún no hay nada hecho ${esta}.` : `No hubo nada terminado ${esta}.`)
: top.pct >= 50 ? `La mayor parte se fue a ${top.nombre}: ${labelDuration(top.min)} (${top.pct} %).`
: `Lo que más: ${top.nombre}, ${labelDuration(top.min)} (${top.pct} %).`,
enCursoTxt: resumen.enCurso ? `En curso: ${labelDuration(resumen.enCurso)} (lo trabajado en lo que aún no terminas).` : null,
comparaCon: comp ? (enCurso ? `Comparo del ${labelDay(p.desde, hoy)} a ayer con ${labelDay(comp.desde, hoy)} a ${labelDay(comp.hasta, hoy)}.` : `Comparo con ${mes ? 'el mes anterior completo' : 'la semana anterior completa'}.`)
: sinComparar === 'primer-dia' ? 'La comparación empieza mañana.'
: sinComparar === 'sin-antes' ? (primer ? `Sin comparación: antes del ${labelDay(primer, hoy)} aún no usabas Mi Día.` : null) : null,
};
const m = movidas && Array.isArray(movidas.lista) ? movidas : { desde: null, lista: [] };
const unicas = movidasUnicas(m.lista);
const tareas = tareasDe(state);
const porTarea = new Map();
for (const e of unicas) {
const x = porTarea.get(e.tarea) || { tarea: e.tarea, veces: 0, tipos: {}, ultimo: e.dia, area: e.area, kind: e.kind };
x.veces++; x.tipos[e.tipo] = (x.tipos[e.tipo] || 0) + 1; if (e.dia > x.ultimo) x.ultimo = e.dia;
porTarea.set(e.tarea, x);
}
const lista = [...porTarea.values()].filter(x => x.veces >= MIN_MOVIDAS)
.sort((a, b) => b.veces - a.veces || (a.ultimo < b.ultimo ? 1 : a.ultimo > b.ultimo ? -1 : 0)).slice(0, 5).map(x => {
const t = tareas.get(x.tarea);
const ks = TIPOS_MOVIDA.filter(k => x.tipos[k]).sort((a, b) => x.tipos[b] - x.tipos[a]);
const ayuda = ayudaPara(t, hoy);
return { ...x, titulo: t ? t.title : null, area: t ? areaDe(t) : x.area, kind: t?.kind || x.kind, repite: !!t?.recurrence,
accion: ayuda?.accion || null, ayuda: ayuda?.texto || null, frase: `${ks.map(k => FRASE[k](x.tipos[k])).join('. ')}.` };
});
const desde = m.desde;
const enPeriodo = unicas.filter(e => en(e, p.desde, p.hasta)).length;
const semanas = desde ? Math.max(1, Math.ceil((daysBetween(desde, hoy) + 1) / 7)) : 0;
const estado = !desde ? 'nuevo' : lista.length ? 'hay' : unicas.length ? 'pocas' : 'nada';
const porKind = new Map();
for (const e of unicas) porKind.set(e.kind, (porKind.get(e.kind) || 0) + 1);
const movido = {
estado, desde, total: unicas.length, semanas, lista, max: Math.max(0, ...lista.map(x => x.veces)), enPeriodo,
porTipo: [...porKind].sort((a, b) => b[1] - a[1]).map(([kind, veces]) => ({ kind, veces })),
titular: estado === 'hay' ? `Primero en la lista: «${lista[0].titulo ?? 'algo que ya no está'}» (${vez(lista[0].veces)}).`
: estado === 'pocas' ? `Aún nada se ha movido ${MIN_MOVIDAS} veces o más.`
: !desde || desde >= hoy ? 'Empiezo a contar desde hoy.' : 'Nada se ha movido desde que cuento. Todo siguió su día.',
lineaHistoria: desde && desde < hoy ? `Desde que cuento (${labelDay(desde, hoy)}): ${vez(unicas.length)} en ${masUno(semanas, 'semana', 'semanas')}.` : null,
lineaPeriodo: !desde || desde > p.hasta ? (desde ? `${may(esta)} es de antes de que empezara a contar.` : null) : `${may(esta)}: ${vez(enPeriodo)}.`,
};
const espera = [];
for (const t of tareas.values()) { const dias = diasEsperando(t, hoy, settings); if (dias >= MIN_ESPERA) espera.push({ t, dias }); }
const esperando = {
lista: espera.sort((a, b) => b.dias - a.dias).slice(0, 5).map(({ t, dias }) => {
const ayuda = ayudaPara(t, hoy);
return { tarea: t.id, titulo: t.title, area: areaDe(t), kind: t.kind || 'otro', dias, frase: textoEsperando(dias), accion: ayuda?.accion || null, ayuda: ayuda?.texto || null };
}),
};
esperando.titular = esperando.lista.length ? null : `Nada lleva ${MIN_ESPERA} días hábiles o más esperando.`;
const cuenta = Array(24).fill(0);
const porAreaHora = Object.fromEntries(AREAS.map(a => [a, Array(24).fill(0)]));
let conHora = 0;
for (const x of cur) if (x.hora !== null) { cuenta[x.hora]++; porAreaHora[x.area][x.hora]++; conHora++; }
const despues = cur.filter(x => x.despues).length;
const despierta = Math.floor((parseHHmm(settings.wake) ?? 390) / 60);
const duerme = Math.ceil((parseHHmm(settings.bedtime) ?? 1290) / 60) - 1;
const usadas = cuenta.map((n, i) => (n ? i : -1)).filter(i => i >= 0);
let hIni = Math.min(despierta, ...usadas), hFin = Math.max(duerme, ...usadas);
if (!(hIni < hFin)) { hIni = 0; hFin = 23; }
const rato = ratoClaro(cuenta, hIni, hFin, MIN_PARA_HORA);
const porArea = AREAS.map(a => ({ area: a, nombre: AREA_LABELS[a], n: porAreaHora[a].reduce((s, v) => s + v, 0) }))
.filter(a => a.n >= MIN_HORA_AREA).map(a => ({ ...a, ...ratoClaro(porAreaHora[a.area], hIni, hFin, MIN_HORA_AREA) }))
.filter(a => a.estado === 'claro');
const sinHora = cur.length - conHora - despues;
const fue = enCurso ? '' : ' fue';
const horas = {
cuenta, ini: hIni, fin: hFin, total: conHora, sinHora, despues, estado: rato.estado, ratos: rato.ratos, porArea,
titular: !conHora ? (enCurso ? `Aún no hay hechas con hora ${esta}.` : `No hubo hechas con hora ${esta}.`)
: rato.estado === 'pocas' ? (enCurso ? `Aún no se sabe tu mejor rato: con ${MIN_PARA_HORA} hechas te lo digo (van ${conHora}).` : `Fueron pocas para saber tu mejor rato (${conHora}).`)
: rato.estado === 'claro' ? `Tu mejor rato${fue}: ${rango(rato.ratos[0])} (${rato.ratos[0].n} de ${conHora}).`
: rato.estado === 'dos' ? `Dos ratos parejos: ${rango(rato.ratos[0])} y ${rango(rato.ratos[1])} (${rato.ratos[0].n} cada uno, de ${conHora}).`
: enCurso ? 'Aún no hay un rato claro: tus hechas están repartidas.' : 'No hubo un rato claro: las hechas estuvieron repartidas.',
nota: `Cuenta la hora en que trabajaste: la mitad del rato más largo con Empezar o, si no lo mediste, cuando tocaste Hecho.${
despues ? ` ${despues === 1 ? '1 marcada con «Sí se hizo» después no entra aquí (cuenta en su día)' : `${despues} marcadas con «Sí se hizo» después no entran aquí (cuentan en su día)`}.` : ''}${
sinHora > 0 ? ` ${sinHora} sin hora guardada.` : ''}`,
};
const cuentaDia = Array(7).fill(0), ocurrencias = Array(7).fill(0);
for (const x of cur) cuentaDia[weekday(x.dia) - 1]++;
if (dias) for (let d = ini; d <= finDias; d = addDays(d, 1)) ocurrencias[weekday(d) - 1]++;
const promedio = cuentaDia.map((n, i) => (ocurrencias[i] ? n / ocurrencias[i] : 0));
const orden = promedio.map((v, i) => i).sort((a, b) => promedio[b] - promedio[a] || a - b);
const unaVez = ocurrencias[orden[0]] < 2;
const claro = cur.length >= MIN_PARA_HORA && !unaVez && promedio[orden[0]] > 0 && promedio[orden[0]] >= VENTAJA * promedio[orden[1]];
const mejorDia = claro ? orden[0] : null;
const semana = {
cuenta: cuentaDia, ocurrencias, promedio, mejor: mejorDia,
titular: mejorDia !== null ? `En promedio, tu día con más hechas${fue}: el ${DIAS_SEMANA[mejorDia]} (${decimal(promedio[mejorDia])}).`
: cur.length < MIN_PARA_HORA ? (enCurso ? 'Aún son pocas para ver un día favorito.' : 'Fueron pocas para ver un día favorito.')
: unaVez ? `${enCurso ? 'Aún no hay' : 'No hubo'} suficientes semanas para saber tu mejor día.`
: enCurso ? 'Aún no hay un día claro: las hechas están repartidas.' : 'No hubo un día claro: las hechas estuvieron repartidas.',
};
const puedeAntes = !!primer && ant.hasta >= primer;
return {
periodo: { ...p, enCurso, dias, etiqueta: etiquetaPeriodo(p, hoy), nombre: mes ? 'mes' : 'semana', anterior: comp, primerDia: primer,
puedeAntes, antesTexto: puedeAntes ? null : primer ? `Empezaste a usar Mi Día el ${labelDay(primer, hoy)}.` : 'Aún no hay días de antes.' },
resumen, tiempo, movido, esperando, horas, semana,
};
}

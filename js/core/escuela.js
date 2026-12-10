import { daysBetween, addDays, weekday, labelDay } from './tiempo.js';
import { esFecha, recortar, normalizarTexto, IEP_TIPO_LABELS } from './modelo.js';
const activa = t => t.status === 'pendiente' || t.status === 'en_curso';
const todas = state => [...(state?.tasks?.values?.() || [])];
const porCreacion = (a, b) => (a.createdAt || 0) - (b.createdAt || 0);
export const fechaLimite = t => t.dueDate || (t.fixed && typeof t.start === 'string' ? t.start.slice(0, 10) : null);
export function textoCuenta(n) {
if (!Number.isFinite(n)) return '';
if (n < 0) return 'la fecha ya pasó';
if (n === 0) return 'es hoy';
return n === 1 ? 'falta 1 día' : `faltan ${n} días`;
}
const DIAS = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export function cuandoDia(n, fecha) {
if (n === 0) return 'hoy';
if (n === 1) return 'mañana';
if (n >= 2 && n <= 6 && weekday(fecha)) return `el ${DIAS[weekday(fecha)]}`;
return `en ${n} días`;
}
const avancePasos = t => {
const pasos = t.steps || [];
return { hechos: pasos.filter(p => p.done).length, total: pasos.length, siguiente: pasos.find(p => !p.done)?.text || null };
};
const diaDeTarea = t => t.day || (typeof t.start === 'string' ? t.start.slice(0, 10) : null);
export const diaEnPlan = (t, hoy) => { const d = diaDeTarea(t); return d ? (d < hoy ? hoy : d) : null; };
export function textoPlan(dia, hoy) {
if (!dia) return '';
const n = daysBetween(hoy, dia);
return n === 0 ? 'En tu plan hoy' : n === 1 ? 'En tu plan mañana' : `En tu plan el ${labelDay(dia)}`;
}
export function iepsProximos(state, hoy, { area = 'escuela' } = {}) {
return todas(state)
.filter(t => t.area === area && t.kind === 'iep' && activa(t) && !t.recurrence)
.map(t => {
const fecha = fechaLimite(t), faltan = fecha ? daysBetween(hoy, fecha) : null;
return {
tarea: t, fecha, faltan, cerca: faltan !== null && faltan <= 7, atrasado: faltan !== null && faltan < 0,
plan: fecha ? null : diaEnPlan(t, hoy), tipo: t.iep?.tipo || null, estudiante: t.iep?.estudiante || null, pasos: avancePasos(t),
};
})
.sort((a, b) => (a.fecha || a.plan || '9').localeCompare(b.fecha || b.plan || '9') || porCreacion(a.tarea, b.tarea));
}
export function reportesProgreso(state, hoy, { area = 'escuela' } = {}) {
const grupos = new Map();
for (const t of todas(state)) {
if (t.area !== area || t.kind !== 'reporte' || t.recurrence || t.status === 'saltada') continue;
const f = fechaLimite(t) || '';
grupos.set(f, [...(grupos.get(f) || []), t]);
}
const periodos = [...grupos].map(([f, ts]) => ({
fecha: f || null, faltan: f ? daysBetween(hoy, f) : null,
hechos: ts.filter(t => t.status === 'hecha').length, total: ts.length,
pendientes: ts.filter(activa).sort((a, b) => a.title.localeCompare(b.title) || porCreacion(a, b)),
})).filter(p => p.pendientes.length)
.sort((a, b) => (a.fecha || '9').localeCompare(b.fecha || '9'));
const pasados = periodos.filter(p => p.fecha && p.faltan < 0);
const proximo = periodos.find(p => p.fecha && p.faltan >= 0) || null;
return { proximo, luego: periodos.filter(p => p !== proximo && !pasados.includes(p)), pasados };
}
export function atrasadosEscuela(state, hoy, { area = 'escuela' } = {}) {
const fecha = fechaLimite;
return todas(state)
.filter(t => t.area === area && (t.kind === 'iep' || t.kind === 'reporte' || t.kind === 'reunion') && activa(t) && !t.recurrence)
.filter(t => { const f = fecha(t); return !!f && f < hoy; })
.sort((a, b) => fecha(a).localeCompare(fecha(b)) || porCreacion(a, b));
}
export const REPORTES_LOTE = Object.freeze({ lineas: 60, etiqueta: 80 });
export function reportesDeLineas(texto, fecha) {
if (!esFecha(fecha)) return { tareas: [], omitidas: 0 };
const vistas = new Set(), tareas = [];
let omitidas = 0;
for (const linea of String(texto ?? '').split(/\r?\n/)) {
const e = recortar(linea.replace(/\s+/g, ' ').trim(), REPORTES_LOTE.etiqueta).trim();
if (!e) continue;
const k = normalizarTexto(e);
if (vistas.has(k)) { omitidas++; continue; }
if (tareas.length >= REPORTES_LOTE.lineas) { omitidas++; continue; }
vistas.add(k);
tareas.push({ title: /\breporte/i.test(e) ? e : `Reporte de ${e}`, area: 'escuela', kind: 'reporte', dueDate: fecha, day: null });
}
return { tareas, omitidas };
}
export const SERVICIO = Object.freeze({ nombre: 40, metaMax: 2400, minMax: 600, grupos: 30, metas: 60, registros: 5000, semanas: 26 });
const RE_ID = /^[\w-]{1,40}$/;
const esEntero = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const nombreLimpio = v => (typeof v === 'string' ? recortar(v.replace(/\s+/g, ' ').trim(), SERVICIO.nombre).trim() : '');
export const lunesDe = dia => { const w = weekday(dia); return w ? addDays(dia, 1 - w) : null; };
export const semanaDe = dia => { const inicio = lunesDe(dia); return inicio ? { inicio, fin: addDays(inicio, 6) } : null; };
export const servicioVacio = () => ({ grupos: [], registros: [], borrados: [] });
export const primerDiaServicio = hoy => addDays(lunesDe(hoy), -7 * SERVICIO.semanas);
export const diaServicioValido = (dia, hoy) => esFecha(dia) && esFecha(hoy) && dia <= hoy && dia >= primerDiaServicio(hoy);
export function normalizarServicio(raw) {
let descartados = 0;
if (raw == null) return { servicio: servicioVacio(), descartados };
if (typeof raw !== 'object' || Array.isArray(raw)) return { servicio: servicioVacio(), descartados: 1 };
const grupos = [], ids = new Set();
for (const g of Array.isArray(raw.grupos) ? raw.grupos : []) {
const nombre = nombreLimpio(g?.nombre);
const metas = (Array.isArray(g?.metas) ? g.metas : [])
.filter(m => m && esFecha(m.desde) && lunesDe(m.desde) === m.desde && esEntero(m.min, 1, SERVICIO.metaMax))
.map(m => ({ desde: m.desde, min: m.min })).sort((a, b) => a.desde.localeCompare(b.desde))
.filter((m, i, xs) => i === xs.length - 1 || xs[i + 1].desde !== m.desde).slice(-SERVICIO.metas);
if (!g || typeof g.id !== 'string' || !RE_ID.test(g.id) || ids.has(g.id) || !nombre || !metas.length || grupos.length >= SERVICIO.grupos) { descartados++; continue; }
const archivado = esFecha(g.archivado) && lunesDe(g.archivado) === g.archivado ? g.archivado : null;
ids.add(g.id); grupos.push({ id: g.id, nombre, metas, archivado });
}
const borrados = [], bids = new Set();
for (const b of Array.isArray(raw.borrados) ? raw.borrados : []) {
if (!b || typeof b.id !== 'string' || !RE_ID.test(b.id) || !esFecha(b.dia)) { descartados++; continue; }
if (bids.has(b.id)) continue;
bids.add(b.id); borrados.push({ id: b.id, dia: b.dia });
}
if (borrados.length > SERVICIO.registros) borrados.splice(0, borrados.length - SERVICIO.registros);
const registros = [], rids = new Set();
for (const r of Array.isArray(raw.registros) ? raw.registros : []) {
if (!r || typeof r.id !== 'string' || !RE_ID.test(r.id) || rids.has(r.id) || !ids.has(r.grupo) || !esFecha(r.dia) || !esEntero(r.min, 1, SERVICIO.minMax)) { descartados++; continue; }
if (bids.has(r.id)) continue;
rids.add(r.id); registros.push({ id: r.id, grupo: r.grupo, dia: r.dia, min: r.min, at: Number.isFinite(r.at) ? r.at : 0 });
}
if (registros.length > SERVICIO.registros) { descartados += registros.length - SERVICIO.registros; registros.splice(0, registros.length - SERVICIO.registros); }
return { servicio: { grupos, registros, borrados }, descartados };
}
export function metaEn(g, lunes) {
let min = g.metas[0]?.min || 0;
for (const m of g.metas) if (m.desde <= lunes) min = m.min;
return min;
}
export const activoEn = (g, lunes) => !!g.metas.length && g.metas[0].desde <= lunes && (!g.archivado || lunes < g.archivado);
const pct = (hechos, meta) => (meta > 0 ? Math.min(100, Math.round(100 * hechos / meta)) : 0);
export function minutosDeSemana(servicio, dia) {
const s = servicio || servicioVacio();
const { inicio, fin } = semanaDe(dia);
const deSemana = (s.registros || []).filter(r => r.dia >= inicio && r.dia <= fin);
const grupos = (s.grupos || []).filter(g => activoEn(g, inicio)).map(g => {
const propios = deSemana.filter(r => r.grupo === g.id);
const hechos = propios.reduce((a, r) => a + r.min, 0), meta = metaEn(g, inicio);
const ultimo = propios.reduce((u, r) => (!u || r.at >= u.at ? r : u), null);
return { id: g.id, nombre: g.nombre, meta, hechos, faltan: Math.max(0, meta - hechos), pct: pct(hechos, meta), ultimo };
});
const suma = f => grupos.reduce((a, g) => a + f(g), 0);
const meta = suma(g => g.meta), hechos = suma(g => Math.min(g.hechos, g.meta));
return { inicio, fin, grupos, total: { meta, hechos, dados: suma(g => g.hechos), faltan: suma(g => g.faltan), pct: pct(hechos, meta) } };
}
export function historialServicio(servicio, hoy, semanas = 8) {
const lunes = lunesDe(hoy);
return Array.from({ length: semanas }, (_, i) => {
const w = minutosDeSemana(servicio, addDays(lunes, -7 * i));
return { inicio: w.inicio, meta: w.total.meta, hechos: w.total.dados, grupos: w.grupos.map(({ ultimo: _u, ...g }) => g) };
});
}
export function podarServicio(servicio, hoy, semanas = SERVICIO.semanas) {
const s = servicio || servicioVacio();
const desde = addDays(lunesDe(hoy), -7 * semanas);
const registros = s.registros.filter(r => r.dia >= desde).slice(-SERVICIO.registros);
const usados = new Set(registros.map(r => r.grupo));
const borrados = (s.borrados || []).filter(b => b.dia >= desde).slice(-SERVICIO.registros);
return { grupos: s.grupos.filter(g => !g.archivado || usados.has(g.id)), registros, borrados };
}
export function guardarGrupo(servicio, { id, nombre, minSemana } = {}, hoy) {
const s = servicio || servicioVacio();
const n = nombreLimpio(nombre), min = Number(minSemana), lunes = lunesDe(hoy);
if (!n || !esEntero(min, 1, SERVICIO.metaMax) || !lunes || typeof id !== 'string' || !RE_ID.test(id)) return s;
const previo = s.grupos.find(g => g.id === id);
if (!previo) {
if (s.grupos.filter(g => !g.archivado).length >= SERVICIO.grupos) return s;
return { ...s, grupos: [...s.grupos, { id, nombre: n, metas: [{ desde: lunes, min }], archivado: null }] };
}
const metas = metaEn(previo, lunes) === min && previo.metas[0].desde <= lunes ? previo.metas
: [...previo.metas.filter(m => m.desde < lunes), { desde: lunes, min }].slice(-SERVICIO.metas);
return { ...s, grupos: s.grupos.map(g => (g.id === id ? { ...g, nombre: n, metas } : g)) };
}
export function quitarGrupo(servicio, id, hoy) {
const s = servicio || servicioVacio(), lunes = lunesDe(hoy);
return { ...s, grupos: s.grupos.map(g => (g.id === id ? { ...g, archivado: lunes } : g)) };
}
export function restaurarGrupo(servicio, grupo) {
const s = servicio || servicioVacio();
if (!grupo?.id) return s;
const existe = s.grupos.some(g => g.id === grupo.id);
return { ...s, grupos: existe ? s.grupos.map(g => (g.id === grupo.id ? { ...grupo } : g)) : [...s.grupos, { ...grupo }] };
}
export function sumarMinutos(servicio, registro) {
const s = servicio || servicioVacio();
const r = registro || {};
const g = s.grupos.find(x => x.id === r.grupo);
if (!g || !esFecha(r.dia) || !activoEn(g, lunesDe(r.dia)) || typeof r.id !== 'string' || !RE_ID.test(r.id)
|| !esEntero(r.min, 1, SERVICIO.minMax) || s.registros.some(x => x.id === r.id)) return s;
return {
...s,
registros: [...s.registros, { id: r.id, grupo: r.grupo, dia: r.dia, min: r.min, at: Number.isFinite(r.at) ? r.at : 0 }],
borrados: (s.borrados || []).filter(b => b.id !== r.id),
};
}
export function quitarRegistro(servicio, id) {
const s = servicio || servicioVacio();
const r = s.registros.find(x => x.id === id);
if (!r) return s;
return { ...s, registros: s.registros.filter(x => x.id !== id), borrados: [...(s.borrados || []).filter(b => b.id !== id), { id, dia: r.dia }] };
}
export function combinarServicio(a, b) {
const x = normalizarServicio(a).servicio, y = normalizarServicio(b).servicio;
const clave = g => normalizarTexto(g.nombre);
const idsA = new Set(x.grupos.map(g => g.id));
const grupos = new Map(x.grupos.map(g => [g.id, g]));
const destino = new Map();
for (const g of y.grupos) {
if (idsA.has(g.id)) { grupos.set(g.id, g); continue; }
const mismos = x.grupos.filter(o => clave(o) === clave(g));
const otro = mismos.find(o => !o.archivado) || mismos[0];
if (!otro) { grupos.set(g.id, g); continue; }
destino.set(g.id, otro.id);
const previo = grupos.get(otro.id);
grupos.set(otro.id, {
...g, id: otro.id, metas: [...previo.metas, ...g.metas],
archivado: previo.archivado && g.archivado ? (previo.archivado > g.archivado ? previo.archivado : g.archivado) : null,
});
}
const borrados = new Map([...x.borrados, ...y.borrados].map(v => [v.id, v]));
const registros = new Map(x.registros.map(r => [r.id, r]));
for (const r of y.registros) registros.set(r.id, { ...r, grupo: destino.get(r.grupo) || r.grupo });
for (const id of borrados.keys()) registros.delete(id);
return normalizarServicio({ grupos: [...grupos.values()], registros: [...registros.values()], borrados: [...borrados.values()] }).servicio;
}
const cuando = n => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'da', 'do', 'dos', 'van', 'von']);
export function esEtiqueta(texto) {
const s = typeof texto === 'string' ? texto.replace(/\s+/g, ' ').trim() : '';
if (!s || s.length > 40 || /\biep\b/i.test(s)) return false;
const palabras = s.split(' ');
return palabras.length <= 4 && palabras.every(p => PARTICULAS.has(p) || /^[\p{Lu}\p{N}]/u.test(p));
}
export function nombreIep(t) {
const tipo = t.iep?.tipo && IEP_TIPO_LABELS[t.iep.tipo] ? ' ' + IEP_TIPO_LABELS[t.iep.tipo].toLowerCase() : '';
const est = typeof t.iep?.estudiante === 'string' ? t.iep.estudiante.trim() : '';
if (est) return `IEP${tipo} de ${est}`;
return esEtiqueta(t.title) ? `IEP${tipo} de ${t.title.trim()}` : t.title;
}
function nombreCosa(t) {
if (t.kind === 'iep') return nombreIep(t);
if (t.kind === 'reporte') return /\breporte/i.test(t.title) ? t.title : esEtiqueta(t.title) ? `Reporte de ${t.title.trim()}` : t.title;
if (t.kind === 'reunion') return /\b(junta|reuni[oó]n)\b/i.test(t.title) ? t.title : `La junta «${t.title}»`;
return t.title;
}
const lista = xs => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
export function avisosEscuela(state, hoy, reuniones = []) {
const out = [];
const poner = (orden, clave, texto, extra) => out.push({ orden, clave, texto, ...extra });
const dia = weekday(hoy);
if (dia >= 3 && dia <= 5 && hayEscuela(hoy, state?.settings)) {
const fin = semanaDe(hoy).fin;
let resto = 0;
for (let d = addDays(hoy, 1); d <= fin; d = addDays(d, 1)) if (hayEscuela(d, state?.settings)) resto++;
const cortos = minutosDeSemana(state?.servicio, hoy).grupos.filter(g => g.faltan > 0);
const total = cortos.reduce((a, g) => a + g.faltan, 0);
const cierre = resto === 0 ? 'hoy cierra la semana' : 'esta semana';
const texto = cortos.length === 1 ? `Quedan ${cortos[0].faltan} min de servicio de ${cortos[0].nombre} ${cierre}`
: cortos.length === 2 ? `Quedan ${total} min de servicio ${cierre}: ${cortos[0].faltan} de ${cortos[0].nombre} y ${cortos[1].faltan} de ${cortos[1].nombre}`
: `Quedan ${total} min de servicio en ${cortos.length} grupos ${cierre}`;
if (cortos.length) poner(0, 'servicio', texto, { prioridad: true });
}
const pasados = atrasadosEscuela(state, hoy);
if (pasados.length === 1) {
const t = pasados[0];
poner(-1, 'pasado:' + t.id, `${nombreCosa(t)}: su fecha ya pasó. ${t.kind === 'reunion' ? '¿Se hizo?' : 'Un paso hoy ya ayuda.'}`);
} else if (pasados.length > 1) poner(-1, 'pasado', `${pasados.length} cosas de Escuela con fecha pasada. Un paso hoy ya ayuda.`);
const ieps = iepsProximos(state, hoy).filter(x => x.cerca && !x.atrasado);
if (ieps.length) {
const n = ieps[0].faltan, nom = nombreIep(ieps[0].tarea), cuandoTxt = n === 0 ? 'es hoy' : cuando(n);
poner(n, 'iep', ieps.length === 1 ? `${nom} ${cuandoTxt}` : `${ieps.length} IEP en los próximos días; el primero: ${nom} ${cuandoTxt}`);
}
const { proximo: r } = reportesProgreso(state, hoy);
if (r && r.faltan <= 7) {
const k = r.pendientes.length;
const que = k === 1 ? 'Reporte de progreso' : `Reportes de progreso (${k} por hacer)`;
poner(r.faltan, 'reportes:' + r.fecha, `${que} ${cuandoDia(r.faltan, r.fecha)}`);
}
const juntas = reuniones.map(t => {
const d = diaDeTarea(t);
return { t, n: d ? daysBetween(hoy, d) : null, hora: typeof t.start === 'string' ? t.start.slice(11, 16) : '' };
}).filter(j => j.n !== null && j.n >= 0 && j.n <= 1).sort((a, b) => a.n - b.n || (a.hora || '99').localeCompare(b.hora || '99'));
if (juntas.length) {
const { t, n, hora } = juntas[0];
const una = `${cuando(n)}${hora ? ' a las ' + hora : ''}${t.lugar ? ' en ' + t.lugar : ''}: ${t.title}`;
const dias = lista([...new Set(juntas.map(j => cuando(j.n)))]);
poner(n, 'juntas', juntas.length === 1 ? `Junta ${una}` : `${juntas.length} juntas ${dias}; la primera ${una}`);
}
return out;
}
export const SIN_ESCUELA = Object.freeze({ max: 60, nombre: 40 });
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const nombreSinEscuela = v => (typeof v === 'string' ? recortar(v.replace(/\s+/g, ' ').trim(), SIN_ESCUELA.nombre).trim() : '');
export function normalizarSinEscuela(lista) {
if (!Array.isArray(lista)) return [];
const vistos = new Map(), out = [];
for (const e of lista) {
if (!e || typeof e !== 'object' || !esFecha(e.desde)) continue;
const otra = esFecha(e.hasta) ? e.hasta : e.desde;
const [desde, hasta] = otra < e.desde ? [otra, e.desde] : [e.desde, otra];
const nombre = nombreSinEscuela(e.nombre), k = `${desde}|${hasta}`;
if (vistos.has(k)) { const previo = vistos.get(k); if (!previo.nombre && nombre) previo.nombre = nombre; continue; }
const nuevo = { desde, hasta, nombre };
vistos.set(k, nuevo);
out.push(nuevo);
}
return out.sort((a, b) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta)).slice(0, SIN_ESCUELA.max);
}
export const podarSinEscuela = (lista, hoy) => { const l = normalizarSinEscuela(lista); return esFecha(hoy) ? l.filter(e => e.hasta >= addDays(hoy, -30)) : l; };
export function sinEscuelaEn(dia, settings) {
const l = settings?.diasSinEscuela;
if (!Array.isArray(l) || !esFecha(dia)) return null;
for (const e of l) {
if (!e || typeof e !== 'object' || !esFecha(e.desde)) continue;
const otra = esFecha(e.hasta) ? e.hasta : e.desde;
if ((otra < e.desde ? otra : e.desde) <= dia && dia <= (otra < e.desde ? e.desde : otra)) return e;
}
return null;
}
export function hayEscuela(dia, settings) {
const sc = settings?.school;
if (sc === null) return false;
const dias = Array.isArray(sc?.days) ? sc.days : [1, 2, 3, 4, 5];
const d = weekday(dia);
return !!d && dias.includes(d) && !sinEscuelaEn(dia, settings);
}
export function agregarSinEscuela(lista, { desde, hasta, nombre } = {}, hoy) {
if (!esFecha(desde)) return { ok: false, error: 'Elige la fecha en que empieza.' };
if (hasta && !esFecha(hasta)) return { ok: false, error: 'Revisa la fecha en que termina.' };
if (hasta && hasta < desde) return { ok: false, error: 'La fecha final no puede ser antes de la inicial.' };
const nueva = { desde, hasta: hasta || desde, nombre: nombreSinEscuela(nombre) };
const previa = podarSinEscuela(lista, hoy);
const repetida = previa.some(e => e.desde === nueva.desde && e.hasta === nueva.hasta);
if (!repetida && previa.length >= SIN_ESCUELA.max) return { ok: false, error: 'Ya no caben más periodos: quita alguno viejo.' };
return { ok: true, lista: normalizarSinEscuela([...previa, nueva]) };
}
export function quitarSinEscuelaPorValor(lista, e) {
const k = x => `${x.desde}|${x.hasta}|${x.nombre || ''}`;
const l = normalizarSinEscuela(lista), q = normalizarSinEscuela([e])[0];
return q ? l.filter(x => k(x) !== k(q)) : l;
}
export const quitarSinEscuela = (lista, i) => (Array.isArray(lista) && Number.isInteger(i) && i >= 0 && i < lista.length ? lista.filter((_, j) => j !== i) : lista);
export function textoSinEscuela(e, hoy) {
if (!e || !esFecha(e.desde)) return '';
const anio = esFecha(hoy) ? hoy.slice(0, 4) : null;
const f = d => ({ d: Number(d.slice(8, 10)), m: MESES_CORTOS[Number(d.slice(5, 7)) - 1], y: d.slice(0, 4) });
const a = f(e.desde), b = esFecha(e.hasta) ? f(e.hasta) : a;
const con = x => (anio && x.y !== anio ? ' ' + x.y : '');
if (!e.hasta || e.hasta === e.desde) return `${a.d} ${a.m}${con(a)}`;
if (a.m === b.m && a.y === b.y) return `${a.d} – ${b.d} ${a.m}${con(a)}`;
return `${a.d} ${a.m}${con(a)} – ${b.d} ${b.m}${con(b)}`;
}

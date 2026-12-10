import { esImportante, importanteAuto, importanteEnVentana, esCompromiso, esFecha, esInicio, proximaOcurrencia, RECORDATORIOS } from './modelo.js';
import { toDay, addDays, daysBetween } from './tiempo.js';
import { rankOf } from './planner.js';
export const VENTANAS_APP = Object.freeze([60, 15]);
export const HORA_AVISOS = '07:30';
export const PERFILES = Object.freeze({ completo: RECORDATORIOS, corto: Object.freeze([1440, 60, 15]), repite: Object.freeze([60, 15]) });
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const activa = t => !!t && t.status !== 'hecha' && t.status !== 'saltada' && !esCompromiso(t);
export const horaAvisos = s => (RE_HORA.test(s?.avisos?.hora || '') ? s.avisos.hora : HORA_AVISOS);
export function perfilAvisos(t) {
if (t?.recurrence) return PERFILES.repite;
if (t?.importante === true && !importanteAuto(t)) return PERFILES.completo;
if (t?.area === 'mdg' && (t.kind === 'llamada' || (t.kind === 'reunion' && (Number(t.durationMin) || 0) <= 30))) return PERFILES.corto;
return PERFILES.completo;
}
export function momentoAviso(t, s = {}, hoy, ids, ahoraMs = null) {
if (!activa(t) || !esImportante(t)) return null;
const hora = horaAvisos(s), perfil = perfilAvisos(t), fija = !!(t.fixed && esInicio(t.start));
const m = (dia, h, que, vence = null) => ({ dia, hora: h, que, perfil, repite: !!t.recurrence, vence });
if (t.recurrence) {
const h = fija ? t.start.slice(11, 16) : hora;
let dia = esFecha(hoy) ? proximaOcurrencia(t, hoy, ids, null, s) : null;
if (dia === hoy && ahoraMs != null && msDe(dia, h) <= ahoraMs) dia = proximaOcurrencia(t, addDays(hoy, 1), ids, null, s);
return dia ? m(dia, h, fija ? 'hora' : 'dia') : null;
}
if (fija) {
const dia = t.start.slice(0, 10);
return m(dia, t.start.slice(11, 16), 'hora', esFecha(t.dueDate) && t.dueDate > dia ? { dia: t.dueDate, hora } : null);
}
if (esFecha(t.dueDate)) return m(t.dueDate, hora, 'vence');
const dia = esFecha(t.day) ? t.day : esInicio(t.start) ? t.start.slice(0, 10) : null;
return dia ? m(dia, hora, 'dia') : null;
}
export const momentosDe = m => (m ? [m, m.vence ? { ...m, ...m.vence, que: 'vence', vence: null } : null].filter(Boolean) : []);
export const msDe = (dia, hora) => { const [y, m, d] = dia.split('-').map(Number), [hh, mi] = hora.split(':').map(Number); return new Date(y, m - 1, d, hh, mi).getTime(); };
const minDelDia = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
const aMin = hhmm => { const m = /^(\d\d):(\d\d)$/.exec(String(hhmm || '')); return m ? +m[1] * 60 + +m[2] : null; };
const hora1 = h => h.replace(/^0(\d)/, '$1');
const ddmm = dia => dia.split('-').reverse().slice(0, 2).join('/');
const NOMBRE_MIN = { 10080: '7 días', 4320: '3 días', 1440: '1 día', 60: '1 hora', 15: '15 min' };
export function listaPerfil(perfil = []) {
const p = perfil.map(x => NOMBRE_MIN[x] || `${x} min`);
return p.length > 1 ? `${p.slice(0, -1).join(', ')} y ${p.at(-1)}` : p[0] || '';
}
export const YA_PASO = 'Su fecha ya pasó: no quedan avisos.';
export const HOY_PASO = hora => `Hoy ya pasó la hora de avisos (${hora1(hora)}): ponle hora fija si quieres que te avise.`;
export const MUY_PRONTO = 'Es muy pronto: ya no quedan avisos antes.';
export function textoAvisos(m, hoy, ahoraMs = null) {
if (!m) return '';
if (ahoraMs != null && !m.repite && msDe(m.dia, m.hora) <= ahoraMs) {
if (!m.vence || msDe(m.vence.dia, m.vence.hora) <= ahoraMs) return m.dia === hoy && m.que !== 'hora' ? HOY_PASO(m.hora) : YA_PASO;
return textoAvisos({ ...m, ...m.vence, que: 'vence', vence: null }, hoy, ahoraMs);
}
const quedan = (dia, hora) => (ahoraMs == null || m.repite ? m.perfil : m.perfil.filter(min => msDe(dia, hora) - min * 60000 > ahoraMs));
const lista = quedan(m.dia, m.hora), listaV = m.vence ? quedan(m.vence.dia, m.vence.hora) : null;
if (!lista.length && !listaV?.length) return MUY_PRONTO;
const h = hora1(m.hora);
const cuando = m.repite ? (m.que === 'hora' ? `de las ${h}, cada vez` : `de las ${h} de cada día que toca`)
: m.que === 'hora' ? `de las ${h}${m.dia === hoy ? '' : ` del ${ddmm(m.dia)}`}`
: m.que === 'vence' ? `de que venza (${ddmm(m.dia)} a las ${h})` : `de su día (${ddmm(m.dia)} a las ${h})`;
const fechaV = m.vence ? `de que venza (${ddmm(m.vence.dia)} a las ${hora1(m.vence.hora)})` : '';
if (!lista.length) return `Te aviso ${listaPerfil(listaV)} antes ${fechaV}.`;
const extra = !m.vence ? '' : listaV.join() === lista.join() ? ` y antes ${fechaV}` : ` y ${listaPerfil(listaV)} antes ${fechaV}`;
return `Te aviso ${listaPerfil(lista)} antes ${cuando}${extra}.`;
}
export function silencioDe(s = {}) {
const x = s.avisos?.silencio;
if (x && aMin(x.desde) !== null && aMin(x.hasta) !== null) return { desde: x.desde, hasta: x.hasta, propio: true };
return aMin(s.bedtime) !== null && aMin(s.wake) !== null ? { desde: s.bedtime, hasta: s.wake, propio: false } : null;
}
export const haySilencio = sil => !!sil && aMin(sil.desde) !== null && aMin(sil.hasta) !== null && sil.desde !== sil.hasta;
export const enSilencio = (ms, silencio) => enRato(minDelDia(ms), silencio);
function enRato(m, silencio) {
if (!haySilencio(silencio)) return false;
const a = aMin(silencio.desde), b = aMin(silencio.hasta);
return a < b ? m >= a && m < b : m >= a || m < b;
}
export const leerHora = v => { const x = String(v ?? '').slice(0, 5); return RE_HORA.test(x) && /^\d\d:\d\d(:\d\d)?$/.test(String(v)) ? x : null; };
const hhmm = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
export function notaHoraAvisos(s = {}, google = true) {
const antes = (aMin(horaAvisos(s)) + 1440 - 60) % 1440, sil = silencioDe(s), wake = aMin(s.wake);
const enSil = enRato(antes, sil), temprano = wake !== null && antes < wake;
if (!enSil && !temprano) return null;
const fin = Math.max(enSil ? aMin(sil.hasta) : -1, temprano ? wake : -1), sug = fin + 60 < 1440 ? hhmm(fin + 60) : null;
const suena = hora1(hhmm(antes)), porque = enSil && sil.propio && !temprano ? 'en tu rato de silencio' : 'antes de que despiertes';
const inicio = google ? `Google sonará a las ${suena}` : `El aviso de 1 hora sería a las ${suena}`;
return { suena, sugerida: sug, texto: `${inicio}, ${porque}${sug ? `: ¿mover la hora de avisos a ${hora1(sug)}?` : '.'}` };
}
const CUERPO = { hora: h => `A las ${hora1(h)}`, vence: () => 'Vence hoy', dia: () => 'Es para hoy' };
const FRASE = { hora: h => `a las ${hora1(h)}`, vence: () => 'vence hoy', dia: () => 'es para hoy' };
export function avisosAhora({ tareas = [], ahoraMs, dados = new Set(), silencio = null, ajustes = {} } = {}) {
if (enSilencio(ahoraMs, silencio)) return [];
const hoy = toDay(new Date(ahoraMs)), out = [];
for (const t of tareas) {
for (const m of momentosDe(momentoAviso(t, ajustes, hoy))) {
const ms = msDe(m.dia, m.hora), faltan = Math.ceil((ms - ahoraMs) / 60000);
if (faltan <= 0 || faltan > VENTANAS_APP[0]) continue;
const base = `${t.id}@${m.dia}T${m.hora}/`, ventana = faltan <= VENTANAS_APP[1] ? VENTANAS_APP[1] : VENTANAS_APP[0];
const clave = base + ventana;
if (dados.has(clave)) continue;
out.push({ clave, claves: VENTANAS_APP.filter(v => v >= ventana).map(v => base + v), id: t.id, titulo: t.title, cuerpo: CUERPO[m.que](m.hora), frase: FRASE[m.que](m.hora), ms, ventana });
}
}
return out.sort((a, b) => a.ms - b.ms);
}
export function juntarAvisos(lista = []) {
if (!lista.length) return null;
if (lista.length === 1) { const [a] = lista; return { titulo: a.titulo, cuerpo: a.cuerpo, texto: `${a.titulo} · ${a.cuerpo}`, ruta: `tarea=${encodeURIComponent(a.id)}`, tag: `midia-${a.id}` }; }
const cuerpo = lista.map(a => `${a.titulo} ${a.frase}`).join(', ');
return { titulo: `${lista.length} cosas pronto`, cuerpo, texto: `${lista.length} cosas pronto: ${cuerpo}`, ruta: 'semana', tag: 'midia-avisos' };
}
export function avisosVigentes(lista = [], tareas = new Map(), ajustes = {}, hoy) {
return lista.filter(a => momentosDe(momentoAviso(tareas.get(a.id), ajustes, hoy)).some(m => msDe(m.dia, m.hora) === a.ms));
}
export function cuandoTexto(m, hoy) {
const n = daysBetween(hoy, m.dia), h = hora1(m.hora);
const dia = n <= 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`;
return m.que === 'vence' ? `vence ${dia}` : m.que === 'hora' && n <= 1 ? `${dia} a las ${h}` : dia;
}
export function loImportante({ tareas = [], ahoraMs, dias = 7, ajustes = {} } = {}) {
const hoy = toDay(new Date(ahoraMs)), hasta = addDays(hoy, dias), proximas = [], pasadas = [], auto = new Map();
for (const t of tareas) {
const mano = t?.importante === true;
if (t?.importante === false || (!mano && !importanteEnVentana(t, hoy))) continue;
const [m0, mv] = momentosDe(momentoAviso(t, ajustes, hoy));
const m = m0 && mv && (m0.dia < hoy || msDe(m0.dia, m0.hora) <= ahoraMs) ? mv : m0;
if (!m) continue;
const ms = msDe(m.dia, m.hora);
if (m.dia < hoy) { if (m.que !== 'dia') pasadas.push({ tarea: t, ms }); continue; }
if (m.dia > hasta || (ms <= ahoraMs && m.que === 'hora')) continue;
const x = { tarea: t, ms, cuando: cuandoTexto(m, hoy) };
if (mano) proximas.push(x); else { if (!auto.has(m.dia)) auto.set(m.dia, []); auto.get(m.dia).push(x); }
}
const rango = x => rankOf(x.tarea, ajustes);
for (const l of auto.values()) proximas.push(...l.sort((a, b) => rango(a) - rango(b) || a.ms - b.ms).slice(0, 3));
const orden = (a, b) => a.ms - b.ms;
return { proximas: proximas.sort(orden), pasadas: pasadas.sort(orden) };
}
export const loQueViene = o => loImportante(o).proximas;
export function podarDados(dados = {}, ahoraMs) {
return Object.fromEntries(Object.entries(dados).filter(([, ms]) => Number.isFinite(ms) && ahoraMs - ms < 2 * 864e5));
}

import { addDays, weekday, isDay, diaCorto } from './tiempo.js';
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_C = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const NUM = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };
const N = `(\\d{1,2}(?!\\d)|(?:${Object.keys(NUM).join('|')})(?![a-z]))`;
const num = x => (x in NUM ? NUM[x] : Number(String(x).replace(',', '.')));
const RE_HORA = new RegExp(`(\\b(?:a|para|desde|como a) (?:las|la) |\\b)${N}(?:([:.h])(\\d{2}))?(?: y (media|cuarto))?(?: ?(?:([ap])\\.? ?m\\b\\.?|hrs\\b|horas\\b|h\\b))?(?: (?:de|en|por) la (manana|tarde|noche|madrugada)\\b)?`, 'g');
const T = '(\\d{1,2})(?![\\d/])(?::(\\d{2}))?(?: ?([ap])\\.? ?m\\b\\.?)?';
const RE_RANGO = new RegExp(`\\b((?:de|desde) (?:las? )?)?${T}(\\s?[-–]\\s?|\\s(?:a|hasta)\\s(?:las? )?)${T}(?: (?:de|en|por) la (manana|tarde|noche)\\b)?`, 'g');
const RE_TRAS_DIA = /^ (\d{1,2})(?![\d:/.,]\d)(?: y (media|cuarto))?(?=\s*(?:[,.;]|$))/;
const RE_PARTE = /\b(?:de|en|por) la (manana|tarde|noche|madrugada)\b/;
const RE_TEMPRANO = /\b(?:temprano|madrugar|despertar(?:me|se)?|levantar(?:me|se))\b/;
const RE_LLAMADA_CITA = /\b(?:llamar(?:le|la|lo|les)?|llamale|llamada|marcar(?:le)?|marcale|telefonear|junta|reunion|cita|meeting)\b/;
const RE_MEDIODIA = /\b(?:al |a )?medio ?dia\b/;
const RE_PASADO = /\b(?:para )?pasado manana\b/;
const RE_HOY = /\b(?:para )?(hoy|manana)\b/;
const RE_SEMANA = new RegExp(`\\b(?:para (?:el )?|el (?:proximo |siguiente )?|este (?:proximo )?)?(${DIAS.join('|')})(?: (?:que viene|proximo))?\\b`);
const RE_FECHA = /\b(?:para (?:el )?|el |del )?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/;
const RE_MES = new RegExp(`\\b(?:para (?:el )?|el |del )?(\\d{1,2}) de (${MESES.join('|')})(?: de (\\d{4}))?\\b`);
const RE_DIA_MES = /\b(?:para el|el|del) (\d{1,2})(?![\d:/.,])(?! ?(?:m|min|mins|minutos?|h|hrs?|horas?)\b)\b/;
const DETECTORES = [['pasado', RE_PASADO], ['hoy', RE_HOY], ['semana', RE_SEMANA], ['fecha', RE_FECHA], ['mes', RE_MES], ['diames', RE_DIA_MES]];
const RE_VENCE = /\b(?:(?:se )?vencen?|vencimiento|a mas tardar|fecha limite|antes|(?:se )?entrega(?:r|n)?|(para))\b/g;
const RE_ENTREGABLE = /\b(?:iep|reportes? de progreso|entregar|entrega)\b/;
const RELLENO = /^\s*(?:(?:del?|el|es|para|al?|dia)\s+)*$/;
const DE = '(?: de(?= \\S))?';
const NH = '(\\d{1,2}(?:[.,]5)?|un|una|dos|tres|cuatro)(?![a-z\\d])';
const RE_DUR = [
[new RegExp(`(?<!\\ben )\\b(?:de |entre )?${NH} ?(?:a|y|-|–) ?${NH} ?(?:h|hr|hrs|horas?)\\b${DE}`), m => Math.max(num(m[1]), num(m[2])) * 60],
[new RegExp(`(?<!\\ben )\\b(?:de |entre )?(\\d{1,3}) ?(?:a|y|-|–) ?(\\d{1,3}) ?(?:min|mins|minutos?)\\b${DE}`), m => Math.max(Number(m[1]), Number(m[2]))],
[new RegExp(`\\b(?:por |durante |de )?(?:una |1 )?hora y media\\b${DE}`), () => 90],
[new RegExp(`\\b(?:por |durante |de )?media hora\\b${DE}`), () => 30],
[new RegExp(`(?<!\\ben )\\b(?:por |durante |de )?(\\d{1,2}(?:[.,]5)?|un|una|dos|tres|cuatro)(?![a-z\\d]) ?(?:h|hr|hrs|horas?)\\b(?: y media| (\\d{1,2}) ?min(?:utos)?\\b)?${DE}`), m => num(m[1]) * 60 + (/media/.test(m[0]) ? 30 : Number(m[2] || 0))],
[new RegExp(`(?<!\\ben )\\b(?:por |durante |de )?(\\d{1,3}) ?(?:min|mins|minutos?)\\b${DE}`), m => Number(m[1])],
];
const TIPOS = [
['iep', /\biep\b/],
['reporte', /\breportes? de progreso\b/],
['llamada', /\b(?:llamar(?:le|la|lo|les)?|llamale|llamada|marcar(?:le)?|marcale|telefonear)\b/],
['reunion', /\b(?:junta|reunion|cita|meeting)\b/],
['edicion', /\b(?:editar|edicion|edita)\b/],
['entrega', /\b(?:entregar|entrega)\b/],
['estudio', /\b(?:leer|lectura|paper|articulo|estudiar)\b/],
];
const PALABRAS = {
estudios: /\b(?:doctorado|paper|uni|universidad|lectura|tesis|seminario|articulo)\b/g,
escuela: /\b(?:iep|alumn[oa]s?|estudiantes?|junta|clase|salon|escuela|maestr[oa]s?|directora?|reportes? de progreso)\b/g,
mdg: /\b(?:clientes?|clienta|boda|novi[oa]s?|quince|quinceanera|xv|sesion|video|fotos?|galeria|mdg|album)\b/g,
};
const AREA_DEL_TIPO = { iep: 'escuela', reporte: 'escuela', estudio: 'estudios', entrega: 'estudios', edicion: 'mdg' };
const SOBRA = /^[\s,;:.\-–]+|(?:[\s,;:\-–]|(?<=\s|^)(?:a|al|el|la|las|para|de|del|en|por|y|con))+$/gi;
const PREP_INICIAL = /^(?:(?:a|al|de|del|en|para|por|con|y)\s+)+/i;
export const plano = s => s.split('').map(c => { const l = c.toLowerCase(); return l.length === 1 ? l.normalize('NFD')[0] : c; }).join('');
export function interpretar(texto, { hoy, ahoraMin = null, ignorar = new Set(), meridiano = null, fechaAlterna = false } = {}) {
const orig = String(texto ?? '').replace(/\s+/g, ' ').trim();
const todo = plano(orig);
let p = todo;
const quitar = [];
const ocultar = (i, f) => { p = p.slice(0, i) + ' '.repeat(f - i) + p.slice(f); };
const tapar = (m, i = m.index) => { quitar.push([i, i + m[0].length]); ocultar(i, i + m[0].length); };
const r = { titulo: orig, kind: null, area: null, day: null, hora: null, durationMin: null, vence: null, alterna: null };
const y0 = Number(String(hoy).slice(0, 4));
const leerFecha = (mes, d, a) => { let x = fecha(a ?? y0, mes, d); if (x && !a && x < hoy) x = fecha(y0 + 1, mes, d); return x; };
const diaDe = (tipo, m) => {
if (tipo === 'pasado') return { dia: addDays(hoy, 2) };
if (tipo === 'hoy') return { dia: m[1] === 'hoy' ? hoy : addDays(hoy, 1) };
if (tipo === 'semana') return { dia: addDays(hoy, ((DIAS.indexOf(m[1]) + 1 - weekday(hoy) + 7) % 7) || 7) };
if (tipo === 'fecha') {
const a = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : null;
const us = leerFecha(Number(m[1]), Number(m[2]), a), otra = leerFecha(Number(m[2]), Number(m[1]), a);
if (!us || !otra || us === otra) return { dia: us || otra };
return fechaAlterna ? { dia: otra, alt: us } : { dia: us, alt: otra };
}
if (tipo === 'mes') return { dia: leerFecha(MESES.indexOf(m[2]) + 1, Number(m[1]), m[3] ? Number(m[3]) : null) };
const d = Number(m[1]), [y, mo] = hoy.split('-').map(Number);
return { dia: (d >= Number(hoy.slice(8)) && fecha(y, mo, d)) || fecha(mo === 12 ? y + 1 : y, mo === 12 ? 1 : mo + 1, d) };
};
const entregable = RE_ENTREGABLE.test(todo);
for (const k of todo.matchAll(RE_VENCE)) {
if (k[1] && !entregable) continue;
const desde = k.index + k[0].length, resto = p.slice(desde);
let hallado = null;
for (const [tipo, re] of DETECTORES) {
const m = re.exec(resto);
if (!m || !RELLENO.test(resto.slice(0, m.index))) continue;
const f = diaDe(tipo, m);
if (f.dia) hallado = { ...f, fin: desde + m.index + m[0].length };
break;
}
if (!hallado) continue;
if (ignorar.has('vence')) ocultar(k.index, hallado.fin);
else { r.vence = hallado.dia; r.alterna = hallado.alt || null; quitar.push([k.index, hallado.fin]); ocultar(k.index, hallado.fin); }
break;
}
let durRango = null;
if (!ignorar.has('cuando')) {
const temprano = RE_TEMPRANO.test(todo), llamadaOCita = RE_LLAMADA_CITA.test(todo);
const adivinar = (h, n) => {
if (h === 0 || h > 12 || /^0/.test(n)) return [h, false];
if (temprano) return [h, false];
return [h <= 5 || (h <= 7 && llamadaOCita) ? h + 12 : h, true];
};
const a12 = (h, ap) => (ap === 'p' ? (h % 12) + 12 : h % 12);
let ambigua = false, h = null, mi = 0;
for (const m of p.matchAll(RE_RANGO)) {
const [, pre, h1, m1, ap1, sep, h2, m2, ap2, parte] = m;
const explicito = !!(ap1 || ap2 || m1 || m2 || parte);
const raya = /[-–]/.test(sep);
const finOk = /^\s*(?:$|[,.;]|(?:hoy|manana|pasado|el|este|para|en|por|con)\b)/.test(p.slice(m.index + m[0].length));
if (raya ? !(explicito || pre) : !(pre ? explicito || /las? $/.test(pre) || /las? $/.test(sep) || finOk : ap1 || m1)) continue;
let a = Number(h1), b = Number(h2), amb = false;
const ma = Number(m1 || 0), mb = Number(m2 || 0);
if ((ap1 && (a < 1 || a > 12)) || (ap2 && (b < 1 || b > 12)) || a > 23 || b > 23 || ma > 59 || mb > 59) continue;
if (ap2) b = a12(b, ap2); else if (parte && b < 12 && parte !== 'manana') b += 12;
if (ap1) a = a12(a, ap1);
else if (ap2 || parte) { a = (a % 12) + (b >= 12 ? 12 : 0); if (a * 60 + ma >= b * 60 + mb) a = (a + 12) % 24; }
else if (!m1) [a, amb] = adivinar(a, h1);
if (!ap2 && !parte && b * 60 + mb <= a * 60 + ma && b < 12) b += 12;
const dur = b * 60 + mb - (a * 60 + ma);
if (dur < 5 || dur > 600) continue;
h = a; mi = ma; ambigua = amb; durRango = dur;
tapar(m); break;
}
if (h === null) for (const m of p.matchAll(RE_HORA)) {
const [, pre, n, sep, mm, fr, ap, parte0] = m;
if (!(pre || sep === ':' || ap)) continue;
h = num(n); mi = mm ? Number(mm) : fr === 'media' ? 30 : fr === 'cuarto' ? 15 : 0;
let parte = parte0;
if (!parte && !ap && h <= 12) { const x = RE_PARTE.exec(p.slice(0, m.index) + ' '.repeat(m[0].length) + p.slice(m.index + m[0].length)); if (x) { parte = x[1]; tapar(x); } }
if (ap) h = a12(h, ap);
else if (parte) h = (parte === 'tarde' || parte === 'noche') && h < 12 ? h + 12 : parte === 'madrugada' && h === 12 ? 0 : h;
else if (!mm) [h, ambigua] = adivinar(h, n);
if (h > 23 || mi > 59) { h = null; continue; }
tapar(m); break;
}
if (h === null) { const m = RE_MEDIODIA.exec(p); if (m) { h = 12; mi = 0; tapar(m); } }
let dia = null;
for (const [tipo, re] of DETECTORES) {
const m = re.exec(p);
if (!m) continue;
if (tipo === 'hoy' && RE_PARTE.test(p.slice(Math.max(0, m.index - 7), m.index + m[0].length))) continue;
const f = diaDe(tipo, m);
if (f.dia) {
dia = f.dia; if (f.alt) r.alterna = f.alt;
tapar(m);
const fin = m.index + m[0].length, x = h === null && RE_TRAS_DIA.exec(p.slice(fin));
if (x && Number(x[1]) >= 1 && Number(x[1]) <= 23) { [h, ambigua] = adivinar(Number(x[1]), x[1]); mi = x[2] === 'media' ? 30 : x[2] === 'cuarto' ? 15 : 0; tapar(x, fin); }
}
break;
}
if (h !== null) {
if (meridiano === 'am' || meridiano === 'pm') { h = (h % 12) + (meridiano === 'pm' ? 12 : 0); ambigua = false; }
if (!dia && r.vence) dia = r.vence;
if (!dia && ahoraMin != null && h * 60 + mi <= ahoraMin) {
if (ambigua && h < 12 && (h + 12) * 60 + mi > ahoraMin) h += 12; else dia = addDays(hoy, 1);
}
r.hora = `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
dia ||= hoy;
}
r.day = dia;
}
if (!ignorar.has('dur')) {
if (durRango) r.durationMin = durRango;
else for (const [re, f] of RE_DUR) {
const m = re.exec(p);
if (!m) continue;
const min = Math.round(f(m));
if (min >= 1 && min <= 600) { r.durationMin = min; tapar(m); }
break;
}
}
if (!ignorar.has('kind')) r.kind = TIPOS.find(([, re]) => re.test(todo))?.[0] || null;
if (!ignorar.has('area')) {
const pts = Object.entries(PALABRAS).map(([a, re]) => { const ms = [...todo.matchAll(re)]; return [a, ms.length, ms[0]?.index ?? Infinity]; });
const max = Math.max(...pts.map(x => x[1]));
const empate = pts.filter(x => x[1] === max && max > 0);
r.area = (empate.find(x => x[0] === AREA_DEL_TIPO[r.kind]) || empate.sort((a, b) => a[2] - b[2])[0])?.[0] || AREA_DEL_TIPO[r.kind] || null;
}
let t = orig;
quitar.sort((x, y) => y[0] - x[0]);
for (const [a, b] of quitar) t = t.slice(0, a) + ' ' + t.slice(b);
if (quitar.length) {
t = t.replace(/\s+/g, ' ').replace(SOBRA, '').replace(/\s+([,.;:])/g, '$1').trim();
if (quitar.at(-1)[0] === 0 && PREP_INICIAL.test(t) && t.replace(PREP_INICIAL, '')) t = t.replace(PREP_INICIAL, '');
}
r.titulo = t ? t[0].toUpperCase() + t.slice(1) : orig;
return r;
}
export const ofreceSinFecha = r => !r.day && !r.hora && !r.vence && (r.durationMin || 0) >= 90;
export function tareaDeCaptura(r, hoy, { sinFecha = false } = {}) {
const kind = r.kind || 'otro', day = sinFecha && ofreceSinFecha(r) ? null : r.day || hoy;
return { title: r.titulo, area: r.area || 'personal', kind, day, start: r.hora ? `${day}T${r.hora}` : null, fixed: !!r.hora,
dueDate: r.vence || (kind === 'entrega' && r.day ? r.day : null), ...(r.durationMin ? { durationMin: r.durationMin } : {}) };
}
function fecha(y, m, d) {
const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
return isDay(s) && new Date(y, m - 1, d).getDate() === d ? s : null;
}
const diaConMes = (day, hoy) => (day < hoy || day >= addDays(hoy, 7) ? `${diaCorto(day)} ${MESES_C[Number(day.slice(5, 7)) - 1]}` : diaCorto(day));
export function textoCuando(day, hora, hoy) {
const d = day === hoy ? 'Hoy' : day === addDays(hoy, 1) ? 'Mañana' : day === addDays(hoy, 2) ? 'Pasado mañana' : diaConMes(day, hoy).replace(/^./, c => c.toUpperCase());
return hora ? `${d} ${hora}` : d;
}
export const textoVence = (day, hoy) => `Vence: ${day === hoy ? 'hoy' : day === addDays(hoy, 1) ? 'mañana' : diaConMes(day, hoy)}`;
export const textoFecha = day => `${Number(day.slice(8))} de ${MESES[Number(day.slice(5, 7)) - 1]}`;

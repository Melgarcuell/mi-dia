export const CAMPOS_COMPARTIR = Object.freeze(['titulo', 'texto', 'enlace']);
const MAX = 500;
const MAX_TITULO = 120;
const RE_ENLACE = /\bhttps?:\/\/[^\s<>"]+/gi;
const letras = s => Array.from(s);
const enlacesDe = s => [...new Set(String(s).match(RE_ENLACE) || [])];
function sinCortarEnlaces(texto, max = MAX) {
if (letras(texto).length <= max) return texto;
const enlaces = enlacesDe(texto), resto = texto.replace(RE_ENLACE, ' ').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
const pie = enlaces.join('\n'), cabe = Math.max(0, max - (pie ? letras(pie).length + 1 : 0));
return [letras(resto).slice(0, cabe).join('').trim(), pie].filter(Boolean).join('\n');
}
export function leerCompartido(search) {
let p;
try { p = new URLSearchParams(String(search || '')); } catch { return null; }
if (!CAMPOS_COMPARTIR.some(k => p.has(k))) return null;
const partes = [];
for (const k of CAMPOS_COMPARTIR) {
const v = String(p.get(k) || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
if (!v || partes.some(x => x.includes(v))) continue;
for (let i = partes.length - 1; i >= 0; i--) if (v.includes(partes[i])) partes.splice(i, 1);
partes.push(v);
}
return sinCortarEnlaces(partes.join('\n'));
}
export function partirCompartido(texto) {
const s = String(texto || '').trim(), enlaces = enlacesDe(s);
const lineas = s.split('\n').map(l => l.replace(RE_ENLACE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–—:·|]+|[\s\-–—:·|]+$/g, '')).filter(Boolean);
const primera = lineas[0] || '';
const titulo = letras(primera).length > MAX_TITULO ? letras(primera).slice(0, MAX_TITULO - 1).join('').trim() + '…' : primera;
const resto = [...(titulo !== primera ? [primera] : []), ...lineas.slice(1)];
const notas = sinCortarEnlaces([...resto, ...enlaces].join('\n'));
return { titulo: titulo || (enlaces.length ? 'Revisar el enlace' : ''), notas };
}

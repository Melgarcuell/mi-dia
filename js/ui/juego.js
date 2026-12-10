import { festejar } from './componentes/festejo.js';
import { festejarLogro, varianteDeInsignia, cerrarFestejo } from './componentes/logro-anim.js';
import { sonar } from '../plataforma/sonidos.js';
import { computeLogros, newlyEarned, levelUps, pointsForTask } from '../core/logros.js';
import { isDayComplete } from '../core/planner.js';
import { nombreArea } from './componentes/tarea.js';
import { h, devolverFoco, movimientoReducido } from './dom.js';
import { hojaAbierta } from './componentes/hoja.js';
import { unToque, tituloCorto } from './toques.js';
let cola = Promise.resolve();
let recientes = [], ultimaVez = 0;
function hoy(store) { return store.diaDe(store.ahora()); }
export function prepararLogros(store) {
const st = store.getState();
const faltanInsignias = !Array.isArray(st.settings.logrosVistos);
const faltanNiveles = !st.settings.nivelesVistos || typeof st.settings.nivelesVistos !== 'object';
if (!faltanInsignias && !faltanNiveles) return;
const l = computeLogros(st, hoy(store));
const cambio = {};
if (faltanInsignias) cambio.logrosVistos = l.badges.filter(b => b.earned).map(b => b.id);
if (faltanNiveles) cambio.nivelesVistos = Object.fromEntries(Object.entries(l.areas).map(([k, a]) => [k, a.level]));
store.updateSettings(cambio);
}
function marcarVisto(store, { insignia, area, nivel }) {
const s = store.getState().settings;
if (insignia) {
const v = new Set(s.logrosVistos || []);
if (v.has(insignia)) return null;
store.updateSettings({ logrosVistos: [...v, insignia] });
return () => store.updateSettings({ logrosVistos: (store.getState().settings.logrosVistos || []).filter(x => x !== insignia) });
}
const antes = { ...(s.nivelesVistos || {}) };
if ((antes[area] || 1) >= nivel) return null;
store.updateSettings({ nivelesVistos: { ...antes, [area]: nivel } });
return () => store.updateSettings({ nivelesVistos: { ...(store.getState().settings.nivelesVistos || {}), [area]: antes[area] || 1 } });
}
function puntosFlotan(rect, n) {
if (!n || movimientoReducido()) return;
const r = rect && rect.width ? rect : { left: innerWidth / 2 - 40, top: innerHeight / 2, width: 80 };
const p = h('div', { class: 'puntos-flota', text: `+${n}`, 'aria-hidden': 'true', style: { left: `${r.left + r.width / 2}px`, top: `${r.top - 8}px` } });
document.body.append(p);
setTimeout(() => p.remove(), 1100);
}
export function terminarTarea(ctx, id, boton, opc = {}) {
const { store } = ctx;
if (!unToque('hecho')) { if (boton) boton.disabled = false; return false; }
const rect = boton?.getBoundingClientRect?.();
prepararLogros(store);
const dia = hoy(store);
const antesL = computeLogros(store.getState(), dia);
festejar(boton);
sonar('hecho');
const antes = store.completeTask(id);
if (!antes) return;
opc.alCerrar?.();
setTimeout(() => { if (document.activeElement === document.body) devolverFoco(null); }, 0);
const st = store.getState();
const hecha = st.tasks.get(antes.recurrence ? `${id}_${dia}` : id);
const pts = hecha ? pointsForTask(hecha, st.settings) : 0;
puntosFlotan(rect, pts);
const racha = st.stats.streak?.current || 0;
if (Date.now() - ultimaVez > 8000) recientes = [];
const turno = { cancelado: false, desmarcar: [] };
recientes.push({ antes, pts, turno }); ultimaVez = Date.now();
const lote = recientes.slice();
const total = lote.reduce((n, x) => n + x.pts, 0);
const deshacer = () => {
recientes = [];
cerrarFestejo();
for (const x of [...lote].reverse()) { x.turno.cancelado = true; x.turno.desmarcar.reverse().forEach(f => f()); x.turno.desmarcar = []; }
setTimeout(() => { if (document.activeElement === document.body) devolverFoco(null); }, 0);
const snaps = lote.map(x => x.antes);
if (typeof store.undoMany === 'function') store.undoMany(snaps);
else snaps.slice().reverse().forEach(a => store.undoComplete(a));
};
const despuesL = computeLogros(st, dia);
const diaCompleto = isDayComplete(st, dia);
const bono = Math.max(0, (despuesL.today.bonus || 0) - (antesL.today.bonus || 0));
const cual = `Listo: ${tituloCorto(antes.title, 28)} · `;
const texto = lote.length > 1 ? `${lote.length} hechas · +${total + bono}` : !pts && !bono ? cual.slice(0, -3) : cual + (bono ? `+${pts} y +${bono} por día completo` : racha > 1 ? `+${pts} · Racha: ${racha} días` : `+${pts} puntos`);
ctx.avisar(texto, { accion: lote.length > 1 ? `Deshacer ${lote.length}` : 'Deshacer', alAccion: deshacer, ms: 5000 });
const niveles = levelUps(antesL, despuesL);
const nuevas = newlyEarned(antesL, despuesL);
const sigueValiendo = () => !turno.cancelado && store.getState().tasks.get(hecha?.id)?.status === 'hecha';
const pasos = [
...niveles.map(n => () => {
const quitar = marcarVisto(store, { area: n.area, nivel: n.level });
if (!quitar) return;
turno.desmarcar.push(quitar);
return festejarNivel(n);
}),
...nuevas.map(b => () => {
const quitar = marcarVisto(store, { insignia: b.id });
if (!quitar) return;
turno.desmarcar.push(quitar);
return festejarLogro({ id: b.id, name: b.name, desc: b.desc, icon: b.icon, variante: varianteDeInsignia(despuesL.badges, b.id) });
}),
];
const esperarCalma = () => new Promise(r => { const ver = () => (hojaAbierta() ? setTimeout(ver, 600) : r()); setTimeout(ver, 900); });
const enCola = f => { cola = cola.then(f).catch(e => console.warn('festejo', e)); };
if (pasos.length) enCola(() => esperarCalma().then(() => pasos.reduce((p, f) => p.then(() => (sigueValiendo() ? f() : null)), Promise.resolve())));
if (diaCompleto) {
enCola(() => esperarCalma().then(async () => {
if (!sigueValiendo() || !isDayComplete(store.getState(), dia)) return;
if (store.getState().settings.ultimoResumen === dia) return;
const { abrirResumen } = await import('../pantallas/resumen-dia.js');
abrirResumen(ctx, dia);
}));
}
}
export function revisarPendientes(ctx) {
const { store } = ctx;
if (hojaAbierta() || document.querySelector('.logro-capa')) return;
prepararLogros(store);
const st = store.getState(), now = store.ahora(), dia = hoy(store);
const l = computeLogros(st, dia);
const vistos = new Set(st.settings.logrosVistos || []);
const nivVistos = st.settings.nivelesVistos || {};
const sinVer = l.badges.filter(b => b.earned && !vistos.has(b.id));
const nivelesSinVer = Object.entries(l.areas).filter(([k, a]) => a.level > (nivVistos[k] || 1)).map(([area, a]) => ({ area, level: a.level }));
if (sinVer.length || nivelesSinVer.length) {
enColaGlobal(() => [
...nivelesSinVer.map(n => () => (marcarVisto(store, { area: n.area, nivel: n.level }) ? festejarNivel(n) : null)),
...sinVer.map(b => () => (marcarVisto(store, { insignia: b.id }) ? festejarLogro({ id: b.id, name: b.name, desc: b.desc, icon: b.icon, variante: varianteDeInsignia(l.badges, b.id) }) : null)),
].reduce((p, f) => p.then(f), Promise.resolve()));
return;
}
const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
const { bedtime = '21:30', wake = '06:30' } = st.settings;
const ultimoResumen = st.settings.ultimoResumen && st.settings.ultimoResumen <= dia ? st.settings.ultimoResumen : null;
const hechasEn = d => [...st.tasks.values()].filter(t => t.status === 'hecha' && t.doneAt && store.hoyDe(new Date(t.doneAt)) === d).length;
const unaHoraAntes = restarHora(bedtime, 60);
const ofrecer = (d, texto) => {
const clave = `${d}|${texto}`;
if (ofrecidos.has(clave)) return;
if (document.querySelector('.avisos .aviso.visible button')) return;
ofrecidos.add(clave);
ctx.avisar(texto, { accion: 'Ver', ms: 12000, alAccion: async () => { const { abrirResumen } = await import('../pantallas/resumen-dia.js'); abrirResumen(ctx, d); } });
};
if (hm >= unaHoraAntes && ultimoResumen !== dia && hechasEn(dia) > 0) ofrecer(dia, 'Tu día está listo');
else if (hm >= wake && hm < '12:00') {
const ayer = store.sumarDias(dia, -1), n = hechasEn(ayer);
if ((!ultimoResumen || ultimoResumen < ayer) && n > 0) ofrecer(ayer, `Ayer hiciste ${n === 1 ? '1 tarea' : n + ' tareas'}`);
}
}
const ofrecidos = new Set();
function festejarNivel(n) {
return festejarLogro({ id: `nivel-${n.area}-${n.level}`, titulo: 'Subiste de nivel', name: `${nombreArea(n.area)}: nivel ${n.level}`, desc: 'Sigue así, a tu ritmo.', icon: n.area, sonido: 'nivel' });
}
function enColaGlobal(f) { cola = cola.then(f).catch(e => console.warn('festejo', e)); }
function restarHora(hhmm, min) {
const [h, m] = hhmm.split(':').map(Number);
const t = ((h * 60 + m - min) % 1440 + 1440) % 1440;
return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

import { h, icono } from '../../ui/dom.js';
import { rutinasDeHoy, cuentaDormir, ventanasDeHoy, diasDescansoDe, esDiaDescanso, ajustarHorario, notaHorario } from '../../core/personal.js';
import { duracion } from '../../ui/componentes/tarea.js';
import { terminarTarea } from '../../ui/juego.js';
import { abrirFormulario } from '../tarea-hoja.js';
const DIAS = [[1, 'L', 'lunes'], [2, 'M', 'martes'], [3, 'X', 'miércoles'], [4, 'J', 'jueves'], [5, 'V', 'viernes'], [6, 'S', 'sábado'], [7, 'D', 'domingo']];
const ESTADO = { pendiente: 'Pendiente', en_curso: 'En curso', hecha: 'Hecha', saltada: 'Hoy no' };
function filaRutina(ctx, x, siguiente, abrir) {
const t = x.tarea, hecha = x.estado === 'hecha', pendiente = x.estado === 'pendiente' || x.estado === 'en_curso';
const meta = [siguiente ? 'Sigue' : ESTADO[x.estado], x.hora && `a las ${x.hora}`, duracion(t.durationMin), x.patron].filter(Boolean).join(' · ');
const fila = h('button', { type: 'button', class: 'fila-tarea' + (hecha ? ' hecha' : '') + (siguiente ? ' cerca' : ''), dataset: { area: t.area }, onclick: () => abrir(t) },
h('span', { class: 'mosaico' }, icono(hecha ? 'check' : 'rutina')),
h('span', { class: 'txt' }, h('span', { class: 'titulo', text: t.title }), h('span', { class: 'meta', text: meta })),
icono('flecha', 'ico suave'));
if (!pendiente) return fila;
return h('div', { class: 'rutina-fila' }, fila,
h('button', { type: 'button', class: 'btn btn-tinta btn-chico', 'aria-label': `Hecho: ${t.title}`, onclick: e => {
const b = e.currentTarget; if (b.disabled) return; b.disabled = true; terminarTarea(ctx, t.id, b);
} }, icono('check'), 'Hecho'));
}
function abrirHorario(ctx) {
const { store } = ctx;
const s = store.getState().settings;
const campo = (valor, extra) => { const x = h('input', { type: 'time', class: 'entrada entrada-grande', required: true, oninput: revisar, ...extra }); x.value = valor; return x; };
const dormir = campo(s.bedtime || '21:30', { autofocus: true });
const despertar = campo(s.wake || '06:30');
const nota = h('p', { class: 'nota-ajuste', role: 'note', 'aria-live': 'polite', hidden: true });
function revisar() {
const r = dormir.value && despertar.value ? ajustarHorario(s, { bedtime: dormir.value, wake: despertar.value }) : null;
nota.textContent = !r ? '' : !r.ok ? r.error : notaHorario(r);
nota.hidden = !nota.textContent;
}
const guardar = () => {
const b = dormir.value, w = despertar.value;
if (!b) { dormir.focus(); ctx.avisar('Escribe a qué hora te duermes'); return; }
if (!w) { despertar.focus(); ctx.avisar('Escribe a qué hora te despiertas'); return; }
if (b === s.bedtime && w === s.wake) { hoja.cerrar(); return; }
const r = ajustarHorario(s, { bedtime: b, wake: w });
if (!r.ok) { revisar(); dormir.focus(); ctx.avisar(r.error); return; }
const antes = { bedtime: s.bedtime, wake: s.wake, blocks: s.blocks, bloquesApretados: s.bloquesApretados === true };
hoja.cerrar();
store.updateSettings(r.patch);
const extra = r.notas.length ? ` · ${r.notas.join(' · ')}` : '';
ctx.avisar(`Dormir ${b} · despertar ${w}${extra}`, { accion: 'Deshacer', ms: r.notas.length ? 10000 : 8000, alAccion: () => { store.updateSettings(antes); ctx.avisar('Volvió tu horario de antes'); } });
};
[dormir, despertar].forEach(x => x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); guardar(); } }));
const hoja = ctx.abrirHoja({
titulo: 'Tu hora de dormir',
cuerpo: [
h('div', { class: 'dos' },
h('label', { class: 'campo' }, h('span', { text: 'Me duermo' }), dormir),
h('label', { class: 'campo' }, h('span', { text: 'Me despierto' }), despertar)),
nota,
h('p', { class: 'suave panel-nota', text: 'Después de esta hora no te pongo nada en el día.' }),
],
pie: [h('button', { type: 'button', class: 'btn', onclick: () => hoja.cerrar() }, 'Cancelar'),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: guardar }, 'Guardar')],
});
revisar();
}
export function secciones(ctx, st, hoy, { area, abrir, seccion, pendientes, ahora }) {
const { store } = ctx;
const s = st.settings;
const r = rutinasDeHoy(st, hoy, { area });
const vistas = new Set(r.todas.map(x => x.tarea.id));
const rutina = seccion('Rutina', 'sec-rutina',
r.todas.length ? [
h('p', { class: 'grupo-meta rutina-resumen' }, h('b', { text: `${r.hechas} de ${r.todas.length} hechas hoy` }),
r.siguiente ? ` · Sigue: ${r.siguiente.tarea.title}${r.siguiente.hora ? ' a las ' + r.siguiente.hora : ''}` : r.hechas === r.todas.length ? ' · ¡Lista por hoy!' : ''),
h('div', { class: 'pila' }, r.todas.map(x => filaRutina(ctx, x, x === r.siguiente, abrir)))]
: h('p', { class: 'suave', text: 'No hay rutinas para hoy.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirFormulario(ctx, { area, kind: 'rutina' }) }, icono('mas'), 'Agregar rutina'));
const c = cuentaDormir(s, ahora);
const dormir = seccion('Dormir', 'sec-dormir',
h('div', { class: 'tarjeta-dormir', dataset: { area } },
h('div', { class: 'horas-dormir' },
h('p', { class: 'hora-grande' }, h('span', { text: 'Dormir' }), h('b', { text: c.dormir })),
h('p', { class: 'hora-grande' }, h('span', { text: 'Despertar' }), h('b', { text: c.despertar }))),
h('p', { class: 'cuenta-dormir' + (c.descansando ? ' descansando' : '') }, icono(c.descansando ? 'luna' : 'reloj'), c.texto)),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => abrirHorario(ctx) }, icono('luna'), 'Cambiar horario'));
const ventanas = ventanasDeHoy(s, hoy, ahora);
const libres = diasDescansoDe(s);
const hoyLibre = esDiaDescanso(s, hoy);
const descanso = seccion('Descanso', 'sec-descanso',
hoyLibre ? h('p', { class: 'aviso-descanso', dataset: { area } }, icono('luna'), 'Hoy es día de descanso') : null,
h('h3', { class: 'panel-sub', text: 'Horarios protegidos de hoy' }),
ventanas.length ? h('ul', { class: 'lista-ventanas', dataset: { area } }, ventanas.map(w => h('li', { class: w.ahora ? 'ahora' : null },
h('b', { text: w.nombre || 'Rato protegido' }), ` · ${w.inicio} a ${w.fin}${w.cruza ? ' (del día siguiente)' : ''}`, w.ahora ? h('span', { class: 'chip-ahora', text: 'Ahora' }) : null)))
: h('p', { class: 'suave', text: 'Hoy no tienes horarios protegidos.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => ctx.navegar('ajustes/protegidos') }, icono('lapiz'), 'Editar horarios protegidos'),
h('h3', { class: 'panel-sub', text: 'Días de descanso' }),
h('p', { text: libres.length ? DIAS.filter(([n]) => libres.includes(n)).map(d => d[2]).join(', ').replace(/^./, c => c.toUpperCase()) : 'Ninguno por ahora.' }),
h('button', { type: 'button', class: 'btn btn-chico btn-agregar-sec', onclick: () => ctx.navegar('ajustes/descanso') }, icono('luna'), 'Cambiar días de descanso'),
h('p', { class: 'suave panel-nota', text: 'En tus días de descanso solo te propongo lo personal y lo que tiene hora.' }));
return [rutina, dormir, descanso, ...pendientes({ excluir: vistas, titulo: 'Otras cosas de Personal' })];
}
secciones.firma = (st, ahora) => cuentaDormir(st.settings, ahora).texto;

import { h, icono, devolverFoco } from '../ui/dom.js';
import { permiso, pedirPermiso } from '../plataforma/avisos.js';
import { silencioDe, haySilencio, horaAvisos, HORA_AVISOS, notaHoraAvisos, leerHora } from '../core/avisos.js';
import { estadoSync, areasQueSuben } from '../sync/conexion.js';
import { AREAS, AREA_LABELS } from '../core/modelo.js';
import { fijasQueNoSonaran, TEXTO_SIN_GOOGLE } from '../core/ajustes.js';
const TEXTO_PERMISO = {
granted: 'Notificaciones: activas. Mientras la app está en pantalla, el aviso también sale como notificación del teléfono (puede sonar o vibrar, y se queda en la barra de avisos).',
denied: 'El teléfono tiene bloqueadas las notificaciones de Mi Día. No pude comprobar el camino en tu teléfono; suele ser uno de estos: en Chrome, ⋮ → Configuración del sitio (o Información del sitio) → Notificaciones; o en Ajustes de Android → Apps → Mi Día → Notificaciones. Mientras, te aviso dentro de la app.',
default: 'Opcional: con permiso, el aviso que te doy con la app en pantalla también sale como notificación del teléfono (puede sonar o vibrar). Sin él, te aviso dentro de la app igual.',
no: 'Este navegador no muestra notificaciones. Te aviso dentro de la app mientras la tienes en pantalla.',
};
export function seccionAvisos(ctx, seccionId, repintar) {
const { store } = ctx;
const s = store.getState().settings;
const av = s.avisos || {};
const set = patch => store.updateSettings({ avisos: { ...(store.getState().settings.avisos || {}), ...patch } });
const p = permiso();
const sil = silencioDe(s) || { desde: '21:30', hasta: '06:30', propio: false };
const google = !!estadoSync().conectado;
const noSuben = AREAS.filter(a => !areasQueSuben(s.sync).includes(a)).map(a => AREA_LABELS[a]);
const hora = (etq, valor, alCambiar, id) => h('label', { class: 'campo' }, h('span', { text: etq }),
h('input', { type: 'time', class: 'entrada', value: valor, id, onchange: e => {
const v = leerHora(e.target.value);
if (v) { alCambiar(v); return; }
if (e.target.value) ctx.avisar('Esa hora no la entendí. Prueba otra vez.');
e.target.value = valor;
} }));
const nota = notaHoraAvisos(s, google);
const mover = nota?.sugerida ? h('button', { type: 'button', class: 'btn btn-chico', onclick: () => {
set({ hora: nota.sugerida });
ctx.avisar(`Listo: la hora de avisos es ${nota.sugerida.replace(/^0/, '')}`);
devolverFoco(document.getElementById('hora-avisos'));
} }, icono('reloj'), `Mover a ${nota.sugerida.replace(/^0/, '')}`) : null;
const activar = h('button', { type: 'button', class: 'btn btn-tinta btn-ancho', onclick: async e => {
e.currentTarget.disabled = true;
const r = await pedirPermiso();
ctx.avisar(r === 'granted' ? 'Listo: con la app en pantalla, el aviso también sale como notificación' : 'Sin permiso te aviso dentro de la app. Puedes cambiarlo cuando quieras.', { ms: 6000 });
repintar();
} }, icono('campana'), 'Activar avisos');
const interruptor = (texto, valor, alCambiar) => h('label', { class: 'interruptor' }, h('input', { type: 'checkbox', checked: valor, onchange: e => alCambiar(e.target.checked) }), h('span', { text: texto }));
const fijas = google ? 0 : fijasQueNoSonaran(store.getState(), store.ahora());
return seccionId('tit-avisos', 'Avisos',
h('p', { text: 'Lo importante (la estrella) te avisa antes. El formulario de cada tarea dice cuándo.' }),
fijas ? h('p', { class: 'nota-ajuste', role: 'note', text: `${TEXTO_SIN_GOOGLE} (${fijas === 1 ? 'tienes 1 cosa' : `tienes ${fijas} cosas`} con hora hoy).` }) : null,
fijas ? null : h('p', { class: google ? 'suave' : 'nota-ajuste', role: google ? null : 'note',
text: google ? 'Con la app cerrada, solo llegan los recordatorios de Google Calendar (calendario "Mi Día"). Suenan como diga la app de Google Calendar del teléfono.'
: 'Con la app cerrada solo llegan los recordatorios de Google Calendar, y para eso hace falta conectar Google (arriba). Sin Google no te llega nada con la app cerrada.' }),
interruptor('Avisarme con la app en pantalla', av.app !== false, v => set({ app: v })),
h('p', { class: 'suave', role: 'status', text: TEXTO_PERMISO[p] || TEXTO_PERMISO.no }),
p === 'default' ? activar : null,
hora('Hora de avisos del día', horaAvisos(s), v => set({ hora: v }), 'hora-avisos'),
nota ? h('p', { class: 'nota-ajuste', role: 'note', text: nota.texto }) : null,
mover,
noSuben.length ? interruptor(`Avisos de ${noSuben.join(' y ')} en Google (sin nombres)`, av.sinNombre !== false, v => set({ sinNombre: v })) : null,
noSuben.length ? h('p', { class: 'suave', text: `Pone en "Mi Día" solo un aviso sin nombres ni notas (como "Escuela: IEP"), para que suene con la app cerrada.` }) : null,
h('div', { class: 'dos' }, hora('Silencio desde', sil.desde, v => set({ silencio: { desde: v, hasta: sil.hasta } })), hora('Hasta', sil.hasta, v => set({ silencio: { desde: sil.desde, hasta: v } }))),
h('p', { class: 'suave', role: 'status', text: !haySilencio(sil) ? 'Sin silencio: "desde" y "hasta" son la misma hora, así que la app avisa a cualquier hora.'
: sil.propio ? 'En ese rato no te aviso desde la app. Google Calendar sigue sus propias reglas.' : 'Igual que tu hora de dormir y de despertar. En ese rato no te aviso desde la app; Google Calendar sigue sus propias reglas.' }),
sil.propio ? h('button', { type: 'button', class: 'btn btn-chico', onclick: () => set({ silencio: null }) }, 'Usar mi hora de dormir') : null,
h('details', { class: 'mas-opciones' }, h('summary', { text: 'Cómo lo calculo' }),
h('p', { class: 'suave', text: 'Llamadas y citas cortas de MDG: 1 día, 1 hora y 15 min antes. Lo que se repite: 1 hora y 15 min. Lo demás: 7 días, 3 días, 1 día, 1 hora y 15 min.' }),
h('p', { class: 'suave', text: 'Con la app en pantalla te aviso 1 hora y 15 minutos antes. Lo que viene está arriba en Semana.' }),
h('p', { class: 'suave', text: `Lo que no tiene hora fija (una fecha límite, algo para un día) avisa desde la hora de avisos de su día${horaAvisos(s) === HORA_AVISOS ? ' (7:30 si no la cambias)' : ''}: así el de 1 hora y el de 15 min llegan antes de la escuela.` }),
noSuben.length ? h('p', { class: 'suave', text: `${noSuben.join(' y ')} no ${noSuben.length > 1 ? 'suben' : 'sube'} a Google. Sin el aviso sin nombres, lo de ahí solo te lo digo con la app en pantalla.` }) : null));
}

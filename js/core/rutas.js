export const RUTAS = ['ahora', 'camino', 'semana', 'areas', 'ajustes'];
export function partirRuta(hash = '') {
const [camino, consulta = ''] = String(hash).replace(/^#/, '').split('?');
const [r, sub] = camino.split('/');
return { ruta: RUTAS.includes(r) ? r : 'ahora', sub: sub || null, consulta };
}
export const rutaCompleta = (ruta, sub) => (ruta ? (sub ? `${ruta}/${sub}` : ruta) : 'ahora');

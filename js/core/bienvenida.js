export const CLAVE_TUTORIAL = 'tutorial-visto';
export function queMostrar({ visto, tareas = 0, enlace = false, ajustes = {} } = {}) {
if (visto || ajustes.tutorialVisto === true || enlace) return null;
return tareas < 3 ? 'tutorial' : 'novedad';
}
export const CLAVE_NOVEDAD = 'novedad-temas';
export const DIAS_NOVEDAD = 7;
const diaN = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export function estadoNovedad(reg, hoy) {
const valido = reg && typeof reg.desde === 'string' && /^\d{4}-\d\d-\d\d$/.test(reg.desde);
if (!valido || reg.cerrada) return { mostrar: false, registro: null };
const dias = diaN(hoy) - diaN(reg.desde);
return { mostrar: dias >= 0 && dias < DIAS_NOVEDAD, registro: null };
}

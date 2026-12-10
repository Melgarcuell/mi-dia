export const TEMAS = [
{ id: 'relieve', nombre: 'Relieve', desc: 'El de siempre: neutro y fresco, con toques violeta.' },
{ id: 'bosque', nombre: 'Bosque', desc: 'Verdes hondos y verde azulado, formas suaves y redondas.' },
{ id: 'amanecer', nombre: 'Amanecer', desc: 'Ámbar y oro, muy redondo. De noche, café cálido.' },
];
export const temaValido = id => (TEMAS.some(t => t.id === id) ? id : 'relieve');
export const TAMANOS = [['normal', 'Normal'], ['grande', 'Grande'], ['muy-grande', 'Muy grande']];
export const tamanoDe = s => (TAMANOS.some(([k]) => k === s?.textSize) ? s.textSize : s?.largeText ? 'grande' : 'normal');

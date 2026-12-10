import { h, icono } from '../dom.js';
const SVGNS = 'http://www.w3.org/2000/svg';
export const ILUSTRACIONES = {
sol: ['M22 30a10 10 0 0 1 20 0z', 'M6 30h52M32 11v5M19 17l3 3M45 17l-3 3M12 40c7-5 14-5 20 0s13 5 20 0'],
camino: ['M44 8h12l-4 4 4 4H44z', 'M44 8v26M8 42c6-8 14-6 20-2s12 2 16-6'],
calendario: ['M14 13h36v9H14z', 'M15 12h34q3 0 3 3v25q0 3-3 3H15q-3 0-3-3V15q0-3 3-3zM22 7v9M42 7v9M20 31h6M30 31h6M40 31h4M20 37h6'],
hoja: ['M20 38C20 20 34 10 50 10c0 16-10 30-30 28z', 'M14 44l20-20M22 36c2-7 7-12 14-14'],
nota: ['M16 8h26l8 8v26H16z', 'M16 8h26l8 8v26H16zM42 8v8h8M22 22h20M22 28h20M22 34h12'],
estrella: ['M32 8l6 12 13 2-9 9 2 13-12-6-12 6 2-13-9-9 13-2z', 'M10 10v6M7 13h6M55 33v6M52 36h6'],
caja: ['M14 20h36l-3 22H17z', 'M12 14h40v6H12zM17 20l3 22h24l3-22M27 28h10'],
reloj: ['M32 8a16 16 0 1 1 0 32 16 16 0 1 1 0-32z', 'M32 8a16 16 0 1 1 0 32 16 16 0 1 1 0-32zM32 15v9l6 4'],
};
export function ilustracion(nombre, clase = 'ilus') {
const [relleno, trazo] = ILUSTRACIONES[nombre] || ILUSTRACIONES.sol;
const s = document.createElementNS(SVGNS, 'svg');
s.setAttribute('class', clase);
s.setAttribute('viewBox', '0 0 64 48');
s.setAttribute('aria-hidden', 'true');
s.setAttribute('focusable', 'false');
for (const [d, c] of [[relleno, 'acento'], [trazo, 'trazo']]) {
const p = document.createElementNS(SVGNS, 'path');
p.setAttribute('d', d); p.setAttribute('class', c);
s.append(p);
}
return s;
}
export function vacio({ ilustracion: nombre = 'sol', texto, accion, area, compacto = false } = {}) {
return h('div', { class: 'vacio' + (compacto ? ' vacio-compacto' : ''), dataset: area ? { area } : null },
ilustracion(nombre),
h('p', { class: 'vacio-txt', text: texto }),
accion ? h('button', { type: 'button', class: 'btn btn-chico', onclick: accion.alTocar }, accion.icono ? icono(accion.icono) : null, accion.texto) : null);
}

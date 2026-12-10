import { movimientoReducido, vibrar } from '../dom.js';
const COLORES = ['var(--azul)', 'var(--coral)', 'var(--verde)', 'var(--sol)', 'var(--lila)'];
export function festejar(desde, { piezas = 18 } = {}) {
vibrar(18);
if (movimientoReducido()) return;
const capa = document.getElementById('festejo');
const r = desde?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
for (let i = 0; i < piezas; i++) {
const p = document.createElement('i');
p.className = 'pieza';
const ang = (Math.PI * 2 * i) / piezas + Math.random() * 0.4;
const dist = 90 + Math.random() * 110;
p.style.cssText = `left:${cx}px;top:${cy}px;background:${COLORES[i % COLORES.length]};--x:${Math.cos(ang) * dist}px;--y:${Math.sin(ang) * dist - 60}px;--r:${Math.random() * 540 - 270}deg;border-radius:${i % 3 ? 4 : 50}px`;
capa.append(p);
setTimeout(() => p.remove(), 900);
}
}

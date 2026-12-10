import { activarSonidos } from './sonidos.js';
import { temaValido, tamanoDe } from '../core/temas.js';
export function aplicarApariencia(s) {
const r = document.documentElement;
const claro = matchMedia('(prefers-color-scheme: light)').matches;
const modo = s.theme === 'auto' || !s.theme ? (claro ? 'claro' : 'oscuro') : s.theme;
const tema = temaValido(s.palette), tam = tamanoDe(s);
r.dataset.theme = modo;
r.dataset.tema = tema;
if (tam !== 'normal') r.dataset.texto = tam; else delete r.dataset.texto;
if (s.motion === 'off') r.dataset.movimiento = 'off'; else delete r.dataset.movimiento;
activarSonidos(!!s.sounds);
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(r).backgroundColor || (modo === 'claro' ? '#f2f4f3' : '#14181b'));
try { localStorage.setItem('midia.apariencia', JSON.stringify({ theme: s.theme, largeText: tam !== 'normal', textSize: tam, motion: s.motion, palette: tema })); } catch {}
}

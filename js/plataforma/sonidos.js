let activo = false;
let ctx = null;
export function activarSonidos(si) { activo = !!si; }
export function sonidosActivos() { return activo; }
const NOTAS = {
hecho: [[660, 0, .09], [880, .08, .14]],
logro: [[523, 0, .12], [659, .1, .12], [784, .2, .12], [1047, .3, .3]],
nivel: [[392, 0, .1], [523, .09, .1], [659, .18, .1], [784, .27, .1], [1047, .36, .35]],
captura: [[740, 0, .07]],
};
export function sonar(tipo) {
if (!activo) return;
try {
ctx ||= new (globalThis.AudioContext || globalThis.webkitAudioContext)();
if (ctx.state === 'suspended') ctx.resume();
const t0 = ctx.currentTime + 0.01;
for (const [f, ini, dur] of NOTAS[tipo] || []) {
const o = ctx.createOscillator(), g = ctx.createGain();
o.type = 'triangle';
o.frequency.value = f;
g.gain.setValueAtTime(0.0001, t0 + ini);
g.gain.exponentialRampToValueAtTime(0.18, t0 + ini + 0.015);
g.gain.exponentialRampToValueAtTime(0.0001, t0 + ini + dur);
o.connect(g).connect(ctx.destination);
o.start(t0 + ini);
o.stop(t0 + ini + dur + 0.02);
}
} catch { }
}

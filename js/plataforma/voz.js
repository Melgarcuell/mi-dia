const Reconocedor = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const hayVoz = () => !!Reconocedor;
export function escuchar({ lang = 'es-MX', alTexto, alFin }) {
if (!Reconocedor) { alFin?.('sin-voz'); return () => {}; }
const r = new Reconocedor();
r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
let texto = '', terminado = false;
r.onresult = e => {
let parcial = '';
for (let i = e.resultIndex; i < e.results.length; i++) {
const res = e.results[i];
if (res.isFinal) texto += res[0].transcript; else parcial += res[0].transcript;
}
alTexto?.((texto + ' ' + parcial).trim(), false);
};
r.onerror = e => { if (!terminado) { terminado = true; alFin?.(e.error || 'error'); } };
r.onend = () => { if (!terminado) { terminado = true; alTexto?.(texto.trim(), true); alFin?.(); } };
try { r.start(); } catch { terminado = true; alFin?.('no-inicia'); }
return () => { try { r.stop(); } catch {} };
}
export function mensajeError(codigo) {
if (codigo === 'not-allowed' || codigo === 'service-not-allowed') return 'Sin permiso de micrófono. Usa el micrófono del teclado.';
if (codigo === 'network') return 'La voz necesita internet. Usa el micrófono del teclado.';
if (codigo === 'no-speech') return 'No escuché nada. Intenta otra vez.';
return 'No se pudo usar la voz. Usa el micrófono del teclado.';
}

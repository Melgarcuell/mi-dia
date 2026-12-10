import { cuandoQuieto } from './ui/componentes/hoja.js';
import { partirRuta } from './core/rutas.js';
export function leerRuta() {
const hash = location.hash.slice(1);
if (hash.startsWith('importar=')) {
try { return { ruta: 'importar', codigo: decodeURIComponent(hash.slice(9)) }; }
catch { return { ruta: 'importar', codigo: '', roto: true }; }
}
if (hash === 'captura') return { ruta: 'captura' };
if (hash.startsWith('tarea=')) { try { return { ruta: 'tarea', id: decodeURIComponent(hash.slice(6)) }; } catch { return { ruta: 'tarea', id: '' }; } }
return partirRuta(hash);
}
export function iniciarRouter(alCambiar) {
const ir = () => alCambiar(leerRuta());
window.addEventListener('hashchange', ir);
ir();
}
export function navegar(ruta) {
cuandoQuieto(() => {
if (location.hash.slice(1) === ruta) return;
if (history.state?.sub) { addEventListener('popstate', () => navegar(ruta), { once: true }); history.back(); return; }
location.replace(location.pathname + '#' + ruta);
});
}
export function abrirSub(ruta) {
cuandoQuieto(() => {
if (location.hash.slice(1) === ruta) return;
location.hash = ruta;
history.replaceState({ sub: true }, '');
});
}
export function salirSub(ruta) {
cuandoQuieto(() => (history.state?.sub ? history.back() : navegar(ruta)));
}
export function reemplazarRuta(ruta) {
history.replaceState(history.state, '', location.pathname + '#' + ruta);
}

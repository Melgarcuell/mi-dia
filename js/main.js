import * as store from './store.js';
import { iniciarRouter, navegar, reemplazarRuta, abrirSub, salirSub } from './router.js';
import { abrirHoja, cerrarHoja, hojaConCambios, hojaAbierta } from './ui/componentes/hoja.js';
import { avisar } from './ui/componentes/aviso.js';
import { vaciar, h } from './ui/dom.js';
import { registrarSW } from './plataforma/sw-registro.js';
import { prepararInstalacion } from './plataforma/instalar.js';
import { aplicarApariencia } from './plataforma/apariencia.js';
import { abrirCaptura } from './pantallas/captura.js';
import { abrirImportar } from './pantallas/importar.js';
import { revisarReinicio, revisarSesionLarga } from './pantallas/reinicio.js';
import { revisarPendientes } from './ui/juego.js';
import { iniciarSync, usarFalso } from './sync/conexion.js';
import { revisarAvisos, escucharNotificaciones, vigilarNotificaciones } from './plataforma/avisos.js';
import { leerCompartido } from './core/compartir.js';
import { persist } from './data/storage.js';
import { rutaCompleta } from './core/rutas.js';
const PANTALLAS = {
ahora: () => import('./pantallas/ahora.js'),
camino: () => import('./pantallas/camino.js'),
semana: () => import('./pantallas/semana.js'),
areas: () => import('./pantallas/areas.js'),
ajustes: () => import('./pantallas/ajustes.js'),
};
const principal = document.getElementById('pantalla');
const contenedor = document.getElementById('vista');
const tics = new Set();
const alTic = fn => { tics.add(fn); return () => tics.delete(fn); };
const ctx = { store, navegar, abrirSub, salirSub, abrirHoja, cerrarHoja, avisar, alTic };
let desmontar = null, rutaActual = null, subActual = null, consultaActual = '', persistencia = null, compartido = null;
const aqui = () => rutaCompleta(rutaActual, subActual);
async function mostrar({ ruta, sub, consulta = '', codigo, roto, id }) {
if ((ruta === 'captura' || ruta === 'tarea' || ruta === 'importar') && hojaConCambios()) {
reemplazarRuta(aqui()); avisar('Termina o cierra esto primero'); return;
}
if (ruta === 'captura') {
const texto = compartido; compartido = null;
reemplazarRuta(aqui()); if (!rutaActual) await mostrar({ ruta: 'ahora' }); abrirCaptura(ctx, { texto: texto || '' }); return;
}
if (ruta === 'tarea') {
reemplazarRuta(aqui()); if (!rutaActual) await mostrar({ ruta: 'ahora' });
if (!store.getState().tasks.has(id)) { avisar('Esa tarea ya no está'); return; }
(await import('./pantallas/tarea-hoja.js')).abrirTarea(ctx, id);
return;
}
if (ruta === 'importar') { reemplazarRuta(aqui()); if (!rutaActual) await mostrar({ ruta: 'ahora' }); abrirImportar(ctx, codigo, { roto }); return; }
if (ruta === rutaActual && sub === subActual && consulta === consultaActual && desmontar) return;
const mod = await PANTALLAS[ruta]();
const primera = !rutaActual;
desmontar?.();
vaciar(contenedor);
rutaActual = ruta; subActual = sub; consultaActual = consulta;
principal.dataset.ruta = ruta;
desmontar = mod.montar(contenedor, { ...ctx, sub, consulta });
document.querySelectorAll('#pestanas a').forEach(a => { if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
window.scrollTo(0, 0);
const h1 = contenedor.querySelector('h1');
document.title = `${(h1?.textContent || '').replace(/^Ahora: .*/, 'Ahora').trim() || 'Mi Día'} · Mi Día`;
if (!primera && !hojaAbierta() && !contenedor.contains(document.activeElement)) enfocarPantalla();
}
function enfocarPantalla() {
const destino = contenedor.querySelector('h1') || principal;
if (destino !== principal && !destino.hasAttribute('tabindex')) destino.setAttribute('tabindex', '-1');
try { destino.focus({ preventScroll: true }); } catch {}
}
async function arrancar() {
const r = await store.init();
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') globalThis.__midia = { store, syncFalso: usarFalso, avisos: () => revisarAvisos(ctx),
auditarA11y: async raiz => (await import('./ui/auditar-a11y.js')).auditarA11y(raiz) };
aplicarApariencia(store.getState().settings);
store.subscribe((_, cambio) => {
if (cambio.tipo === 'ajustes') aplicarApariencia(store.getState().settings);
if (cambio.tipo === 'nueva' && !persistencia) persistencia = persist();
if (cambio.errorGuardado) revisarGuardado({ forzar: true, mensaje: 'No se pudo guardar el último cambio en el teléfono. Haz un respaldo en Ajustes por si acaso.' });
});
document.getElementById('btn-captura').addEventListener('click', () => abrirCaptura(ctx));
document.getElementById('btn-ajustes').addEventListener('click', e => { e.preventDefault(); navegar('ajustes'); });
document.querySelector('.saltar-contenido')?.addEventListener('click', e => { e.preventDefault(); enfocarPantalla(); });
document.querySelectorAll('#pestanas a[data-ruta]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); navegar(a.dataset.ruta); }));
if (r.error === 'version-nueva') { mostrarVersionNueva(); return; }
compartido = leerCompartido(location.search);
if (compartido !== null) history.replaceState(null, '', location.pathname + '#captura');
const llegoConEnlace = location.hash.startsWith('#importar=') || location.hash.startsWith('#ajustes/google?') || compartido !== null;
iniciarRouter(mostrar);
revisarGuardado(r);
registrarSW(ctx);
prepararInstalacion();
if (!llegoConEnlace) setTimeout(() => import('./pantallas/tutorial.js').then(m => m.revisarBienvenida(ctx)).catch(() => {}), 300);
if (!llegoConEnlace) setTimeout(() => revisarReinicio(ctx), 600);
alTic(() => revisarReinicio(ctx));
if (!llegoConEnlace) setTimeout(() => revisarSesionLarga(ctx), 450);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisarSesionLarga(ctx); });
if (!llegoConEnlace) setTimeout(() => revisarPendientes(ctx), 1500);
alTic(() => revisarPendientes(ctx));
iniciarSync(ctx);
escucharNotificaciones(ctx);
vigilarNotificaciones(ctx);
setTimeout(() => revisarAvisos(ctx), 2500);
alTic(() => revisarAvisos(ctx));
setInterval(() => { if (document.visibilityState === 'visible') tic(); }, 30000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tic(); });
}
function revisarGuardado(r) {
const sinGuardar = r.forzar || (typeof store.guardando === 'function' ? !store.guardando() : !!r.memoria);
const banda = document.getElementById('banda-guardado');
if (!sinGuardar) { banda.hidden = true; return; }
banda.hidden = false;
vaciar(banda).append(
h('span', { text: r.mensaje || (typeof store.estadoGuardado === 'function' && store.estadoGuardado().mensaje) || (r.error === 'sin-respuesta' ? 'El teléfono no respondió al guardar. Lo que hagas ahora se pierde al cerrar.' : 'Este navegador no deja guardar. Lo que hagas se pierde al cerrar.') }),
h('button', { type: 'button', class: 'btn btn-chico', onclick: () => navegar('ajustes') }, 'Respaldo'));
}
function mostrarVersionNueva() {
vaciar(contenedor).append(h('section', { class: 'vacio-grande' },
h('h1', { text: 'Tus datos son de una versión más nueva' }),
h('p', { text: 'Este teléfono tiene una versión vieja de Mi Día. Actualízala y no se pierde nada.' }),
h('button', { type: 'button', class: 'btn btn-tinta', onclick: () => location.reload() }, 'Buscar actualización')));
registrarSW(ctx);
}
function tic() { tics.forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }
arrancar().catch(e => {
console.error(e);
contenedor.textContent = 'No se pudo abrir Mi Día. Cierra y vuelve a abrir la app.';
});

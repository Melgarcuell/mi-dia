const VERSION = '0.9.6';
const CACHE = `midia-v${VERSION}`;
const ARCHIVOS = [
'./',
'index.html',
'manifest.webmanifest',
'css/tokens.css',
'css/base.css',
'css/componentes.css',
'css/pantallas.css',
'css/juego.css',
'icons/iconos.svg',
'icons/icon-192.png',
'icons/icon-512.png',
'icons/maskable-512.png',
'icons/atajo-captura.png',
'icons/atajo-ahora.png',
'icons/atajo-semana.png',
'icons/insignia-96.png',
'js/tema-temprano.js',
'js/main.js',
'js/router.js',
'js/core/rutas.js',
'js/core/ajustes.js',
'js/store.js',
'js/version.js',
'js/core/modelo.js',
'js/core/tiempo.js',
'js/core/planner.js',
'js/core/plan-codigo.js',
'js/core/sync.js',
'js/data/sync-cola.js',
'js/plataforma/google.js',
'js/sync/motor.js',
'js/sync/conexion.js',
'js/sync/contrato.js',
'js/pantallas/ajustes-google.js',
'js/pantallas/sync-decisiones.js',
'js/core/resumen.js',
'js/core/racha.js',
'js/data/storage.js',
'js/data/migraciones.js',
'js/data/predeterminados.js',
'js/ui/dom.js',
'js/ui/componentes/hoja.js',
'js/ui/componentes/aviso.js',
'js/ui/componentes/tarea.js',
'js/ui/componentes/festejo.js',
'js/ui/componentes/logro-anim.js',
'js/ui/componentes/marcador.js',
'js/ui/juego.js',
'js/ui/toques.js',
'js/core/logros.js',
'js/core/areas.js',
'js/core/escuela.js',
'js/core/estudios.js',
'js/core/personal.js',
'js/ui/componentes/contacto.js',
'js/pantallas/resumen-dia.js',
'js/plataforma/apariencia.js',
'js/plataforma/sw-registro.js',
'js/plataforma/instalar.js',
'js/plataforma/voz.js',
'js/plataforma/portapapeles.js',
'js/plataforma/sonidos.js',
'js/pantallas/ahora.js',
'js/pantallas/camino.js',
'js/pantallas/semana.js',
'js/pantallas/revision.js',
'js/core/estadisticas.js',
'js/core/csv.js',
'js/pantallas/areas.js',
'js/pantallas/areas/panel.js',
'js/pantallas/areas/mdg.js',
'js/pantallas/areas/estudios.js',
'js/pantallas/areas/personal.js',
'js/core/areas-comun.js',
'js/pantallas/areas/escuela.js',
'js/pantallas/ajustes.js',
'js/pantallas/captura.js',
'js/pantallas/importar.js',
'js/pantallas/reinicio.js',
'js/pantallas/piensa.js',
'js/pantallas/tarea-hoja.js',
'js/core/avisos.js',
'js/core/compartir.js',
'js/core/interpretar.js',
'js/core/paradas.js',
'js/plataforma/avisos.js',
'js/pantallas/ajustes-avisos.js',
'js/pantallas/dias-sin-escuela.js',
'js/core/temas.js',
'js/core/cifrado.js',
'js/core/bienvenida.js',
'js/ui/componentes/vacio.js',
'js/pantallas/tutorial.js',
'js/pantallas/respaldo.js',
];
self.addEventListener('install', e => {
e.waitUntil(caches.open(CACHE).then(c => Promise.all(ARCHIVOS.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => {
if (!r.ok) throw new Error(`No se pudo guardar ${u}`);
return c.put(u, r);
})))));
});
self.addEventListener('activate', e => {
e.waitUntil((async () => {
for (const k of await caches.keys()) if ((k.startsWith('midia-v') && k !== CACHE) || k === 'midia-fuentes') await caches.delete(k);
await self.clients.claim();
})());
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('notificationclick', e => {
e.notification.close();
const ruta = typeof e.notification.data?.ruta === 'string' ? e.notification.data.ruta : 'ahora';
e.waitUntil((async () => {
const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
const app = abiertas.find(c => c.url.startsWith(self.registration.scope));
if (app) { await app.focus().catch(() => {}); app.postMessage({ tipo: 'abrir', ruta }); return; }
await self.clients.openWindow(new URL('./#' + ruta, self.registration.scope).href);
})());
});
self.addEventListener('fetch', e => {
const req = e.request;
if (req.method !== 'GET') return;
const url = new URL(req.url);
if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
if (req.mode === 'navigate') {
e.respondWith(caches.match('index.html', { ignoreSearch: true }).then(r => r || fetch(req)));
return;
}
e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});

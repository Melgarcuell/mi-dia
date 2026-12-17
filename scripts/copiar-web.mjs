// Copia los archivos de la app web (los mismos de GitHub Pages) a www/,
// que es la carpeta que Capacitor mete dentro de la APK.
import { cp, rm, mkdir } from 'node:fs/promises';
const ARCHIVOS = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'icons', 'js'];
await rm('www', { recursive: true, force: true });
await mkdir('www');
for (const a of ARCHIVOS) await cp(a, `www/${a}`, { recursive: true });
console.log('www/ listo con', ARCHIVOS.join(', '));

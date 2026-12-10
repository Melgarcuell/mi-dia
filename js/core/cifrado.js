export const FORMATO_CIFRADO = 'mi-dia-cifrado';
export const VUELTAS = 600000;
export const MIN_VUELTAS = 100000, MAX_VUELTAS = 2000000;
const ADICIONAL = new TextEncoder().encode(`${FORMATO_CIFRADO}:1`);
const aBase64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const deBase64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const error = (codigo, mensaje) => Object.assign(new Error(mensaje), { codigo });
async function clave(contrasena, sal, vueltas) {
const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(contrasena), 'PBKDF2', false, ['deriveKey']);
return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: vueltas }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export function esCifrado(x) {
try { const o = typeof x === 'string' ? JSON.parse(x) : x; return !!o && o.formato === FORMATO_CIFRADO; } catch { return false; }
}
export async function cifrar(texto, contrasena, { vueltas = VUELTAS } = {}) {
if (!contrasena) throw error('sin-clave', 'Falta la contraseña.');
const sal = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
const k = await clave(contrasena, sal, vueltas);
const datos = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: ADICIONAL }, k, new TextEncoder().encode(texto)));
return JSON.stringify({ formato: FORMATO_CIFRADO, v: 1, kdf: { nombre: 'PBKDF2', hash: 'SHA-256', vueltas }, cifra: { nombre: 'AES-GCM', bits: 256 }, sal: aBase64(sal), iv: aBase64(iv), datos: aBase64(datos) });
}
export async function descifrar(texto, contrasena) {
let o;
try { o = typeof texto === 'string' ? JSON.parse(texto) : texto; } catch { throw error('formato', 'El archivo no es un respaldo válido.'); }
const n = Number(o?.kdf?.vueltas);
if (!esCifrado(o) || o.v !== 1 || o.kdf?.nombre !== 'PBKDF2' || o.kdf?.hash !== 'SHA-256' || !Number.isInteger(n) || n < MIN_VUELTAS || n > MAX_VUELTAS
|| typeof o.sal !== 'string' || typeof o.iv !== 'string' || typeof o.datos !== 'string') throw error('formato', 'No reconozco este respaldo protegido.');
let sal, iv, datos;
try { sal = deBase64(o.sal); iv = deBase64(o.iv); datos = deBase64(o.datos); } catch { throw error('formato', 'El respaldo protegido está dañado.'); }
if (sal.length !== 16 || iv.length !== 12) throw error('formato', 'El respaldo protegido está dañado.');
try {
const k = await clave(String(contrasena || ''), sal, n);
return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: ADICIONAL }, k, datos));
} catch { throw error('clave', 'Esa contraseña no abre este respaldo.'); }
}

export function copiarDesde(campo) {
try {
const foco = document.activeElement;
campo.focus({ preventScroll: true });
campo.select();
campo.setSelectionRange(0, campo.value.length);
const ok = document.execCommand('copy');
if (foco && foco !== campo && typeof foco.focus === 'function') foco.focus({ preventScroll: true });
return ok;
} catch { return false; }
}
export async function copiar(texto) {
try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(texto); return true; } } catch {}
try {
const dentro = document.activeElement?.closest?.('[role="dialog"], dialog') || document.body;
const t = document.createElement('textarea');
t.value = texto; t.setAttribute('readonly', ''); t.setAttribute('aria-hidden', 'true'); t.tabIndex = -1;
t.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px';
dentro.append(t);
const ok = copiarDesde(t);
t.remove();
return ok;
} catch { return false; }
}
export async function pegar() {
try { return await navigator.clipboard.readText(); } catch { return null; }
}
export async function compartir(texto, titulo = 'Mi Día') {
if (!navigator.share) return false;
try { await navigator.share({ title: titulo, text: texto }); return true; } catch { return false; }
}

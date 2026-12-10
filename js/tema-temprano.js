try {
var a = JSON.parse(localStorage.getItem('midia.apariencia') || '{}');
var r = document.documentElement;
var tema = a.theme || 'auto';
r.dataset.theme = tema === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'oscuro') : tema;
var t = a.textSize || (a.largeText ? 'grande' : '');
if (t === 'grande' || t === 'muy-grande') r.dataset.texto = t;
if (a.motion === 'off') r.dataset.movimiento = 'off';
if (a.palette === 'bosque' || a.palette === 'amanecer') r.dataset.tema = a.palette;
} catch (e) {}

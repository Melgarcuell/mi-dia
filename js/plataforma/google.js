const GIS = 'https://accounts.google.com/gsi/client';
const API = 'https://www.googleapis.com/calendar/v3';
const AUTH = 'https://www.googleapis.com/auth/calendar.';
export const ALCANCE_BASE = AUTH + 'app.created';
export const ALCANCES_LECTURA = `${AUTH}calendarlist.readonly ${AUTH}events.readonly`;
export const ALCANCES = `${ALCANCE_BASE} ${ALCANCES_LECTURA}`;
const REVOCAR = 'https://oauth2.googleapis.com/revoke';
const error = (codigo, detalle = '', status = 0) => Object.assign(new Error(`google: ${codigo}${detalle ? ' · ' + detalle : ''}`), { codigo, status });
let carga = null;
export function loadGis({ doc = globalThis.document, win = globalThis } = {}) {
if (win.google?.accounts?.oauth2) return Promise.resolve(win.google.accounts.oauth2);
return (carga ||= new Promise((ok, mal) => {
const s = doc.createElement('script');
s.src = GIS; s.async = true;
s.onload = () => (win.google?.accounts?.oauth2 ? ok(win.google.accounts.oauth2) : mal(error('gis')));
s.onerror = () => { carga = null; s.remove(); mal(error('sin-red', 'no cargó Google')); };
doc.head.appendChild(s);
}));
}
export function pedirToken(clientId, alcances = ALCANCES, { oauth2, prompt = '', hint, incluirLectura = false, ahora = () => Date.now() } = {}) {
const lista = [...new Set(`${alcances} ${incluirLectura ? ALCANCES_LECTURA : ''}`.split(/\s+/).filter(Boolean))];
const lect = ALCANCES_LECTURA.split(' ');
return new Promise((ok, mal) => {
if (!clientId) return mal(error('config', 'falta el client ID'));
const cliente = oauth2.initTokenClient({
client_id: clientId, scope: lista.join(' '), include_granted_scopes: true, ...(hint ? { login_hint: hint } : {}),
callback: r => {
if (!r || r.error) return mal(error('token', r?.error));
const tiene = (...a) => !oauth2.hasGrantedAllScopes || oauth2.hasGrantedAllScopes(r, ...a);
const minimo = lista.includes(ALCANCE_BASE) ? [ALCANCE_BASE] : lista;
if (!tiene(...minimo)) return mal(error('permisos'));
ok({ token: r.access_token, expira: ahora() + (Number(r.expires_in) || 3600) * 1000, alcances: r.scope, lectura: tiene(...lect) });
},
error_callback: e => mal(error({ popup_closed: 'cancelado', popup_failed_to_open: 'bloqueada' }[e?.type] || 'token', e?.type)),
});
cliente.requestAccessToken({ prompt });
});
}
export function revocar(token, { oauth2, fetch: f = (...a) => globalThis.fetch(...a) } = {}) {
if (!token) return Promise.resolve(false);
if (oauth2?.revoke) return new Promise(ok => oauth2.revoke(token, r => ok(r?.successful !== false)));
return f(REVOCAR, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }).toString() })
.then(r => !!r.ok, () => false);
}
export function crearSesion(pedir, { ahora = () => Date.now() } = {}) {
let actual = null;
return {
async token({ renovar = false } = {}) {
if (!renovar && actual && actual.expira - 60000 > ahora()) return actual.token;
actual = await pedir(renovar || !!actual);
return actual.token;
},
conectada: () => !!actual && actual.expira > ahora(),
salir(oauth2) { if (actual && oauth2?.revoke) oauth2.revoke(actual.token, () => {}); actual = null; },
};
}
function codigoDe(status, datos) {
const razon = datos?.error?.errors?.[0]?.reason || '';
if (status === 401) return 'token';
if (status === 429 || (status === 403 && /rateLimit|quota/i.test(razon))) return 'limite';
if (status === 403) return 'permisos';
if (status === 404) return 'no-existe';
if (status === 409) return 'existe';
if (status === 410) return 'vencido';
if (status === 412) return 'cambiado';
if (status >= 500) return 'servidor';
return 'otro';
}
const sinNulos = o => JSON.parse(JSON.stringify(o, (_, v) => (v === null ? undefined : v)));
export function crearCalendario({ token, fetch: f = (...a) => globalThis.fetch(...a), esperar = ms => new Promise(r => setTimeout(r, ms)), reintentos = 2, base = API, paginas = 50 }) {
async function pedir(metodo, ruta, { query, cuerpo, etag } = {}, intento = 0, renovado = false) {
const qs = query ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null)).toString() : '';
const tk = await token({ renovar: renovado });
const headers = { Authorization: `Bearer ${tk}` };
if (cuerpo) headers['Content-Type'] = 'application/json';
if (etag) headers['If-Match'] = etag;
let r;
try { r = await f(base + ruta + qs, { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined }); }
catch (e) { throw error('sin-red', String(e?.message || e)); }
if (r.status === 204) return null;
let datos = null;
try { datos = await r.json(); } catch { }
if (r.ok) return datos;
const codigo = codigoDe(r.status, datos);
if (codigo === 'token' && !renovado) return pedir(metodo, ruta, { query, cuerpo, etag }, intento, true);
if ((codigo === 'limite' || codigo === 'servidor') && intento < reintentos) {
await esperar(1000 * 2 ** intento);
return pedir(metodo, ruta, { query, cuerpo, etag }, intento + 1, renovado);
}
throw error(codigo, datos?.error?.message || '', r.status);
}
const cal = id => `/calendars/${encodeURIComponent(id)}`;
const ev = (c, e) => `${cal(c)}/events/${encodeURIComponent(e)}`;
async function todo(ruta, query) {
const items = []; let pageToken, nextSyncToken = null;
for (let i = 0; i < paginas; i++) {
const r = await pedir('GET', ruta, { query: { maxResults: 250, ...query, pageToken } });
items.push(...(r?.items || []));
nextSyncToken = r?.nextSyncToken || nextSyncToken;
if (!(pageToken = r?.nextPageToken)) break;
}
return { items, nextSyncToken: pageToken ? null : nextSyncToken, completo: !pageToken };
}
return {
pedir,
listarCalendarios: async () => (await todo('/users/me/calendarList')).items,
calendario: id => pedir('GET', cal(id)),
async cuenta() {
try { return (await this.listarCalendarios()).find(c => c.primary)?.id || null; }
catch (e) { if (e.codigo === 'permisos') return null; throw e; }
},
async miDia(nombre = 'Mi Día', zona) {
let lista = [];
try { lista = await this.listarCalendarios(); } catch (e) { if (e.codigo !== 'permisos') throw e; }
let viejos = 0;
for (const c of lista.filter(x => x.summary === nombre && x.accessRole === 'owner')) {
try { if ((await this.calendario(c.id))?.id) return { id: c.id, viejos }; }
catch (e) { if (e.codigo !== 'permisos' && e.codigo !== 'no-existe') throw e; }
viejos++;
}
const id = (await pedir('POST', '/calendars', { cuerpo: sinNulos({ summary: nombre, timeZone: zona || null, description: 'Tareas de Mi Día. Las escriben la app y Claude.' }) })).id;
return { id, viejos };
},
listarEventos: (calId, { syncToken, timeMin, timeMax, singleEvents } = {}) =>
todo(`${cal(calId)}/events`, syncToken ? { syncToken } : { timeMin, timeMax, singleEvents, showDeleted: singleEvents ? undefined : false }),
obtener: (calId, id) => pedir('GET', ev(calId, id)),
insertar: (calId, evento) => pedir('POST', `${cal(calId)}/events`, { cuerpo: sinNulos(evento) }),
parchar: (calId, id, cambios, etag) => pedir('PATCH', ev(calId, id), { cuerpo: cambios, etag }),
async borrar(calId, id, etag) {
try { return await pedir('DELETE', ev(calId, id), { etag }); }
catch (e) { if (e.codigo === 'no-existe' || e.codigo === 'vencido') return null; throw e; }
},
};
}

import { API_BASE } from './config.js';
import { monitorToken } from './monitor-access.js?v=57';
import { isUuid, formatLocalDate, sortMessages } from './format.js';

const invalid = () => { throw new Error('El servicio devolvió datos inesperados. Intenta actualizar.'); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
const text = (value, max = 500) => typeof value === 'string' && value.length > 0 && value.length <= max;
const date = value => typeof value === 'string' && formatLocalDate(value) !== 'Fecha no disponible';
const day = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && date(value + 'T00:00:00Z');
function page(data) {
  if (!object(data) || !Array.isArray(data.items) || data.items.length > 100 ||
      !(data.next_cursor === null || (text(data.next_cursor, 2048) && /^[A-Za-z0-9_-]+$/.test(data.next_cursor)))) invalid();
  return data;
}
export function validateStats(data) {
  if (!object(data) || !['total_conversaciones', 'total_mensajes', 'preguntas', 'respuestas'].every(key => count(data[key])) ||
      data.preguntas + data.respuestas !== data.total_mensajes || !Array.isArray(data.actividad)) invalid();
  const days = new Set();
  for (const item of data.actividad) {
    if (!object(item) || !day(item.fecha_utc) || !count(item.mensajes) || days.has(item.fecha_utc)) invalid();
    days.add(item.fecha_utc);
  }
  if (data.actividad.reduce((n, item) => n + item.mensajes, 0) !== data.total_mensajes) invalid();
  return data;
}
export function validateTopics(data) {
  page(data); const seen = new Set();
  for (const item of data.items) {
    if (!object(item) || !Number.isSafeInteger(item.tema_id) || item.tema_id < 1 || !text(item.tema) || !count(item.conversaciones) || seen.has(item.tema_id)) invalid();
    seen.add(item.tema_id);
  }
  return data;
}
export function validateConversations(data) {
  page(data); const seen = new Set();
  for (const item of data.items) {
    if (!object(item) || !isUuid(item.id) || seen.has(item.id.toLowerCase()) || !text(item.titulo) || !text(item.tema) ||
        !Number.isSafeInteger(item.tema_id) || item.tema_id < 1 || !text(item.usuario) || !count(item.mensajes) || !date(item.creada_en) || !date(item.actualizada_en)) invalid();
    seen.add(item.id.toLowerCase());
  }
  return data;
}
export function validateMessages(data) {
  page(data);
  for (const item of data.items) {
    if (!object(item) || !['user', 'assistant'].includes(item.rol) || !text(item.estado, 50)) invalid();
    if (data.visibility === 'metadata_only') {
      if ('contenido' in item) invalid();
      item.metadata_only = true;
    } else if (!text(item.contenido, 100_000)) invalid();
  }
  try { data.items = sortMessages(data.items); } catch { invalid(); }
  return data;
}
export function dateFilters({ topic = '', since = '', until = '' }) {
  const result = {};
  if (topic) {
    if (!/^[1-9]\d{0,4}$/.test(topic) || Number(topic) > 65535) throw new Error('Selecciona un tema válido.');
    result.tema_id = topic;
  }
  if ((since && !day(since)) || (until && !day(until))) throw new Error('Revisa las fechas del filtro.');
  if (since && until && since > until) throw new Error('La fecha Desde debe ser anterior o igual a Hasta.');
  if (since) result.desde = since + 'T00:00:00Z';
  if (until) {
    const next = new Date(until + 'T00:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
    if (next.getUTCFullYear() > 9999) throw new Error('Elige una fecha anterior al 31 de diciembre de 9999.');
    result.hasta = next.toISOString().replace('.000Z', 'Z');
  }
  return result;
}
export async function get(path, params = {}, signal) {
  if (!/^\/monitor\/(?:stats|topics|conversations(?:\/[0-9a-f-]{36}\/messages)?)$/.test(path)) throw new Error('Ruta de consulta no permitida.');
  const url = new URL(API_BASE + path);
  for (const [key, value] of Object.entries(params)) if (value !== null && value !== undefined && value !== '') url.searchParams.set(key, String(value));
  url.searchParams.set('scope', 'global');
  try {
    const headers = { Accept: 'application/json' };
    const token = monitorToken();
    if (token) { headers['X-Monitor-Token'] = token; url.searchParams.set('view', 'full'); }
    if (signal?.aborted) throw new DOMException('Consulta reemplazada.', 'AbortError');
    const timeout = AbortSignal.timeout(20_000);
    const response = await fetch(url, { method: 'GET', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    if (response.status === 401) {
      const error = new Error('La clave del Monitor es incorrecta o ha cambiado.'); error.code = 'MONITOR_LOCKED'; throw error;
    }
    if (!response.ok) throw new Error(response.status === 404 ? 'Esta conversación no está disponible en el Monitor.' :
      response.status === 400 ? 'El servicio rechazó los filtros. Límpialos e intenta de nuevo.' : 'El servicio no está disponible. Intenta actualizar en unos momentos.');
    const data = await response.json();
    return path.endsWith('/stats') ? validateStats(data) : path.endsWith('/topics') ? validateTopics(data) :
      path.endsWith('/messages') ? validateMessages(data) : validateConversations(data);
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Consulta reemplazada.', 'AbortError');
    if (error.name === 'TimeoutError') throw new Error('El servicio tardó demasiado. Intenta actualizar.');
    if (error instanceof TypeError || error instanceof SyntaxError) throw new Error('No se pudo consultar el servicio. Revisa la conexión y la sesión de AWS.');
    throw error;
  }
}

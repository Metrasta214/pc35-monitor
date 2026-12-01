import { get, dateFilters } from './api.js?v=57';
import { monitorToken, setMonitorToken } from './monitor-access.js?v=57';
import { loadDashboard } from './dashboard.js?v=54';
import { Realtime } from './realtime.js?v=55';
import { POLL_MS } from './config.js?v=55';
import { formatLocalDate, sortMessages } from './format.js';
import { renderAssistantContent } from './message-format.js';
import { reconcileMessages, readMessageWindow, needsFallback } from './live-updates.js?v=59';

const $ = id => document.getElementById(id);
const number = value => new Intl.NumberFormat('es-MX').format(value);
const node = (tag, cls = '', text) => {
  const item = document.createElement(tag); item.className = cls;
  if (text !== undefined) item.textContent = text;
  return item;
};
const error = (id, message = '') => { $(id).textContent = message; $(id).hidden = !message; };
const channels = new Map();
function request(name) {
  channels.get(name)?.abort(); const controller = new AbortController(); channels.set(name, controller);
  return { signal: controller.signal, current: () => channels.get(name) === controller && !controller.signal.aborted };
}
let filters = {}, pageSize = 10, conversations = [], listCursor = null, selected = null, messages = [], messageCursor = null;
let eventTimer = null, stopped = false, pollTimer = null, receivedEvents = 0;
let matchingTotal = null;
let connectionState = 'connecting';
const messageElements = new Map();

function activityChart(items) {
  const host = $('activity-chart'); host.replaceChildren();
  const ordered = [...items].sort((a, b) => a.fecha_utc.localeCompare(b.fecha_utc));
  const visible = ordered.slice(-14);
  if (!visible.length) { host.append(node('p', 'muted', 'Todavía no hay mensajes registrados.')); host.setAttribute('aria-label', 'Sin actividad registrada'); }
  else {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 620 210'); svg.setAttribute('aria-hidden', 'true');
    const max = Math.max(1, ...visible.map(x => x.mensajes));
    const step = 580 / visible.length, barWidth = Math.min(70, step * .6);
    visible.forEach((item, index) => {
      const x = 20 + index * step + (step - barWidth) / 2, height = item.mensajes / max * 140;
      const rect = document.createElementNS(ns, 'rect');
      for (const [key, value] of Object.entries({ x, y: 170 - height, width: barWidth, height, rx: 3, class: 'bar' })) rect.setAttribute(key, String(value));
      const title = document.createElementNS(ns, 'title'); title.textContent = item.fecha_utc + ': ' + number(item.mensajes) + ' mensajes'; rect.append(title); svg.append(rect);
      const label = (y, value, cls = '') => { const t = document.createElementNS(ns, 'text'); t.setAttribute('x', String(x + barWidth / 2)); t.setAttribute('y', String(y)); t.setAttribute('text-anchor', 'middle'); t.setAttribute('class', cls); t.textContent = value; svg.append(t); };
      label(160 - height, number(item.mensajes), 'value');
      if (visible.length <= 7 || index % 2 === 0 || index === visible.length - 1) label(195, item.fecha_utc.slice(5));
    });
    host.append(svg); host.setAttribute('aria-label', 'Mensajes diarios. Fechas y cantidades disponibles en Ver datos por día.');
    if (ordered.length > 14) host.append(node('p', 'muted small', 'Gráfica: últimos 14 días con actividad. La tabla contiene todos los días registrados.'));
  }
  $('activity-table').replaceChildren(...[...ordered].reverse().map(item => {
    const tr = node('tr'); tr.append(node('td', '', item.fecha_utc), node('td', '', number(item.mensajes))); return tr;
  }));
}
function topicsChart(items) {
  const maximum = Math.max(1, ...items.map(x => x.conversaciones));
  $('topics-chart').replaceChildren(...items.map(item => {
    const row = node('div', 'topic-row'); const bar = node('progress'); bar.max = maximum; bar.value = item.conversaciones;
    bar.setAttribute('aria-label', item.tema + ': ' + number(item.conversaciones) + ' conversaciones');
    row.append(node('span', '', item.tema), node('strong', '', number(item.conversaciones)), bar); return row;
  }));
  const value = $('topic').value;
  const options = [node('option', '', 'Todos los temas')]; options[0].value = '';
  for (const item of items) { const option = node('option', '', item.tema); option.value = String(item.tema_id); options.push(option); }
  $('topic').replaceChildren(...options); $('topic').value = value;
}
function showOverview(stats, topics) {
    const topic = filters.tema_id ? topics.items.find(item => String(item.tema_id) === filters.tema_id)?.tema : 'Todos los temas';
    $('scope-summary').textContent = [topic, filters.desde ? 'Desde ' + filters.desde.slice(0, 10) + ' UTC' : '',
      filters.hasta ? 'Hasta ' + new Date(Date.parse(filters.hasta) - 86400000).toISOString().slice(0, 10) + ' UTC' : '', 'Todos los navegadores; incluye archivadas; todas las páginas'].filter(Boolean).join(' · ');
    for (const [id, key] of Object.entries({ 'total-conversations': 'total_conversaciones', 'total-messages': 'total_mensajes', 'total-questions': 'preguntas', 'total-answers': 'respuestas' })) $(id).textContent = number(stats[key]);
    activityChart(stats.actividad); topicsChart(topics.items);
    $('sync-status').textContent = 'Última consulta REST: ' + new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'medium' }).format(new Date());
}
function renderConversations() {
  $('conversation-rows').replaceChildren(...conversations.map(item => {
    const tr = node('tr', selected?.id === item.id ? 'selected' : '');
    const cell = node('td'); const button = node('button', 'conversation-title', item.titulo); button.type = 'button';
    button.setAttribute('aria-label', 'Ver conversación: ' + item.titulo);
    if (selected?.id === item.id) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => selectConversation(item));
    cell.append(button, node('span', 'row-meta', item.tema + ' · ' + item.usuario + (item.estado === 'archivada' ? ' · Archivada' : '')));
    tr.append(cell, node('td', '', number(item.mensajes)), node('td', 'date-column', formatLocalDate(item.actualizada_en)));
    return tr;
  }));
  $('list-count').textContent = number(conversations.length) + (matchingTotal === null ? ' cargadas' : ' de ' + number(matchingTotal) + ' conversaciones');
  $('more-conversations').hidden = !listCursor;
}
async function loadConversations(append = false) {
  const task = request('list'); error('list-error'); $('more-conversations').disabled = true;
  $('list-status').textContent = append ? 'Cargando la siguiente página…' : 'Consultando conversaciones…';
  $('conversation-rows').setAttribute('aria-busy', 'true');
  if (!append) { conversations = []; listCursor = null; renderConversations(); }
  try {
    const data = await get('/monitor/conversations', { ...filters, limit: pageSize, cursor: append ? listCursor : null }, task.signal);
    if (!task.current()) return;
    conversations = [...new Map([...(append ? conversations : []), ...data.items].map(item => [item.id, item])).values()];
    listCursor = data.next_cursor; renderConversations();
    $('list-status').textContent = conversations.length ? 'Selecciona un título para leer su historial.' : 'No hay conversaciones del laboratorio que coincidan con estos filtros. Pulsa Limpiar para ver el historial global.';
  } catch (cause) { if (task.current()) { error('list-error', cause.message); $('list-status').textContent = 'Consulta no completada.'; } }
  finally { if (task.current()) { $('more-conversations').disabled = false; $('conversation-rows').setAttribute('aria-busy', 'false'); } }
}
function renderMessages() {
  reconcileMessages($('messages'), messages, item => {
    const article = node('article', 'message ' + (item.rol === 'assistant' ? 'assistant' : 'user'));
    const header = node('div', 'message-header');
    header.append(node('strong', '', item.metadata_only ? (item.rol === 'assistant' ? 'Respuesta registrada' : 'Pregunta registrada') : (item.rol === 'assistant' ? 'Asistente' : 'Tú')), node('time', '', formatLocalDate(item.creado_en)), node('span', '', item.estado));
    header.querySelector('time').dateTime = item.creado_en;
    article.append(header);
    if (!item.metadata_only) article.append(item.rol === 'assistant' ? renderAssistantContent(document, item.contenido) : node('p', 'message-plain', item.contenido));
    return article;
  }, messageElements);
  $('more-messages').hidden = !messageCursor;
}
function selectConversation(item) {
  selected = item; messages = []; messageCursor = null; renderConversations(); renderMessages();
  $('detail-heading').textContent = item.titulo;
  $('detail-meta').textContent = item.tema + ' · ' + item.usuario + ' · Creada el ' + formatLocalDate(item.creada_en);
  $('detail-heading').focus(); $('detail').scrollIntoView({ behavior: 'auto', block: 'start' });
  loadMessages();
}
async function loadMessages(append = false, background = false) {
  if (!selected) return;
  const id = selected.id, task = request('messages'); error('detail-error'); $('more-messages').disabled = true;
  $('messages').setAttribute('aria-busy', 'true');
  if (!background) $('detail-status').textContent = 'Consultando mensajes…';
  const visibleCount = messages.length, wasComplete = messageCursor === null;
  if (!append && !background) { messages = []; messageCursor = null; renderMessages(); }
  try {
    const read = params => get('/monitor/conversations/' + id + '/messages', params, task.signal);
    const data = background ? await readMessageWindow(read, visibleCount, wasComplete) :
      await read({ limit: 20, cursor: append ? messageCursor : null });
    if (!task.current() || selected?.id !== id) return;
    messages = sortMessages([...new Map([...(append ? messages : []), ...data.items].map(item => [String(item.id), item])).values()]);
    messageCursor = data.next_cursor; renderMessages();
    $('detail-status').textContent = messages.length ? number(messages.length) + ' mensajes cargados' : 'Esta conversación todavía no tiene mensajes.';
  } catch (cause) { if (task.current()) { error('detail-error', cause.message); $('detail-status').textContent = 'No se pudo cargar el historial.'; } }
  finally { if (task.current()) { $('more-messages').disabled = false; $('messages').setAttribute('aria-busy', 'false'); } }
}
async function refreshAll() {
  if (stopped) return;
  const task = request('dashboard'); request('list'); request('messages');
  error('overview-error'); error('list-error');
  $('more-conversations').disabled = true;
  $('conversation-rows').setAttribute('aria-busy', 'true');
  $('sync-status').textContent = 'Sincronizando métricas e historial…';
  try {
    const { stats, topics, list } = await loadDashboard(get, filters, pageSize, task.signal);
    if (!task.current()) return;
    matchingTotal = stats.total_conversaciones;
    conversations = list.items; listCursor = list.next_cursor;
    showOverview(stats, topics); renderConversations();
    accessStatus();
    $('list-status').textContent = conversations.length ? 'Selecciona un título para leer su historial.' :
      'No hay conversaciones del laboratorio que coincidan con estos filtros. Pulsa Limpiar para ver el historial global.';
    if (selected && !conversations.some(item => item.id === selected.id) &&
        (!listCursor || (filters.tema_id && String(selected.tema_id) !== filters.tema_id) ||
          (filters.desde && selected.creada_en < filters.desde) || (filters.hasta && selected.creada_en >= filters.hasta))) {
      selected = null; messages = []; messageCursor = null; renderMessages();
      $('detail-heading').textContent = 'Selecciona una conversación'; $('detail-meta').textContent = '';
      $('detail-status').textContent = 'Abre un título del listado para consultar sus mensajes.'; error('detail-error');
    } else if (selected) loadMessages(false, true);
  } catch (cause) {
    if (task.current()) {
      error('overview-error', cause.message);
      if (cause.code === 'MONITOR_LOCKED') { setMonitorToken(''); accessStatus(); $('monitor-login').showModal(); error('access-error', cause.message); }
      matchingTotal = null; conversations = []; listCursor = null; renderConversations();
      for (const id of ['total-conversations', 'total-messages', 'total-questions', 'total-answers']) $(id).textContent = '—';
      $('activity-chart').replaceChildren(node('p', 'muted', 'Esperando la resincronización automática.'));
      $('activity-table').replaceChildren();
      $('topics-chart').replaceChildren(node('p', 'muted', 'Esperando la resincronización automática.'));
      $('sync-status').textContent = 'Consulta no completada; no se muestran métricas anteriores.';
      $('list-status').textContent = 'No se pudo sincronizar el panel.';
    }
  } finally {
    if (task.current()) { $('more-conversations').disabled = false; $('conversation-rows').setAttribute('aria-busy', 'false'); }
  }
}
function queueRefresh() {
  if (eventTimer !== null || stopped) return;
  eventTimer = setTimeout(() => { eventTimer = null; refreshAll(); }, 300);
}
const realtime = new Realtime({
  onStatus(state, message) {
    connectionState = state;
    $('ws-status').textContent = message; $('ws-status').dataset.state = state;
    $('connection-toggle').textContent = state === 'closed' ? 'Conectar' : 'Desconectar';
  },
  onOpen: queueRefresh,
  onEvent(event) {
    const labels = { 'conversation.created': 'Conversación creada', 'message.created': 'Pregunta guardada', 'message.completed': 'Respuesta guardada' };
    receivedEvents += 1;
    $('event-status').textContent = 'Notificación global ' + receivedEvents + ': ' + labels[event.type] + ' · recibido ' + new Intl.DateTimeFormat('es-MX', { timeStyle: 'medium' }).format(new Date()) + '. Actualización mediante consulta REST.';
    $('event-id').textContent = event.event_id; $('event-reference').hidden = false;
    queueRefresh();
  },
});
function accessStatus() {
  const unlocked = Boolean(monitorToken());
  $('access-status').textContent = unlocked ? 'Acceso protegido: chats globales completos' : 'Vista pública: solo métricas y registros anónimos';
  $('unlock-monitor').textContent = unlocked ? 'Cambiar clave' : 'Abrir chats globales';
  $('lock-monitor').hidden = !unlocked;
  $('detail-note').textContent = unlocked ? 'Preguntas y respuestas guardadas de todos los navegadores. Acceso de solo lectura.' : 'Para leer las preguntas y respuestas, pulsa Abrir chats globales e introduce la clave del Monitor.';
}
function clearDetail() {
  for (const controller of channels.values()) controller.abort();
  selected = null; messages = []; messageCursor = null; renderMessages();
  $('detail-heading').textContent = 'Selecciona una conversación'; $('detail-meta').textContent = '';
  $('detail-status').textContent = 'Abre un título del listado para consultar sus mensajes.';
}
$('unlock-monitor').addEventListener('click', () => { error('access-error'); $('monitor-login').showModal(); });
$('access-cancel').addEventListener('click', () => $('monitor-login').close());
$('monitor-access-form').addEventListener('submit', async event => {
  event.preventDefault(); error('access-error'); $('access-submit').disabled = true;
  const candidate = $('monitor-password').value.trim();
  if (!candidate) { error('access-error', 'Introduce la clave del Monitor.'); $('access-submit').disabled = false; return; }
  setMonitorToken(candidate);
  try {
    await get('/monitor/stats');
    $('monitor-password').value = ''; $('monitor-login').close(); clearDetail(); accessStatus(); await refreshAll();
    if (conversations.length) selectConversation(conversations[0]);
  } catch (cause) { setMonitorToken(''); error('access-error', cause.message); accessStatus(); }
  finally { $('access-submit').disabled = false; }
});
$('lock-monitor').addEventListener('click', () => { setMonitorToken(''); clearDetail(); accessStatus(); refreshAll(); });
$('connection-toggle').addEventListener('click', () => realtime.wanted ? realtime.disconnect() : realtime.connect());
$('more-conversations').addEventListener('click', () => loadConversations(true));
$('more-messages').addEventListener('click', () => loadMessages(true));
$('back-to-list').addEventListener('click', () => { $('conversations-heading').focus(); $('conversations-heading').scrollIntoView({ block: 'start' }); });
$('filters').addEventListener('submit', event => {
  event.preventDefault();
  try { const next = dateFilters({ topic: $('topic').value, since: $('since').value, until: $('until').value }); filters = next; pageSize = Number($('page-size').value); refreshAll(); }
  catch (cause) { error('list-error', cause.message); }
});
$('reset-filters').addEventListener('click', () => { $('filters').reset(); filters = {}; pageSize = 10; refreshAll(); });
window.addEventListener('online', () => { if (realtime.wanted && !stopped) realtime.connect(); if (!stopped) refreshAll(); });
let historyChannel;
function start() {
  stopped = false; refreshAll(); realtime.connect();
  pollTimer = setInterval(() => { if (needsFallback(connectionState, realtime.wanted, document.hidden)) refreshAll(); }, POLL_MS);
  if (typeof BroadcastChannel === 'function') {
    historyChannel = new BroadcastChannel('pc35-history-updates');
    historyChannel.onmessage = event => { if (event.data?.type === 'history.changed') queueRefresh(); };
  }
}
window.addEventListener('pagehide', () => {
  stopped = true; realtime.disconnect(); clearInterval(pollTimer); clearTimeout(eventTimer); eventTimer = null;
  historyChannel?.close();
  for (const controller of channels.values()) controller.abort();
});
window.addEventListener('pageshow', event => { if (event.persisted) start(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !stopped) refreshAll(); });
accessStatus(); start();

import { WS_URL } from './config.js';
import { isUuid, formatLocalDate } from './format.js';

export function parseEvent(raw) {
  if (typeof raw !== 'string' || raw.length > 4096) return null;
  try {
    const value = JSON.parse(raw);
    if (!value || Array.isArray(value) || !['conversation.created', 'message.created', 'message.completed'].includes(value.type)) return null;
    const keys = ['event_id', 'type', 'conversation_id', 'timestamp'];
    if (value.type !== 'conversation.created') keys.push('message_id');
    if (Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) return null;
    if (!isUuid(value.event_id) || !isUuid(value.conversation_id) || formatLocalDate(value.timestamp) === 'Fecha no disponible') return null;
    if (value.type !== 'conversation.created' && !((Number.isSafeInteger(value.message_id) && value.message_id > 0) ||
        (typeof value.message_id === 'string' && /^[1-9]\d{0,19}$/.test(value.message_id)))) return null;
    return value;
  } catch { return null; }
}

export class Realtime {
  constructor({ onStatus, onOpen, onEvent, Socket = WebSocket, schedule = setTimeout, cancel = clearTimeout, random = Math.random }) {
    Object.assign(this, { onStatus, onOpen, onEvent, Socket, schedule, cancel, random });
    this.seen = new Set(); this.socket = null; this.timer = null; this.attempt = 0; this.wanted = false;
  }
  connect() {
    this.wanted = true;
    if (this.socket || this.timer !== null) return;
    this.onStatus('connecting', 'Conectando…');
    let socket;
    try { socket = new this.Socket(WS_URL); } catch { this.retry(); return; }
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.attempt = 0; this.onStatus('open', 'En vivo · Global'); this.onOpen();
    };
    socket.onmessage = frame => {
      if (this.socket !== socket) return;
      const event = parseEvent(frame.data);
      if (!event) return;
      const key = event.event_id.toLowerCase();
      if (this.seen.has(key)) return;
      this.seen.add(key);
      if (this.seen.size > 1000) this.seen.delete(this.seen.values().next().value);
      this.onEvent(event);
    };
    socket.onerror = () => { if (this.socket === socket) socket.close(); };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      if (this.wanted) this.retry();
    };
  }
  retry() {
    if (!this.wanted || this.timer !== null) return;
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(this.attempt++, 5)) + Math.floor(this.random() * 500);
    this.onStatus('retrying', 'Desconectado · reintento en ' + Math.ceil(delay / 1000) + ' s');
    this.timer = this.schedule(() => { this.timer = null; this.connect(); }, delay);
  }
  disconnect() {
    this.wanted = false; this.attempt = 0;
    if (this.timer !== null) this.cancel(this.timer);
    this.timer = null;
    const socket = this.socket; this.socket = null;
    if (socket) { socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null; socket.close(); }
    this.onStatus('closed', 'Desconectado');
  }
}

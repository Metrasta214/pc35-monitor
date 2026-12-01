const COOKIE = 'pc35_browser_shared_v1';
let readiness;
function read() {
  const values = document.cookie.split(';').map(item => item.trim()).filter(item => item.startsWith(COOKIE + '=')).map(item => item.slice(COOKIE.length + 1));
  return values.length === 1 && /^[0-9a-f]{64}$/.test(values[0]) ? values[0] : null;
}
export async function browserSession() {
  if (!readiness) readiness = new Promise((resolve, reject) => {
    const frame = document.createElement('iframe'); frame.hidden = true;
    frame.title = 'Sincronización privada con el Chat';
    frame.src = new URL('/pc35-chat/monitor-session.html?v=52', location.origin).href;
    const finish = (error) => {
      clearTimeout(timer); window.removeEventListener('message', receive); frame.remove();
      if (error) { readiness = null; reject(error); } else resolve();
    };
    const receive = event => {
      if (event.origin !== location.origin || event.source !== frame.contentWindow ||
          event.data?.type !== 'pc35-monitor-session' || event.data?.version !== 1) return;
      finish(event.data.ready === true && read() ? null : new Error('Activa las cookies para consultar el historial de este navegador.'));
    };
    const timer = setTimeout(() => finish(new Error('No se pudo vincular el historial. Abre el Chat, actualízalo y vuelve al Monitor.')), 15_000);
    window.addEventListener('message', receive); document.body.append(frame);
  });
  await readiness;
  const token = read();
  if (!token) { readiness = null; throw new Error('La sesión del navegador cambió. Actualiza el Monitor para recuperar su historial.'); }
  return token;
}

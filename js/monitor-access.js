let token = '';
try { token = globalThis.sessionStorage?.getItem('pc35-monitor-access') || ''; } catch {}
export const monitorToken = () => token;
export function setMonitorToken(value) {
  token = typeof value === 'string' ? value.trim() : '';
  try {
    if (token) globalThis.sessionStorage?.setItem('pc35-monitor-access', token);
    else globalThis.sessionStorage?.removeItem('pc35-monitor-access');
  } catch {}
}

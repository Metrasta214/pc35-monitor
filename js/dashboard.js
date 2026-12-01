/** One browser and one filter set for cards, charts and the first history page. */
export async function loadDashboard(get, filters, limit, signal) {
  const scope = { ...filters };
  for (let attempt = 0; attempt < 2; attempt++) {
    const [stats, topics, list] = await Promise.all([
      get('/monitor/stats', scope, signal), get('/monitor/topics', scope, signal),
      get('/monitor/conversations', { ...scope, limit }, signal),
    ]);
    const listedMessages = list.items.reduce((sum, item) => sum + item.mensajes, 0);
    const consistent = topics.items.reduce((sum, item) => sum + item.conversaciones, 0) === stats.total_conversaciones &&
      list.items.length <= stats.total_conversaciones && listedMessages <= stats.total_mensajes &&
      (list.next_cursor !== null || (list.items.length === stats.total_conversaciones && listedMessages === stats.total_mensajes));
    if (consistent) return { stats, topics, list };
    if (signal?.aborted) throw new DOMException('Consulta reemplazada.', 'AbortError');
  }
  throw new Error('El historial cambió mientras se consultaba. Pulsa Actualizar datos para volver a sincronizar.');
}

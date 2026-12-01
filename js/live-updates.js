// Keep existing message elements while an automatic update is in flight.
export function reconcileMessages(host, items, create, cache) {
  const keep = new Set();
  for (let index = 0; index < items.length; index++) {
    const item = items[index], key = String(item.id), signature = JSON.stringify(item);
    keep.add(key);
    let entry = cache.get(key);
    if (!entry || entry.signature !== signature) {
      const element = create(item);
      if (entry) entry.element.replaceWith(element);
      entry = { signature, element }; cache.set(key, entry);
    }
    const current = host.children[index];
    if (current !== entry.element) host.insertBefore(entry.element, current || null);
  }
  for (const [key, entry] of cache) {
    if (!keep.has(key)) { entry.element.remove(); cache.delete(key); }
  }
}

// Refresh the already visible window, including new messages if it was complete.
export async function readMessageWindow(read, visibleCount, wasComplete) {
  const items = []; let cursor = null;
  do {
    const limit = Math.min(100, Math.max(20, visibleCount - items.length));
    const page = await read({ limit, cursor });
    items.push(...page.items); cursor = page.next_cursor;
  } while (cursor && (wasComplete || items.length < visibleCount));
  return { items, next_cursor: cursor };
}

export function needsFallback(state, wanted, hidden) {
  return wanted && !hidden && state !== 'open';
}

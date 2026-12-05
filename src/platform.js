function deadline(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function connectPlatform(bridge, local, onBest, timeout = 2200) {
  const key = 'gribopad_best_v1';
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  let best = 0, remote = 0, writable = false, saving = false;
  try { const n = Number(local?.getItem(key)); if (valid(n)) best = n; } catch {}
  function remember(n) {
    if (!valid(n) || n <= best) return;
    best = n;
    try { local?.setItem(key, String(best)); } catch {}
    onBest(best);
  }
  async function flush() {
    if (!writable || saving || best <= remote) return;
    saving = true;
    try {
      while (best > remote) {
        const snapshot = best;
        const res = await deadline(bridge.send('VKWebAppStorageSet', {key, value:String(snapshot)}), timeout);
        if (!res?.result) break;
        remote = snapshot;
      }
    } catch {} finally { saving = false; }
  }
  const initialized = (async () => {
    try {
      const init = await deadline(bridge.send('VKWebAppInit'), timeout);
      return init?.result === true;
    } catch { return false; }
  })();
  const ready = (async () => {
    try {
      if (!await initialized) return 'local';
      if (!await deadline(bridge.supportsAsync('VKWebAppStorageGet'), timeout)) return 'local';
      const data = await deadline(bridge.send('VKWebAppStorageGet', {keys:[key]}), timeout);
      const entry = data.keys.find(item => item.key === key);
      if (!entry || !valid(Number(entry.value))) return 'local';
      remote = Number(entry.value);
      remember(remote);
      writable = await deadline(bridge.supportsAsync('VKWebAppStorageSet'), timeout);
      await flush();
      return writable ? 'connected' : 'local';
    } catch { return 'local'; }
  })();
  return {ready, initialized, get best(){return best;}, record(n){remember(n); return flush();}};
}

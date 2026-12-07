function deadline(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function connectPlatform(bridge, local, onBest, {launch = new URLSearchParams(), timeout = 2200} = {}) {
  const key = 'gribopad_best_v1';
  const app = launch.get('vk_app_id');
  const user = launch.get('vk_user_id');
  const hasVKParams = [...launch.keys()].some(k => k === 'sign' || k.startsWith('vk_'));
  const scoped = Boolean(launch.get('sign')) && /^[1-9]\d*$/.test(app) && /^[1-9]\d*$/.test(user)
    && ['vk_app_id','vk_user_id','sign'].every(k => launch.getAll(k).length === 1);
  // VK Storage already scopes its keys. Only the browser cache needs a namespace.
  // Incomplete launch data uses memory. Guest scores stay on this device.
  const localKey = scoped ? key + '_' + app + '_' + user : hasVKParams ? null : key;
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  let best = 0, remote = 0, writable = false, saving = false;
  try { const n = localKey ? Number(local?.getItem(localKey)) : 0; if (valid(n)) best = n; } catch {}
  function remember(n) {
    if (!valid(n) || n <= best) return;
    best = n;
    try { if (localKey) local?.setItem(localKey, String(best)); } catch {}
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
      if (!await initialized || !scoped) return 'local';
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

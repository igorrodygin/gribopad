function deadline(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// A trail save contains only personal records. Stars, achievements and completed
// lessons can be merged in any order, including with a delayed cloud response.
function readTrail(raw) {
  let value;
  try { value = JSON.parse(raw); } catch {}
  const flags = n => Number.isSafeInteger(n) && n >= 0 && n < 65536 ? n : 0;
  const stars = Array.from({length:9}, (_,i) => {
    const n = value?.stars?.[i];
    return Number.isInteger(n) && n >= 0 && n <= 3 ? n : 0;
  });
  return {stars, awards:flags(value?.awards), lessons:flags(value?.lessons)};
}
function mergeTrail(a,b) {
  return {
    stars:a.stars.map((n,i) => Math.max(n,b.stars[i])),
    awards:a.awards | b.awards,
    lessons:a.lessons | b.lessons
  };
}

function connectPlatform(bridge, local, onBest, {
  launch = new URLSearchParams(), timeout = 2200, onTrail, saveInterval = 0
} = {}) {
  const key = 'gribopad_best_v1', trailKey = 'gribopad_trail_v1';
  const app = launch.get('vk_app_id');
  const ok = launch.get('vk_client') === 'ok';
  const idField = ok ? 'vk_ok_user_id' : 'vk_user_id';
  const user = launch.get(idField);
  const hasVKParams = [...launch.keys()].some(k => k === 'sign' || k.startsWith('vk_'));
  const scoped = Boolean(launch.get('sign')) && /^[1-9]\d*$/.test(app) && /^[1-9]\d*$/.test(user)
    && launch.getAll('vk_client').length <= 1
    && ['vk_app_id',idField,'sign'].every(k => launch.getAll(k).length === 1);
  // VK scopes remote keys itself. Malformed launches have no access to guest saves.
  const localKey = k => scoped ? k + (ok ? '_ok_' : '_') + app + '_' + user : hasVKParams ? null : k;
  function read(k) {
    try { if (localKey(k)) return local?.getItem(localKey(k)); } catch {}
  }
  function write(k, value) {
    try { if (localKey(k)) local?.setItem(localKey(k),value); } catch {}
  }
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const cached = Number(read(key));
  let best = valid(cached) ? cached : 0, trail = readTrail(read(trailKey));
  let remote = 0, remoteTrail, writable = false, saving = false, timer, nextSave = 0, syncRequested = false;
  function remember(n) {
    if (!valid(n) || n <= best) return;
    best = n;
    write(key, String(best));
    onBest(best);
  }
  function rememberTrail(record) {
    const next = mergeTrail(trail,record);
    if (JSON.stringify(next) === JSON.stringify(trail)) return;
    trail = next;
    write(trailKey, JSON.stringify(trail));
    onTrail?.(trail);
  }
  const dirty = () => best > remote || (remoteTrail !== undefined && JSON.stringify(trail) !== remoteTrail);
  // Limit cloud traffic during fast play. Local checkpoints are synchronous.
  async function flush() {
    if (!writable || saving || !dirty()) return;
    clearTimeout(timer);
    if (nextSave > Date.now()) {
      timer = setTimeout(flush, nextSave - Date.now());
      return;
    }
    saving = true;
    try {
      do {
        syncRequested = false;
        const updates = [];
        if (remoteTrail !== undefined && JSON.stringify(trail) !== remoteTrail)
          updates.push({key:trailKey, value:JSON.stringify(trail)});
        if (best > remote) updates.push({key,value:String(best)});
        for (const snapshot of updates) {
          const res = await deadline(bridge.send('VKWebAppStorageSet',snapshot),timeout);
          if (res?.result !== true) return;
          if (snapshot.key === key) remote = Number(snapshot.value);
          else remoteTrail = snapshot.value;
        }
        nextSave = Date.now() + saveInterval;
      } while (dirty() && (!saveInterval || syncRequested));
      if (dirty()) timer = setTimeout(flush, saveInterval);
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
      const keys = onTrail ? [key,trailKey] : [key];
      const data = await deadline(bridge.send('VKWebAppStorageGet', {keys}), timeout);
      const entry = data.keys.find(item => item.key === key);
      if (!entry || !valid(Number(entry.value))) return 'local';
      remote = Number(entry.value);
      remember(remote);
      const journal = data.keys.find(item => item.key === trailKey);
      if (journal && onTrail && typeof journal.value === 'string') {
        const loaded = readTrail(journal.value);
        remoteTrail = JSON.stringify(loaded);
        rememberTrail(loaded);
      }
      writable = await deadline(bridge.supportsAsync('VKWebAppStorageSet'), timeout);
      await flush();
      return writable ? 'connected' : 'local';
    } catch { return 'local'; }
  })();
  return {
    ready, initialized, get best(){return best;}, get trail(){return {...trail,stars:[...trail.stars]};},
    record(n){remember(n); return flush();},
    checkpoint(value) {rememberTrail(readTrail(JSON.stringify(value))); return flush();},
    sync(){syncRequested=true;nextSave=0;return flush();}
  };
}

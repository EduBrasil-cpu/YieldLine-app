// Offline support: records typed while there is no network are kept on the
// phone and sent later. Each queued record gets its own id up front, so if a
// send half worked (saved but the reply was lost) sending again cannot create
// a second copy: the database says "already exists" and we treat that as done.

const qKey = (profileId) => `yl_queue_${profileId}`;
const cKey = (userId) => `yl_cache_${userId}`;

function newId() {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch (e) {}
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return `${h()}${h()}-${h()}-4${h().slice(1)}-a${h().slice(1)}-${h()}${h()}${h()}`;
}

function announce() {
  try { window.dispatchEvent(new Event("yl-queue-changed")); } catch (e) {}
}

export function readQueue(profileId) {
  try {
    const v = JSON.parse(localStorage.getItem(qKey(profileId)) || "[]");
    return Array.isArray(v) ? v : [];
  } catch (e) {
    return [];
  }
}

function writeQueue(profileId, list) {
  try { localStorage.setItem(qKey(profileId), JSON.stringify(list)); } catch (e) {}
  announce();
}

// row is the exact object that will go into the records table.
export function addToQueue(profileId, row) {
  const id = row.id || newId();
  const list = readQueue(profileId);
  list.push({ id, queuedAt: new Date().toISOString(), row: { ...row, id } });
  writeQueue(profileId, list);
  return id;
}

export function removeFromQueue(profileId, id) {
  writeQueue(profileId, readQueue(profileId).filter(x => x.id !== id));
}

export function newRecordId() {
  return newId();
}

export function isNetworkError(err) {
  const msg = String((err && (err.message || err.details)) || err || "");
  return /failed to fetch|networkerror|network request|load failed|timeout|timed out|fetch|offline/i.test(msg);
}

export function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("network timeout")), ms);
    Promise.resolve(promise).then(
      v => { clearTimeout(timer); resolve(v); },
      e => { clearTimeout(timer); reject(e); }
    );
  });
}

let flushing = false;

// Try to send everything waiting. Returns { sent, waiting, offline }.
export async function flushQueue(supabase, profileId) {
  if (flushing) return { sent: 0, waiting: readQueue(profileId).length, offline: false };
  flushing = true;
  let sent = 0;
  let offline = false;
  try {
    const list = readQueue(profileId);
    for (const item of list) {
      let res;
      try {
        res = await withTimeout(supabase.from("records").insert(item.row), 20000);
      } catch (e) {
        offline = true;
        break;
      }
      const error = res && res.error;
      if (!error || error.code === "23505") {
        removeFromQueue(profileId, item.id);
        sent += 1;
      } else if (isNetworkError(error)) {
        offline = true;
        break;
      } else {
        // The database refused this record (for example, own phone number).
        // Keep it and show the reason so the trader can fix or remove it.
        const cur = readQueue(profileId).map(x =>
          x.id === item.id ? { ...x, error: String(error.message || "Could not save") } : x
        );
        writeQueue(profileId, cur);
      }
    }
  } finally {
    flushing = false;
  }
  return { sent, waiting: readQueue(profileId).length, offline };
}

// A copy of what the trader last saw, so the app can open with no network.
export function readCache(userId) {
  try { return JSON.parse(localStorage.getItem(cKey(userId)) || "null"); } catch (e) { return null; }
}

export function saveCache(userId, patch) {
  try {
    const cur = readCache(userId) || {};
    const next = { ...cur, ...patch, savedAt: new Date().toISOString() };
    if (patch.records) next.records = { ...(cur.records || {}), ...patch.records };
    localStorage.setItem(cKey(userId), JSON.stringify(next));
  } catch (e) {}
}

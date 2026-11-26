// Tiny IndexedDB wrapper. One store: "tests", keyPath "id".
const DB_NAME = "plant-quiz";
const STORE = "tests";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const result = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(result && "result" in result ? result.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const saveTest = (test) => tx("readwrite", (s) => s.put(test));
export const deleteTest = (id) => tx("readwrite", (s) => s.delete(id));
export const clearAll = () => tx("readwrite", (s) => s.clear());

export async function listTests() {
  const all = await tx("readonly", (s) => s.getAll());
  return (all || []).sort((a, b) => b.finishedAt - a.finishedAt);
}

export async function exportJSON() {
  return JSON.stringify(await listTests(), null, 2);
}

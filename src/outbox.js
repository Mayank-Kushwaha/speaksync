// IndexedDB store for clips and texts waiting to be sent. IndexedDB keeps
// Blobs directly and survives reloads and closing the browser.
const DB_NAME = 'speaksync';
const STORE = 'outbox';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, op) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = op(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export const outboxPut = (entry) => run('readwrite', (s) => s.put(entry));
export const outboxAll = () => run('readonly', (s) => s.getAll());
export const outboxDelete = (id) => run('readwrite', (s) => s.delete(id));

const DATABASE_NAME = 'forumforge-video-archive';
const DATABASE_VERSION = 1;
const STORE_NAME = 'renders';

function openDatabase(indexedDB = globalThis.indexedDB) {
  if (!indexedDB) return Promise.reject(new Error('IndexedDB indisponible dans ce navigateur.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Ouverture de l’archive vidéo impossible.'));
    request.onblocked = () => reject(new Error('Archive vidéo bloquée par un autre onglet.'));
  });
}

async function withStore(mode, operation, indexedDB) {
  const database = await openDatabase(indexedDB);
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, mode);
    const request = operation(transaction.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Opération d’archive vidéo impossible.'));
    transaction.oncomplete = () => database.close();
    transaction.onerror = () => { database.close(); reject(transaction.error || new Error('Écriture vidéo interrompue.')); };
    transaction.onabort = () => { database.close(); reject(transaction.error || new Error('Écriture vidéo annulée.')); };
  });
}

export function saveVideoArchive(id, blob, indexedDB) {
  if (!id || !(blob instanceof Blob) || !blob.size) return Promise.reject(new TypeError('Rendu vidéo invalide.'));
  return withStore('readwrite', (store) => store.put(blob, String(id)), indexedDB);
}

export function loadVideoArchive(id, indexedDB) {
  if (!id) return Promise.resolve(null);
  return withStore('readonly', (store) => store.get(String(id)), indexedDB);
}

export function deleteVideoArchive(id, indexedDB) {
  if (!id) return Promise.resolve();
  return withStore('readwrite', (store) => store.delete(String(id)), indexedDB);
}

export function saveVoiceArchive(id, blob, indexedDB) {
  if (!id || !(blob instanceof Blob) || !blob.size) return Promise.reject(new TypeError('Piste vocale invalide.'));
  return withStore('readwrite', (store) => store.put(blob, `voice:${String(id)}`), indexedDB);
}

export function loadVoiceArchive(id, indexedDB) {
  if (!id) return Promise.resolve(null);
  return withStore('readonly', (store) => store.get(`voice:${String(id)}`), indexedDB);
}

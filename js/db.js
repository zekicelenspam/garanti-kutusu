// IndexedDB katmanı. Sunucu yok; tüm veri cihazda.
// Store'lar:
//   products : { id, name, category, store, purchaseDate, warrantyMonths, serial, note, fileIds[], createdAt, updatedAt }
//   files    : { id, productId, name, type, size, blob }
//   meta     : { key, value }   (lisans durumu, ayarlar vb.)

const DB_NAME = 'garanti-kutusu';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('products')) db.createObjectStore('products', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('files')) {
        const fs = db.createObjectStore('files', { keyPath: 'id' });
        fs.createIndex('productId', 'productId', { unique: false });
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const done = (tx) => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error('İşlem iptal edildi'));
});
const result = (req) => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// ---- Ürünler ----
export async function getAllProducts() {
  const db = await open();
  return result(db.transaction('products').objectStore('products').getAll());
}

export async function getProduct(id) {
  const db = await open();
  return result(db.transaction('products').objectStore('products').get(id));
}

export async function countProducts() {
  const db = await open();
  return result(db.transaction('products').objectStore('products').count());
}

/**
 * Ürünü ve yeni dosyalarını tek işlemde kaydeder.
 * newFiles: [{ name, type, size, blob }], removedFileIds: [id]
 */
export async function saveProduct(product, newFiles = [], removedFileIds = []) {
  const db = await open();
  const tx = db.transaction(['products', 'files'], 'readwrite');
  const ps = tx.objectStore('products');
  const fs = tx.objectStore('files');
  const now = new Date().toISOString();
  const p = { ...product };
  if (!p.id) { p.id = uid(); p.createdAt = now; }
  p.updatedAt = now;
  p.fileIds = (p.fileIds || []).filter((id) => !removedFileIds.includes(id));
  for (const id of removedFileIds) fs.delete(id);
  for (const f of newFiles) {
    const id = uid();
    fs.put({ id, productId: p.id, name: f.name, type: f.type, size: f.size, blob: f.blob });
    p.fileIds.push(id);
  }
  ps.put(p);
  await done(tx);
  return p;
}

export async function deleteProduct(id) {
  const db = await open();
  const tx = db.transaction(['products', 'files'], 'readwrite');
  const fs = tx.objectStore('files');
  const keys = await result(fs.index('productId').getAllKeys(id));
  keys.forEach((k) => fs.delete(k));
  tx.objectStore('products').delete(id);
  await done(tx);
}

// ---- Dosyalar ----
export async function getFilesForProduct(product) {
  const db = await open();
  const store = db.transaction('files').objectStore('files');
  const files = await Promise.all((product.fileIds || []).map((id) => result(store.get(id))));
  return files.filter(Boolean);
}

export async function getAllFiles() {
  const db = await open();
  return result(db.transaction('files').objectStore('files').getAll());
}

// ---- Toplu (yedekten geri yükleme) ----
export async function bulkPut(products, files) {
  const db = await open();
  const tx = db.transaction(['products', 'files'], 'readwrite');
  const ps = tx.objectStore('products');
  const fs = tx.objectStore('files');
  // Güncellenen ürünlerin artık kullanılmayan eski belgelerini sil (sahipsiz kalmasın)
  const idx = fs.index('productId');
  for (const p of products) {
    const keep = new Set(p.fileIds || []);
    const keys = await result(idx.getAllKeys(p.id));
    keys.filter((k) => !keep.has(k)).forEach((k) => fs.delete(k));
  }
  products.forEach((p) => ps.put(p));
  files.forEach((f) => fs.put(f));
  await done(tx);
}

// ---- Meta ----
export async function getMeta(key, fallback = null) {
  const db = await open();
  const row = await result(db.transaction('meta').objectStore('meta').get(key));
  return row ? row.value : fallback;
}

export async function setMeta(key, value) {
  const db = await open();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  await done(tx);
}

/** Tarayıcıdan kalıcı depolama iste (iOS/Android'de verinin silinmesini zorlaştırır) */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch { /* yoksay */ }
}

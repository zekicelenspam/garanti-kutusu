// Yedekleme: tüm veri tek .zip dosyasına
//   garanti-kutusu.json  → ürünler + dosya kayıtları (meta)
//   dosyalar/<id>_<ad>   → orijinal fotoğraf/PDF'ler
// İçe aktarma .zip veya (eski/elle hazırlanmış) .json kabul eder; .json'da dosyalar base64 gömülü olabilir.

import { getAllProducts, getAllFiles, bulkPut } from './db.js';
import { loadJSZip } from './platform.js';
import { toISO, today } from './dates.js';

const APP = 'garanti-kutusu';
const FORMAT = 1;

const safeName = (s) => s.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80);

export async function exportBackup() {
  const JSZip = await loadJSZip();
  const [products, files] = await Promise.all([getAllProducts(), getAllFiles()]);
  const zip = new JSZip();
  const fileMeta = files.map((f) => {
    const path = `dosyalar/${f.id}_${safeName(f.name)}`;
    zip.file(path, f.blob);
    return { id: f.id, productId: f.productId, name: f.name, type: f.type, size: f.size, path };
  });
  zip.file('garanti-kutusu.json', JSON.stringify({
    app: APP, format: FORMAT, exportedAt: new Date().toISOString(), products, files: fileMeta,
  }, null, 2));
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
  return { blob, filename: `garanti-kutusu-yedek-${toISO(today())}.zip`, productCount: products.length, fileCount: files.length };
}

function base64ToBlob(b64, type) {
  const bin = atob(b64.includes(',') ? b64.split(',')[1] : b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type });
}

/** Yedeği okur ve doğrular; henüz yazmaz. */
export async function readBackup(file) {
  let data, zip = null;
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    const JSZip = await loadJSZip();
    zip = await JSZip.loadAsync(file);
    const entry = zip.file('garanti-kutusu.json');
    if (!entry) throw new Error('Bu zip bir Garanti Kutusu yedeği değil.');
    data = JSON.parse(await entry.async('string'));
  } else {
    data = JSON.parse(await file.text());
  }
  if (data.app !== APP || !Array.isArray(data.products)) throw new Error('Yedek dosyası tanınmadı.');

  const files = [];
  for (const f of data.files || []) {
    let blob = null;
    if (zip && f.path && zip.file(f.path)) blob = new Blob([await zip.file(f.path).async('arraybuffer')], { type: f.type });
    else if (f.data) blob = base64ToBlob(f.data, f.type);
    if (blob) files.push({ id: f.id, productId: f.productId, name: f.name, type: f.type, size: blob.size, blob });
  }
  const products = data.products.filter((p) => p && p.id && p.name && p.purchaseDate);
  const known = new Set(files.map((f) => f.id));
  products.forEach((p) => { p.fileIds = (p.fileIds || []).filter((id) => known.has(id)); });
  return { products, files, exportedAt: data.exportedAt };
}

/** Aynı kimlikli kayıtlar güncellenir, yeniler eklenir. */
export async function applyBackup({ products, files }) {
  await bulkPut(products, files);
}

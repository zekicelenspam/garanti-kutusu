// Faturadan / garanti belgesinden bilgi okuma — tamamen cihazda (Tesseract.js, Türkçe).
// 1) Görüntü canvas'ta temizlenir (gri ton, arka plan dengeleme, kontrast)
// 2) Tesseract metni çıkarır  3) parseDocText() alanları tahmin eder.
// Kütüphane ve Türkçe dil dosyası vendor/ocr/ altında; ilk kullanımda yüklenir, sonra önbellekte kalır.

// ------------------------------------------------------------ sözlükler
const BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Huawei', 'Oppo', 'Realme', 'Honor', 'Lenovo', 'Asus', 'Acer', 'Dell', 'HP', 'MSI', 'Casper', 'Monster',
  'Sony', 'LG', 'Philips', 'TCL', 'Toshiba', 'JBL', 'Bose', 'Marshall', 'Anker', 'Arçelik', 'Beko', 'Vestel', 'Bosch', 'Siemens', 'Profilo',
  'Grundig', 'Altus', 'Regal', 'Electrolux', 'Whirlpool', 'Indesit', 'Miele', 'Dyson', 'Tefal', 'Braun', 'Rowenta', 'Fakir', 'Karaca', 'Arzum',
  'Sinbo', 'Kiwi', 'Korkmaz', 'Schafer', 'Delonghi', "De'Longhi", 'Nespresso', 'Krups', 'Kenwood', 'Omron', 'Microlife', 'Rossmax', 'Canon', 'Nikon',
  'Fujifilm', 'GoPro', 'Garmin', 'Casio', 'Fossil', 'Amazfit', 'Logitech', 'Razer', 'Nintendo', 'PlayStation', 'Xbox', 'Daikin', 'Mitsubishi',
  'Baymak', 'Demirdöküm', 'Vaillant', 'ECA', 'Ariston', 'Remington', 'Babyliss', 'Panasonic', 'Sharp', 'Hitachi', 'Stanley', 'Makita', 'Black+Decker'];

const STORES = ['Teknosa', 'MediaMarkt', 'Media Markt', 'Vatan Bilgisayar', 'Trendyol', 'Hepsiburada', 'Amazon', 'n11', 'Pazarama', 'Çiçeksepeti',
  'Gold', 'Bimeks', 'Koçtaş', 'IKEA', 'Decathlon', 'Boyner', 'Migros', 'CarrefourSA', 'A101', 'BİM', 'Şok', 'Gratis', 'Watsons', 'Idefix', 'D&R', 'Evkur', 'Bauhaus'];

// [anahtar kelime, kategori]
const TYPES = [
  ['buzdolabı', 'Beyaz eşya'], ['derin dondurucu', 'Beyaz eşya'], ['çamaşır makinesi', 'Beyaz eşya'], ['kurutma makinesi', 'Beyaz eşya'],
  ['bulaşık makinesi', 'Beyaz eşya'], ['ankastre', 'Beyaz eşya'], ['fırın', 'Beyaz eşya'], ['ocak', 'Beyaz eşya'], ['davlumbaz', 'Beyaz eşya'],
  ['klima', 'Beyaz eşya'], ['kombi', 'Beyaz eşya'],
  ['televizyon', 'Televizyon'], ['led tv', 'Televizyon'], ['smart tv', 'Televizyon'],
  ['akıllı telefon', 'Telefon'], ['cep telefonu', 'Telefon'], ['telefon', 'Telefon'],
  ['tablet', 'Tablet'], ['dizüstü bilgisayar', 'Bilgisayar'], ['notebook', 'Bilgisayar'], ['laptop', 'Bilgisayar'], ['bilgisayar', 'Bilgisayar'], ['monitör', 'Bilgisayar'],
  ['kulaklık', 'Ses sistemi'], ['hoparlör', 'Ses sistemi'], ['soundbar', 'Ses sistemi'], ['ses sistemi', 'Ses sistemi'],
  ['robot süpürge', 'Küçük ev aleti'], ['süpürge', 'Küçük ev aleti'], ['ütü', 'Küçük ev aleti'], ['kahve makinesi', 'Küçük ev aleti'],
  ['espresso', 'Küçük ev aleti'], ['blender', 'Küçük ev aleti'], ['mutfak robotu', 'Küçük ev aleti'], ['tost makinesi', 'Küçük ev aleti'],
  ['airfryer', 'Küçük ev aleti'], ['fritöz', 'Küçük ev aleti'], ['mikrodalga', 'Küçük ev aleti'], ['çay makinesi', 'Küçük ev aleti'],
  ['su ısıtıcı', 'Küçük ev aleti'], ['kettle', 'Küçük ev aleti'], ['saç kurutma', 'Küçük ev aleti'], ['tıraş makinesi', 'Küçük ev aleti'],
  ['epilatör', 'Küçük ev aleti'], ['saç düzleştirici', 'Küçük ev aleti'],
  ['nebülizör', 'Sağlık'], ['tansiyon aleti', 'Sağlık'], ['tansiyon ölçer', 'Sağlık'], ['termometre', 'Sağlık'], ['şeker ölçüm', 'Sağlık'],
  ['fotoğraf makinesi', 'Kamera'], ['kamera', 'Kamera'], ['oyun konsolu', 'Oyun konsolu'], ['konsol', 'Oyun konsolu'],
  ['akıllı saat', 'Saat'], ['kol saati', 'Saat'], ['saat', 'Saat'], ['bisiklet', 'Bisiklet'], ['scooter', 'Bisiklet'],
  ['yatak', 'Mobilya'], ['koltuk', 'Mobilya'], ['matkap', 'Diğer'],
];

const LABEL_WORDS = new Set(['siyah', 'beyaz', 'gri', 'gümüş', 'mavi', 'kırmızı', 'altın', 'inox', 'renk', 'cinsi', 'ürün', 'ürünün', 'malın', 'adı', 'markası', 'modeli', 'türü', 'açıklama']);

// ------------------------------------------------------------ yardımcılar
const lower = (s) => s.toLocaleLowerCase('tr');
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pad = (n) => String(n).padStart(2, '0');
const isWordChar = (c) => !!c && /[a-zçğıöşü0-9]/i.test(c);

function countWord(hay, word) {
  // kelime sınırlı arama (OCR gürültüsüne karşı kısa markalarda şart)
  let n = 0, i = 0;
  const w = lower(word);
  while ((i = hay.indexOf(w, i)) !== -1) {
    const ok = w.length > 4 || (!isWordChar(hay[i - 1]) && !isWordChar(hay[i + w.length]));
    if (ok) n++;
    i += w.length;
  }
  return n;
}

const titleWord = (w) => (/^[A-ZÇĞİÖŞÜ]{4,}$/.test(w) ? w[0] + lower(w.slice(1)) : w);

// ------------------------------------------------------------ ayrıştırıcı (saf fonksiyon, test edilebilir)
export function parseDocText(text, { today = new Date() } = {}) {
  const raw = String(text || '').replace(/[|¦]/g, ' ').replace(/[ \t]+/g, ' ');
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const low = lower(raw);
  const out = { found: [] };

  // Garanti süresi (OCR gürültüsüne toleranslı: "Şaranti Süresi: 3Y1" gibi)
  const unitMonths = (n, u) => (/^a/.test(u) ? n : n * 12);
  // önce etiketli alan ("Garanti Süresi: 3 Yıl"), cümle içindekiler ("aksesuarlar için garanti süresi 1 yıldır") en son
  let wm = low.match(/aranti\s*s[üu]res[iı]\s*[:;]\s*(\d{1,2})\s*(y|ay)/)
    || low.match(/(?<!tamir\s)s[üu]res[iı]\s*[:;]\s*(\d{1,2})\s*(y(?![a-zçğıöşü]{3})|ay\b)/)
    || low.match(/(\d{1,2})\s*(y[ıi1]l|ay)\s*(?:süreyle\s*)?garanti/)
    || low.match(/ba[şs]lar\s*ve\s*(\d{1,2})\s*(y[ıi1]l|ay)/);
  let months = wm ? unitMonths(Number(wm[1]), wm[2]) : 0;
  if (!months) {
    // genel cümleler: "garanti süresi ... 2 yıldır" — aksesuar gibi kısa süreler yerine en uzunu
    for (const m of low.matchAll(/garanti\s*s[üu]res[iı][^.\n]{0,40}?\b(\d{1,2})\s*(y[ıi]l|ay)/g)) months = Math.max(months, unitMonths(Number(m[1]), m[2]));
  }
  if (months >= 1 && months <= 240) { out.warrantyMonths = months; out.found.push('warrantyMonths'); }

  // Tarih: yasa tarihleri ("11/01/2011 tarihli ...") ve gelecek tarihler elenir; etiketli satırlar öncelikli
  const minDate = new Date(today.getFullYear() - 15, 0, 1);
  const dates = [];
  lines.forEach((line, li) => {
    const l = lower(line);
    for (const m of line.matchAll(/\b(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*((?:19|20)\d{2})\b/g)) {
      const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const dt = new Date(y, mo - 1, d);
      if (dt.getMonth() !== mo - 1 || dt > today || dt < minDate) continue;
      const after = l.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (/tarihli|sayılı/.test(after)) continue;
      const ctx = l + ' ' + lower(lines[li - 1] || '');
      const score = /teslim/.test(ctx) ? 3 : /fatura|satış|düzenlenme|tarih/.test(ctx) ? 2 : 1;
      dates.push({ dt, score });
    }
  });
  if (dates.length) {
    dates.sort((a, b) => b.score - a.score || b.dt - a.dt);
    const dt = dates[0].dt;
    out.purchaseDate = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    out.found.push('purchaseDate');
  }

  // Seri no
  const sm = raw.match(/(?:seri\s*(?:no|numaras[ıi])|s\/n|serial(?:\s*no)?)\s*[:;.]?\s*([A-Z0-9][A-Z0-9\-\/]{4,24})/i);
  if (sm && /\d/.test(sm[1]) && !/^barkod/i.test(sm[1])) { out.serial = sm[1].toUpperCase(); out.found.push('serial'); }

  // Marka: en çok geçen
  let brand = null, best = 0;
  for (const b of BRANDS) {
    const n = countWord(low, b);
    if (n > best) { best = n; brand = b; }
  }
  if (brand) out.brand = brand;

  // Model
  const mm = raw.match(/model[iı]?\s*(?:no|kodu|ad[ıi])?\s*[:;.,]\s*([A-Za-z0-9][A-Za-z0-9\-\/(). ]{1,28})/i);
  if (mm) {
    const toks = mm[1].replace(/\s{2,}.*/, '').trim().split(' ');
    const keep = [];
    for (const t of toks) {
      const code = /^\(?[A-Z0-9][A-Z0-9\-\/.]*\)?$/.test(t) && /\d/.test(t);
      if (!code || keep.length >= 2) break;
      keep.push(t);
    }
    const v = keep.join(' ').replace(/[.,;:]+$/, '');
    if (/\d/.test(v) && /[a-z]/i.test(v)) out.model = v;
  }

  // Ürün türü: önce "Cinsi:" etiketi, sonra sözlük
  let typePhrase = null, category = null;
  const cm = raw.match(/(?:cinsi|ürün(?:ün)?\s*ad[ıi]|malın\s*ad[ıi])\s*[:;.,]\s*([^\n:;]{3,60})/i);
  if (cm) {
    const words = [];
    for (const t of cm[1].trim().split(/\s+/)) {
      if (!/^[A-ZÇĞİÖŞÜ]?[a-zçğıöşü]{2,}[.,]?$/.test(t) || words.length >= 4) break; // büyük harfli çöp/etiket gelince dur
      words.push(t.replace(/[.,]$/, ''));
    }
    if (words.length) typePhrase = words.join(' ');
  }
  // Kelime sınırlı eşleşmeler ("Telefonu:" gibi etiketler elenir); en uzun/özel anahtar kazanır
  const hits = [];
  for (const [kw, cat] of TYPES) {
    let i = 0;
    while ((i = low.indexOf(kw, i)) !== -1) {
      if (!isWordChar(low[i - 1]) && !isWordChar(low[i + kw.length])) { hits.push({ kw, cat, i }); break; }
      i += kw.length;
    }
  }
  hits.sort((a, b) => b.kw.length - a.kw.length || a.i - b.i);
  const hit = hits[0];
  if (hit) {
    category = hit.cat;
    if (!typePhrase) {
      const line = lines.find((l) => { const ll = lower(l); const j = ll.indexOf(hit.kw); return j !== -1 && !isWordChar(ll[j - 1]) && !isWordChar(ll[j + hit.kw.length]); }) || '';
      const li = lower(line).indexOf(hit.kw);
      const before = line.slice(0, li).split(/\s+/).filter(Boolean);
      const lead = [];
      for (let i = before.length - 1; i >= 0 && lead.length < 2; i--) {
        const w = before[i].replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '');
        if (w.length < 3 || LABEL_WORDS.has(lower(w)) || /[,:;]$/.test(before[i]) || w !== before[i]) break;
        lead.unshift(w);
      }
      const kwOrig = line.slice(li, li + hit.kw.length) || hit.kw;
      typePhrase = [...lead, kwOrig].join(' ');
    }
  }
  if (typePhrase) typePhrase = typePhrase.split(/\s+/).map(titleWord).join(' ');
  if (category) { out.category = category; out.found.push('category'); }

  // Ürün adı: markanın geçtiği ürün satırı (fişlerde) veya marka + tür + model (garanti belgelerinde)
  let brandLine = null;
  if (out.brand) {
    const bl = lower(out.brand);
    for (const line of lines) {
      const ll = lower(line);
      const j = ll.indexOf(bl);
      if (j === -1 || isWordChar(ll[j - 1]) || /@|www|\bcom\b|posta|servis|ltd|a\.ş|san\.|tic\.|süre|tamir|garanti|iş gün|marka|:/.test(ll)) continue;
      const rest = line.slice(j).replace(/[^A-Za-z0-9ÇĞİÖŞÜçğıöşü\-+/. ]/g, ' ').replace(/\s+/g, ' ').trim();
      const words = rest.split(' ');
      const codeLike = words.slice(1).some((w) => /[a-z]/i.test(w) && /\d/.test(w)) || hits.some((h) => lower(rest).includes(h.kw));
      if (words.length >= 2 && words.length <= 10 && codeLike && (!brandLine || rest.length > brandLine.length)) brandLine = rest;
    }
    if (brandLine) brandLine = brandLine.split(' ').map((w, i) => (i === 0 ? out.brand : titleWord(w))).join(' ');
  }
  const composed = [out.brand, typePhrase, out.model].filter(Boolean).join(' ');
  out.name = brandLine || (typePhrase || out.model ? composed : out.brand) || undefined;
  if (out.name) out.found.push('name');
  out.nameCandidates = [...new Set([brandLine, composed, typePhrase].filter((s) => s && s !== out.brand))].slice(0, 3);

  // Mağaza
  for (const s of STORES) {
    if (countWord(low, s)) { out.store = s === 'Media Markt' ? 'MediaMarkt' : s; out.found.push('store'); break; }
  }
  return out;
}

// ------------------------------------------------------------ görüntü hazırlama
async function prepareImage(blob, mode = 'norm') {
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { bmp = await createImageBitmap(blob); }
  const k = Math.min(2, 2200 / Math.max(bmp.width, bmp.height)); // küçük fotoğraflar büyütülür
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0, w, h);
  if (mode === 'gray') {
    // 2. yöntem: sade gri ton + kontrast germe (bazı belgelerde daha iyi sonuç verir)
    const im = x.getImageData(0, 0, w, h), dd = im.data;
    let lo = 255, hi = 0;
    const g = new Uint8ClampedArray(w * h);
    for (let i = 0, p = 0; i < dd.length; i += 4, p++) { const v = 0.299 * dd[i] + 0.587 * dd[i + 1] + 0.114 * dd[i + 2]; g[p] = v; }
    const hist = new Uint32Array(256); g.forEach((v) => hist[v]++);
    let acc = 0; const n = g.length;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > n * 0.02) { lo = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > n * 0.02) { hi = v; break; } }
    const k2 = 255 / Math.max(1, hi - lo);
    for (let i = 0, p = 0; i < dd.length; i += 4, p++) { const v = (g[p] - lo) * k2; dd[i] = dd[i + 1] = dd[i + 2] = v; dd[i + 3] = 255; }
    x.putImageData(im, 0, 0);
    bmp.close?.();
    return c;
  }
  // Arka plan tahmini: küçült-büyüt = güçlü bulanıklık (gölge, kağıt rengi, katlama izleri)
  const sw = Math.max(8, Math.round(w / 24)), sh = Math.max(8, Math.round(h / 24));
  const s = document.createElement('canvas'); s.width = sw; s.height = sh;
  const sx = s.getContext('2d'); sx.imageSmoothingQuality = 'high'; sx.drawImage(c, 0, 0, sw, sh);
  const b = document.createElement('canvas'); b.width = w; b.height = h;
  const bx = b.getContext('2d', { willReadFrequently: true }); bx.imageSmoothingQuality = 'high'; bx.drawImage(s, 0, 0, w, h);
  const img = x.getImageData(0, 0, w, h), bg = bx.getImageData(0, 0, w, h).data, d = img.data;
  const diff = new Uint8ClampedArray(w * h);
  let maxD = 1;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const gb = 0.299 * bg[i] + 0.587 * bg[i + 1] + 0.114 * bg[i + 2];
    const v = Math.max(0, gb - g);
    diff[p] = v; if (v > maxD) maxD = v;
  }
  const gain = 255 / Math.max(40, maxD * 0.7);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const v = 255 - Math.min(255, diff[p] * gain);
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  bmp.close?.();
  return c;
}

// ------------------------------------------------------------ Tesseract
let workerPromise = null;
let progressCb = null;

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/ocr/tesseract.min.js';
    s.onload = () => res(window.Tesseract);
    s.onerror = () => rej(new Error('Okuma modülü yüklenemedi'));
    document.head.appendChild(s);
  });
}

async function getWorker() {
  if (workerPromise) return workerPromise;
  workerPromise = (async () => {
    const T = await loadTesseract();
    const base = new URL('vendor/ocr/', location.href).href;
    return T.createWorker('tur', 1, {
      workerPath: base + 'worker.min.js',
      corePath: base,
      langPath: base,
      workerBlobURL: false,
      gzip: true,
      logger: (m) => progressCb?.(m),
    });
  })();
  workerPromise.catch(() => { workerPromise = null; });
  return workerPromise;
}

/**
 * Belge fotoğraflarını okur ve alan tahminlerini döndürür.
 * onProgress(text) — kullanıcıya gösterilecek kısa durum metni
 */
export async function readDocuments(blobs, onProgress = () => {}) {
  progressCb = (m) => {
    if (m.status === 'recognizing text') onProgress(`Okunuyor… %${Math.round(m.progress * 100)}`);
    else if (/load|initializ/.test(m.status)) onProgress('Okuma modülü hazırlanıyor…');
  };
  onProgress('Okuma modülü hazırlanıyor…');
  const worker = await getWorker();
  let text = '';
  for (const [i, blob] of blobs.entries()) {
    if (blobs.length > 1) onProgress(`Belge ${i + 1}/${blobs.length} okunuyor…`);
    const { data } = await worker.recognize(await prepareImage(blob, 'norm'));
    text += '\n' + data.text;
  }
  let r = parseDocText(text);
  // Ad veya garanti süresi eksikse ikinci yöntemle tekrar oku, metinleri birleştir
  if (!r.warrantyMonths || !r.name || !r.purchaseDate) {
    for (const blob of blobs) {
      onProgress('İkinci yöntemle okunuyor…');
      const { data } = await worker.recognize(await prepareImage(blob, 'gray'));
      text += '\n' + data.text;
    }
    // İki okumanın birleşik metni yeniden ayrıştırılır (etiketli alanlar önceliğini korur); eksik kalanı ilk okumadan tamamla
    const r1 = r;
    r = parseDocText(text);
    for (const k of ['name', 'warrantyMonths', 'purchaseDate', 'category', 'store', 'serial']) if (r[k] == null && r1[k] != null) r[k] = r1[k];
    r.nameCandidates = [...new Set([...(r.nameCandidates || []), ...(r1.nameCandidates || [])])].slice(0, 3);
  }
  progressCb = null;
  return { ...r, text };
}

export const ocrSupported = () => typeof createImageBitmap === 'function' && typeof WebAssembly === 'object';

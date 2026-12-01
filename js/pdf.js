// "Başvuru dosyası": kapak sayfası + ürünün tüm dosyaları tek PDF.
// Kapak sayfası tuval (canvas) üzerinde çizilir ve görüntü olarak gömülür;
// böylece pdf-lib'in standart fontlarında olmayan Türkçe karakterler (ş, ğ, ı, İ)
// ek font dosyası gerekmeden kusursuz görünür.

import { loadPdfLib } from './platform.js';
import { formatTR, expiryDate, warrantyStatus, remainingLabel } from './dates.js';

const A4 = [595.28, 841.89];
const MARGIN = 28;

async function blobToCanvas(blob, maxSide = 2000) {
  let src;
  try {
    src = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    src = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Görsel okunamadı'));
      img.src = URL.createObjectURL(blob);
    });
  }
  const w = src.width, h = src.height;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

const canvasBytes = (canvas, type = 'image/jpeg', q = 0.85) =>
  new Promise((res) => canvas.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), type, q));

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawCover(product, files) {
  const W = 1240, H = 1754; // A4 @150dpi
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px -apple-system, "Segoe UI", Roboto, "Noto Sans", Arial, sans-serif`;
  const pad = 110;

  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#17485A'; ctx.fillRect(0, 0, W, 16);

  ctx.fillStyle = '#5B6B73'; ctx.font = font(600, 26);
  ctx.fillText('GARANTİ BAŞVURU DOSYASI', pad, 140);

  ctx.fillStyle = '#10232B'; ctx.font = font(700, 58);
  let y = 220;
  for (const line of wrap(ctx, product.name, W - pad * 2)) { ctx.fillText(line, pad, y); y += 70; }

  const end = expiryDate(product);
  const st = warrantyStatus(product);
  const rows = [
    ['Kategori', product.category],
    ['Satın alınan yer', product.store],
    ['Alış tarihi', formatTR(product.purchaseDate)],
    ['Garanti süresi', `${product.warrantyMonths} ay`],
    ['Garanti bitişi', `${formatTR(end)}  (${remainingLabel(st.daysLeft)})`],
    ['Seri no', product.serial],
    ['Not', product.note],
  ].filter(([, v]) => v);

  y += 30;
  ctx.strokeStyle = '#DCE3E6'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
  y += 60;
  const labelW = 300;
  for (const [k, v] of rows) {
    ctx.fillStyle = '#5B6B73'; ctx.font = font(500, 30);
    ctx.fillText(k, pad, y);
    ctx.fillStyle = '#10232B'; ctx.font = font(k === 'Seri no' ? 700 : 500, 32);
    const lines = wrap(ctx, v, W - pad * 2 - labelW);
    lines.forEach((l, i) => ctx.fillText(l, pad + labelW, y + i * 42));
    y += Math.max(1, lines.length) * 42 + 30;
  }

  y += 10;
  ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(W - pad, y); ctx.stroke();
  y += 60;
  ctx.fillStyle = '#10232B'; ctx.font = font(700, 32);
  ctx.fillText(`Ekler (${files.length})`, pad, y);
  y += 50;
  ctx.font = font(400, 28); ctx.fillStyle = '#33464E';
  if (!files.length) ctx.fillText('Bu ürüne eklenmiş belge yok.', pad, y);
  files.forEach((f, i) => {
    if (y > H - 200) return;
    ctx.fillText(`Ek ${i + 1}: ${f.name}`, pad, y);
    y += 40;
  });

  ctx.fillStyle = '#8A989E'; ctx.font = font(400, 22);
  ctx.fillText(`Oluşturma tarihi: ${formatTR(new Date())} · Garanti Kutusu`, pad, H - 80);
  return c;
}

function addImagePage(pdfDoc, img, margin = MARGIN) {
  const page = pdfDoc.addPage(A4);
  const [pw, ph] = A4;
  const k = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
  const w = img.width * k, h = img.height * k;
  page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
}

/** files: db'deki dosya kayıtları ({name, type, blob}) */
export async function buildApplicationPdf(product, files, onProgress = () => {}) {
  const { PDFDocument } = await loadPdfLib();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${product.name} — Garanti başvuru dosyası`);
  pdfDoc.setCreator('Garanti Kutusu');

  const coverBytes = await canvasBytes(drawCover(product, files), 'image/jpeg', 0.92);
  addImagePage(pdfDoc, await pdfDoc.embedJpg(coverBytes), 0);

  const failed = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    onProgress(i + 1, files.length);
    try {
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        const src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
        const pages = await pdfDoc.copyPages(src, src.getPageIndices());
        pages.forEach((p) => pdfDoc.addPage(p));
      } else {
        const canvas = await blobToCanvas(f.blob);
        addImagePage(pdfDoc, await pdfDoc.embedJpg(await canvasBytes(canvas)));
      }
    } catch (e) {
      console.warn('Eklenemedi', f.name, e);
      failed.push(f.name);
    }
  }
  const bytes = await pdfDoc.save();
  return { blob: new Blob([bytes], { type: 'application/pdf' }), failed };
}

/** Yüklemede büyük fotoğrafları küçült (depolama ve yedek boyutu için) */
export async function compressImageIfNeeded(file) {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  if (file.size < 1.2 * 1024 * 1024) return file;
  try {
    const canvas = await blobToCanvas(file, 2400);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    if (!blob || blob.size >= file.size) return file;
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

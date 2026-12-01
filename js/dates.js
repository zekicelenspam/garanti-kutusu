// Tarih yardımcıları. Tüm tarihler cihazın yerel saatinde, 'YYYY-MM-DD' olarak saklanır.

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' -> yerel gece yarısı Date */
export function parseISO(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

/** Date -> 'YYYY-MM-DD' */
export function toISO(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Date | 'YYYY-MM-DD' -> 'gg.aa.yyyy' */
export function formatTR(value) {
  const d = typeof value === 'string' ? parseISO(value) : value;
  if (!d) return '—';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function today() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}

/** Ay ekler; ay sonu taşmalarını kırpar (31.01 + 1 ay = 28/29.02) */
export function addMonths(date, months) {
  const d = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(date.getDate(), lastDay));
  return d;
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function daysBetween(a, b) {
  // Yaz saati farklarından etkilenmemek için UTC üzerinden
  const ua = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const ub = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((ub - ua) / 86400000);
}

/** Ürünün garanti bitiş tarihi (Date) */
export function expiryDate(product) {
  const start = parseISO(product.purchaseDate);
  if (!start) return null;
  return addMonths(start, Number(product.warrantyMonths) || 0);
}

/**
 * Garanti durumu.
 * level: 'expired' | 'red' (≤30 gün) | 'yellow' (≤6 ay) | 'green'
 */
export function warrantyStatus(product, ref = today()) {
  const end = expiryDate(product);
  if (!end) return { level: 'green', daysLeft: Infinity, end: null, progress: 0 };
  const daysLeft = daysBetween(ref, end);
  const start = parseISO(product.purchaseDate);
  const total = Math.max(1, daysBetween(start, end));
  const progress = Math.min(1, Math.max(0, daysBetween(start, ref) / total));
  let level;
  if (daysLeft < 0) level = 'expired';
  else if (daysLeft <= 30) level = 'red';
  else if (end <= addMonths(ref, 6)) level = 'yellow';
  else level = 'green';
  return { level, daysLeft, end, progress };
}

/** "23 gün kaldı", "4 ay kaldı", "1 yıl 2 ay kaldı", "Bugün bitiyor", "12 gün önce bitti" */
export function remainingLabel(daysLeft) {
  if (daysLeft === Infinity) return '';
  if (daysLeft === 0) return 'Bugün bitiyor';
  if (daysLeft < 0) {
    const ago = -daysLeft;
    if (ago < 60) return `${ago} gün önce bitti`;
    const m = Math.round(ago / 30.44);
    return m < 24 ? `${m} ay önce bitti` : `${Math.floor(m / 12)} yıl önce bitti`;
  }
  if (daysLeft <= 60) return `${daysLeft} gün kaldı`;
  const months = Math.floor(daysLeft / 30.44);
  if (months < 12) return `${months} ay kaldı`;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return m ? `${y} yıl ${m} ay kaldı` : `${y} yıl kaldı`;
}

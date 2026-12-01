// .ics (iCalendar) üretimi — garanti bitişinden 30 gün önce hatırlatma
import { expiryDate, addDays, today, formatTR, toISO } from './dates.js';

const esc = (s = '') => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

// RFC 5545: satırlar 75 oktette katlanır
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '';
  let curLen = 0;
  for (const ch of line) {
    const l = new TextEncoder().encode(ch).length;
    if (curLen + l > (out.length ? 74 : 75)) { out.push(cur); cur = ''; curLen = 0; }
    cur += ch; curLen += l;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const p2 = (n) => String(n).padStart(2, '0');
const localDT = (d) => `${toISO(d).replace(/-/g, '')}T${p2(d.getHours())}${p2(d.getMinutes())}00`;

export function buildICS(product) {
  const end = expiryDate(product);
  let remindDay = addDays(end, -30);
  const tomorrow = addDays(today(), 1);
  if (remindDay < tomorrow) remindDay = tomorrow; // son 30 güne girildiyse yarına kur
  const start = new Date(remindDay); start.setHours(10, 0, 0, 0);
  const finish = new Date(remindDay); finish.setHours(10, 30, 0, 0);

  const desc = [
    `${product.name} ürününün garantisi ${formatTR(end)} tarihinde bitiyor.`,
    product.store && `Mağaza: ${product.store}`,
    `Alış tarihi: ${formatTR(product.purchaseDate)}`,
    product.serial && `Seri no: ${product.serial}`,
    'Arıza varsa garanti bitmeden servise başvurun. — Garanti Kutusu',
  ].filter(Boolean).join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Garanti Kutusu//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${product.id}-garanti@garantikutusu.app`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${localDT(start)}`,
    `DTEND:${localDT(finish)}`,
    `SUMMARY:${esc(`Garanti bitiyor: ${product.name} (${formatTR(end)})`)}`,
    `DESCRIPTION:${esc(desc)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(`Garanti bitiyor: ${product.name}`)}`,
    'TRIGGER:-PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
}

// Garanti bitiş hatırlatmaları — @capacitor/local-notifications
// Web/PWA'da hiçbir şey yapmaz. Capacitor'da ürünler her değiştiğinde
// syncReminders(products) çağrılır: bekleyen tüm hatırlatmalar silinip yeniden kurulur.

import { expiryDate, addDays, formatTR } from './dates.js';

const REMINDERS = [
  { daysBefore: 30, slot: 1 },
  { daysBefore: 7, slot: 2 },
];
const HOUR = 10; // sabah 10:00

const LN = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.LocalNotifications;

/** Ürün kimliğinden kararlı, 32-bit pozitif bildirim kimliği üret */
function notifId(productId, slot) {
  let h = 2166136261;
  for (const ch of productId) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 200_000_000) * 10 + slot;
}

/** İzin durumu. ask=true ise ve henüz sorulmadıysa sistem penceresini açar. */
export async function ensurePermission(ask = false) {
  const ln = LN();
  if (!ln) return false;
  let { display } = await ln.checkPermissions();
  if (ask && (display === 'prompt' || display === 'prompt-with-rationale')) ({ display } = await ln.requestPermissions());
  return display === 'granted';
}

/** İzin henüz sorulmamış mı? (açıklama penceresini göstermek için) */
export async function permissionNotAsked() {
  const ln = LN();
  if (!ln) return false;
  const { display } = await ln.checkPermissions();
  return display === 'prompt' || display === 'prompt-with-rationale';
}

/**
 * Hatırlatmaları yeniden kurar. Varsayılan olarak izin İSTEMEZ:
 * izin, ilk ürün kaydından sonra açıklamayla birlikte istenir (app.js).
 */
export async function syncReminders(products, { ask = false } = {}) {
  const ln = LN();
  if (!ln) return { scheduled: 0, skipped: 'web' };
  if (!(await ensurePermission(ask))) return { scheduled: 0, skipped: 'permission' };

  // Kurduğumuz eski hatırlatmaları temizle
  const { notifications: pending } = await ln.getPending();
  const ours = pending.filter((n) => n.extra?.app === 'garanti-kutusu');
  if (ours.length) await ln.cancel({ notifications: ours.map((n) => ({ id: n.id })) });

  const now = new Date();
  const list = [];
  for (const p of products) {
    const end = expiryDate(p);
    if (!end) continue;
    for (const r of REMINDERS) {
      const at = addDays(end, -r.daysBefore);
      at.setHours(HOUR, 0, 0, 0);
      if (at <= now) continue;
      list.push({
        id: notifId(p.id, r.slot),
        title: `Garanti ${r.daysBefore} gün sonra bitiyor`,
        body: `${p.name} — garanti bitişi ${formatTR(end)}. Sorun varsa şimdi servise başvur.`,
        schedule: { at, allowWhileIdle: true },
        extra: { app: 'garanti-kutusu', productId: p.id },
      });
    }
  }
  // iOS en fazla 64 bekleyen bildirime izin verir → en yakınları seç
  list.sort((a, b) => a.schedule.at - b.schedule.at);
  const batch = list.slice(0, 60);
  if (batch.length) await ln.schedule({ notifications: batch });
  return { scheduled: batch.length };
}

/** Bildirime dokunulunca ilgili ürünü açmak için */
export function onReminderTap(handler) {
  const ln = LN();
  if (!ln) return;
  ln.addListener('localNotificationActionPerformed', (e) => {
    const id = e.notification?.extra?.productId;
    if (id) handler(id);
  });
}

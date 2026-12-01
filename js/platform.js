// Platform katmanı: web (PWA) ile Capacitor (yerel) farklarını tek yerde toplar.
// Uygulama kodu dosya kaydetme, paylaşma, kopyalama ve bildirim için yalnızca bunları çağırır.

const Cap = () => window.Capacitor;
const plugin = (name) => Cap()?.Plugins?.[name];

export function isNative() {
  return !!Cap()?.isNativePlatform?.();
}

/** Harici script'i bir kez yükler; ilk kaynak başarısız olursa sıradakini dener. */
const loaded = {};
export function loadScript(globalName, urls) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  if (loaded[globalName]) return loaded[globalName];
  loaded[globalName] = (async () => {
    let lastErr;
    for (const src of urls) {
      try {
        await new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = src;
          s.async = true;
          s.crossOrigin = src.startsWith('http') ? 'anonymous' : null;
          s.onload = res;
          s.onerror = () => { s.remove(); rej(new Error('Yüklenemedi: ' + src)); };
          document.head.appendChild(s);
        });
        if (window[globalName]) return window[globalName];
      } catch (e) { lastErr = e; }
    }
    loaded[globalName] = null;
    throw lastErr || new Error(globalName + ' yüklenemedi');
  })();
  return loaded[globalName];
}

// CDN önce (istenen), yerel kopya yedek → Capacitor'da çevrimdışı da çalışır.
export const loadPdfLib = () => loadScript('PDFLib', [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
  'vendor/pdf-lib.min.js',
]);
export const loadJSZip = () => loadScript('JSZip', [
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  'vendor/jszip.min.js',
]);

function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Dosyayı kullanıcıya verir.
 * Web: indirme. Capacitor: önbelleğe yazar ve paylaşım menüsünü açar
 * (@capacitor/filesystem + @capacitor/share gerekir).
 */
export async function saveFile(blob, filename) {
  const Filesystem = plugin('Filesystem');
  const Share = plugin('Share');
  if (isNative() && Filesystem && Share) {
    const data = await blobToBase64(blob);
    const { uri } = await Filesystem.writeFile({ path: filename, data, directory: 'CACHE' });
    await Share.share({ title: filename, files: [uri] });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Dosyayı yeni sekmede/görüntüleyicide aç */
export async function openFile(blob, filename) {
  if (isNative()) return saveFile(blob, filename);
  const url = URL.createObjectURL(blob);
  const w = window.open(url, '_blank');
  if (!w) await saveFile(blob, filename);
  setTimeout(() => URL.revokeObjectURL(url), 120_000);
}

export async function copyText(text) {
  const Clipboard = plugin('Clipboard');
  if (isNative() && Clipboard) { await Clipboard.write({ string: text }); return; }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

export function canShareText() {
  return (isNative() && !!plugin('Share')) || !!navigator.share;
}

export async function shareText(title, text) {
  const Share = plugin('Share');
  if (isNative() && Share) return Share.share({ title, text });
  if (navigator.share) return navigator.share({ title, text });
  return copyText(text);
}

// ------------------------------------------------------------
//  Yerel bildirimler (yalnızca Capacitor'da çalışır, web'de sessizce atlanır)
//  Ayrıntılar: README.md → "Bildirimler"
// ------------------------------------------------------------
export function notificationsAvailable() {
  return isNative() && !!plugin('LocalNotifications');
}
export { syncReminders, permissionNotAsked } from './notifications.js';

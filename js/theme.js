// Görünüm: 'system' | 'light' | 'dark'. Seçim localStorage'da tutulur
// (açılışta beyaz parlama olmasın diye index.html'deki küçük betik de aynı anahtarı okur).
const KEY = 'gk-theme';

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'system'; } catch { return 'system'; }
}

export function applyTheme(v = getTheme()) {
  const root = document.documentElement;
  if (v === 'system') root.removeAttribute('data-theme'); else root.dataset.theme = v;
  const dark = v === 'dark' || (v === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0E1A1F' : '#F4F6F7');
}

export function setTheme(v) {
  try { localStorage.setItem(KEY, v); } catch { /* yoksay */ }
  applyTheme(v);
}

applyTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());

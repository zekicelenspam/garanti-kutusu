// Küçük UI yardımcıları: eleman üretimi, alt sayfa (sheet), onay penceresi, bildirim (toast)
// Sheet'ler tarayıcı geçmişine bağlıdır: Android geri tuşu / geri hareketi açık sheet'i kapatır.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const icon = (name, cls = '') => {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
    message: '<path d="M4 5h16v11H8l-4 4z"/><path d="M8 9h8M8 12h5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>',
    upload: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 21h14"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10h14V9M10 13h4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    logo: '<path d="M8 11V4.5A1.5 1.5 0 0 1 9.5 3h5A1.5 1.5 0 0 1 16 4.5V11"/><path d="M10.5 6.5h3M10.5 9h2"/><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M9.5 16l2 2 3.5-3.5"/>',
    box: '<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5L12 12l9-4.5M12 12v9"/>',
  };
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
};

// ---------------- Sheet yığını ----------------
const stack = [];
const root = () => document.getElementById('sheet-root');

const dialogs = []; // açık onay pencereleri (finish fonksiyonları)

window.addEventListener('popstate', (e) => {
  const depth = e.state?.gkSheet || 0;
  // Onay penceresi açıkken geri: yalnızca pencereyi kapat, alttaki sayfa kalsın
  if (dialogs.length) {
    dialogs[dialogs.length - 1](false);
    history.pushState({ gkSheet: stack.length }, '');
    return;
  }
  // Kaydedilmemiş değişiklik varsa önce sor
  const guarded = stack.slice(depth).reverse().find((s) => s.guard?.());
  if (guarded) {
    history.pushState({ gkSheet: stack.length }, '');
    confirmDialog({ title: 'Değişiklikler kaydedilmedi', text: 'Çıkarsan girdiğin bilgiler ve eklediğin belgeler kaybolacak.', ok: 'Çık', cancel: 'Düzenlemeye dön', danger: true })
      .then((ok) => { if (ok) { stack.slice(depth).forEach((s) => { s.guard = null; }); history.go(-(stack.length - depth)); } });
    return;
  }
  while (stack.length > depth) destroy(stack.pop());
});

function destroy(s) {
  s.onClose?.();
  s.el.classList.remove('open');
  s.el.classList.add('closing');
  setTimeout(() => s.el.remove(), 220);
  if (!stack.length) document.body.classList.remove('no-scroll');
}

/**
 * Alt sayfa aç. content: Node. Dönen nesne: { el, body, close(), onClose }
 * variant: 'sheet' (alt sayfa) | 'full' (tam ekran form)
 */
export function openSheet({ title, content, variant = 'sheet', headerExtra = null, onClose = null, guard = null }) {
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Kapat', html: icon(variant === 'full' ? 'back' : 'close') });
  const body = h('div', { class: 'sheet-body' }, content);
  // Not: 'sheet' sınıfı dış kapsayıcıya ait; panele yalnızca 'full' eklenir (eski hata: panel üste yapışıyordu)
  const panel = h('div', { class: `sheet-panel${variant === 'full' ? ' full' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '' },
    variant === 'sheet' ? h('div', { class: 'grabber' }) : null,
    h('div', { class: 'sheet-head' }, variant === 'full' ? closeBtn : null, h('h2', {}, title || ''), headerExtra, variant === 'sheet' ? closeBtn : null),
    body,
  );
  const el = h('div', { class: 'sheet' }, h('div', { class: 'scrim' }), panel);
  const s = { el, body, panel, onClose, guard };
  s.close = () => closeTop(s);
  closeBtn.addEventListener('click', s.close);
  el.querySelector('.scrim').addEventListener('click', s.close);
  root().append(el);
  stack.push(s);
  document.body.classList.add('no-scroll');
  history.pushState({ gkSheet: stack.length }, '');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
  setTimeout(() => panel.querySelector('[autofocus]')?.focus(), 250);
  return s;
}

function closeTop(s) {
  const idx = stack.indexOf(s);
  if (idx === -1) return;
  const n = stack.length - idx;
  history.go(-n);
}

/** Birden fazla sheet'i birlikte kapat (ör. form + detay) */
export function closeAllSheets() {
  return new Promise((res) => {
    if (!stack.length) return res();
    const n = stack.length;
    const onPop = () => { window.removeEventListener('popstate', onPop); setTimeout(res, 0); };
    window.addEventListener('popstate', onPop);
    history.go(-n);
  });
}

export function closeSheetAsync(s) {
  return new Promise((res) => {
    if (!stack.includes(s)) return res();
    const onPop = () => { window.removeEventListener('popstate', onPop); setTimeout(res, 0); };
    window.addEventListener('popstate', onPop);
    s.close();
  });
}

// ---------------- Onay penceresi ----------------
export function confirmDialog({ title, text, ok = 'Tamam', cancel = 'Vazgeç', danger = false }) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => {
      if (done) return; done = true;
      dialogs.splice(dialogs.indexOf(finish), 1);
      el.classList.remove('open'); setTimeout(() => el.remove(), 180); resolve(v);
    };
    dialogs.push(finish);
    const el = h('div', { class: 'dialog' },
      h('div', { class: 'scrim', onclick: () => finish(false) }),
      h('div', { class: 'dialog-panel', role: 'alertdialog', 'aria-modal': 'true' },
        h('h3', {}, title),
        text ? h('p', {}, text) : null,
        h('div', { class: 'dialog-actions' },
          cancel ? h('button', { class: 'btn ghost', onclick: () => finish(false) }, cancel) : null,
          h('button', { class: `btn ${danger ? 'danger' : 'primary'}`, onclick: () => finish(true) }, ok),
        ),
      ),
    );
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('open'));
  });
}

// ---------------- Toast ----------------
let toastTimer;
export function toast(msg, kind = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, kind ? 4500 : 2800);
}

/** Uzun işlemlerde düğmeyi meşgul göster */
export async function busy(btn, label, fn) {
  const old = btn.innerHTML;
  btn.disabled = true;
  btn.classList.add('busy');
  btn.innerHTML = `<span class="spinner"></span><span>${label}</span>`;
  try { return await fn((txt) => { btn.querySelector('span:last-child').textContent = txt; }); }
  finally { btn.disabled = false; btn.classList.remove('busy'); btn.innerHTML = old; }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';
}

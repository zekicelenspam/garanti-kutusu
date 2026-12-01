import * as db from './db.js';
import { initLicense, canAddProducts } from './license.js';
import { formatTR, toISO, today, warrantyStatus, remainingLabel, expiryDate, parseISO } from './dates.js';
import { buildICS } from './ics.js';
import { buildApplicationPdf, compressImageIfNeeded } from './pdf.js';
import { serviceMessage } from './templates.js';
import { exportBackup, readBackup, applyBackup } from './backup.js';
import { saveFile, openFile, copyText, shareText, canShareText, isNative, notificationsAvailable, syncReminders, permissionNotAsked } from './platform.js';
import { onReminderTap } from './notifications.js';
import { getTheme, setTheme } from './theme.js';
import { readDocuments, ocrSupported } from './ocr.js';
import { h, icon, openSheet, closeSheetAsync, confirmDialog, toast, busy, esc, fmtSize } from './ui.js';

const CATEGORIES = ['Telefon', 'Bilgisayar', 'Tablet', 'Televizyon', 'Ses sistemi', 'Beyaz eşya', 'Küçük ev aleti', 'Kamera', 'Oyun konsolu', 'Saat', 'Sağlık', 'Mobilya', 'Bisiklet', 'Diğer'];
const LEVEL_TEXT = { red: 'Son 30 gün', yellow: '6 aydan az', green: 'Güvende', expired: 'Bitti' };

const state = { products: [], tab: 'active', query: '' };

// ------------------------------------------------------------ yardımcılar
const fileSafe = (s) => s.toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'urun';
const norm = (s) => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
const remainingPct = (s) => Math.round((1 - s.progress) * 100); // çubuk her yerde KALAN süreyi gösterir

function matches(p, q) {
  if (!q) return true;
  const hay = norm([p.name, p.category, p.store, p.serial, p.note].join(' '));
  return norm(q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

function sortActive(list) {
  return list.sort((a, b) => expiryDate(a) - expiryDate(b) || a.name.localeCompare(b.name, 'tr'));
}

async function reload() {
  state.products = await db.getAllProducts();
  render();
  syncReminders(state.products).catch((e) => console.warn('Bildirim senkronu', e));
}

/** İlk ürün kaydedildikten sonra, neden gerektiğini açıklayıp bildirim izni iste (yalnızca uygulama sürümünde) */
async function maybeAskNotifications() {
  if (!notificationsAvailable() || !(await permissionNotAsked())) return;
  if (await db.getMeta('notifAsked', false)) return;
  await db.setMeta('notifAsked', true);
  const ok = await confirmDialog({
    title: 'Garanti bitmeden haber verelim mi?',
    text: 'Garanti bitişinden 30 ve 7 gün önce bildirim göndeririz. Bildirimler cihazında kurulur, hiçbir veri dışarı çıkmaz.',
    ok: 'Bildirimleri aç', cancel: 'Şimdi değil',
  });
  if (!ok) return;
  const r = await syncReminders(state.products, { ask: true });
  if (r.skipped === 'permission') toast('İzin verilmedi. İstersen Ayarlar\'dan açabilirsin.', 'warn');
}

// ------------------------------------------------------------ liste
function render() {
  const q = state.query.trim();
  const withStatus = state.products.map((p) => ({ p, s: warrantyStatus(p) }));
  const activeAll = sortActive(withStatus.filter((x) => x.s.level !== 'expired').map((x) => x.p)).map((p) => ({ p, s: warrantyStatus(p) }));
  const archivedAll = withStatus.filter((x) => x.s.level === 'expired').sort((a, b) => b.s.end - a.s.end);
  const active = activeAll.filter((x) => matches(x.p, q));
  const archived = archivedAll.filter((x) => matches(x.p, q));

  document.getElementById('count-active').textContent = q ? active.length : activeAll.length;
  document.getElementById('count-archive').textContent = q ? archived.length : archivedAll.length;
  const n = state.products.length;
  document.getElementById('subtitle').textContent = n ? `${n} ürün · ${activeAll.length} garanti sürüyor` : 'Faturalar ve garantiler tek yerde';
  document.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === state.tab)));

  const list = document.getElementById('list');
  list.innerHTML = '';
  const rows = state.tab === 'active' ? active : archived;

  if (state.tab === 'active' && !q) {
    const urgent = activeAll.filter((x) => x.s.level === 'red').length;
    if (urgent) {
      list.append(h('div', { class: 'banner red', html: `${icon('bell')}<span><b>${urgent} ürünün</b> garantisi 30 gün içinde bitiyor. Sorun varsa şimdi servise başvur.</span>` }));
    }
  }

  if (!rows.length) {
    if (q) {
      const other = state.tab === 'active' ? archived.length : active.length;
      list.append(h('div', { class: 'empty' },
        h('div', { class: 'empty-art muted', html: icon('search') }),
        h('h3', {}, 'Sonuç yok'),
        h('p', {}, `"${q}" ile eşleşen ürün bulunamadı.`),
        other ? h('button', { class: 'btn ghost', onclick: () => { state.tab = state.tab === 'active' ? 'archive' : 'active'; render(); } },
          `${state.tab === 'active' ? 'Arşiv' : 'Aktif'}'de ${other} sonuç var`) : null));
      return;
    }
    list.append(state.tab === 'active'
      ? h('div', { class: 'empty' },
        h('div', { class: 'empty-art', html: icon('logo') }),
        h('h3', {}, state.products.length ? 'Garantisi süren ürün yok' : 'Garanti belgelerin tek yerde'),
        h('p', {}, 'Faturayı ve garanti belgesini fotoğrafla, biz bitiş tarihini takip edelim.'),
        h('button', { class: 'btn primary', onclick: () => openForm() }, h('span', { html: icon('plus') }), 'İlk ürünü ekle'))
      : h('div', { class: 'empty' },
        h('div', { class: 'empty-art muted', html: icon('archive') }),
        h('h3', {}, 'Arşiv boş'),
        h('p', {}, 'Garantisi biten ürünler burada saklanır; belgeleri silinmez.')));
    return;
  }

  const ul = h('ul', { class: 'cards' });
  for (const { p, s } of rows) {
    const sub = [p.category, p.store].filter(Boolean).join(' · ');
    ul.append(h('li', {},
      h('button', { class: `card lvl-${s.level}`, onclick: () => openDetail(p.id) },
        h('div', { class: 'card-main' },
          h('div', { class: 'card-title' }, p.name),
          sub ? h('div', { class: 'card-sub' }, sub) : null,
          h('div', { class: 'card-date' }, `Bitiş ${formatTR(s.end)}`, p.fileIds?.length ? h('span', { class: 'clip', html: `${icon('file')}${p.fileIds.length}` }) : h('span', { class: 'clip warn' }, 'Belge yok')),
        ),
        h('span', { class: `pill ${s.level}` }, remainingLabel(s.daysLeft)),
        s.level !== 'expired' ? h('div', { class: 'bar' }, h('span', { style: `width:${remainingPct(s)}%` })) : null,
      )));
  }
  list.append(ul);
}

// ------------------------------------------------------------ detay
let detailOpening = false;
async function openDetail(id) {
  if (detailOpening) return; // çift dokunuşta iki sayfa açılmasın
  detailOpening = true;
  try {
    const p = await db.getProduct(id);
    if (!p) return;
    const urls = [];
    const content = h('div', { class: 'detail' });
    const sheet = openSheet({ title: 'Ürün detayı', content, onClose: () => urls.forEach(URL.revokeObjectURL) });

    const quickAdd = async (e, product) => {
      const files = await pickToFiles(e);
      if (!files.length) return;
      const saved = await db.saveProduct(product, files, []);
      await reload();
      await draw(saved);
      toast(files.length === 1 ? 'Belge eklendi.' : `${files.length} belge eklendi.`);
    };

    const draw = async (product) => {
      const s = warrantyStatus(product);
      const files = await db.getFilesForProduct(product);
      const picker = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, hidden: true, onchange: (e) => quickAdd(e, product) });
      const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: (e) => quickAdd(e, product) });
      content.innerHTML = '';
      content.append(
        h('div', { class: `hero lvl-${s.level}` },
          h('div', { class: 'hero-top' }, h('span', { class: `pill ${s.level}` }, LEVEL_TEXT[s.level]), product.category ? h('span', { class: 'hero-cat' }, product.category) : null),
          h('h3', { class: 'hero-name' }, product.name),
          h('div', { class: 'hero-remaining' }, remainingLabel(s.daysLeft)),
          h('div', { class: 'bar big' }, h('span', { style: `width:${remainingPct(s)}%` })),
          h('div', { class: 'hero-dates' },
            h('span', {}, h('small', {}, 'Teslim/alış'), formatTR(product.purchaseDate)),
            h('span', { class: 'r' }, h('small', {}, 'Garanti bitişi'), formatTR(s.end))),
        ),
        h('dl', { class: 'facts' },
          ...[
            ['Mağaza', product.store], ['Garanti süresi', `${product.warrantyMonths} ay`], ['Seri no', product.serial], ['Not', product.note],
          ].filter(([, v]) => v).map(([k, v], i, arr) => {
            const pairs = arr.filter(([kk]) => kk !== 'Not');
            const wide = k === 'Not' || (pairs.length % 2 === 1 && pairs[pairs.length - 1][0] === k);
            return h('div', { class: wide ? 'wide' : '' }, h('dt', {}, k), h('dd', { class: k === 'Seri no' ? 'mono' : '' }, v));
          }),
        ),
        h('div', { class: 'section-head' },
          h('div', { class: 'section-title' }, `Belgeler (${files.length})`),
          files.length ? h('button', { class: 'link-btn', onclick: () => picker.click() }, h('span', { html: icon('plus') }), 'Ekle') : null),
        files.length
          ? h('div', { class: 'thumbs' }, files.map((f) => {
            const isImg = f.type.startsWith('image/');
            let inner;
            if (isImg) { const u = URL.createObjectURL(f.blob); urls.push(u); inner = h('img', { src: u, alt: f.name, loading: 'lazy' }); }
            else inner = h('div', { class: 'thumb-doc', html: icon('pdf') });
            return h('button', { class: 'thumb', title: f.name, onclick: () => openFile(f.blob, f.name) }, inner, h('span', {}, f.name));
          }))
          : h('div', { class: 'doc-empty' },
            h('p', {}, 'Fatura ve garanti belgesi olmadan servis başvurusu zorlaşır. Şimdi ekle:'),
            h('div', { class: 'grid2' },
              h('button', { class: 'btn primary', onclick: () => camera.click() }, h('span', { html: icon('camera') }), 'Fotoğraf çek'),
              h('button', { class: 'btn ghost', onclick: () => picker.click() }, h('span', { html: icon('image') }), 'Dosya seç'))),
        picker, camera,
        h('div', { class: 'actions' },
          // Uygulama sürümünde hatırlatmalar otomatik; takvim dosyası yalnızca web'de gösterilir
          notificationsAvailable() ? null : actionBtn('calendar', 'Takvime ekle', 'Bitişten 30 gün önce hatırlatma (.ics)', () => addToCalendar(product)),
          actionBtn('pdf', 'Başvuru dosyası', 'Kapak + tüm belgeler tek PDF', (btn) => makeApplication(product, btn)),
          actionBtn('message', 'Servise yazılacak metin', 'Hazır, kibar arıza bildirimi', () => openServiceText(product)),
        ),
        h('div', { class: 'row-actions' },
          h('button', { class: 'btn ghost', onclick: () => openForm(product, async (saved) => draw(saved)) }, h('span', { html: icon('edit') }), 'Düzenle'),
          h('button', { class: 'btn ghost danger-text', onclick: () => removeProduct(product, sheet) }, h('span', { html: icon('trash') }), 'Sil'),
        ),
      );
    };
    await draw(p);
  } finally {
    setTimeout(() => { detailOpening = false; }, 350);
  }
}

/** input[type=file] değişiminden kaydedilmeye hazır dosya listesi üretir */
async function pickToFiles(e) {
  const list = [...e.target.files];
  e.target.value = '';
  const out = [];
  for (const file of list) {
    if (!(file.type.startsWith('image/') || file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) { toast(`${file.name}: yalnızca fotoğraf veya PDF`, 'warn'); continue; }
    const f = await compressImageIfNeeded(file);
    out.push({ name: f.name, type: f.type || 'application/pdf', size: f.size, blob: f });
  }
  return out;
}

function actionBtn(ic, title, sub, fn) {
  const b = h('button', { class: 'action' },
    h('span', { class: 'action-ic', html: icon(ic) }),
    h('span', { class: 'action-txt' }, h('b', {}, title), h('small', {}, sub)));
  b.addEventListener('click', () => fn(b));
  return b;
}

async function addToCalendar(p) {
  try {
    await saveFile(buildICS(p), `garanti-${fileSafe(p.name)}.ics`);
    toast('Takvim dosyası hazır — açıp takvimine ekle.');
  } catch (e) { if (e?.name !== 'AbortError') toast('Takvim dosyası oluşturulamadı', 'error'); }
}

async function makeApplication(p, btn) {
  await busy(btn, 'PDF hazırlanıyor…', async (setLabel) => {
    try {
      const files = await db.getFilesForProduct(p);
      const { blob, failed } = await buildApplicationPdf(p, files, (i, n) => setLabel(`Belge ${i}/${n} ekleniyor…`));
      await saveFile(blob, `garanti-basvuru-${fileSafe(p.name)}.pdf`);
      toast(failed.length ? `PDF hazır; ${failed.length} belge eklenemedi (${failed.join(', ')})` : 'Başvuru dosyası hazır.', failed.length ? 'warn' : '');
    } catch (e) {
      console.error(e);
      toast('PDF oluşturulamadı. Tekrar dene.', 'error');
    }
  });
}

async function removeProduct(p, sheet) {
  const ok = await confirmDialog({ title: 'Ürün silinsin mi?', text: `"${p.name}" ve tüm belgeleri bu cihazdan kalıcı olarak silinecek.`, ok: 'Sil', danger: true });
  if (!ok) return;
  await db.deleteProduct(p.id);
  await closeSheetAsync(sheet);
  await reload();
  toast('Ürün silindi.');
}

// ------------------------------------------------------------ servis metni
async function openServiceText(p) {
  const [signer, phoneV, addressV] = await Promise.all([db.getMeta('signer', ''), db.getMeta('phone', ''), db.getMeta('address', '')]);
  const fault = h('textarea', { rows: 3, placeholder: 'Örn. Cihaz 2 gündür şarj olmuyor; farklı kablo ve adaptörle denedim.' });
  const name = h('input', { type: 'text', value: signer, placeholder: 'Ad Soyad', autocomplete: 'name' });
  const phone = h('input', { type: 'tel', value: phoneV, placeholder: '05xx xxx xx xx', autocomplete: 'tel', inputmode: 'tel' });
  const address = h('textarea', { rows: 2, placeholder: 'Servis için iletişim adresin' }, addressV);
  const out = h('textarea', { class: 'letter', rows: 16 });
  const update = () => { out.value = serviceMessage(p, { fault: fault.value, signer: name.value, phone: phone.value, address: address.value }); };
  [fault, name, phone, address].forEach((el) => el.addEventListener('input', update));
  name.addEventListener('change', () => db.setMeta('signer', name.value.trim()));
  phone.addEventListener('change', () => db.setMeta('phone', phone.value.trim()));
  address.addEventListener('change', () => db.setMeta('address', address.value.trim()));
  update();

  const copyBtn = h('button', { class: 'btn primary', onclick: async () => { await copyText(out.value); toast('Metin kopyalandı.'); } }, h('span', { html: icon('copy') }), 'Kopyala');
  const shareBtn = canShareText()
    ? h('button', { class: 'btn ghost', onclick: () => shareText(`Arıza Bildirimi – ${p.name}`, out.value).catch(() => {}) }, h('span', { html: icon('share') }), 'Paylaş')
    : null;

  openSheet({
    title: 'Servise yazılacak metin',
    variant: 'full',
    content: h('div', { class: 'form' },
      h('label', { class: 'field' }, h('span', {}, 'Arıza ne?'), fault),
      h('details', { class: 'contact', open: !(signer && phoneV) },
        h('summary', {}, 'İletişim bilgilerin', h('small', {}, signer ? ` · ${signer}` : ' · bir kez gir, hatırlanır')),
        h('div', { class: 'form inner' },
          h('label', { class: 'field' }, h('span', {}, 'Ad Soyad'), name),
          h('label', { class: 'field' }, h('span', {}, 'Telefon'), phone),
          h('label', { class: 'field' }, h('span', {}, 'Adres'), address))),
      h('label', { class: 'field' }, h('span', {}, 'Metin (düzenleyebilirsin)'), out),
      h('p', { class: 'muted small' }, 'İpucu: "Başvuru dosyası" PDF\'ini e-postaya ek olarak koy.'),
      h('div', { class: 'sticky-actions' }, shareBtn, copyBtn),
    ),
  });
}

// ------------------------------------------------------------ form
async function openForm(product = null, onSaved = null) {
  if (!product && !canAddProducts(state.products.length, 1)) return;

  const p = product ? { ...product } : { name: '', category: '', store: '', purchaseDate: toISO(today()), warrantyMonths: 24, serial: '', note: '', fileIds: [] };
  const existingFiles = product ? await db.getFilesForProduct(product) : [];
  const removed = new Set();
  const added = []; // {name,type,size,blob}
  const urls = [];

  const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
  const inp = (name, attrs = {}) => h('input', { name, value: p[name] ?? '', ...attrs });

  const fName = inp('name', { type: 'text', required: true, placeholder: 'Örn. Samsung Galaxy S24', autocomplete: 'off' });
  const fCat = inp('category', { type: 'text', list: 'cat-list', placeholder: 'Seç veya yaz', autocomplete: 'off' });
  const fStore = inp('store', { type: 'text', placeholder: 'Örn. Teknosa', autocomplete: 'off' });
  const fDate = inp('purchaseDate', { type: 'date', required: true, max: toISO(today()) });
  const fMonths = inp('warrantyMonths', { type: 'number', min: 1, max: 240, step: 1, inputmode: 'numeric', required: true });
  const fSerial = inp('serial', { type: 'text', placeholder: 'Kutu veya cihaz etiketinde', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
  const fNote = h('textarea', { name: 'note', rows: 2, placeholder: 'Garanti şartları, uzatılmış garanti, servis telefonu…' }, p.note || '');
  const expiryHint = h('small', { class: 'expiry-hint' });
  const chips = h('div', { class: 'chips' }, [12, 24, 36].map((m) => h('button', { type: 'button', class: 'chip', onclick: () => { fMonths.value = m; updateHint(); } }, `${m} ay`)));

  function updateHint() {
    const months = Number(fMonths.value);
    if (!fDate.value || !months) { expiryHint.textContent = ''; return; }
    const s = warrantyStatus({ purchaseDate: fDate.value, warrantyMonths: months });
    expiryHint.textContent = `Garanti bitişi: ${formatTR(s.end)} · ${remainingLabel(s.daysLeft)}`;
    expiryHint.className = `expiry-hint t-${s.level}`;
    chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.textContent === `${months} ay`));
  }
  fDate.addEventListener('input', updateHint);
  fMonths.addEventListener('input', updateHint);

  const fileList = h('div', { class: 'file-list' });
  const drawFiles = () => {
    fileList.innerHTML = '';
    const rows = [
      ...existingFiles.filter((f) => !removed.has(f.id)).map((f) => ({ f, onRemove: () => { removed.add(f.id); drawFiles(); } })),
      ...added.map((f) => ({ f, onRemove: () => { added.splice(added.indexOf(f), 1); drawFiles(); } })),
    ];
    for (const { f, onRemove } of rows) {
      let thumb;
      if (f.type.startsWith('image/')) { const u = URL.createObjectURL(f.blob); urls.push(u); thumb = h('img', { src: u, alt: '' }); }
      else thumb = h('span', { class: 'doc', html: icon('pdf') });
      fileList.append(h('div', { class: 'file-row' }, thumb,
        h('div', { class: 'file-meta' }, h('b', {}, f.name), h('small', {}, fmtSize(f.size))),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': `${f.name} kaldır`, html: icon('close'), onclick: onRemove })));
    }
    refreshOcr();
  };

  // ---- Belgeden bilgi okuma (cihazda OCR)
  const touched = new Set();
  [fName, fCat, fStore, fDate, fMonths, fSerial].forEach((el) => el.addEventListener('input', () => {
    touched.add(el.name);
    el.closest('.field')?.classList.remove('auto', 'need');
  }));
  const nameChips = h('div', { class: 'chips wrap', hidden: true });
  const images = () => [
    ...added.filter((f) => f.type.startsWith('image/')).map((f) => f.blob),
    ...existingFiles.filter((f) => !removed.has(f.id) && f.type.startsWith('image/')).map((f) => f.blob),
  ];
  const ocrBtn = h('button', { type: 'button', class: 'btn ghost block ocr-btn', hidden: true }, h('span', { html: icon('scan') }), 'Belgeden bilgileri oku');
  let ocrRan = false;
  let lastOcrText = '';
  const ocrTextBtn = h('button', { type: 'button', class: 'link-btn small-link', hidden: true, onclick: () => showOcrText(lastOcrText) }, 'Okunan metni gör');
  async function runOcr() {
    const imgs = images().slice(0, 3);
    if (!imgs.length) return;
    ocrRan = true;
    await busy(ocrBtn, 'Okuma modülü hazırlanıyor…', async (setLabel) => {
      try {
        const r = await readDocuments(imgs, setLabel);
        lastOcrText = r.text || '';
        ocrTextBtn.hidden = !lastOcrText.trim();
        const filled = [];
        const set = (el, v, label) => {
          if (v == null || v === '' || touched.has(el.name)) return;
          if (el.value && el.value !== String(v) && !['purchaseDate', 'warrantyMonths'].includes(el.name)) return; // kullanıcının yazdığını ezme
          el.value = v; el.closest('.field')?.classList.add('auto'); filled.push(label);
        };
        set(fName, r.name, 'ürün adı');
        set(fCat, r.category, 'kategori');
        set(fStore, r.store, 'mağaza');
        set(fDate, r.purchaseDate, 'tarih');
        set(fMonths, r.warrantyMonths, 'garanti süresi');
        set(fSerial, r.serial, 'seri no');
        updateHint();
        nameChips.innerHTML = '';
        const alts = (r.nameCandidates || []).filter((c) => c !== fName.value);
        nameChips.hidden = !alts.length;
        alts.forEach((c) => nameChips.append(h('button', { type: 'button', class: 'chip', onclick: () => { fName.value = c; fName.closest('.field').classList.add('auto'); nameChips.hidden = true; } }, c)));
        const noDate = !r.purchaseDate && !touched.has('purchaseDate');
        if (noDate) fDate.closest('.field').classList.add('need');
        if (filled.length) toast(`Okundu: ${filled.join(', ')}.${noDate ? ' Belgede tarih yok, teslim tarihini gir.' : ' Kaydetmeden önce kontrol et.'}`);
        else toast('Belgeden bilgi çıkarılamadı. Belgeyi düz, net ve iyi ışıkta çekmeyi dene.', 'warn');
      } catch (err) {
        console.error(err);
        toast('Okuma yapılamadı. İlk kullanımda internet gerekir; tekrar dene.', 'error');
      }
    });
  }
  ocrBtn.addEventListener('click', runOcr);
  const refreshOcr = () => { ocrBtn.hidden = !ocrSupported() || !images().length; };

  const onPick = async (e) => {
    const before = images().length;
    added.push(...(await pickToFiles(e)));
    drawFiles();
    // Yeni üründe ilk fotoğraf eklenince otomatik oku
    if (!product && !ocrRan && before === 0 && images().length && !fName.value.trim() && ocrSupported()) runOcr();
  };
  const picker = h('input', { type: 'file', accept: 'image/*,application/pdf', multiple: true, hidden: true, onchange: onPick });
  const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: onPick });

  const saveBtn = h('button', { type: 'submit', class: 'btn primary block' }, product ? 'Kaydet' : 'Ürünü ekle');
  const form = h('form', { class: 'form', novalidate: true },
    // Belgeler en üstte: kullanıcı genelde faturası elindeyken ekler
    h('div', { class: 'doc-drop' },
      h('div', { class: 'doc-drop-head' }, h('b', {}, 'Fatura ve garanti belgesi'), h('small', {}, 'Fotoğraf veya PDF')),
      fileList,
      ocrBtn,
      ocrTextBtn,
      h('div', { class: 'grid2' },
        h('button', { type: 'button', class: 'btn primary soft', onclick: () => camera.click() }, h('span', { html: icon('camera') }), 'Fotoğraf çek'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => picker.click() }, h('span', { html: icon('image') }), 'Dosya seç'))),
    picker, camera,
    field('Ürün adı *', fName),
    nameChips,
    h('div', { class: 'grid2' }, field('Kategori', fCat), field('Mağaza', fStore)),
    h('div', { class: 'grid2' }, field('Teslim / alış tarihi *', fDate), field('Garanti (ay) *', fMonths)),
    chips, expiryHint,
    h('small', { class: 'muted hint' }, 'Garanti, ürünün sana teslim edildiği tarihte başlar. Türkiye\'de çoğu ürün için yasal asgari süre 24 aydır.'),
    field('Seri no', fSerial),
    field('Not', fNote),
    h('datalist', { id: 'cat-list' }, CATEGORIES.map((c) => h('option', { value: c }))),
    h('div', { class: 'sticky-actions' }, saveBtn),
  );

  const snapshot = () => JSON.stringify([fName.value, fCat.value, fStore.value, fDate.value, fMonths.value, fSerial.value, fNote.value, added.length, removed.size]);
  const initial = snapshot();
  const sheet = openSheet({
    title: product ? 'Ürünü düzenle' : 'Yeni ürün', variant: 'full', content: form,
    onClose: () => urls.forEach(URL.revokeObjectURL),
    guard: () => snapshot() !== initial,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = fName.value.trim();
    const months = Math.round(Number(fMonths.value));
    const errs = [];
    if (!name) errs.push([fName, 'Ürün adını yaz.']);
    if (!parseISO(fDate.value)) errs.push([fDate, 'Teslim/alış tarihini seç.']);
    if (!(months >= 1 && months <= 240)) errs.push([fMonths, 'Garanti süresi 1–240 ay olmalı.']);
    form.querySelectorAll('.invalid').forEach((x) => x.classList.remove('invalid'));
    if (errs.length) { errs.forEach(([el]) => el.closest('.field').classList.add('invalid')); errs[0][0].focus(); toast(errs[0][1], 'error'); return; }

    saveBtn.disabled = true;
    try {
      const saved = await db.saveProduct({
        ...p, name, category: fCat.value.trim(), store: fStore.value.trim(), purchaseDate: fDate.value,
        warrantyMonths: months, serial: fSerial.value.trim(), note: fNote.value.trim(),
      }, added.map(({ name: n, type, size, blob }) => ({ name: n, type, size, blob })), [...removed]);
      sheet.guard = null;
      await closeSheetAsync(sheet);
      await reload();
      if (onSaved) await onSaved(saved);
      else {
        const lvl = warrantyStatus(saved).level;
        if (lvl === 'expired' && state.tab === 'active') toast('Kaydedildi — garantisi bittiği için Arşiv\'de.');
        else toast(product ? 'Kaydedildi.' : 'Ürün eklendi.');
      }
      if (!product) maybeAskNotifications();
    } catch (err) {
      console.error(err);
      toast(err?.name === 'QuotaExceededError' ? 'Cihazda yer kalmadı.' : 'Kaydedilemedi.', 'error');
      saveBtn.disabled = false;
    }
  });

  updateHint();
  drawFiles();
  if (!product) setTimeout(() => fName.focus({ preventScroll: true }), 260);
}

function showOcrText(text) {
  const ta = h('textarea', { class: 'letter', rows: 18, readonly: true }, text.trim());
  openSheet({
    title: 'Okunan metin',
    variant: 'full',
    content: h('div', { class: 'form' },
      h('p', { class: 'muted small' }, 'Belgeden okunan ham metin. Bir alan yanlış veya eksik geldiyse bu metni kopyalayıp geliştiriciye gönderebilirsin.'),
      ta,
      h('div', { class: 'sticky-actions' }, h('button', { class: 'btn primary', onclick: async () => { await copyText(ta.value); toast('Metin kopyalandı.'); } }, h('span', { html: icon('copy') }), 'Kopyala'))),
  });
}

// ------------------------------------------------------------ menü / yedek
async function openMenu() {
  const last = await db.getMeta('lastBackup', null);
  const importInput = h('input', { type: 'file', accept: '.zip,.json,application/zip,application/json', hidden: true });
  importInput.addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importFlow(f, sheet); });

  const exportBtn = actionBtn('download', 'Yedeği dışa aktar', last ? `Son yedek: ${formatTR(new Date(last))}` : 'Henüz yedek alınmadı — tek .zip dosyası', async (btn) => {
    await busy(btn, 'Yedek hazırlanıyor…', async () => {
      try {
        const { blob, filename, productCount, fileCount } = await exportBackup();
        await saveFile(blob, filename);
        await db.setMeta('lastBackup', new Date().toISOString());
        toast(`${productCount} ürün, ${fileCount} belge yedeklendi.`);
      } catch (e) { if (e?.name !== 'AbortError') { console.error(e); toast('Yedek oluşturulamadı.', 'error'); } }
    });
  });

  const themeSeg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Görünüm' },
    [['system', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']].map(([v, label]) => h('button', {
      type: 'button', role: 'radio', 'aria-checked': String(getTheme() === v),
      onclick: (e) => { setTheme(v); themeSeg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget))); },
    }, label)));

  const sheet = openSheet({
    title: 'Menü',
    content: h('div', { class: 'menu' },
      h('div', { class: 'theme-row' }, h('span', { class: 'action-ic', html: icon('moon') }), h('b', {}, 'Görünüm'), themeSeg),
      h('div', { class: 'actions' },
        exportBtn,
        actionBtn('upload', 'Yedekten geri yükle', '.zip veya .json yedek dosyası', () => importInput.click()),
        notificationsAvailable() ? actionBtn('bell', 'Bildirimleri yenile', 'Bitişten 30 ve 7 gün önce hatırlatma', async () => {
          const r = await syncReminders(state.products, { ask: true });
          toast(r.skipped === 'permission' ? 'Bildirim izni verilmedi (Ayarlar\'dan açabilirsin).' : `${r.scheduled} hatırlatma kuruldu.`);
        }) : null,
      ),
      importInput,
      h('div', { class: 'privacy', html: `${icon('shield')}<p><b>Verilerin yalnızca bu cihazda.</b> Sunucuya hiçbir şey gönderilmez. Telefon değiştirirken veya uygulamayı silmeden önce yedek al.</p>` }),
      h('p', { class: 'muted small center' }, `Garanti Kutusu · ${isNative() ? 'Uygulama' : 'Web'} sürümü 1.4`),
    ),
  });
}

async function importFlow(file, menuSheet) {
  try {
    const data = await readBackup(file);
    const existingIds = new Set(state.products.map((p) => p.id));
    const newCount = data.products.filter((p) => !existingIds.has(p.id)).length;
    const updCount = data.products.length - newCount;
    const ok = await confirmDialog({
      title: 'Yedek geri yüklensin mi?',
      text: `${data.exportedAt ? formatTR(new Date(data.exportedAt)) + ' tarihli yedek. ' : ''}${newCount} ürün eklenecek${updCount ? `, ${updCount} ürün yedekteki haliyle güncellenecek` : ''}. ${data.files.length} belge içeriyor.`,
      ok: 'Geri yükle',
    });
    if (!ok) return;
    await applyBackup(data);
    await closeSheetAsync(menuSheet);
    await reload();
    toast('Yedek geri yüklendi.');
  } catch (e) {
    console.error(e);
    toast(e.message || 'Yedek okunamadı.', 'error');
  }
}

// ------------------------------------------------------------ arama
function initSearch() {
  const bar = document.getElementById('searchbar');
  const input = document.getElementById('search');
  const toggle = document.getElementById('search-btn');
  const clear = document.getElementById('search-clear');
  const set = (v) => { state.query = v; clear.hidden = !v; render(); };
  toggle.addEventListener('click', () => {
    const open = bar.hidden;
    bar.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) input.focus(); else { input.value = ''; set(''); }
  });
  input.addEventListener('input', () => set(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle.click(); if (e.key === 'Enter') input.blur(); });
  clear.addEventListener('click', () => { input.value = ''; set(''); input.focus(); });
}

// ------------------------------------------------------------ başlat
async function start() {
  if (history.state?.gkSheet) history.replaceState(null, '');
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { state.tab = t.dataset.tab; render(); window.scrollTo({ top: 0 }); }));
  document.getElementById('fab').addEventListener('click', () => openForm());
  document.getElementById('menu-btn').addEventListener('click', openMenu);
  initSearch();

  // Sekmeler başlığın tam altına yapışsın (başlık yüksekliği yazı boyutuyla değişebilir)
  const topbar = document.querySelector('.topbar');
  const setH = () => document.documentElement.style.setProperty('--topbar-h', `${topbar.offsetHeight}px`);
  setH();
  new ResizeObserver(setH).observe(topbar);

  // Kaydırınca FAB yalnızca "+" olarak küçülür
  const fab = document.getElementById('fab');
  let lastY = 0;
  window.addEventListener('scroll', () => { const y = window.scrollY; fab.classList.toggle('mini', y > 80 && y > lastY); lastY = y; }, { passive: true });

  await initLicense();
  await reload();
  db.requestPersistence();
  onReminderTap((id) => openDetail(id));

  // Gece yarısını geçince renkleri tazele
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  if (!isNative() && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then((reg) => { reg.update(); document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); }); })
      .catch((e) => console.warn('SW', e));
  }
}

start().catch((e) => {
  console.error(e);
  document.getElementById('list').innerHTML = `<div class="empty"><h3>Uygulama başlatılamadı</h3><p>${esc(e.message)}</p></div>`;
});

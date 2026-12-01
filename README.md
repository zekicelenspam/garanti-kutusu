# Garanti Kutusu

Faturalarını ve garanti belgelerini telefonunda sakla, garanti bitmeden hatırlatılsın.
Sunucu yok: bütün veriler yalnızca cihazdaki tarayıcı veritabanında (IndexedDB) durur.

## Kullanım

1. Uygulamayı telefonda aç: `https://zekicelenspam.github.io/garanti-kutusu/`
2. Ana ekrana ekle:
   - **Android (Chrome):** ⋮ menü → *Ana ekrana ekle* / *Uygulamayı yükle*
   - **iPhone (Safari):** Paylaş → *Ana Ekrana Ekle*
3. İlk açılıştan sonra internet olmadan da çalışır.

> Veriler cihazda tutulduğu için telefon değiştirmeden veya tarayıcı verilerini silmeden önce
> **Menü → Yedeği dışa aktar** ile yedek al.

## Özellikler

- Ürün, mağaza, teslim tarihi, garanti süresi, seri no, not
- **Belgeden bilgi okuma:** fatura/garanti belgesi fotoğrafından ürün adı, tarih, garanti süresi, mağaza ve seri no tahmini — cihazda (Tesseract.js, Türkçe), hiçbir şey dışarı gönderilmez
- Fatura/garanti belgesi: fotoğraf veya PDF (fotoğraflar otomatik küçültülür)
- Kalan süreye göre renkli liste, Aktif / Arşiv sekmeleri, arama
- Başvuru dosyası: kapak + tüm belgeler tek PDF
- Servise yazılacak hazır arıza bildirimi metni
- Takvime ekle (.ics), yedekle / geri yükle (.zip)
- Açık / koyu tema

## Yeni sürüm yayınlarken

`sw.js` içindeki `VERSION` değerini artır (ör. `gk-v1.1.1`). Aksi halde ana ekrana eklenmiş
uygulama eski dosyaları önbellekten göstermeye devam eder.

## Yapı

```
index.html, manifest.webmanifest, sw.js
css/app.css
js/   app (ekranlar), db (IndexedDB), dates, ics, pdf, backup, templates,
      notifications + platform (Capacitor hazırlığı), theme, ui, license
vendor/  pdf-lib, jszip (çevrimdışı yedek kopyalar), ocr/ (Tesseract.js + Türkçe dil verisi, Apache-2.0)
icons/   uygulama ve Play Store ikonları
```

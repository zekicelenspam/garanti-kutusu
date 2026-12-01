// "Servise yazılacak metin" şablonu
import { formatTR, expiryDate, warrantyStatus } from './dates.js';

export function serviceMessage(product, { fault = '', signer = '', phone = '', address = '' } = {}) {
  const end = expiryDate(product);
  const expired = warrantyStatus(product).level === 'expired';
  const nameWithSerial = product.serial ? `${product.name} (Seri No: ${product.serial})` : product.name;
  const from = product.store ? `${product.store} mağazasından ` : '';

  const info = [
    `• Ürün: ${product.name}`,
    product.category && `• Kategori: ${product.category}`,
    product.serial && `• Seri No: ${product.serial}`,
    `• Teslim/satın alma tarihi: ${formatTR(product.purchaseDate)}`,
    product.store && `• Satın alındığı yer: ${product.store}`,
    `• Garanti bitiş tarihi: ${formatTR(end)}`,
  ].filter(Boolean).join('\n');

  const coverage = expired
    ? `Ürünün garanti süresi ${formatTR(end)} tarihinde sona ermiş olsa da, arızanın incelenmesi ve onarım seçenekleri ile ücret bilgisi konusunda bilgilendirilmeyi rica ederim.`
    : `Ürün ${formatTR(end)} tarihine kadar garanti kapsamındadır. 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve garanti belgesi koşulları çerçevesinde ürünün ücretsiz olarak incelenmesini ve onarılmasını rica ederim.`;

  return `Konu: Arıza Bildirimi – ${nameWithSerial}

Merhaba,

${formatTR(product.purchaseDate)} tarihinde ${from}satın aldığım ${product.name} ürünümde arıza meydana gelmiştir. ${coverage}

Ürün bilgileri:
${info}

Arızanın tanımı:
${fault.trim() || '[Arızayı kısaca açıklayın: ne zaman başladı, nasıl ortaya çıkıyor, denediğiniz adımlar]'}

Fatura ve garanti belgesinin kopyaları ektedir. Servis süreci, ürünün teslim şekli ve tahmini onarım süresi hakkında bilgi verirseniz sevinirim.

İlginiz için şimdiden teşekkür ederim.

Saygılarımla,
${[signer.trim() || '[Ad Soyad]', phone.trim() || '[Telefon]', address.trim() || '[Adres]'].join('\n')}`;
}

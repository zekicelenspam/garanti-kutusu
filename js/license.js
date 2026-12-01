// ============================================================
//  LİSANS — şu an tüm özellikler herkese açık (Pro yok).
//  İleride ücretli sürüm gelirse sınır kontrolü tek yerden
//  buraya eklenebilir; uygulamanın geri kalanı canAddProducts()
//  çağırmaya devam ediyor.
// ============================================================

export async function initLicense() { return { pro: true }; }

export function canAddProducts(/* currentCount, adding */) {
  return true;
}

/** Dikey ekranın kırmızı çizgisindeki yavaş dönen sekiz köşeli yıldız. Çizgi, üst bandın (şerit açıksa şeridin) alt
 *  kenarıdır; yıldız slayt alanının hemen öncesine, yüksekliği sıfır bir kardeş olarak girer: ne slayt alanının boyunu
 *  değiştirir ne de slaytlar.ts'in sildiği alanın içindedir. Yalnız dikey düzende görünür (ekran.css); yatayda
 *  display: none olduğu için hiçbir animasyon çalışmaz. Dönüş yalnız transform ile (60 sn'de bir tur), gece teması
 *  (data-tema='koyu') açıkken sönüktür. Düğüm burada kurulur: iskelet önbellekte eski kalsa da yeni paket çalışır. */
import { el } from './gorunum.ts';
import { DONEN_YILDIZ_SVG } from './susleme.ts';

export function kuralYildiziKur(ekran: HTMLElement): void {
  if (ekran.querySelector('.kural-yildiz')) return;
  const slayt = ekran.querySelector('.slayt-alani');
  if (!slayt) return;
  const k = el('div', 'kural-yildiz');
  k.setAttribute('aria-hidden', 'true');
  k.innerHTML = DONEN_YILDIZ_SVG; // sabit SVG sabiti; CMS metni değil
  ekran.insertBefore(k, slayt);
}

/** Dikey ekranda afişli duyurunun tam boy afiş slaytı (karar: src/lib/ekran/tamGorsel.ts; zamanlama: main.ts).
 *  Afiş #ekran içinde mutlak konumlu bir katmandır: üst çubuk (saat + sıradaki vakit) ve altında genişliğin tamamını
 *  kaplayan afiş. Üst bant, şerit, slayt alanı ve vakit tablosu bu sırada GÖRÜNMEZ olur (visibility), ama yerleşimde
 *  kalır: boyutları değişmez, slayt alanının ResizeObserver'ı tetiklenmez ve sonraki slayt aynı alana sığdırılır.
 *  Düğümler burada kurulur (iskelet önbellekte eski kalsa da yeni paket çalışır); metin textContent ile yazılır. */
import { el } from './gorunum.ts';

const OZNITELIK = 'data-gorsel';
let katman: HTMLElement | null = null;
/** Her kapatma/açma bir yenisini üretir: gecikmiş load/error/süre aşımı olayları eski sayılır ve yok sayılır. */
let jeton = 0;
let beklemeZamanlayici: ReturnType<typeof setTimeout> | undefined;
/** Afişin yüklenmesi için tanınan en uzun süre; aşılırsa afiş atlanır (normal slayt çizilir). */
export const YUKLEME_SINIRI_MS = 6_000;

function katmanKur(ekran: HTMLElement): HTMLElement {
  if (katman && ekran.contains(katman)) return katman;
  const k = el('div', 'tam-gorsel');
  k.hidden = true;
  k.setAttribute('aria-hidden', 'true');
  const ust = el('div', 'tam-ust');
  const saat = el('b', 'tam-saat');
  saat.setAttribute('data-alan', 'tam-saat');
  ust.appendChild(saat);
  const vakit = el('div', 'tam-vakit');
  const tr = el('b', 'tam-tr');
  tr.setAttribute('data-alan', 'tam-tr');
  const fr = el('span', 'tam-fr fr');
  fr.setAttribute('lang', 'fr');
  fr.setAttribute('data-alan', 'tam-fr');
  vakit.appendChild(tr);
  vakit.appendChild(fr);
  ust.appendChild(vakit);
  const sahne = el('div', 'tam-sahne');
  sahne.appendChild(document.createElement('img'));
  k.appendChild(ust);
  k.appendChild(sahne);
  ekran.appendChild(k);
  katman = k;
  return k;
}

/** Tam boy afiş açık mı (yüklendi ve görünür). */
export const tamGorselAcikMi = (ekran: HTMLElement): boolean => ekran.getAttribute(OZNITELIK) === 'tam';

/** Katmanı kapatır ve bekleyen yüklemeyi iptal eder; açık değilse hiçbir şey yapmaz. */
export function tamGorselKapat(ekran: HTMLElement): void {
  jeton++;
  if (beklemeZamanlayici !== undefined) clearTimeout(beklemeZamanlayici);
  beklemeZamanlayici = undefined;
  ekran.removeAttribute(OZNITELIK);
  if (katman) {
    katman.hidden = true;
    const img = katman.querySelector('img');
    if (img) { img.onload = null; img.onerror = null; }
  }
}

/** Afişi yükler; yüklenince katmanı açar ve `acildi` çağrılır (süre o andan sayılsın diye). Yüklenmezse (hata ya da
 *  YUKLEME_SINIRI_MS) katman açılmaz ve `basarisiz` çağrılır. Önceki durum önce kapatılır. */
export function tamGorselAc(ekran: HTMLElement, url: string, acildi: () => void, basarisiz: () => void): void {
  tamGorselKapat(ekran);
  const k = katmanKur(ekran);
  const img = k.querySelector('img') as HTMLImageElement;
  const bu = jeton;
  const bitir = (iyi: boolean): void => {
    if (bu !== jeton) return;
    if (beklemeZamanlayici !== undefined) clearTimeout(beklemeZamanlayici);
    beklemeZamanlayici = undefined;
    img.onload = null;
    img.onerror = null;
    if (!iyi) { tamGorselKapat(ekran); basarisiz(); return; }
    k.hidden = false;
    ekran.setAttribute(OZNITELIK, 'tam');
    acildi();
  };
  img.onload = () => { bitir(true); };
  img.onerror = () => { bitir(false); };
  beklemeZamanlayici = setTimeout(() => { bitir(false); }, YUKLEME_SINIRI_MS);
  img.src = url;
  // Önbellekten gelen görselde load olayı src atanırken eşzamanlı tetiklenmeyebilir ama her durumda gelir; tamamlanmış
  // ve çözülmüşse olayı beklemeden aç.
  if (img.complete && img.naturalWidth > 0) bitir(true);
}

/** Üst çubuğun saat ve sıradaki vakit metnini yazar (katman kurulmamışsa yok sayılır). */
export function tamUstYaz(saat: string, geriSayim: { tr: string; fr: string } | null): void {
  const yaz = (ad: string, m: string): void => {
    const e = document.querySelector('[data-alan="' + ad + '"]');
    if (e && e.textContent !== m) e.textContent = m;
  };
  yaz('tam-saat', saat);
  yaz('tam-tr', geriSayim ? geriSayim.tr : '');
  yaz('tam-fr', geriSayim ? geriSayim.fr : '');
}

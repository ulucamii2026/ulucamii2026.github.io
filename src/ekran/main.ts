/**
 * Cami ekranı istemcisi — /ekran/ekran.js (27 Eylül 2026).
 * scripts/ekran-derle.mjs bu dosyayı eski Android TV WebView'lerine (Chromium 70) uygun pakete çevirir.
 * Saat ve takvim Brüksel'e göredir, cihazın saat diliminden bağımsızdır (src/lib/namaz.ts → TZ).
 * Veri: /ekran/vakitler.json, /ekran/akis.json, /ekran/icerik.json (10 dakikada bir tazelenir; duyuru akışı
 * ayrıca 3 dakikada bir yoklanır — src/ekran/veri.ts → AKIS_ARALIGI_MS).
 */
import { hicriCevir } from '../i18n/hicri.ts';
import { bugunTarih, TZ } from '../lib/namaz.ts';
import { brukselSaat, donmeOku, duzenOku, ekranIdOku, imlecCoz, imlecYazisi, saatGecerliMi, slaytListesi, slaytSuresi, temaSec, TUR_HEDEF_SN, turGunu, vakitGorunumu, type ManeviImleci, type Slayt, type SlaytAyari } from '../lib/ekran/secim.ts';
import { alan, yaz } from './gorunum.ts';
import { METIN, VAKIT_ADLARI } from './metinler.ts';
import { olcekKur } from './olcek.ts';
import { dokunmatikKipiOku, dokunmatikKur } from './dokunmatik.ts';
import { geriSayimMetinleri, vakitleriCiz } from './vakitler.ts';
import { bosCiz, levhaSigdir, slaytCiz } from './slaytlar.ts';
import { havaAdresi, havaCoz, havaSimgesi, havaTazeMi, SIMGE_YOLLARI, type HavaDurumu } from './hava.ts';
import { akisTazele, AKIS_ARALIGI_MS, birlesikDuyurular, duyuruAnahtari, sayfaIlcesi, sonSunucuSaati, tazele, sonrakiTazelemeMs, VARSAYILAN_ILCE, type EkranVerisi } from './veri.ts';
import { kabukKur, type KabukDurumu } from './kabuk.ts';
import { renderKur } from './render.ts';
import { diniSerit } from '../lib/ekran/diniSerit.ts';
import { seritCiz } from './serit.ts';
import { vakitIlerlemesi } from '../lib/ekran/ilerleme.ts';
import { tamGorselGoster, tamGorselSuresiSn } from '../lib/ekran/tamGorsel.ts';
import { tamGorselAc, tamGorselAcikMi, tamGorselKapat, tamUstYaz, YUKLEME_SINIRI_MS } from './tamgorsel.ts';
import { kuralYildiziKur } from './yildiz.ts';
import { bilgiMenuKur } from './bilgi-menu.ts';
import { menuGorunsunMu, siradakiAnahtari, vakitGirdiMi } from '../lib/ekran/bilgi.ts';

interface SayfaVerisi {
  cami: { tr: string; fr: string };
  vakit: Record<'tr' | 'fr', Record<string, string>>;
  /** Hava için caminin konumu (site.yaml → gps); sayfa verisi bozuksa yoktur ve hava hiç gösterilmez. */
  gps?: { enlem: number; boylam: number };
  /** Sitedeki sabit Cuma namazı saati (SS:DD) ya da boş; src/pages/ekran/index.astro doğrular. */
  cumaSaati?: string;
  /** Caminin Diyanet ilçesi; vakit akışı yalnız bu ilçeyle kabul edilir (veri.ts → vakitGecerli). Alan yoksa ya da
   *  bozuksa (önbellekteki eski iskelet) Ulu Camii'nin 11890'ı (veri.ts → sayfaIlcesi). */
  ilce: string;
}

/** Sayfa verisi (#ekran-veri) eksik ya da bozuksa (ör. önbellekteki eski iskelet ile yeni paket) açılış çökmez,
 *  güvenli varsayılanlar kullanılır: cami adı boş kalır, vakit adları ekranın kendi kopyasından gelir
 *  (metinler.ts → VAKIT_ADLARI), saat ve Diyanet vakitleri yine çalışır; konum yoksa hava gösterilmez (uydurma
 *  bir konumun havası yerine hiç). */
function sayfaVerisiOku(): SayfaVerisi {
  const bos: SayfaVerisi = { cami: { tr: '', fr: '' }, vakit: VAKIT_ADLARI, cumaSaati: '', ilce: VARSAYILAN_ILCE };
  try {
    const x = JSON.parse(document.getElementById('ekran-veri')?.textContent || 'null') as Partial<SayfaVerisi> | null;
    if (!x || typeof x !== 'object') return bos;
    const metin = (s: unknown): string => (typeof s === 'string' ? s : '');
    return {
      cami: x.cami ? { tr: metin(x.cami.tr), fr: metin(x.cami.fr) } : bos.cami,
      vakit: x.vakit && x.vakit.tr && x.vakit.fr ? x.vakit : bos.vakit,
      gps: x.gps && typeof x.gps.enlem === 'number' && typeof x.gps.boylam === 'number' ? x.gps : undefined,
      cumaSaati: typeof x.cumaSaati === 'string' && /^\d{2}:\d{2}$/.test(x.cumaSaati) ? x.cumaSaati : '',
      ilce: sayfaIlcesi(x.ilce),
    };
  } catch (hata) {
    console.error(hata);
    return bos;
  }
}

const sayfa = sayfaVerisiOku();
const parametre = new URLSearchParams(location.search);
const ekran = document.getElementById('ekran') as HTMLElement;
const render = renderKur(window);
let dakikaSaglikli = false;
let slaytSaglikli = true;
let slaytGozlemSonu = performance.now() + 60_000;
const ekranId = ekranIdOku(parametre.get('ekran'));
const dokunmatik = dokunmatikKipiOku(parametre.get('kip'));
/** Dikey TV düzeni (kişisel okuma görünümü dikey sayılmaz: orada tam boy afiş ve dönen yıldız yoktur). */
const dikeyMi = (): boolean => !dokunmatik && ekran.getAttribute('data-duzen') === 'dikey';
// Düzen pencere boyutuyla değişebilir (ör. döndürülmüş pencere): vakit bloğu yeniden çizilir, slayt sığdırılır; geri çağrı açılışta çalışmaz (durum henüz kurulmadı).
const yenidenOlc = (): void => {
  if (!dikeyMi()) tamGorselKapat(ekran); // düzen yatay olduysa afiş slaytı yarıda biter; sıradaki slayt zamanında gelir
  dakikalik(new Date());
  const slayt = alan('slayt');
  if (slayt && (dokunmatik || typeof ResizeObserver !== 'function')) levhaSigdir(slayt);
};
if (dokunmatik) dokunmatikKur(ekran, yenidenOlc);
else olcekKur(ekran, donmeOku(parametre.get('don')), duzenOku(parametre.get('duzen')), yenidenOlc);
/* Slayt alanının boyutu değişince (pencere, döndürme, Cuma satırı) levha yeniden sığdırılır. ResizeObserver
   Chromium 64+; yoksa olcekKur geri çağrısı ve Cuma satırı denetimi yedektir (yalnız o zaman çalışır: tek tetikçi).
   Sığdırma yalnız --olcek'i değiştirir, alanın kendi boyutunu değil (flex: 1 / ızgara satırı): gözlemci kendini
   yeniden tetiklemez. */
try {
  const slaytAlani = alan('slayt');
  if (!dokunmatik && slaytAlani && typeof ResizeObserver === 'function') new ResizeObserver(() => { levhaSigdir(slaytAlani); }).observe(slaytAlani);
} catch (hata) {
  console.error(hata);
}

if (!dokunmatik) kuralYildiziKur(ekran);

/** İlk slayttan önce Arapça yüzler yüklenir (en çok 3 sn): ilk levha yedek yazı tipiyle ölçülüp sonra taşmasın.
 *  Yüklenemese de açılış sürer (levhaSigdir yazı tipi gelince yeniden sığdırır). */
const ARAPCA_YUZLER = ['Ekran Kuran', 'Ekran Metin'];
/** arapcaYukle() bittiği an (performance.now; saat atlamalarından etkilenmez). Sığmayan slaytı «yazı tipleri
 *  yükleniyor» diye gösterme istisnası (sonrakiSlayt) bu andan en çok YAZI_TIPI_TOLERANSI_MS sürer. */
let arapcaHazirAni = 0;
const YAZI_TIPI_TOLERANSI_MS = 10_000;
function arapcaYukle(): Promise<void> {
  const fonts = document.fonts;
  if (!fonts || typeof fonts.load !== 'function') return Promise.resolve();
  const yukle = Promise.all(ARAPCA_YUZLER.map((y) => fonts.load('32px "' + y + '"', 'بسم'))).then(() => undefined, () => undefined);
  return Promise.race([yukle, new Promise<void>((r) => { setTimeout(r, 3000); })]);
}

yaz('cami-tr', sayfa.cami.tr);
yaz('cami-fr', sayfa.cami.fr);

const veri: EkranVerisi = { vakit: null, akis: null, icerik: null };
/** Kabuktan itilen duyurular (src/ekran/kabuk.ts, window.UluKabukAl). Kabuk yoksa hiç dolmaz: sayfa bugünkü gibi çalışır. */
const kabuk: KabukDurumu = { rev: -1, duyurular: [] };
let ilkTazelemeBitti = false;
/** Dokunmatik bilgi menüsü (src/ekran/bilgi-menu.ts): yalnız dokunmatik kioskta kurulur; TV'lerde hiçbir düğüm eklenmez. Slayt turundan
 *  ve saat/vakit döngüsünden bağımsızdır, yalnız onların verisini okur (menü açıkken sayfa nöbetçisi ve slayt döngüsü aynen sürer). */
const bilgiMenusu = menuGorunsunMu({
  dokunmaNoktasi: navigator.maxTouchPoints || 0,
  kabaIsaretci: typeof window.matchMedia === 'function' && window.matchMedia('(any-pointer: coarse)').matches,
  dokunmaParametresi: parametre.get('dokunma') === '1',
  kisiselKip: dokunmatik,
  girisEkrani: ekranId === 'giris',
  dikey: ekran.getAttribute('data-duzen') === 'dikey', // olcekKur yukarıda düzeni çoktan seçti
}) ? bilgiMenuKur(ekran, {
  ekranId,
  gunler: () => (veri.vakit ? veri.vakit.gunler : null),
  duyurular: () => birlesikDuyurular(veri.akis, kabuk.duyurular),
  bugun: () => turGunu(new Date(), sonSunucuSaati()),
  saatGecerli: () => saatGecerliMi(new Date(), sonSunucuSaati()),
  cumaSaati: sayfa.cumaSaati || '',
  vakitAdlari: sayfa.vakit,
  akisDerleme: () => (veri.akis ? veri.akis.derleme : undefined),
}) : null;
/** Önceki sıradaki vakit anahtarı: değişince bir vakit girmiştir ve açık menü kapanır (yalnız Diyanet verisinin karşılaştırması). */
let oncekiSiradaki: string | null = null;
const TARIH_TR = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const TARIH_FR = new Intl.DateTimeFormat('fr-BE', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const iki = (n: number): string => (n < 10 ? '0' : '') + n;

let hava: HavaDurumu | null = null;
/** Üst bantta dış hava; saat güvensizse ya da 3 saatten eskiyse gizlenir ve içi boşaltılır (bayat simge/sıcaklık DOM'da kalmaz). SVG ve
 *  sayı sabit/sayısal olduğu için innerHTML güvenli. Sayı ile birim arasında dar bölünmez boşluk (U+202F). */
function havaCiz(gecerli: boolean): void {
  const kutu = alan('hava');
  const h = hava;
  if (!kutu) return;
  if (!gecerli || !havaTazeMi(h, Date.now())) { kutu.hidden = true; kutu.innerHTML = ''; return; }
  kutu.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIMGE_YOLLARI[havaSimgesi(h.kod)]}</svg><span>${h.sicaklik}\u202F°C</span><small>Open-Meteo</small>`;
  kutu.hidden = false;
}

/** Dinî gün şeridi (kandil, dinî gün, bayram): akıştaki liste (`diniGunler`, yoksa şerit yok) şu anki Brüksel saatine ve
 *  ekranın Diyanet vakitlerine göre her dakika yeniden kurulur. Şerit açılıp kapanınca slayt alanı değişir: levha yeniden
 *  sığdırılır (ResizeObserver yoksa burada). Bir hata saati ve vakitleri asla durdurmaz. */
function seritGuncelle(simdi: Date, gecerli: boolean): void {
  try {
    const metin = gecerli ? diniSerit(veri.akis ? veri.akis.diniGunler : undefined, simdi, veri.vakit ? veri.vakit.gunler : null) : null;
    const degisti = seritCiz(alan('din-serit'), ekran, metin);
    const slayt = alan('slayt');
    if (degisti && slayt && typeof ResizeObserver !== 'function') levhaSigdir(slayt);
  } catch (hata) {
    console.error(hata);
  }
}

/** Dakikada bir ve her veri tazelemesinden sonra yeniden çizilenler. Sayfa aylarca yeniden yüklenmeden
 *  açık kalır: burada çıkan tek bir istisna (ör. bozuk bir gün kaydı) saati de durdurmasın diye
 *  hiçbir zaman çağırana fırlatılmaz. */
/** Dikey ekranın tam boy afiş üst çubuğunda yazan geri sayım (vakit tablosundakiyle aynı sözler) ve saat metni. */
let sonGeriSayim: { tr: string; fr: string } | null = null;
let saatMetni = '';
function dakikalik(simdi: Date): void {
  try {
    const gecerli = saatGecerliMi(simdi, sonSunucuSaati());
    yaz('tarih-tr', gecerli ? TARIH_TR.format(simdi) : '');
    yaz('tarih-fr', gecerli ? TARIH_FR.format(simdi) : '');
    const bugun = bugunTarih(simdi);
    const gun = gecerli && veri.vakit ? veri.vakit.gunler.filter((g) => g.tarih === bugun)[0] : undefined;
    yaz('hicri-tr', gun ? gun.hicri : '');
    yaz('hicri-fr', gun ? hicriCevir(gun.hicri, 'fr') : '');
    const gorunum = gecerli && veri.vakit ? vakitGorunumu(veri.vakit.gunler, simdi) : null;
    const siradakiAnahtar = siradakiAnahtari(gorunum);
    if (bilgiMenusu && vakitGirdiMi(oncekiSiradaki, siradakiAnahtar)) bilgiMenusu.kapat('vakit');
    if (siradakiAnahtar !== null) oncekiSiradaki = siradakiAnahtar;
    const kok = alan('vakitler');
    if (kok && (veri.vakit || ilkTazelemeBitti)) {
      const cumaliydi = kok.classList.contains('cumali');
      const ilerleme = gecerli && veri.vakit ? vakitIlerlemesi(veri.vakit.gunler, simdi) : null;
      vakitleriCiz(kok, gorunum, sayfa.vakit, gecerli, sayfa.cumaSaati || '', ekran.getAttribute('data-duzen') === 'yatay', ilerleme);
      // Cuma satırı açılıp kapanınca (Perşembe→Cuma gece yarısı ve ertesi gün) vakit alanı 10u uzar/kısalır, slayt
      // alanı tersine değişir: ekrandaki slayt yeni alana hemen yeniden sığdırılır, yoksa altı sonraki slayta dek
      // (≤ 45 sn) kırpılırdı. ResizeObserver yoksa (eski WebView) yedek olarak levhaSigdir burada çağrılır.
      const slayt = alan('slayt');
      if (slayt && typeof ResizeObserver !== 'function' && kok.classList.contains('cumali') !== cumaliydi) levhaSigdir(slayt);
    }
    seritGuncelle(simdi, gecerli);
    sonGeriSayim = gecerli ? geriSayimMetinleri(gorunum, sayfa.vakit, sayfa.cumaSaati || '') : null;
    tamUstYaz(saatMetni, sonGeriSayim);
    ekran.setAttribute('data-tema', temaSec(gorunum ? gorunum.gun : undefined, simdi));
    havaCiz(gecerli);
    dakikaSaglikli = true;
  } catch (hata) {
    dakikaSaglikli = false;
    console.error(hata);
  }
}

let sonDakika = -1;
function saniyelik(): void {
  try {
    const simdi = new Date();
    if (saatGecerliMi(simdi, sonSunucuSaati())) {
      const s = brukselSaat(simdi);
      saatMetni = iki(s.sa) + ':' + iki(s.dk);
      yaz('saat-sd', saatMetni);
      yaz('saat-sn', ':' + iki(s.sn));
      yaz('tam-saat', saatMetni);
      ekran.classList.remove('saat-yok');
    } else {
      saatMetni = METIN.saatYok.tr + ' · ' + METIN.saatYok.fr;
      yaz('saat-sd', saatMetni);
      yaz('saat-sn', '');
      yaz('tam-saat', saatMetni);
      ekran.classList.add('saat-yok');
    }
    const dakika = Math.floor(simdi.getTime() / 60_000);
    if (dakika !== sonDakika) {
      sonDakika = dakika;
      dakikalik(simdi);
    }
    // A live timer alone is not proof: count only after clock/date/prayer DOM work and required nodes exist.
    if (dakikaSaglikli && slaytSaglikli && performance.now() <= slaytGozlemSonu && document.contains(ekran) && alan('saat-sd') && alan('saat-sn') && alan('vakitler') && alan('slayt')) render.ilerle();
  } finally {
    setTimeout(saniyelik, 1000 - (Date.now() % 1000) + 15);
  }
}

async function veriDongusu(): Promise<void> {
  try {
    await tazele(veri, undefined, sayfa.ilce);
    ilkTazelemeBitti = true;
    dakikalik(new Date());
    if (!slaytBasladi) {
      slaytBasladi = true;
      await arapcaYukle();
      arapcaHazirAni = performance.now();
      sonrakiSlayt();
    }
  } finally {
    setTimeout(() => { void veriDongusu(); }, sonrakiTazelemeMs(veri));
  }
}

/* Duyuru akışı 3 dakikada bir ayrıca yoklanır (üç akışın tam tazelemesi yukarıda 10 dakikada bir sürer):
   yeni duyuru en geç ~3 dk + bir slayt sonra ekranda. Ayrı ve bağımsız bir döngüdür — duvar saatine değil
   setTimeout gecikmesine dayanır, kutunun saati geri atlasa da durmaz. Duyuruları değişen akışı slayt döngüsü
   kendisi fark eder (sonrakiSlayt → turAnahtari); burada yalnız veri tazelenir. Sonraki koşu finally'de. */
async function akisDongusu(): Promise<void> {
  try {
    await akisTazele(veri);
  } finally {
    setTimeout(() => { void akisDongusu(); }, AKIS_ARALIGI_MS);
  }
}

/* Slayt turu: bu ekrana özel duyurular, ortak duyurular, ardından bütün ayet, hadis, dua ve tema kartlarının tek dizisinden
   sıradaki öğeler (tur uzarsa dilimlenir, dizi imleçle turdan tura ilerler; src/lib/ekran/secim.ts).
   Tur bitince ya da duyuruları değişmiş bir akış gelince liste yeni veriyle yeniden kurulur; süre metin
   uzunluğundan (ekran.yaml → slayt).
   Sayfa aylarca yeniden yüklenmeden açık kalır: burada çıkan tek bir istisna (ör. `referans` alanı eksik
   bir CMS kaydı) turu asla sonsuza dek durdurmasın diye hiçbir zaman çağırana fırlatılmaz; her koşulda
   (başarı ya da hata) bir sonraki slayt zamanlanır. */
const VARSAYILAN_SLAYT: SlaytAyari = { tabanSn: 12, karakterSn: 0.075, enAzSn: 15, enCokSn: 45 };
let tur: Slayt[] = [];
let sira = 0;
let slaytBasladi = false;
/** Manevi dizideki imleç: son gösterilen ya da sığmadığı için atlanan öğe (secim.ts → ManeviImleci). Her yeni tur bunun
 *  ardından başlar; yeni duyuru akışı yüzünden erken kurulan tur da kaldığı yerden sürer. Sayfa yeniden yüklense de
 *  kaybolmasın diye localStorage'a yazılır (ekran başına ayrı anahtar). Depo yoksa ya da fırlatırsa imleç yalnız bellekte
 *  kalır; yeniden yüklemede secim.ts → ManeviKonum.simdiMs'ten zamana bağlı bir başlangıç seçilir. */
const IMLEC_ANAHTARI = 'ekran.maneviImleci.' + ekranId;
/** Flaş yıpranması: depoya en çok dakikada bir yazılır (veri.ts → DEPO_YAZIM_ESIGI_MS gibi); sayfa kapanırken kalan yazılır. */
const IMLEC_YAZIM_ARALIGI_MS = 60_000;
function imlecOku(): ManeviImleci | null {
  try {
    return imlecCoz(localStorage.getItem(IMLEC_ANAHTARI));
  } catch {
    return null;
  }
}
let imlec: ManeviImleci | null = imlecOku();
let imlecYazilan = imlec ? imlecYazisi(imlec) : '';
let imlecYazimAni = -IMLEC_YAZIM_ARALIGI_MS;
function imlecYaz(zorla: boolean): void {
  if (!imlec) return;
  const yazi = imlecYazisi(imlec);
  if (yazi === imlecYazilan || (!zorla && performance.now() - imlecYazimAni < IMLEC_YAZIM_ARALIGI_MS)) return;
  try {
    localStorage.setItem(IMLEC_ANAHTARI, yazi);
    imlecYazilan = yazi;
    imlecYazimAni = performance.now();
  } catch {
    /* depo yok, dolu ya da kapalı: imleç bellekte kalır */
  }
}
try {
  window.addEventListener('pagehide', () => { imlecYaz(true); });
} catch (hata) {
  console.error(hata);
}
/** Geçerli turun kurulduğu duyuru listesinin anahtarı (veri.ts → duyuruAnahtari). Duyuruları değişmiş bir akış
 *  geldiyse (akisDongusu) tur, sonuna kadar beklenmeden SONRAKİ slaytta yeniden kurulur; ekrandaki slayt süresini
 *  normal doldurmuştur. Yalnız derleme damgası değişen akış (her yayın) turu baştan başlatmaz. */
let turAnahtari: string | undefined;
/** Sıradaki slayt zamanlayıcısı (sonrakiSlayt → finally): kabuk yeni liste ittiğinde iptal edilip hemen yeniden kurulur. */
let slaytZamanlayici: ReturnType<typeof setTimeout> | undefined;
let otomatikGecis = !dokunmatik;
let sonSureMs = 15_000;
const zamanlayiciIptal = (): void => {
  if (slaytZamanlayici !== undefined) clearTimeout(slaytZamanlayici);
  slaytZamanlayici = undefined;
};
/* Gözlem sınırı yalnız bir geçiş beklendiğinde konur: elle okuma kipinde ya da gizli sayfada slayt döngüsü bilerek
   bekler, takılmış sayılmaz (yoksa renderer sayacı süre + 30 sn sonra durur ve kabuk sağlıklı sayfayı donmuş sanar).
   Çizim hatası slaytSaglikli ile, ana iş parçacığının durması saniyelik ile yine yakalanır. */
function slaytZamanla(): void {
  zamanlayiciIptal();
  if (otomatikGecis && (!dokunmatik || !document.hidden)) {
    slaytZamanlayici = setTimeout(sonrakiSlayt, sonSureMs);
    slaytGozlemSonu = performance.now() + sonSureMs + 30_000;
  } else {
    slaytGozlemSonu = Infinity;
  }
}
if (dokunmatik) {
  ekran.querySelector('[data-dokun="sonraki"]')?.addEventListener('click', () => {
    if (slaytBasladi) { zamanlayiciIptal(); sonrakiSlayt(); }
  });
  const otomatik = ekran.querySelector('[data-dokun="otomatik"]');
  otomatik?.addEventListener('click', () => {
    otomatikGecis = !otomatikGecis;
    otomatik.setAttribute('aria-pressed', String(otomatikGecis));
    if (slaytBasladi) slaytZamanla();
  });
  document.addEventListener('visibilitychange', () => { if (slaytBasladi) slaytZamanla(); });
}
/* Dikey ekranda afişli duyuru önce tam boy afiş slaytı, ardından her zamanki afiş + metin slaytı olarak gösterilir
   (karar: src/lib/ekran/tamGorsel.ts; çizim: src/ekran/tamgorsel.ts). Afiş turun kurulmasında ön yüklenir: tam boy
   slayt afiş yüklenince açılır (en çok 6 sn beklenir), yüklenemeyen afiş atlanır (10 dk sonra yeniden denenir). */
const GORSEL_YENIDEN_DENEME_MS = 10 * 60_000;
const gorselDurumu: Record<string, { durum: 'bekliyor' | 'tamam' | 'hata'; an: number }> = Object.create(null);
function gorselOnYukle(url: string): void {
  const k = gorselDurumu[url];
  if (k && (k.durum !== 'hata' || performance.now() - k.an < GORSEL_YENIDEN_DENEME_MS)) return;
  const kayit = { durum: 'bekliyor' as 'bekliyor' | 'tamam' | 'hata', an: performance.now() };
  gorselDurumu[url] = kayit;
  try {
    const img = new Image();
    img.onload = () => { kayit.durum = 'tamam'; };
    img.onerror = () => { kayit.durum = 'hata'; kayit.an = performance.now(); };
    img.src = url;
  } catch {
    kayit.durum = 'hata';
  }
}
/** Tam boy afiş slaytı gösterilen duyurunun anahtarı (kimlik + afiş adresi): sıradaki çağrıda aynı duyurunun metin
 *  slaytı çizilir, tam boy slayt tekrarlanmaz. Metin slaytı çizilince silinir ki duyuru sonraki turda yine önce afişle çıksın. */
let tamGorselAnahtari = '';
/** Afişli duyurunun slaytı için tam boy afiş uygun mu: dikey düzen, yüklenmiş afiş, güvenilir saat, vakit payı. */
function tamGorselAdayi(aday: Slayt | undefined): string | null {
  if (!aday || aday.tur !== 'duyuru' || !aday.parca || aday.parca.yerlesim !== 'afis-sol' || !aday.oge.gorsel) return null;
  const url = aday.oge.gorsel;
  const anahtar = aday.oge.id + '|' + url;
  if (anahtar === tamGorselAnahtari) return null;
  const kayit = gorselDurumu[url];
  const simdi = new Date();
  const uygun = tamGorselGoster({
    dikey: dikeyMi(),
    gorselHazir: !kayit || kayit.durum !== 'hata', // bilinen hata yoksa dene; yükleme tamgorsel.ts'te beklenir, başarısızsa atlanır
    saatGecerli: saatGecerliMi(simdi, sonSunucuSaati()),
    ezanAktif: ekran.getAttribute('data-ezan') === 'var', // ezan/vakit animasyonu katmanı bağlanınca bu öznitelik yazılır
    simdi: simdi.getTime(),
    // Süre afiş yüklenince başlar: vakit payı yükleme sınırı kadar geniş tutulur.
    sureSn: tamGorselSuresiSn(slaytSuresi(aday.karakter, veri.akis?.ayar.slayt ?? VARSAYILAN_SLAYT)) + YUKLEME_SINIRI_MS / 1000,
    gunler: veri.vakit ? veri.vakit.gunler : null,
  });
  return uygun ? anahtar : null;
}
/** Tabanda da sığmadığı için atlanan slayt sayısı (teşhis; slayt alanında data-atlanan). */
let atlanan = 0;
/** Turu (yeniden) kurar: manevi dizi imlecin ardından sürer, sira başa döner. */
function turKur(kok: HTMLElement): void {
  const ayar = veri.akis?.ayar;
  const icerik = veri.icerik;
  tur = slaytListesi(
    { duyurular: birlesikDuyurular(veri.akis, kabuk.duyurular), ayetler: icerik?.ayetler ?? [], hadisler: icerik?.hadisler ?? [], dualar: icerik?.dualar ?? [], kartlar: icerik?.kartlar ?? [] },
    ekranId, turGunu(new Date(), sonSunucuSaati()),
    { turHedefSn: ayar?.turHedefSn ?? TUR_HEDEF_SN, slayt: ayar?.slayt ?? VARSAYILAN_SLAYT },
    { imlec, simdiMs: Date.now() },
  );
  sira = 0;
  turAnahtari = duyuruAnahtari(veri.akis, kabuk.duyurular);
  // Ön yükleme yalnız dikeyde (tam boy afiş yalnız orada): yatay TV'ler ek görsel çözmez, yolları eskisi gibi kalır.
  if (dikeyMi()) for (const s of tur) if (s.tur === 'duyuru' && s.oge.gorsel) gorselOnYukle(s.oge.gorsel);
  kok.setAttribute('data-atlanan', String(atlanan));
}
function sonrakiSlayt(): void {
  let sureMs = 15_000;
  let cizildi = false;
  try {
    const kok = alan('slayt');
    if (!kok) return;
    tamGorselKapat(ekran); // önceki tam boy afiş slaytı biter; yerleşim hiç değişmediği için aşağıdaki sığdırma doğrudur
    if (sira >= tur.length || duyuruAnahtari(veri.akis, kabuk.duyurular) !== turAnahtari) turKur(kok);
    // Dikey ekran: afişli duyurunun önce tam boy afiş slaytı. `sira` ilerletilmez; sıradaki çağrı aynı duyurunun metin
    // slaytını çizer (anahtar eşleşir). Süre max(20 sn, normal süre) ve afiş yüklenince başlar; yüklenemezse hemen
    // sıradaki çağrı yapılır (anahtar boşaltılır, ama afiş artık «hata» olduğu için birleşik slayt çizilir).
    const afisAnahtari = tamGorselAdayi(tur[sira]);
    if (afisAnahtari) {
      const aday = tur[sira] as Extract<Slayt, { tur: 'duyuru' }>;
      sureMs = tamGorselSuresiSn(slaytSuresi(aday.karakter, veri.akis?.ayar.slayt ?? VARSAYILAN_SLAYT)) * 1000;
      tamGorselAnahtari = afisAnahtari;
      cizildi = true;
      tamGorselAc(ekran, aday.oge.gorsel as string, () => { tamUstYaz(saatMetni, sonGeriSayim); slaytZamanla(); }, () => {
        const k = gorselDurumu[aday.oge.gorsel as string];
        if (k) { k.durum = 'hata'; k.an = performance.now(); }
        tamGorselAnahtari = '';
        zamanlayiciIptal();
        sonrakiSlayt();
      });
      return;
    }
    // Okunur taban kuralı: tabanda da sığmayan slayt atlanır. Turun kalanında sığan kalmadıysa (ama bu çağrıda en az
    // bir slayt atlandıysa) tur bir kez yeniden kurulur ve seçim bir kez daha yapılır; «Hoş geldiniz» yalnız yeni turda
    // da sığan slayt yoksa (yani tüm slaytlar atlanmışsa) çizilir. Çağrı başına en çok bir yeniden kurma: döngü donmaz.
    // İstisna: yazı tipleri hâlâ yükleniyorsa ölçüm yedek yazı tipiyle yapılmıştır ve yanıltıcı olabilir; slayt
    // atlanmaz, gösterilir (ölçüldüğü gibi) ve yazı tipleri gelince levhaSigdir yeniden sığdırır (o zaman gerçekten
    // sığmıyorsa sonraki turda atlanır). İstisna sınırlıdır: yazı tipleri hazırlık beklemesinden sonra
    // YAZI_TIPI_TOLERANSI_MS'den uzun yükleniyorsa slayt normal atlanır.
    let atlananCagri = 0;
    const sec = (): Slayt | undefined => {
      while (sira < tur.length) {
        const aday = tur[sira++];
        // Atlanan manevi slayt da geçilmiş sayılır: sığmayan öğe her turda başa dönüp turu tıkamasın.
        if (aday.imlec) { imlec = aday.imlec; imlecYaz(false); }
        slaytCiz(kok, aday);
        tamGorselAnahtari = '';
        if (levhaSigdir(kok).sigdi || (document.fonts && document.fonts.status === 'loading' && performance.now() - arapcaHazirAni < YAZI_TIPI_TOLERANSI_MS)) return aday;
        atlanan++;
        atlananCagri++;
        kok.setAttribute('data-atlanan', String(atlanan));
        console.warn('[ekran] slayt ekrana sığmadı, atlandı: ' + aday.tur + ' ' + aday.oge.id);
      }
      return undefined;
    };
    let s = sec();
    if (!s && atlananCagri > 0) {
      turKur(kok);
      s = sec();
    }
    if (!s) {
      bosCiz(kok, sayfa.cami);
      cizildi = true;
      return;
    }
    sureMs = slaytSuresi(s.karakter, veri.akis?.ayar.slayt ?? VARSAYILAN_SLAYT) * 1000;
    // Bozuk bir `ayar.slayt` (ör. önbellekteki eski paket + yeni şemalı akış) NaN ya da 0 verir; setTimeout(…, NaN)
    // 0 ms demektir ve slaytlar durmadan yeniden çizilirdi.
    if (!(sureMs >= 1000)) sureMs = 15_000;
    cizildi = true;
  } catch (hata) {
    console.error(hata);
  } finally {
    slaytSaglikli = cizildi;
    sonSureMs = sureMs;
    slaytZamanla();
  }
}

/** Bir sonraki koşu finally'de zamanlanır: fetch ya da JSON çözümü patlasa bile aylarca kapanmayan bu sayfa hava döngüsünü tek bir istisna yüzünden asla kaybetmemeli. */
async function havaDongusu(): Promise<void> {
  const denetim = new AbortController();
  const zamanlayici = setTimeout(() => denetim.abort(), 30_000);
  try {
    const gps = sayfa.gps;
    if (gps) {
      const yanit = await fetch(havaAdresi(gps.enlem, gps.boylam), { cache: 'no-cache', signal: denetim.signal });
      const h = yanit.ok ? havaCoz(await yanit.json(), Date.now()) : null;
      if (h) hava = h;
    }
  } catch {
    /* ağ yok ya da 30 sn'de yanıt gelmedi: son değer 3 saat daha gösterilir */
  } finally {
    clearTimeout(zamanlayici);
    try { havaCiz(saatGecerliMi(new Date(), sonSunucuSaati())); } catch (hata) { console.error(hata); }
    setTimeout(() => { void havaDongusu(); }, 30 * 60_000);
  }
}

/* İnternetsiz açılış için service worker (src/ekran/sw.ts). Yeni sürüm denetimi 6 saatte bir; yeni SW
   denetimi devralınca sayfa bir kez yenilenir (ilk kurulumda değil). Kutu aylarca yeniden yüklenmeden
   çalışır: bu blokta çıkan senkron bir istisna (sandbox'lı/opak bir kiosk kabuğunda SW API'si) saati ve
   veri döngüsünü hiç başlatmadan ekranı boş bırakmasın diye tamamı try/catch içinde. */
try {
  // Depolama baskısında Chrome kökeni (SW ve önbellekleri) topluca silebilir; kutu bir sonraki internetsiz
  // açılışta Chrome'un hata sayfasını gösterirdi. Kalıcı depolama açılışta bir kez istenir (Chrome 55+);
  // tarayıcı reddederse ya da desteklemezse hiçbir şey değişmez.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch((hata) => console.error(hata));
  if ('serviceWorker' in navigator) {
    // `denetciVardi` SABİT değil: kutunun İLK kurulumunda henüz denetleyici yoktur (false), ama SONRAKİ
    // her sürüm güncellemesinde bu artık true olmalı — yoksa güncelleme hiç yenilenmez, sayfa aylarca
    // eski paketi belleğinden çalıştırmaya devam eder (yeni SW eski önbelleği çoktan silmiş olsa bile).
    let denetciVardi = !!navigator.serviceWorker.controller;
    let yenileniyor = false; // en fazla bir kez yenile
    // Betik ve kapsam sayfaya görelidir (./sw.js, ./): /ekran/ sayfası için /ekran/sw.js ve /ekran/, bir platform
    // camisinin /c/<kimlik>/ sayfası için kendi sw.js'i ve kendi kapsamı. Kapsam sw.ts'te kayıttan türetilir.
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .catch((hata) => console.error(hata));
    setInterval(() => {
      // register() zaten var olan kaydı yan etkisiz döner, silinmişse (depolama tahliyesi, başarısız ilk
      // kurulum) yeniden oluşturur — yalnız update() çağırmak kayıt kaybolduğunda sonsuza dek sessizce
      // reddederdi.
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((kayit) => kayit.update())
        .catch((hata) => console.error(hata));
    }, 6 * 3_600_000);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (denetciVardi && !yenileniyor) { yenileniyor = true; location.reload(); }
      denetciVardi = true;
    });
  }
} catch (hata) {
  console.error(hata);
}

/* Kabuk yeni bir duyuru listesi ittiğinde ekrandaki slaytın bitmesi beklenmez (slayt 15–45 sn sürer; imam duyurusu
   «birkaç saniyede» görünmeli): 1,5 sn'lik sönümlemeyle (art arda değişiklikler tek yeniden kurma) sıradaki slayt hemen
   çizilir ve tur yeni listeyle kurulur. Duyuru içeriği değişmediyse (yalnız rev arttı) slayt kesilmez. İlk slayt henüz
   başlamadıysa yapılacak bir şey yok: turKur kabuk listesini zaten kullanır. */
let kabukBekleme: ReturnType<typeof setTimeout> | undefined;
kabukKur(window, kabuk, () => {
  if (kabukBekleme !== undefined) clearTimeout(kabukBekleme);
  kabukBekleme = setTimeout(() => {
    kabukBekleme = undefined;
    if (!slaytBasladi || duyuruAnahtari(veri.akis, kabuk.duyurular) === turAnahtari) return;
    if (slaytZamanlayici !== undefined) clearTimeout(slaytZamanlayici);
    sonrakiSlayt();
  }, 1500);
});

saniyelik();
void veriDongusu();
setTimeout(() => { void akisDongusu(); }, AKIS_ARALIGI_MS); // ilk tam tazeleme duyuru akışını zaten getirir
void havaDongusu();

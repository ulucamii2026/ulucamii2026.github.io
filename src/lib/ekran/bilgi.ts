/**
 * Dokunmatik bilgi menüsünün saf mantığı (cami ekranı, dikey dokunmatik kiosk) — hem derleme (src/pages/ekran/bilgi.json.ts)
 * hem istemci (src/ekran/bilgi-menu.ts) kullanır. DOM, ağ, `qrcode` ve `astro:content` YOKTUR: karekod SVG'sini çağıran
 * verir (`qrUret`), böylece istemci paketine karekod kitaplığı girmez ve testler Node'da koşar.
 *
 * KALICI KURALLAR
 * - Din görevlisinin telefonu, WhatsApp numarası/kullanıcı adı ve e-postası menüde ASLA yer almaz: veri alan alan seçilir
 *   (kara liste değil, beyaz liste), site ayarı topluca kopyalanmaz; üstüne derleme `bilgiTemizMi` ile son kez denetler.
 * - Hiçbir vakit hesaplanmaz: haftalık tablo ekranın elindeki Diyanet günlerinin bir dilimidir.
 * - İstemci paketi Chromium 70'e iner: yeni JS API'si yok.
 */
import { SIRA, type Gun } from '../namaz.ts';
import type { VakitGorunumu } from './secim.ts';

/** Sitenin adresi (karekod ve iletişim sayfası). `www` GitHub Pages'te kök adrese yönlenir; kayıt bağlantısı da böyle yazılır. */
export const SITE_KOKU = 'https://www.ulucamii.be';
export const SITE_ADI = 'ulucamii.be';
/** SEPA (EPC) karekodunun serbest metni. EPC069-12'de karakter takımı «1» UTF-8'dir. */
export const BAGIS_METNI = 'Don / Bağış';
/** Menü hiçbir dokunuş olmadan bu süre sonra kendiliğinden kapanır. */
export const BOSTA_KAPANMA_MS = 60_000;

export type DilCifti = { tr: string; fr: string };

/* ------------------------------------------------------------------------------------------------ gösterim kararı */

export interface MenuGirdisi {
  /** navigator.maxTouchPoints */
  dokunmaNoktasi: number;
  /** matchMedia('(any-pointer: coarse)').matches */
  kabaIsaretci: boolean;
  /** Adreste dokunma=1 (testler için) */
  dokunmaParametresi: boolean;
  /** Kişisel okuma görünümü (?kip=dokunmatik): kendi araçları vardır, menü hiç çıkmaz. */
  kisiselKip: boolean;
  /** Ekran kimliği «giris» (?ekran=giris): cami girişindeki ekranlar (dokunmatik kiosk ve yatay TV aynı kimliği taşır). */
  girisEkrani?: boolean;
  /** Düzen dikey mi (olcek.ts → #ekran[data-duzen]). */
  dikey?: boolean;
}

/** Düğme yalnız dokunmatik kioskta çıkar: TV'ler (dokunmatik yok) bugünkü gibi kalır. Girişteki 55" dikey kiosk (USB dokunmatik
 *  çerçeve, WebView 105) maxTouchPoints 2 bildirir ama `(any-pointer: coarse)` yanlış döner (6 Aralık 2026 cihazda ölçüldü):
 *  giriş kimliğinde dikey düzen + çoklu dokunma (≥ 2) yeter. Aynı kimliği taşıyan giriş TV'si (dokunmatiksiz, en çok sahte
 *  dokunma = 1 nokta) bu yoldan düğme almaz. */
export function menuGorunsunMu(g: MenuGirdisi): boolean {
  if (g.kisiselKip) return false;
  if (g.dokunmaParametresi) return true;
  if (g.girisEkrani && g.dikey && g.dokunmaNoktasi >= 2) return true;
  return g.dokunmaNoktasi >= 2 && g.kabaIsaretci;
}

/** Sıradaki vakit anahtarı: vakit değişince (bir vaktin girmesi = ezan/vakit anı) menü kapanır. Yalnız ekranın elindeki
 *  Diyanet verisi karşılaştırılır; hiçbir saat hesaplanmaz. Sıradaki yoksa null. */
export function siradakiAnahtari(g: VakitGorunumu | null): string | null {
  const s = g && g.siradaki;
  return s ? s.vakit + '|' + (s.yarinMi ? 'yarin' : 'bugun') : null;
}

/** Önceki ve şimdiki anahtar ikisi de doluysa ve farklıysa bir vakit girmiştir. */
export const vakitGirdiMi = (onceki: string | null, simdiki: string | null): boolean => onceki !== null && simdiki !== null && onceki !== simdiki;

/* ------------------------------------------------------------------------------------------------ haftalık tablo */

/** Bugünden başlayan en çok `adet` Diyanet günü (bugünün kaydı yoksa ilk kayıtlı sonraki günden). Eldeki gün azsa olanı verir. */
export function haftalikGunler(gunler: readonly Gun[] | null | undefined, bugun: string, adet: number = 7): Gun[] {
  if (!gunler) return [];
  return gunler.filter((g) => g.tarih >= bugun).sort((a, b) => (a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0)).slice(0, adet);
}

/* ------------------------------------------------------------------------------------------------ dinî günler */

export interface DiniGunGirdisi { tarih: string; bitis?: string; hicri: string; tur: 'kandil' | 'bayram' | 'gun'; ad: DilCifti }

/** Bugünden (bayram ise bitişine dek) sonraki ilk `adet` dinî gün. */
export function yaklasanDiniGunler(liste: readonly DiniGunGirdisi[] | null | undefined, bugun: string, adet: number = 8): DiniGunGirdisi[] {
  if (!liste) return [];
  return liste.filter((g) => (g.bitis || g.tarih) >= bugun).sort((a, b) => (a.tarih < b.tarih ? -1 : a.tarih > b.tarih ? 1 : 0)).slice(0, adet);
}

/* ------------------------------------------------------------------------------------------------ bağış (SEPA / EPC) */

export interface BankaGirdisi { iban: string; bic: string; banka: string; hesapAdi: string }

const aksansiz = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** EPC069-12 sürüm 002 «SCT» karekod metni: servis etiketi, sürüm, karakter takımı (1 = UTF-8), tanıtıcı, BIC, alıcı adı
 *  (en çok 70), IBAN (boşluksuz), tutar (BOŞ: bağışçı yazar), amaç kodu (boş), yapılandırılmış referans (boş), serbest metin.
 *  Alıcı adı sitenin bağış sayfası gibi aksansız yazılır (banka uygulamaları adı sıkı eşleştirir). Sonda satır sonu yok. */
export function epcYuku(b: BankaGirdisi, metin: string = BAGIS_METNI): string {
  return ['BCD', '002', '1', 'SCT', b.bic.replace(/\s+/g, ''), aksansiz(b.hesapAdi).slice(0, 70), b.iban.replace(/\s+/g, ''), '', '', '', metin].join('\n');
}

/* ------------------------------------------------------------------------------------------------ iletişim ve karekodlar */

export interface SiteGirdisi {
  adres: { sokak: string; posta: string; sehir: string; ulke: string };
  telefon: { cami: string };
  eposta: string;
  kursKayitLinki?: string;
  sosyal?: { facebook?: string; whatsappTopluluk?: string };
  banka: BankaGirdisi;
}

export interface Iletisim { adres: string[]; eposta: string; telefon: string; site: string }

/** Yalnız cami hattı, genel e-posta, adres ve site (din görevlisinin hiçbir bilgisi bu şekle sığmaz). */
export function iletisimBloku(s: SiteGirdisi): Iletisim {
  return {
    adres: [s.adres.sokak, `${s.adres.posta} ${s.adres.sehir}`, s.adres.ulke],
    eposta: s.eposta,
    telefon: s.telefon.cami,
    site: SITE_ADI,
  };
}

/** Karekoda yazılacak adres güvenli mi: https, kişisel WhatsApp/telefon bağlantısı değil. */
export function adresGuvenliMi(u: unknown): u is string {
  if (typeof u !== 'string' || !/^https:\/\/[^\s/]+(\/\S*)?$/.test(u)) return false;
  return !/^https:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)(\/|$)/i.test(u);
}

export interface KarekodGirdisi { id: 'site' | 'kayit' | 'facebook' | 'whatsapp'; ad: DilCifti; adres: string }

/** Menünün karekod sayfası: site, Kur'an kursu kaydı, Facebook sayfası, WhatsApp topluluğu (adresi eksik ya da güvensiz olan atlanır). */
export function karekodListesi(s: SiteGirdisi): KarekodGirdisi[] {
  const aday: Array<{ id: KarekodGirdisi['id']; ad: DilCifti; adres: unknown }> = [
    { id: 'site', ad: { tr: 'Cami sitemiz', fr: 'Site de la mosquée' }, adres: SITE_KOKU + '/' },
    { id: 'kayit', ad: { tr: 'Kur’an kursu kaydı', fr: 'Inscription à l’école coranique' }, adres: s.kursKayitLinki },
    { id: 'facebook', ad: { tr: 'Facebook sayfamız', fr: 'Notre page Facebook' }, adres: s.sosyal && s.sosyal.facebook },
    { id: 'whatsapp', ad: { tr: 'WhatsApp topluluğumuz', fr: 'Notre communauté WhatsApp' }, adres: s.sosyal && s.sosyal.whatsappTopluluk },
  ];
  const sonuc: KarekodGirdisi[] = [];
  for (const a of aday) if (adresGuvenliMi(a.adres)) sonuc.push({ id: a.id, ad: a.ad, adres: a.adres });
  return sonuc;
}

/* ------------------------------------------------------------------------------------------------ Cuma vaazı */

export interface VaazGirdisi { id: string; data: { baslik: string; tarih?: Date | string; taslak?: boolean } }
export interface SonVaaz { id: string; baslik: string; tarih: string }

const gunMetni = (t: Date | string): string => (typeof t === 'string' ? t : t.toISOString()).slice(0, 10);

/** Yayımlanmış (taslak olmayan) ve okunduğu cuma bilinen vaazların en yenisi; hiçbirinin tarihi yoksa null (uydurma «son» yok). */
export function sonVaaz(vaazlar: readonly VaazGirdisi[]): SonVaaz | null {
  let en: SonVaaz | null = null;
  for (const v of vaazlar) {
    if (v.data.taslak || !v.data.tarih) continue;
    const tarih = gunMetni(v.data.tarih);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tarih)) continue;
    if (!en || tarih > en.tarih || (tarih === en.tarih && v.id < en.id)) en = { id: v.id, baslik: v.data.baslik, tarih };
  }
  return en;
}

/** Vaazın Türkçe sayfası (src/pages/[lang]/vaaz/[slug].astro). */
export const vaazAdresi = (id: string): string => `${SITE_KOKU}/tr/vaaz/${id}/`;

/* ------------------------------------------------------------------------------------------------ vakıf (TDV / BDV) */

export type VakifSimgeId = 'yurtdisi' | 'kuyu' | 'kurban' | 'bdv';
export interface VakifHizmetiTanimi { id: string; simge: VakifSimgeId; ad: DilCifti; aciklama: DilCifti; alan: string; adres: string }
export interface VakifHizmetiGirdisi extends VakifHizmetiTanimi { qr: string }

/** Camiden bağımsız resmî Türkiye Diyanet Vakfı ve Belçika Diyanet Vakfı hayır hizmetleri (tümü https, kiosk'ta QR ile açılır). */
export const VAKIF_HIZMETLERI_TANIM: readonly VakifHizmetiTanimi[] = [
  {
    id: 'tdv-yurtdisi',
    simge: 'yurtdisi',
    ad: { tr: 'Yurt Dışı Hizmetler', fr: 'Actions internationales' },
    aciklama: { tr: 'Mazlum coğrafyalarda insani yardım, eğitim ve kalıcı eserler', fr: 'Aide humanitaire, éducation et œuvres durables' },
    alan: 'tdv.org',
    adres: 'https://tdv.org/tr-TR/faaliyetlerimiz/',
  },
  {
    id: 'tdv-su-kuyusu',
    simge: 'kuyu',
    ad: { tr: 'Bir Damla Hayat · Su Kuyusu', fr: 'Puits d’eau · Une goutte de vie' },
    aciklama: { tr: 'Susuz bölgelerde güneş enerjili kalıcı su kuyusu ve çeşme', fr: 'Forages solaires durables et fontaines d’eau' },
    alan: 'bagis.tdv.org',
    adres: 'https://bagis.tdv.org/su-kuyusu/su-kuyusu-11',
  },
  {
    id: 'tdv-bagis',
    simge: 'kurban',
    ad: { tr: 'Kurban · Zekât · Hayır Bağışı', fr: 'Sacrifice · Zakât · Dons' },
    aciklama: { tr: 'Vekâletle kurban, yetim, Kur’an-ı Kerim ve acil yardım', fr: 'Sacrifice par procuration, orphelins et urgence' },
    alan: 'bagis.tdv.org',
    adres: 'https://bagis.tdv.org/',
  },
  {
    id: 'bdv-bagis',
    simge: 'bdv',
    ad: { tr: 'Belçika Diyanet Vakfı (€)', fr: 'Fondation Diyanet de Belgique (€)' },
    aciklama: { tr: 'Belçika banka kartı ve Bancontact ile Euro hayır bağışı', fr: 'Dons en euros depuis la Belgique (Bancontact)' },
    alan: 'bagis.diyanet.be',
    adres: 'https://bagis.diyanet.be/',
  },
];

/* ------------------------------------------------------------------------------------------------ yayımlanan gövde */

export interface BilgiVaazi { baslik: { tr: string; fr?: string }; tarih: string; adres: string; qr: string }
export interface BilgiGovdesi {
  derleme: string;
  /** Camiye özgü iletişim bilgisi; platform camisi paketinde Ulu Camii verisi taşınmadığı için null olabilir. */
  iletisim: Iletisim | null;
  /** Camiye özgü bağış/SEPA bilgisi; platform camisi paketinde null olabilir. */
  bagis: (BankaGirdisi & { qr: string }) | null;
  karekodlar: Array<{ id: KarekodGirdisi['id']; ad: DilCifti; adres: string; qr: string }>;
  vaaz: BilgiVaazi | null;
  diniGunler: DiniGunGirdisi[];
  /** Camiden bağımsız resmî TDV / Belçika Diyanet Vakfı hayır hizmetleri (eski dosyalarda olmayabilir). */
  vakifHizmetleri?: VakifHizmetiGirdisi[];
}

export interface BilgiGirdisi {
  site: SiteGirdisi;
  vaazlar: readonly VaazGirdisi[];
  /** Vaazın Fransızca başlığı (çevirisi varsa). */
  vaazFrBasligi?: (id: string) => string | undefined;
  diniGunler: ReadonlyArray<{ tarih: string; bitis?: string; hicri: string; tur: 'kandil' | 'bayram' | 'gun'; ad: DilCifti }>;
  derleme: string;
}

/** Karekoda giren her metin (testler ve gizlilik denetimi için); sırayla bağış, karekodlar, vaaz, vakıf. */
export interface KarekodYukleri { bagis: string; karekodlar: string[]; vaaz: string | null; vakif?: string[] }

/** Menünün bütün verisi. Alanlar tek tek seçilir; `site`in geri kalanı (din görevlisinin numarası, e-postası, WhatsApp kullanıcı adı)
 *  buraya hiçbir yoldan giremez. `qrUret` metni SVG metnine çevirir (derlemede `qrcode`). */
export async function bilgiGovdesiKur(g: BilgiGirdisi, qrUret: (metin: string) => Promise<string>): Promise<{ govde: BilgiGovdesi; yukler: KarekodYukleri }> {
  const epc = epcYuku(g.site.banka);
  const karekodlar = karekodListesi(g.site);
  const vaaz = sonVaaz(g.vaazlar);
  const vakifHizmetleri: VakifHizmetiGirdisi[] = await Promise.all(VAKIF_HIZMETLERI_TANIM.map(async (v) => ({
    id: v.id,
    simge: v.simge,
    ad: { tr: v.ad.tr, fr: v.ad.fr },
    aciklama: { tr: v.aciklama.tr, fr: v.aciklama.fr },
    alan: v.alan,
    adres: v.adres,
    qr: await qrUret(v.adres),
  })));
  const govde: BilgiGovdesi = {
    derleme: g.derleme,
    iletisim: iletisimBloku(g.site),
    bagis: { iban: g.site.banka.iban, bic: g.site.banka.bic, banka: g.site.banka.banka, hesapAdi: g.site.banka.hesapAdi, qr: await qrUret(epc) },
    karekodlar: await Promise.all(karekodlar.map(async (k) => ({ id: k.id, ad: k.ad, adres: k.adres, qr: await qrUret(k.adres) }))),
    vaaz: null,
    diniGunler: g.diniGunler.map((d) => {
      const o: DiniGunGirdisi = { tarih: d.tarih, hicri: d.hicri, tur: d.tur, ad: { tr: d.ad.tr, fr: d.ad.fr } };
      if (d.bitis) o.bitis = d.bitis;
      return o;
    }),
    vakifHizmetleri,
  };
  if (vaaz) {
    const adres = vaazAdresi(vaaz.id);
    const fr = g.vaazFrBasligi ? g.vaazFrBasligi(vaaz.id) : undefined;
    govde.vaaz = { baslik: fr ? { tr: vaaz.baslik, fr } : { tr: vaaz.baslik }, tarih: vaaz.tarih, adres, qr: await qrUret(adres) };
  }
  return {
    govde,
    yukler: {
      bagis: epc,
      karekodlar: karekodlar.map((k) => k.adres),
      vaaz: govde.vaaz ? govde.vaaz.adres : null,
      vakif: vakifHizmetleri.map((v) => v.adres),
    },
  };
}

/* ------------------------------------------------------------------------------------------------ gizlilik denetimi */

const rakamlar = (s: string): string => s.replace(/\D+/g, '');

/** Bütün metin değerleri (karekod SVG'leri hariç: onlar yoğun sayı dizisidir, içerikleri `yukler` ile ayrıca denetlenir). */
function metinler(x: unknown, anahtar: string, cikti: string[]): void {
  if (typeof x === 'string') { if (anahtar !== 'qr') cikti.push(x); return; }
  if (Array.isArray(x)) { for (const y of x) metinler(y, anahtar, cikti); return; }
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) metinler(v, k, cikti);
}

/** Cami hattı dışında hiçbir telefon biçimi var mı: «+» ile başlayan numara, tel: ya da wa.me bağlantısı. */
const TELEFON_KALIBI = /\+\s?\d[\d\s().-]{6,}\d/g;

/** Menü verisi (ve karekoda girecek metinler) temiz mi: dönen dizi BOŞSA temizdir, doluysa bulgular. `yasakli` din görevlisinin
 *  telefon/WhatsApp numaraları, e-postası ve kullanıcı adıdır (site.yaml'dan okunur, kodda yazılmaz). */
export function bilgiBulgulari(govde: unknown, yukler: KarekodYukleri | null, yasakli: readonly string[], camiHatti: string): string[] {
  const tum: string[] = [];
  metinler(govde, '', tum);
  if (yukler) {
    tum.push(yukler.bagis);
    for (const k of yukler.karekodlar) tum.push(k);
    if (yukler.vaaz) tum.push(yukler.vaaz);
    if (yukler.vakif) for (const v of yukler.vakif) tum.push(v);
  }
  const bulgu: string[] = [];
  const cami = rakamlar(camiHatti);
  for (const s of tum) {
    if (/\btel:/i.test(s) || /\bwa\.me\b/i.test(s) || /api\.whatsapp\.com/i.test(s)) bulgu.push('telefon ya da kişisel WhatsApp bağlantısı: ' + s.slice(0, 40));
    for (const t of s.match(TELEFON_KALIBI) || []) if (rakamlar(t) !== cami) bulgu.push('cami hattı dışında telefon: ' + t);
    for (const y of yasakli) {
      const d = rakamlar(y);
      if (d.length >= 7 ? rakamlar(s).indexOf(d) >= 0 : y.length > 2 && s.toLowerCase().indexOf(y.toLowerCase()) >= 0) bulgu.push('yasaklı değer menü verisinde');
    }
  }
  return bulgu;
}

/* ------------------------------------------------------------------------------------------------ istemci doğrulaması */

/** Karekod SVG'si yalnız derlemenin ürettiği biçimde ise kabul edilir (innerHTML'e yazılır): betik, olay, bağlantı yok. */
export function svgGuvenliMi(s: unknown): s is string {
  return typeof s === 'string' && s.length < 200_000 && /^<svg[\s>]/.test(s) && /<\/svg>\s*$/.test(s) && !/<\s*(script|foreignObject|iframe|image|use|a)\b/i.test(s) && !/\son\w+\s*=/i.test(s) && !/(href|xlink)/i.test(s);
}

const nesne = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const metin = (x: unknown): x is string => typeof x === 'string';
const cift = (x: unknown): boolean => nesne(x) && metin(x.tr) && metin(x.fr);

/** İstemcide bilgi.json yanıtı: bozuksa son sağlam veri korunur. Platform camilerinde camiye özgü `iletisim` ve `bagis`
 *  alanları açıkça `null` olabilir (`undefined` ya da bozuk tür yine reddedilir). */
export function bilgiGecerli(x: unknown): x is BilgiGovdesi {
  if (!nesne(x) || !Array.isArray(x.karekodlar) || !Array.isArray(x.diniGunler)) return false;
  if (x.iletisim !== null) {
    if (!nesne(x.iletisim)) return false;
    const i = x.iletisim;
    if (!Array.isArray(i.adres) || !i.adres.every(metin) || !metin(i.eposta) || !metin(i.telefon) || !metin(i.site)) return false;
  }
  if (x.bagis !== null) {
    if (!nesne(x.bagis)) return false;
    const b = x.bagis;
    if (!metin(b.iban) || !metin(b.bic) || !metin(b.banka) || !metin(b.hesapAdi) || !svgGuvenliMi(b.qr)) return false;
  }
  for (const k of x.karekodlar) if (!nesne(k) || !cift(k.ad) || !metin(k.adres) || !svgGuvenliMi(k.qr)) return false;
  for (const d of x.diniGunler) if (!nesne(d) || !metin(d.tarih) || !metin(d.hicri) || !cift(d.ad)) return false;
  if (x.vaaz !== null && x.vaaz !== undefined) {
    const v = x.vaaz;
    if (!nesne(v) || !nesne(v.baslik) || !metin(v.baslik.tr) || !metin(v.tarih) || !metin(v.adres) || !svgGuvenliMi(v.qr)) return false;
  }
  if (x.vakifHizmetleri !== undefined) {
    if (!Array.isArray(x.vakifHizmetleri)) return false;
    for (const v of x.vakifHizmetleri) {
      if (!nesne(v) || !metin(v.id) || (v.simge !== 'yurtdisi' && v.simge !== 'kuyu' && v.simge !== 'kurban' && v.simge !== 'bdv') || !cift(v.ad) || !cift(v.aciklama) || !metin(v.alan) || !adresGuvenliMi(v.adres) || !svgGuvenliMi(v.qr)) return false;
    }
  }
  return true;
}

export type MenuKutuId = 'vakit' | 'duyuru' | 'din' | 'vakif' | 'bagis' | 'kare' | 'vaaz' | 'iletisim';

const TUM_KUTULAR: readonly MenuKutuId[] = ['vakit', 'duyuru', 'din', 'vakif', 'bagis', 'kare', 'vaaz', 'iletisim'];

/** Ana menüde gösterilecek kutular. `bilgi` henüz gelmemişse (ya da ağ hatası varsa) bütün kutular görünür ki Ulu Camii'nde
 *  geçici hata durumu tutarlı kalsın; `bilgi` yüklendikten sonra camiye özgü boş/null bölümler (platform camilerinde IBAN,
 *  karekod, vaaz, iletişim yok) gizlenir ve yalnız çalışan kutular gösterilir. */
export function etkinMenuKutulari(bilgi: BilgiGovdesi | null): MenuKutuId[] {
  if (!bilgi) return TUM_KUTULAR.slice();
  const kutular: MenuKutuId[] = ['vakit', 'duyuru', 'din'];
  if (bilgi.vakifHizmetleri && bilgi.vakifHizmetleri.length > 0) kutular.push('vakif');
  if (bilgi.bagis !== null) kutular.push('bagis');
  if (bilgi.karekodlar.length > 0) kutular.push('kare');
  if (bilgi.vaaz !== null) kutular.push('vaaz');
  if (bilgi.iletisim !== null) kutular.push('iletisim');
  return kutular;
}

/** Vakit adı sırası (haftalık tablo satırları). */
export const TABLO_VAKITLERI = SIRA;

/**
 * Dokunmatik bilgi menüsü (yalnız dokunmatik kiosk; src/lib/ekran/bilgi.ts → menuGorunsunMu). Sağ altta, geri sayım
 * satırının yanında «Bilgi · Infos» düğmesi ve düğmeye basınca ekranı kaplayan, yedi büyük kutulu panel çizer. Her şey #ekran'ın İÇİNE ve
 * betikle eklenir: dokunmatiği olmayan TV'lerde tek bir ek düğüm bile oluşmaz. Panel yalnız üste biner; slayt, vakit tablosu
 * ve saat çalışmaya devam eder (sayfa nöbetçisi menüyü açık görmez).
 *
 * Kapanış: Kapat düğmesi · 60 sn dokunulmama · bir vakit girince (main.ts → vakitGirdi) · ezan/vakit animasyonu katmanı
 * (#ekran[data-ezan="var"]) · kişisel görünüm hiç menü kurmaz.
 * Metinler textContent ile yazılır; yalnız derlemenin ürettiği karekod SVG'si (bilgi.ts → svgGuvenliMi) innerHTML ile girer.
 * Chromium 70: `gap`, `inset`, `min()/max()/clamp()` yok; geçersiz kılmalar CSS'te (ekran.css → .bilgi-*, .bm-*).
 */
import { hicriCevir } from '../i18n/hicri.ts';
import { TZ, type Gun } from '../lib/namaz.ts';
import { aktifMi, hedefUygunMu } from '../lib/ekran/secim.ts';
import type { EkranDuyuru, EkranId } from '../lib/ekran/akis.ts';
import { BOSTA_KAPANMA_MS, bilgiGecerli, etkinMenuKutulari, haftalikGunler, yaklasanDiniGunler, TABLO_VAKITLERI, type BilgiGovdesi } from '../lib/ekran/bilgi.ts';

/** Menü verisinin yolu sayfaya görelidir (D2): Ulu Camii'nde /ekran/bilgi.json, platform camisinde /c/<kimlik>/bilgi.json. */
export const BILGI_YOLU = './bilgi.json';
import { el } from './gorunum.ts';
import { METIN, VAKIT_ADLARI } from './metinler.ts';

export interface MenuBaglami {
  ekranId: EkranId;
  /** Diyanet günleri (veri.vakit.gunler) ya da henüz yok. */
  gunler: () => Gun[] | null;
  /** Duyuru listesi (kabuk + akış, main.ts → birlesikDuyurular); süzme burada yapılır. */
  duyurular: () => EkranDuyuru[];
  /** Takvim günü (YYYY-MM-DD, Brüksel) ve saatin güvenilirliği (main.ts → turGunu, saatGecerliMi). */
  bugun: () => string;
  saatGecerli: () => boolean;
  /** Sitedeki sabit Cuma namazı saati ya da boş. */
  cumaSaati: string;
  /** Vakit adları (TR/FR); sayfa verisinden ya da metinler.ts'ten. */
  vakitAdlari: Record<'tr' | 'fr', Record<string, string>>;
  /** Duyuru akışının derleme damgası: değişince bilgi.json yeniden okunur. */
  akisDerleme: () => string | undefined;
}

export interface BilgiMenusu {
  /** Menü açıksa kapatır (neden yalnız teşhis içindir). */
  kapat: (neden: string) => void;
  acikMi: () => boolean;
}

type SayfaId = 'ana' | 'vakit' | 'duyuru' | 'din' | 'vakif' | 'bagis' | 'kare' | 'vaaz' | 'iletisim';

const FR = (e: HTMLElement): HTMLElement => { e.setAttribute('lang', 'fr'); return e; };
const iki = (tr: string, fr: string, sinif = ''): HTMLElement => {
  const k = el('div', sinif);
  k.appendChild(el('b', 'tr', tr));
  k.appendChild(FR(el('span', 'fr', fr)));
  return k;
};

/** Çizgi simgeleri (sabit SVG; insan yüzü/figürü ve kalp yok). */
const S = (yol: string): string => '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + yol + '</svg>';
const SIMGE: Record<string, string> = {
  vakit: S('<circle cx="24" cy="24" r="17"/><path d="M24 12v12l8 5"/>'),
  duyuru: S('<path d="M8 19v10h8l16 9V10l-16 9z"/><path d="M38 18c2 2 2 10 0 12"/>'),
  din: S('<path d="M31 7a17 17 0 1 0 10 28A14 14 0 0 1 31 7z"/><path d="M36 10l1.5 3.5L41 15l-3.5 1.5L36 20l-1.5-3.5L31 15l3.5-1.5z"/>'),
  vakif: S('<path d="M24 7c0 0-13 14.5-13 23a13 13 0 0 0 26 0C37 21.5 24 7 24 7z"/><path d="M18 31a6 6 0 0 0 6 6"/>'),
  yurtdisi: S('<circle cx="24" cy="24" r="16"/><ellipse cx="24" cy="24" rx="7" ry="16"/><path d="M8 24h32M11 16h26M11 32h26"/>'),
  kuyu: S('<path d="M24 7c0 0-12 13.5-12 22a12 12 0 0 0 24 0C36 20.5 24 7 24 7z"/><path d="M18 30a6 6 0 0 0 6 5"/>'),
  kurban: S('<path d="M29 9a15 15 0 1 0 9 25A12 12 0 0 1 29 9z"/><path d="M34 13l1.4 3.1L38.5 17.5l-3.1 1.4L34 22l-1.4-3.1-3.1-1.4 3.1-1.4z"/>'),
  bdv: S('<path d="M10 38h28M14 38V26c0-7 5-12 10-16 5 4 10 9 10 16v12"/><path d="M24 7v4M20 38v-8a4 4 0 0 1 8 0v8"/>'),
  bagis: S('<ellipse cx="24" cy="13" rx="14" ry="6"/><path d="M10 13v10c0 3.3 6.3 6 14 6s14-2.7 14-6V13"/><path d="M10 23v10c0 3.3 6.3 6 14 6s14-2.7 14-6V23"/>'),
  kare: S('<rect x="6" y="6" width="14" height="14" rx="2"/><rect x="28" y="6" width="14" height="14" rx="2"/><rect x="6" y="28" width="14" height="14" rx="2"/><path d="M28 28h5v5h-5zM37 28h5M28 38h5M37 37h5v5h-5z"/>'),
  vaaz: S('<path d="M24 12c-4-3-10-4-16-3v26c6-1 12 0 16 3 4-3 10-4 16-3V9c-6-1-12 0-16 3z"/><path d="M24 12v26"/>'),
  iletisim: S('<rect x="6" y="11" width="36" height="26" rx="3"/><path d="M7 14l17 13 17-13"/>'),
  geri: S('<path d="M30 10L16 24l14 14"/>'),
  kapat: S('<path d="M12 12l24 24M36 12L12 36"/>'),
  bilgi: S('<circle cx="24" cy="24" r="18"/><path d="M24 22v12M24 14.5v.5"/>'),
};

/** TDV · Hayır Hizmetleri kartları için zengin renkli vektörel yardım sahneleri (insan yüzü/figürü ve kalp YOK). */
const SAHNE = (ic: string): string => '<svg viewBox="0 0 460 176" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' + ic + '</svg>';
const VAKIF_SAHNE: Record<string, string> = {
  yurtdisi: SAHNE(
    '<defs><linearGradient id="vs-y-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5d101c"/><stop offset="55%" stop-color="#9b1a29"/><stop offset="100%" stop-color="#380a14"/></linearGradient>'
    + '<linearGradient id="vs-y-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f6dc8d"/><stop offset="100%" stop-color="#c8942d"/></linearGradient></defs>'
    + '<rect width="460" height="176" fill="url(#vs-y-bg)"/>'
    + '<circle cx="382" cy="46" r="30" fill="#f6dc8d" fill-opacity=".16"/>'
    + '<path d="M388 29a19 19 0 1 0 0 34 15 15 0 1 1 0-34z" fill="#f6dc8d"/>'
    + '<ellipse cx="230" cy="176" rx="260" ry="52" fill="#2a0810" fill-opacity=".55"/>'
    + '<path d="M36 144c56-24 128-36 194-36s138 12 194 36" fill="none" stroke="#f6dc8d" stroke-opacity=".35" stroke-width="2" stroke-dasharray="6 6"/>'
    + '<path d="M168 150V100c0-26 26-44 62-56 36 12 62 30 62 56v50z" fill="#26080f" stroke="#f6dc8d" stroke-width="2.2"/>'
    + '<path d="M230 33v11" stroke="#f6dc8d" stroke-width="2.4" stroke-linecap="round"/>'
    + '<path d="M233 17a9 9 0 1 0 0 16 7 7 0 1 1 0-16z" fill="#f6dc8d"/>'
    + '<rect x="132" y="54" width="14" height="96" rx="3" fill="#26080f" stroke="#f6dc8d" stroke-width="2"/><polygon points="130,56 139,34 148,56" fill="url(#vs-y-g)"/>'
    + '<rect x="314" y="54" width="14" height="96" rx="3" fill="#26080f" stroke="#f6dc8d" stroke-width="2"/><polygon points="312,56 321,34 330,56" fill="url(#vs-y-g)"/>'
    + '<path d="M210 150v-28c0-11 9-20 20-20s20 9 20 20v28z" fill="url(#vs-y-g)"/>'
    + '<rect x="48" y="114" width="58" height="38" rx="6" fill="#f5e6c8" stroke="#c8942d" stroke-width="2.4"/>'
    + '<rect x="48" y="114" width="58" height="11" rx="4" fill="#d49b35"/>'
    + '<rect x="354" y="118" width="54" height="34" rx="6" fill="#f5e6c8" stroke="#c8942d" stroke-width="2.4"/>'
    + '<rect x="354" y="118" width="54" height="10" rx="4" fill="#d49b35"/>'
    + '<circle cx="88" cy="40" r="2.5" fill="#f6dc8d"/><circle cx="114" cy="26" r="2" fill="#f6dc8d"/><circle cx="338" cy="30" r="2" fill="#f6dc8d"/>'
  ),
  kuyu: SAHNE(
    '<defs><linearGradient id="vs-k-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0b3b49"/><stop offset="60%" stop-color="#146c78"/><stop offset="100%" stop-color="#0d4b52"/></linearGradient>'
    + '<linearGradient id="vs-k-su" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#7ce8ff"/><stop offset="50%" stop-color="#c9f7ff"/><stop offset="100%" stop-color="#5cd6f2"/></linearGradient></defs>'
    + '<rect width="460" height="176" fill="url(#vs-k-bg)"/>'
    + '<circle cx="386" cy="44" r="26" fill="#ffd97d" fill-opacity=".85"/>'
    + '<circle cx="386" cy="44" r="38" fill="#ffd97d" fill-opacity=".2"/>'
    + '<path d="M0 144c65-16 140-20 230-14 90 6 165-2 230-16v62H0z" fill="#c99f58" fill-opacity=".42"/>'
    + '<path d="M168 148V74c0-26 24-44 62-44s62 18 62 44v74z" fill="#f3ebd8" stroke="#d4af37" stroke-width="3"/>'
    + '<path d="M186 148V82c0-18 18-32 44-32s44 14 44 32v66z" fill="#0d404d"/>'
    + '<rect x="196" y="18" width="68" height="16" rx="3" fill="#1e3c5a" stroke="#7ce8ff" stroke-width="2"/>'
    + '<path d="M214 18v16M230 18v16M246 18v16" stroke="#7ce8ff" stroke-opacity=".6" stroke-width="1.5"/>'
    + '<rect x="223" y="88" width="14" height="10" rx="2" fill="#d4af37"/>'
    + '<path d="M230 98c0 24-2 38-2 50M224 102c-8 16-10 30-10 46M236 102c8 16 10 30 10 46" fill="none" stroke="url(#vs-k-su)" stroke-width="4.5" stroke-linecap="round"/>'
    + '<ellipse cx="230" cy="152" rx="74" ry="15" fill="#46c9e8" stroke="#c9f7ff" stroke-width="2.5"/>'
    + '<ellipse cx="230" cy="152" rx="44" ry="7" fill="none" stroke="#ffffff" stroke-opacity=".75" stroke-width="2"/>'
    + '<path d="M88 150V96c0-18-16-28-36-26M88 106c6-20 22-30 40-26M88 118c-16-12-32-12-46-2" fill="none" stroke="#62c48c" stroke-width="4" stroke-linecap="round"/>'
    + '<path d="M372 150V98c0-18 16-28 36-26M372 108c-6-20-22-30-40-26M372 120c16-12 32-12 46-2" fill="none" stroke="#62c48c" stroke-width="4" stroke-linecap="round"/>'
  ),
  kurban: SAHNE(
    '<defs><linearGradient id="vs-q-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3f1a10"/><stop offset="55%" stop-color="#7c3818"/><stop offset="100%" stop-color="#2b120c"/></linearGradient>'
    + '<linearGradient id="vs-q-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffe599"/><stop offset="100%" stop-color="#d49b35"/></linearGradient></defs>'
    + '<rect width="460" height="176" fill="url(#vs-q-bg)"/>'
    + '<circle cx="230" cy="52" r="36" fill="#ffe599" fill-opacity=".14"/>'
    + '<path d="M236 30a22 22 0 1 0 0 36 17 17 0 1 1 0-36z" fill="url(#vs-q-g)"/>'
    + '<polygon points="253,39 256,46 263,49 256,52 253,59 250,52 243,49 250,46" fill="#ffe599"/>'
    + '<path d="M68 156c10-44 26-76 54-98M88 128l-16-10M98 110l-16-10M108 92l-14-10M88 128l16-6M98 110l16-6M108 92l14-6" fill="none" stroke="#f0c869" stroke-width="3.2" stroke-linecap="round"/>'
    + '<path d="M392 156c-10-44-26-76-54-98M372 128l16-10M362 110l16-10M352 92l14-10M372 128l-16-6M362 110l-16-6M352 92l-14-6" fill="none" stroke="#f0c869" stroke-width="3.2" stroke-linecap="round"/>'
    + '<rect x="174" y="96" width="112" height="62" rx="8" fill="#faf0dc" stroke="#d49b35" stroke-width="3"/>'
    + '<rect x="174" y="96" width="112" height="16" rx="6" fill="#d49b35"/>'
    + '<rect x="218" y="96" width="24" height="62" fill="#b41727"/>'
    + '<rect x="120" y="118" width="44" height="40" rx="6" fill="#f2dfc0" stroke="#d49b35" stroke-width="2.4"/><rect x="120" y="118" width="44" height="11" rx="4" fill="#b41727"/>'
    + '<rect x="296" y="118" width="44" height="40" rx="6" fill="#f2dfc0" stroke="#d49b35" stroke-width="2.4"/><rect x="296" y="118" width="44" height="11" rx="4" fill="#b41727"/>'
  ),
  bdv: SAHNE(
    '<defs><linearGradient id="vs-b-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1a1220"/><stop offset="55%" stop-color="#6e1120"/><stop offset="100%" stop-color="#191622"/></linearGradient></defs>'
    + '<rect width="460" height="176" fill="url(#vs-b-bg)"/>'
    + '<g transform="translate(230,86)" fill="none" stroke="#efd47e" stroke-opacity=".35" stroke-width="2.4">'
    + '<rect x="-48" y="-48" width="96" height="96" rx="8"/><rect x="-48" y="-48" width="96" height="96" rx="8" transform="rotate(45)"/></g>'
    + '<path d="M146 164V88c0-32 34-54 84-66 50 12 84 34 84 66v76z" fill="#18101b" fill-opacity=".75" stroke="#efd47e" stroke-width="2.8"/>'
    + '<circle cx="230" cy="84" r="34" fill="#8f1622" stroke="#efd47e" stroke-width="3"/>'
    + '<path d="M244 71a18 18 0 1 0 0 26M210 80h24M210 88h22" fill="none" stroke="#fff4d2" stroke-width="3.6" stroke-linecap="round"/>'
    + '<path d="M48 164V112c0-18 16-30 38-38 22 8 38 20 38 38v52z" fill="#24131f" stroke="#efd47e" stroke-opacity=".6" stroke-width="2"/>'
    + '<path d="M336 164V112c0-18 16-30 38-38 22 8 38 20 38 38v52z" fill="#24131f" stroke="#efd47e" stroke-opacity=".6" stroke-width="2"/>'
    + '<rect x="184" y="132" width="92" height="16" rx="8" fill="#efd47e" fill-opacity=".22" stroke="#efd47e" stroke-width="1.6"/>'
  ),
};

const VAKIF_DETAY_METIN: Record<string, { tr: string; fr: string }> = {
  yurtdisi: {
    tr: 'Türkiye Diyanet Vakfı 149 ülkede acil insani yardım, cami ve eğitim eserleri, yetim ve gıda desteği ulaştırır.',
    fr: 'La Fondation TDV mène des actions humanitaires, d’éducation et d’aide alimentaire dans 149 pays.',
  },
  kuyu: {
    tr: '«Bir Damla Hayat» projesiyle kurak bölgelerde güneş enerjili kalıcı su kuyuları ve vakıf çeşmeleri açılır.',
    fr: 'Le projet « Une goutte de vie » finance des forages solaires durables et des fontaines d’eau potable.',
  },
  kurban: {
    tr: 'Vekâletle kurban, zekât, fitre, yetim ve «Hediyem Kur’an Olsun» bağışlarınız ihtiyaç sahiplerine ulaştırılır.',
    fr: 'Vos sacrifices par procuration, zakât, aides aux orphelins et dons de Coran sont distribués sur place.',
  },
  bdv: {
    tr: 'Belçika Diyanet Vakfı üzerinden Bancontact ve Belçika banka kartlarıyla güvenli biçimde Euro bağışı yapabilirsiniz.',
    fr: 'Faites vos dons en euros en toute sécurité par Bancontact ou carte bancaire via la Fondation Diyanet de Belgique.',
  },
};
const simgeEkle = (k: HTMLElement, ad: string): void => {
  const s = el('span', 'bm-simge');
  s.innerHTML = SIMGE[ad];
  k.appendChild(s);
};

const KUTULAR: Array<{ id: Exclude<SayfaId, 'ana'>; tr: string; fr: string }> = [
  { id: 'vakit', tr: 'Haftalık vakit tablosu', fr: 'Horaires de la semaine' },
  { id: 'duyuru', tr: 'Duyurular', fr: 'Annonces' },
  { id: 'din', tr: 'Dinî günler', fr: 'Jours religieux' },
  { id: 'vakif', tr: 'TDV · Hayır Hizmetleri', fr: 'TDV · Actions humanitaires' },
  { id: 'bagis', tr: 'Bağış', fr: 'Faire un don' },
  { id: 'kare', tr: 'Karekodlar', fr: 'Codes QR' },
  { id: 'vaaz', tr: 'Cuma vaazı', fr: 'Prédication' },
  { id: 'iletisim', tr: 'İletişim', fr: 'Contact' },
];

const YOK = { tr: 'Bilgi şu an alınamıyor', fr: 'Information indisponible pour le moment' };

const bicim = (dil: string, sec: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => new Intl.DateTimeFormat(dil, { timeZone: TZ, ...sec });
const GUN_UZUN = { tr: bicim('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), fr: bicim('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) };
const TARIH_UZUN = { tr: bicim('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }), fr: bicim('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' }) };
const HAFTA_KISA = { tr: bicim('tr-TR', { weekday: 'short' }), fr: bicim('fr-BE', { weekday: 'short' }) };
const GUN_SAYI = bicim('en-GB', { day: 'numeric' });
const gunNesnesi = (tarih: string): Date => new Date(tarih + 'T12:00:00Z');

export function bilgiMenuKur(ekran: HTMLElement, b: MenuBaglami): BilgiMenusu {
  let bilgi: BilgiGovdesi | null = null;
  let bilgiAlinan: string | undefined;
  let bilgiAni = -Infinity;
  let bilgiBekliyor = false;
  let acik = false;
  let sayfa: SayfaId = 'ana';
  let duyuruNo = -1;
  let bostaZamanlayici: ReturnType<typeof setTimeout> | undefined;

  /* ---- iskelet: düğme (sağ altta, geri sayım satırının yanında; ekran.css → .bilgi-serit) ve panel ---- */
  const serit = el('div', 'bilgi-serit');
  const dugme = el('button', 'bilgi-dugme');
  dugme.setAttribute('type', 'button');
  dugme.setAttribute('aria-haspopup', 'dialog');
  dugme.setAttribute('aria-label', 'Bilgi · Infos');
  simgeEkle(dugme, 'bilgi');
  dugme.appendChild(el('span', 'tr', 'Bilgi'));
  dugme.appendChild(el('span', 'ayrac', '\u00a0·\u00a0'));
  dugme.appendChild(FR(el('span', 'fr', 'Infos')));
  serit.appendChild(dugme);
  const vakitler = ekran.querySelector('[data-alan="vakitler"]');
  ekran.insertBefore(serit, vakitler);
  ekran.setAttribute('data-bilgi', 'var');

  const panel = el('div', 'bilgi-menu');
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Bilgi · Infos');
  const ust = el('div', 'bm-ust');
  const geri = el('button', 'bm-dugme bm-geri');
  geri.setAttribute('type', 'button');
  geri.setAttribute('aria-label', 'Geri · Retour');
  simgeEkle(geri, 'geri');
  geri.appendChild(el('span', 'tr', 'Geri'));
  geri.appendChild(el('span', 'ayrac', '\u00a0·\u00a0'));
  geri.appendChild(FR(el('span', 'fr', 'Retour')));
  const kapat = el('button', 'bm-dugme bm-kapat');
  kapat.setAttribute('type', 'button');
  kapat.setAttribute('aria-label', 'Kapat · Fermer');
  kapat.appendChild(el('span', 'tr', 'Kapat'));
  kapat.appendChild(el('span', 'ayrac', '\u00a0·\u00a0'));
  kapat.appendChild(FR(el('span', 'fr', 'Fermer')));
  simgeEkle(kapat, 'kapat');
  ust.appendChild(geri);
  ust.appendChild(kapat);
  const baslik = el('h2', 'bm-baslik');
  const govde = el('div', 'bm-govde');
  panel.appendChild(ust);
  panel.appendChild(baslik);
  panel.appendChild(govde);
  ekran.appendChild(panel);

  /* ---- veri ---- */
  function bilgiGetir(): void {
    if (bilgiBekliyor) return;
    bilgiBekliyor = true;
    bilgiAni = performance.now();
    const denetim = new AbortController();
    const zamanlayici = setTimeout(() => denetim.abort(), 30_000);
    const derleme = b.akisDerleme();
    fetch(BILGI_YOLU, { cache: 'no-cache', signal: denetim.signal })
      .then((y) => (y.ok ? y.json() : null))
      .then((x: unknown) => {
        if (bilgiGecerli(x)) { bilgi = x; bilgiAlinan = derleme; if (acik) goster(sayfa, duyuruNo); } // bozuk yanıt son sağlam veriyi silmez
      })
      .catch(() => undefined)
      .then(() => { clearTimeout(zamanlayici); bilgiBekliyor = false; });
  }
  /** Açılışta bir kez; sonra akış (derleme damgası) değişince ya da veri 10 dakikadan eskiyse menü açılırken. */
  function bilgiTazeMi(): boolean {
    return bilgi !== null && bilgiAlinan === b.akisDerleme() && performance.now() - bilgiAni < 10 * 60_000;
  }
  bilgiGetir();

  /* ---- sayfa çizimi ---- */
  const bos = (kok: HTMLElement, m: { tr: string; fr: string }): void => { kok.appendChild(iki(m.tr, m.fr, 'bm-bos')); };

  function anaCiz(kok: HTMLElement): void {
    const izgara = el('div', 'bm-izgara');
    const etkin = etkinMenuKutulari(bilgi);
    for (const k of KUTULAR) {
      if (etkin.indexOf(k.id) < 0) continue;
      const d = el('button', 'bm-kutu');
      d.setAttribute('type', 'button');
      d.setAttribute('data-git', k.id);
      d.setAttribute('aria-label', k.tr + ' · ' + k.fr);
      simgeEkle(d, k.id);
      d.appendChild(el('b', 'tr', k.tr));
      d.appendChild(FR(el('span', 'fr', k.fr)));
      izgara.appendChild(d);
    }
    kok.appendChild(izgara);
  }

  function vakitCiz(kok: HTMLElement): void {
    if (!b.saatGecerli()) return bos(kok, METIN.saatYok);
    const bugun = b.bugun();
    const gunler = haftalikGunler(b.gunler(), bugun, 7);
    if (!gunler.length) return bos(kok, METIN.vakitYok);
    const ilk = gunler[0].tarih;
    const son = gunler[gunler.length - 1].tarih;
    kok.appendChild(iki(TARIH_UZUN.tr.format(gunNesnesi(ilk)) + ' – ' + TARIH_UZUN.tr.format(gunNesnesi(son)), TARIH_UZUN.fr.format(gunNesnesi(ilk)) + ' – ' + TARIH_UZUN.fr.format(gunNesnesi(son)), 'bm-donem'));
    const tablo = el('table', 'bm-tablo');
    const bas = el('thead');
    const sat = el('tr');
    sat.appendChild(el('th', 'bm-etiket'));
    for (const g of gunler) {
      const h = el('th', g.tarih === bugun ? 'bm-gun bugun' : 'bm-gun');
      h.setAttribute('scope', 'col');
      const t = gunNesnesi(g.tarih);
      h.appendChild(el('span', 'tr', HAFTA_KISA.tr.format(t)));
      h.appendChild(FR(el('span', 'fr', HAFTA_KISA.fr.format(t))));
      h.appendChild(el('span', 'sayi', GUN_SAYI.format(t)));
      sat.appendChild(h);
    }
    bas.appendChild(sat);
    tablo.appendChild(bas);
    const gov = el('tbody');
    for (const v of TABLO_VAKITLERI) {
      const s = el('tr');
      const e = el('th', 'bm-etiket');
      e.setAttribute('scope', 'row');
      e.appendChild(el('b', 'tr', b.vakitAdlari.tr[v] || VAKIT_ADLARI.tr[v] || ''));
      e.appendChild(FR(el('span', 'fr', b.vakitAdlari.fr[v] || VAKIT_ADLARI.fr[v] || '')));
      s.appendChild(e);
      for (const g of gunler) s.appendChild(el('td', g.tarih === bugun ? 'bm-saat bugun' : 'bm-saat', g[v]));
      gov.appendChild(s);
    }
    tablo.appendChild(gov);
    kok.appendChild(tablo);
    if (b.cumaSaati) {
      const ad = (dil: 'tr' | 'fr'): string => b.vakitAdlari[dil].cumaUzun || VAKIT_ADLARI[dil].cumaUzun;
      kok.appendChild(iki(`${ad('tr')} ${b.cumaSaati}`, `${ad('fr')} ${b.cumaSaati}`, 'bm-not'));
    }
  }

  const baslikTr = (d: EkranDuyuru): string => (d.tr && d.tr.baslik) || (d.fr && d.fr.baslik) || '';
  const baslikFr = (d: EkranDuyuru): string => (d.fr && d.fr.baslik) || '';
  function etkinDuyurular(): EkranDuyuru[] {
    const bugun = b.bugun();
    return b.duyurular().filter((d) => aktifMi(d, bugun) && hedefUygunMu(d.hedef, b.ekranId) && baslikTr(d) !== '');
  }

  function duyuruCiz(kok: HTMLElement): void {
    const liste = etkinDuyurular();
    if (!liste.length) return bos(kok, { tr: 'Şu an duyuru yok', fr: 'Aucune annonce pour le moment' });
    if (duyuruNo >= 0 && duyuruNo < liste.length) {
      const d = liste[duyuruNo];
      const kart = el('article', 'bm-duyuru');
      if (d.gorsel) {
        const img = el('img', 'bm-afis') as HTMLImageElement;
        img.alt = '';
        img.src = d.gorsel;
        kart.appendChild(img);
      }
      const yaz = (m: { baslik: string; metin: string } | undefined, fr: boolean): void => {
        if (!m) return;
        const k = el('div', fr ? 'bm-metin' : 'bm-metin');
        if (fr) k.setAttribute('lang', 'fr');
        k.appendChild(el('b', 'bm-d-baslik', m.baslik));
        if (m.metin) k.appendChild(el('p', '', m.metin));
        kart.appendChild(k);
      };
      yaz(d.tr, false);
      yaz(d.fr, true);
      kok.appendChild(kart);
      return;
    }
    const kap = el('div', 'bm-liste');
    liste.forEach((d, i) => {
      const s = el('button', 'bm-satir');
      s.setAttribute('type', 'button');
      s.setAttribute('data-duyuru', String(i));
      if (d.gorsel) {
        const k = el('span', 'bm-kucuk');
        const img = el('img') as HTMLImageElement;
        img.alt = '';
        img.src = d.gorsel;
        k.appendChild(img);
        s.appendChild(k);
      }
      const m = el('span', 'bm-satir-metin');
      m.appendChild(el('b', 'tr', baslikTr(d)));
      if (baslikFr(d)) m.appendChild(FR(el('span', 'fr', baslikFr(d))));
      s.appendChild(m);
      kap.appendChild(s);
    });
    kok.appendChild(kap);
  }

  function dinCiz(kok: HTMLElement): void {
    if (!b.saatGecerli()) return bos(kok, METIN.saatYok);
    if (!bilgi) return bos(kok, YOK);
    const liste = yaklasanDiniGunler(bilgi.diniGunler, b.bugun(), 6);
    if (!liste.length) return bos(kok, { tr: 'Yaklaşan dinî gün yok', fr: 'Aucun jour religieux à venir' });
    const kap = el('div', 'bm-liste');
    for (const g of liste) {
      const s = el('div', g.tur === 'gun' ? 'bm-din' : 'bm-din vurgulu');
      s.appendChild(el('b', 'tr ad', g.ad.tr));
      s.appendChild(FR(el('span', 'fr ad', g.ad.fr)));
      const tarih = (dil: 'tr' | 'fr'): string => {
        const bic = dil === 'tr' ? GUN_UZUN.tr : GUN_UZUN.fr;
        const t = g.bitis ? TARIH_UZUN[dil].format(gunNesnesi(g.tarih)) + ' – ' + TARIH_UZUN[dil].format(gunNesnesi(g.bitis)) : bic.format(gunNesnesi(g.tarih));
        return t + ' · ' + (dil === 'tr' ? g.hicri : hicriCevir(g.hicri, 'fr'));
      };
      s.appendChild(el('span', 'tr tarih', tarih('tr')));
      s.appendChild(FR(el('span', 'fr tarih', tarih('fr'))));
      kap.appendChild(s);
    }
    kok.appendChild(kap);
  }

  /** Karekod kutusu: beyaz zeminde siyah (gece temasında da taranır); SVG derlemede üretilmiştir ve doğrulanmıştır. */
  function karekodKutusu(svg: string, sinif: string): HTMLElement {
    const k = el('div', sinif);
    k.innerHTML = svg;
    return k;
  }

  function vakifCiz(kok: HTMLElement): void {
    if (!bilgi) return bos(kok, YOK);
    const liste = bilgi.vakifHizmetleri;
    if (!liste || !liste.length) return bos(kok, { tr: 'Vakıf hizmeti şu an yok', fr: 'Information indisponible pour le moment' });
    if (duyuruNo >= 0 && duyuruNo < liste.length) {
      const v = liste[duyuruNo];
      const detay = el('article', 'bm-vakif-detay');
      const sahne = el('div', 'bm-vakif-buyuk-sahne');
      sahne.innerHTML = VAKIF_SAHNE[v.simge] || VAKIF_SAHNE.yurtdisi;
      detay.appendChild(sahne);
      const bilgiKutusu = el('div', 'bm-vakif-detay-metin');
      bilgiKutusu.appendChild(el('b', 'bm-d-baslik tr', v.ad.tr));
      bilgiKutusu.appendChild(FR(el('span', 'bm-d-baslik fr', v.ad.fr)));
      const ek = VAKIF_DETAY_METIN[v.simge];
      bilgiKutusu.appendChild(el('p', 'tr', ek ? ek.tr : v.aciklama.tr));
      bilgiKutusu.appendChild(FR(el('p', 'fr', ek ? ek.fr : v.aciklama.fr)));
      bilgiKutusu.appendChild(el('span', 'bm-vakif-alan', v.alan));
      detay.appendChild(bilgiKutusu);
      detay.appendChild(karekodKutusu(v.qr, 'bm-qr bm-vakif-detay-qr'));
      detay.appendChild(iki('Telefonunuzun kamerasıyla okutarak bağış sayfasını açabilirsiniz', 'Scannez le code QR avec votre téléphone pour ouvrir la page', 'bm-not ortala bm-vakif-not'));
      kok.appendChild(detay);
      return;
    }
    if (bilgi.bagis !== null) {
      const serit = el('button', 'bm-vakif-cami-iban');
      serit.setAttribute('type', 'button');
      serit.setAttribute('data-git', 'bagis');
      simgeEkle(serit, 'bagis');
      const metin = el('span', 'bm-vakif-iban-metin');
      metin.appendChild(el('b', 'tr', 'Cami Bağış Hesabı (IBAN): ' + bilgi.bagis.iban));
      metin.appendChild(FR(el('span', 'fr', 'Compte de la mosquée · Dokunun / Touchez')));
      serit.appendChild(metin);
      kok.appendChild(serit);
    } else {
      kok.appendChild(iki('Karta dokunun ya da karekodu telefonunuzla okutun', 'Touchez une carte ou scannez le code QR', 'bm-not ortala bm-vakif-not'));
    }
    const izgara = el('div', bilgi.bagis !== null ? 'bm-vakiflar ibanli' : 'bm-vakiflar');
    liste.forEach((v, i) => {
      const kart = el('button', 'bm-vakif');
      kart.setAttribute('type', 'button');
      kart.setAttribute('data-vakif', String(i));
      kart.setAttribute('aria-label', v.ad.tr + ' · ' + v.ad.fr);
      const sahne = el('span', 'bm-vakif-sahne');
      sahne.innerHTML = VAKIF_SAHNE[v.simge] || VAKIF_SAHNE.yurtdisi;
      kart.appendChild(sahne);
      const alt = el('span', 'bm-vakif-alt');
      const bas = el('span', 'bm-vakif-ad');
      bas.appendChild(el('b', 'tr', v.ad.tr));
      bas.appendChild(FR(el('span', 'fr', v.ad.fr)));
      alt.appendChild(bas);
      const govdeSatir = el('span', 'bm-vakif-govde');
      const sol = el('span', 'bm-vakif-sol');
      sol.appendChild(el('span', 'tr bm-vakif-ozet', v.aciklama.tr));
      sol.appendChild(el('span', 'bm-vakif-alan', v.alan));
      govdeSatir.appendChild(sol);
      govdeSatir.appendChild(karekodKutusu(v.qr, 'bm-qr bm-vakif-qr'));
      alt.appendChild(govdeSatir);
      kart.appendChild(alt);
      izgara.appendChild(kart);
    });
    kok.appendChild(izgara);
  }

  function bagisCiz(kok: HTMLElement): void {
    if (!bilgi || !bilgi.bagis) return bos(kok, YOK);
    const g = bilgi.bagis;
    kok.appendChild(iki('Bankacılık uygulamanızla tarayın', 'Scannez avec votre application bancaire', 'bm-not ortala'));
    kok.appendChild(karekodKutusu(g.qr, 'bm-qr buyuk'));
    const satirlar: Array<[string, string, string]> = [['IBAN', 'IBAN', g.iban], ['BIC', 'BIC', g.bic], ['Banka', 'Banque', g.banka], ['Hesap adı', 'Titulaire du compte', g.hesapAdi]];
    const liste = el('dl', 'bm-bilgi');
    for (const [tr, fr, deger] of satirlar) {
      if (!deger || !deger.trim()) continue;
      const dt = el('dt');
      dt.appendChild(el('span', 'tr', tr));
      dt.appendChild(FR(el('span', 'fr', fr)));
      liste.appendChild(dt);
      liste.appendChild(el('dd', '', deger));
    }
    kok.appendChild(liste);
    kok.appendChild(iki('Tutarı bankacılık uygulamanızda siz yazarsınız', 'Vous saisissez le montant dans votre application', 'bm-not ortala'));
  }

  function kareCiz(kok: HTMLElement): void {
    if (!bilgi) return bos(kok, YOK);
    if (!bilgi.karekodlar.length) return bos(kok, { tr: 'Karekod yok', fr: 'Aucun code QR' });
    const izgara = el('div', 'bm-kareler');
    for (const k of bilgi.karekodlar) {
      const kart = el('div', 'bm-kare');
      kart.appendChild(karekodKutusu(k.qr, 'bm-qr'));
      kart.appendChild(iki(k.ad.tr, k.ad.fr, 'bm-kare-ad'));
      izgara.appendChild(kart);
    }
    kok.appendChild(izgara);
  }

  function vaazCiz(kok: HTMLElement): void {
    if (!bilgi) return bos(kok, YOK);
    const v = bilgi.vaaz;
    if (!v) return bos(kok, { tr: 'Vaaz henüz yok', fr: 'Pas encore de prédication' });
    kok.appendChild(iki('Son Cuma vaazı', 'Dernière prédication du vendredi', 'bm-not ortala'));
    const kart = el('div', 'bm-vaaz');
    kart.appendChild(el('b', 'bm-d-baslik tr', v.baslik.tr));
    if (v.baslik.fr) kart.appendChild(FR(el('span', 'bm-d-baslik fr', v.baslik.fr)));
    const t = gunNesnesi(v.tarih);
    kart.appendChild(el('span', 'tr tarih', TARIH_UZUN.tr.format(t)));
    kart.appendChild(FR(el('span', 'fr tarih', TARIH_UZUN.fr.format(t))));
    kok.appendChild(kart);
    kok.appendChild(karekodKutusu(v.qr, 'bm-qr buyuk'));
    kok.appendChild(iki('Okumak için tarayın', 'Scannez pour lire', 'bm-not ortala'));
  }

  function iletisimCiz(kok: HTMLElement): void {
    if (!bilgi || !bilgi.iletisim) return bos(kok, YOK);
    const i = bilgi.iletisim;
    const liste = el('dl', 'bm-bilgi genis');
    const satir = (tr: string, fr: string, degerler: string[]): void => {
      const dt = el('dt');
      dt.appendChild(el('span', 'tr', tr));
      dt.appendChild(FR(el('span', 'fr', fr)));
      liste.appendChild(dt);
      const dd = el('dd');
      degerler.forEach((d, n) => { if (n) dd.appendChild(el('br')); dd.appendChild(document.createTextNode(d)); });
      liste.appendChild(dd);
    };
    satir('Adres', 'Adresse', i.adres);
    satir('E-posta', 'E-mail', [i.eposta]);
    satir('Telefon', 'Téléphone', [i.telefon]);
    satir('İnternet sitesi', 'Site web', [i.site]);
    kok.appendChild(liste);
  }

  const CIZIM: Record<Exclude<SayfaId, 'ana'>, (k: HTMLElement) => void> = { vakit: vakitCiz, duyuru: duyuruCiz, din: dinCiz, vakif: vakifCiz, bagis: bagisCiz, kare: kareCiz, vaaz: vaazCiz, iletisim: iletisimCiz };

  /** Sayfayı baştan çizer (hata menüyü ve ekranı bozmaz: sayfa yerine «bilgi alınamıyor» yazılır). */
  function goster(s: SayfaId, duyuru: number): void {
    sayfa = s;
    duyuruNo = duyuru;
    govde.textContent = '';
    baslik.textContent = '';
    const kutu = KUTULAR.filter((k) => k.id === s)[0];
    const detay = (s === 'duyuru' || s === 'vakif') && duyuru >= 0;
    baslik.appendChild(el('b', 'tr', kutu ? kutu.tr : 'Bilgi'));
    baslik.appendChild(FR(el('span', 'fr', kutu ? kutu.fr : 'Infos')));
    geri.hidden = s === 'ana';
    panel.setAttribute('data-sayfa', s + (detay ? '-detay' : ''));
    try {
      if (s === 'ana') anaCiz(govde); else CIZIM[s](govde);
    } catch (hata) {
      console.error(hata);
      govde.textContent = '';
      bos(govde, YOK);
    }
    govde.scrollTop = 0;
  }

  /* ---- açma, kapama, boşta kapanma ---- */
  function zamanlayiciKur(): void {
    if (bostaZamanlayici !== undefined) clearTimeout(bostaZamanlayici);
    bostaZamanlayici = acik ? setTimeout(() => { kapatMenu('bosta'); }, BOSTA_KAPANMA_MS) : undefined;
  }
  function ac(): void {
    // Ezan/vakit katmanı açıkken menü açılmaz (gözlemci yalnız özniteliğin değişimini görür, açık katmanı değil).
    if (acik || ekran.getAttribute('data-ezan') === 'var') return;
    acik = true;
    if (!bilgiTazeMi()) bilgiGetir();
    goster('ana', -1);
    panel.hidden = false;
    ekran.setAttribute('data-menu', 'acik');
    zamanlayiciKur();
  }
  function kapatMenu(_neden: string): void {
    if (!acik) return;
    acik = false;
    panel.hidden = true;
    govde.textContent = '';
    ekran.removeAttribute('data-menu');
    if (bostaZamanlayici !== undefined) clearTimeout(bostaZamanlayici);
    bostaZamanlayici = undefined;
  }

  dugme.addEventListener('click', ac);
  kapat.addEventListener('click', () => kapatMenu('dugme'));
  geri.addEventListener('click', () => {
    if ((sayfa === 'duyuru' || sayfa === 'vakif') && duyuruNo >= 0) goster(sayfa, -1);
    else goster('ana', -1);
    zamanlayiciKur();
  });
  panel.addEventListener('click', (e) => {
    const hedef = e.target instanceof Element ? e.target : null;
    const kutu = hedef ? hedef.closest('[data-git]') : null;
    if (kutu) { goster(kutu.getAttribute('data-git') as SayfaId, -1); return; }
    const satir = hedef ? hedef.closest('[data-duyuru]') : null;
    if (satir) { goster('duyuru', Number(satir.getAttribute('data-duyuru'))); return; }
    const vakifKart = hedef ? hedef.closest('[data-vakif]') : null;
    if (vakifKart) goster('vakif', Number(vakifKart.getAttribute('data-vakif')));
  });
  // Her dokunuş, kaydırma ve tuş süreyi sıfırlar (kaydırma kabarcıklanmaz: yakalama evresinde dinlenir).
  for (const ad of ['touchstart', 'pointerdown', 'mousedown', 'click', 'keydown']) panel.addEventListener(ad, zamanlayiciKur, true);
  panel.addEventListener('scroll', zamanlayiciKur, true);
  // Ezan/vakit animasyonu katmanı bağlanınca #ekran[data-ezan="var"] yazar (main.ts → ezanAktif): menü hemen kapanır.
  try {
    new MutationObserver(() => { if (ekran.getAttribute('data-ezan') === 'var') kapatMenu('ezan'); }).observe(ekran, { attributes: true, attributeFilter: ['data-ezan'] });
  } catch (hata) {
    console.error(hata);
  }

  return { kapat: kapatMenu, acikMi: () => acik };
}

/**
 * Dinî gün şeridi (cami ekranı): yaklaşan kandil, dinî gün ve bayramı TR/FR iki satırla duyurur.
 *
 * Veri Diyanet'in resmî listesidir (src/lib/dinigunler.ts); derlemede `diniGunleriAkisa` ile /ekran/akis.json'a
 * yazılır, sayfa metni her dakika o anki Brüksel saatinden yeniden kurar (aylarca yeniden yüklenmez).
 *
 * Kandil gecesi `tarih` akşamıdır (Regaib: 10 Aralık 2026 Perşembe akşamı, 11 Aralık imsakına dek). «Bu gece» sınırları
 * ekranın zaten sahip olduğu Diyanet vakitleridir (bugünün akşamı, ertesi sabahın imsakı = o günün imsakı). Vakit ASLA
 * hesaplanmaz; bugünün kaydı yoksa YALNIZ yedek saatler kullanılır: 17:00'den önce «Bu akşam», 17:00'den ertesi gün
 * 06:00'ya dek «Bu gece». Yedek yalnız veri boşluğunda şeridi tarih düzeyinde doğru tutmak içindir.
 */
import { bugunTarih, type Gun } from '../namaz.ts';
import { brukselSaat } from './secim.ts';
import { gunEkle } from './akis.ts';

export type DiniTur = 'kandil' | 'bayram' | 'gun';
/** Akışa ve ekrana giren yalın biçim: yalnız TR ve FR ad. */
export interface DiniSeritGirdisi { tarih: string; bitis?: string; tur: DiniTur; ad: { tr: string; fr: string } }
export interface SeritMetni { tr: string; fr: string }

/** Akışa derleme gününden bu kadar gün ilerisi (ve dünden bugüne bitenler) yazılır. */
export const SERIT_ILERI_GUN = 60;
/** Vakit kaydı yokken yedek sınırlar (dakika): bkz. dosya başı. */
export const YEDEK_AKSAM_DK = 17 * 60;
export const YEDEK_IMSAK_DK = 6 * 60;
/** Fransızcada «:» öncesi bölünmez boşluk (sitenin kuralı, src/lib/fransiz-tipografi.ts: «:» → U+00A0). */
const FR_IKI = ' :';
const AYRAC = ' · '; // NBSP: «·» satır başına düşmez

const TARIH = /^\d{4}-\d{2}-\d{2}$/;
const SAAT = /^(\d{1,2}):(\d{2})$/;

/** Sitenin tam listesinden (her dilde ad) akışa girecek satırlar: bitişi dünden bugüne ve başlangıcı `ileriGun` içinde olanlar. */
export function diniGunleriAkisa(liste: ReadonlyArray<{ tarih: string; bitis?: string; tur: DiniTur; ad: { tr: string; fr: string } }>, bugun: string, ileriGun: number = SERIT_ILERI_GUN): DiniSeritGirdisi[] {
  const dun = gunEkle(bugun, -1);
  const son = gunEkle(bugun, ileriGun);
  const sonuc: DiniSeritGirdisi[] = [];
  for (const g of liste) {
    if ((g.bitis ?? g.tarih) < dun || g.tarih > son) continue;
    const o: DiniSeritGirdisi = { tarih: g.tarih, tur: g.tur, ad: { tr: g.ad.tr, fr: g.ad.fr } };
    if (g.bitis) o.bitis = g.bitis;
    sonuc.push(o);
  }
  return sonuc;
}

function girdiMi(x: unknown): x is DiniSeritGirdisi {
  if (typeof x !== 'object' || x === null) return false;
  const g = x as Record<string, unknown>;
  const ad = g.ad as Record<string, unknown> | null | undefined;
  return typeof g.tarih === 'string' && TARIH.test(g.tarih)
    && (g.bitis === undefined || (typeof g.bitis === 'string' && TARIH.test(g.bitis)))
    && (g.tur === 'kandil' || g.tur === 'bayram' || g.tur === 'gun')
    && typeof ad === 'object' && ad !== null && typeof ad.tr === 'string' && ad.tr !== '' && typeof ad.fr === 'string' && ad.fr !== '';
}

/** "SS:DD" → gün başından dakika; bozuksa null. */
function dakika(hm: unknown): number | null {
  const m = typeof hm === 'string' ? SAAT.exec(hm) : null;
  if (!m) return null;
  const sa = Number(m[1]);
  const dk = Number(m[2]);
  return sa < 24 && dk < 60 ? sa * 60 + dk : null;
}

/**
 * Şu an gösterilecek şerit metni; gösterilecek bir şey yoksa null. `gunler`: ekranın Diyanet vakit kayıtları
 * (bugünün akşamı ve imsakı için); yoksa ya da bugün eksikse yedek saatler. Saat güvenilmiyorsa çağıran null verir.
 * `girdiler` bozuk ya da eksikse (eski akış) null; bozuk öğe atlanır.
 */
export function diniSerit(girdiler: unknown, simdi: Date, gunler: ReadonlyArray<Gun> | null): SeritMetni | null {
  if (!Array.isArray(girdiler) || girdiler.length === 0) return null;
  const bugun = bugunTarih(simdi);
  const yarin = gunEkle(bugun, 1);
  const dun = gunEkle(bugun, -1);
  const s = brukselSaat(simdi);
  const simdiDk = s.sa * 60 + s.dk;
  let kayit: Gun | undefined;
  if (gunler) for (const g of gunler) if (g.tarih === bugun) { kayit = g; break; }
  const aksamDk = (kayit ? dakika(kayit.aksam) : null) ?? YEDEK_AKSAM_DK;
  const imsakDk = (kayit ? dakika(kayit.imsak) : null) ?? YEDEK_IMSAK_DK;

  const tr: string[] = [];
  const fr: string[] = [];
  const ekle = (t: string, f: string): void => { tr.push(t); fr.push(f); };
  for (const x of girdiler as unknown[]) {
    if (!girdiMi(x)) continue;
    const { tarih, ad } = x;
    if (x.tur === 'kandil') {
      if (tarih === yarin) ekle(`Yarın akşam ${ad.tr}`, `Demain soir${FR_IKI} ${ad.fr}`);
      else if (tarih === bugun && simdiDk < aksamDk) ekle(`Bu akşam ${ad.tr}`, `Ce soir${FR_IKI} ${ad.fr}`);
      else if ((tarih === bugun && simdiDk >= aksamDk) || (tarih === dun && simdiDk < imsakDk)) {
        ekle(`Bu gece ${ad.tr} — Kandiliniz mübarek olsun`, `Cette nuit${FR_IKI} ${ad.fr} — Nuit bénie`);
      }
    } else if (x.tur === 'gun') {
      if (tarih === yarin) ekle(`Yarın: ${ad.tr}`, `Demain${FR_IKI} ${ad.fr}`);
      else if (tarih === bugun) ekle(`Bugün: ${ad.tr}`, `Aujourd’hui${FR_IKI} ${ad.fr}`);
    } else if (tarih === yarin) {
      ekle(`Yarın: ${ad.tr}`, `Demain${FR_IKI} ${ad.fr}`);
    } else if (tarih <= bugun && bugun <= (x.bitis ?? tarih)) {
      ekle(`${ad.tr} — Bayramınız mübarek olsun`, `${ad.fr} — Aïd moubarak`);
    }
  }
  return tr.length ? { tr: tr.join(AYRAC), fr: fr.join(AYRAC) } : null;
}

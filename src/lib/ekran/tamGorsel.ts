/**
 * Dikey ekranda afişli duyurunun tam boy afiş slaytı kararı (saf; DOM ve ağ yok) — src/ekran/main.ts kullanır.
 * Afişli duyuru dikey düzende iki slayt olur: önce üst çubuğu olan tam boy afiş, ardından her zamanki afiş + metin slaytı.
 * Tam boy afiş yalnız şu hâllerde gösterilir: düzen dikey, afiş yüklenmiş, saat güvenilir, ezan/vakit animasyonu yok ve
 * afişin gösterileceği SÜRENİN TAMAMI hiçbir vaktin ±10 dakikasına değmiyor. Vakit saatleri yalnız ekranın elindeki
 * Diyanet kaydından okunur (hesaplanmaz); bugünün kaydı yoksa karar «hayır»dır (bilinmeyen = güvenli taraf).
 * İstemci paketi Chromium 70'e iner: yeni API yok.
 */
import { brukselTarih, bugunTarih, SIRA, type Gun } from '../namaz.ts';
import { gunEkle } from './akis.ts';

/** Tam boy afiş slaytının en kısa süresi (sn); normal slayt süresi bundan uzunsa o geçerlidir. */
export const TAM_GORSEL_EN_AZ_SN = 20;
/** Her vaktin öncesinde ve sonrasında tam boy afişin gösterilmediği pay (dk). */
export const TAM_GORSEL_VAKIT_PAYI_DK = 10;

/** Tam boy afiş slaytının süresi (sn): max(20, normal süre). */
export const tamGorselSuresiSn = (normalSn: number): number => Math.max(TAM_GORSEL_EN_AZ_SN, normalSn >= 0 ? normalSn : 0);

/** [simdi, bitis] aralığı, dünün/bugünün/yarının herhangi bir vaktinin ±pay dakikasına değiyor mu? Bugünün kaydı
 *  yoksa (ya da boşsa) true döner: hangi vakitlerin yakın olduğu bilinmiyor, afiş gösterilmez. */
export function vakitPayinaDegiyorMu(gunler: Gun[] | null | undefined, simdi: number, bitis: number, payDk: number = TAM_GORSEL_VAKIT_PAYI_DK): boolean {
  if (!gunler || !gunler.length) return true;
  const bugun = bugunTarih(new Date(simdi));
  let bugunVar = false;
  for (const g of gunler) if (g.tarih === bugun) { bugunVar = true; break; }
  if (!bugunVar) return true;
  const gunSet = [gunEkle(bugun, -1), bugun, gunEkle(bugun, 1)];
  const pay = payDk * 60_000;
  for (const g of gunler) {
    if (gunSet.indexOf(g.tarih) < 0) continue;
    for (const v of SIRA) {
      const t = brukselTarih(g.tarih, g[v]).getTime();
      if (simdi <= t + pay && bitis >= t - pay) return true;
    }
  }
  return false;
}

export interface TamGorselGirdisi {
  /** Dikey düzen mi (kişisel okuma görünümü hariç; main.ts karar verir). */
  dikey: boolean;
  /** Afiş görselinin bu ekranda yüklenebileceği biliniyor mu: yüklenmiş ya da henüz denenmemiş/yükleniyor ise true, daha önce hata verdiyse false (ekran yüklemeyi bekler; başarısızsa slayt atlanır). */
  gorselHazir: boolean;
  saatGecerli: boolean;
  /** Ezan / vakit animasyonu katmanı açık mı (sayfada henüz böyle bir katman yok; ileride bağlanır). */
  ezanAktif: boolean;
  simdi: number;
  /** Tam boy afiş slaytının süresi (sn): tamGorselSuresiSn(...). */
  sureSn: number;
  gunler: Gun[] | null | undefined;
}

/** Tam boy afiş slaytı gösterilsin mi? Hayırsa çağıran her zamanki birleşik (afiş + metin) slaytı çizer. */
export function tamGorselGoster(g: TamGorselGirdisi): boolean {
  if (!g.dikey || !g.gorselHazir || !g.saatGecerli || g.ezanAktif) return false;
  return !vakitPayinaDegiyorMu(g.gunler, g.simdi, g.simdi + g.sureSn * 1000);
}

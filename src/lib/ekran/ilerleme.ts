/**
 * Sıradaki vakit satırının ilerleme çubuğu (saf): önceki vakitten sıradaki vakte geçen sürenin payı. Yalnız ekranın
 * elindeki Diyanet saatleri kullanılır (vakit hesaplanmaz); ikisi arasındaki oran düz bir bölmedir. Önceki ya da sıradaki
 * vakit kayıtta yoksa (ör. bugün imsaktan önce ve dünün kaydı yok) null: çubuk çizilmez.
 * Vakit sırası ekranın vurgusuyla aynıdır (secim.ts → vakitGorunumu): imsak, güneş, öğle, ikindi, akşam, yatsı;
 * güneş de bir sınırdır (imsak–güneş arasında sıradaki güneştir).
 */
import { brukselTarih, bugunTarih, SIRA, type Gun, type Vakit } from '../namaz.ts';
import { gunEkle } from './akis.ts';

/** Son bu kadar dakikada çubuk nabız atar (dikey ekran). */
export const SON_DAKIKA = 10;

export interface VakitIlerlemesi {
  onceki: Vakit;
  sonraki: Vakit;
  /** 0–1: önceki vakitten sıradakine geçen sürenin payı. */
  oran: number;
  kalanMs: number;
  /** Sıradaki vakte SON_DAKIKA ya da daha az kaldı. */
  son: boolean;
}

export function vakitIlerlemesi(gunler: Gun[] | null | undefined, simdi: Date): VakitIlerlemesi | null {
  if (!gunler || !gunler.length) return null;
  const bugun = bugunTarih(simdi);
  const tarihler = [gunEkle(bugun, -1), bugun, gunEkle(bugun, 1)];
  const kayit: Array<Gun | undefined> = [undefined, undefined, undefined];
  for (const g of gunler) {
    const i = tarihler.indexOf(g.tarih);
    if (i >= 0) kayit[i] = g;
  }
  if (!kayit[1]) return null;
  const t = simdi.getTime();
  let onceki: { vakit: Vakit; ms: number } | null = null;
  let sonraki: { vakit: Vakit; ms: number } | null = null;
  for (const g of kayit) {
    if (!g) continue;
    for (const v of SIRA) {
      const ms = brukselTarih(g.tarih, g[v]).getTime();
      if (ms <= t) { if (!onceki || ms > onceki.ms) onceki = { vakit: v, ms }; }
      else if (!sonraki || ms < sonraki.ms) sonraki = { vakit: v, ms };
    }
  }
  if (!onceki || !sonraki || !(sonraki.ms > onceki.ms)) return null;
  const oran = Math.min(1, Math.max(0, (t - onceki.ms) / (sonraki.ms - onceki.ms)));
  const kalanMs = sonraki.ms - t;
  return { onceki: onceki.vakit, sonraki: sonraki.vakit, oran, kalanMs, son: kalanMs <= SON_DAKIKA * 60_000 };
}

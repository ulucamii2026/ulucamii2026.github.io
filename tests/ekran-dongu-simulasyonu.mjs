/* Cami ekranı manevi dizi döngüsü simülasyonu: gerçek veriden (src/data/ekran/*.json) ekranın kullandığı yolla
   (ekranIcerigi → slaytListesi, imleç tur tur ilerler; src/ekran/main.ts → turKur) bir tam dolaşımı çıkarır.
   Çalıştırma: node tests/ekran-dongu-simulasyonu.mjs  (yaml'daki ayarlarla)  — test dosyası da bunu içe aktarır. */
import { readFileSync } from 'node:fs';
import { ekranIcerigi } from '../src/lib/ekran/icerik.ts';
import { AHLAK_HADISLERI } from '../src/lib/hadis-verisi.ts';
import { slaytListesi, slaytSuresi } from '../src/lib/ekran/secim.ts';

const oku = (ad) => JSON.parse(readFileSync(new URL(`../src/data/ekran/${ad}.json`, import.meta.url), 'utf8'));

/** Ekranın gerçek içeriği (derlemedeki icerik.json ile aynı yol). */
export const gercekIcerik = () => ekranIcerigi(oku('ayetler'), oku('hadisler'), AHLAK_HADISLERI, oku('dualar'), oku('kartlar'));

/** Tek kısa duyuru: her turda bir slayt (en kısa süre) yer tutar. */
const DUYURU = { id: 'du', tur: 'duyuru', tr: { baslik: 'b', metin: 'm' }, baslangic: '2026-09-01', son: '2099-12-31', hedef: [] };

/** Bir tam dolaşım: imleç ilerletilerek (main.ts gibi) her manevi öğe bir kez görülene dek turlar kurulur.
 *  Dönen `dizi`: görülme sırasıyla manevi öğeler (imleç çeşidi + kimlik); `turlar`: tur başına manevi slayt sayısı. */
export function dolasimSimule(ayar, duyuruSayisi = 1, icerik = gercekIcerik()) {
  const girdi = { duyurular: duyuruSayisi > 0 ? [DUYURU] : [], ayetler: icerik.ayetler, hadisler: icerik.hadisler, dualar: icerik.dualar, kartlar: icerik.kartlar };
  const toplam = icerik.ayetler.length + icerik.hadisler.length + icerik.dualar.length + icerik.kartlar.length;
  const tur = { turHedefSn: ayar.turHedefSn, slayt: ayar.slayt };
  const dizi = [];
  const turlar = [];
  let imlec = null;
  let toplamSn = 0;
  let tursayi = 0;
  while (dizi.length < toplam && tursayi < 10000) {
    const s = slaytListesi(girdi, 'ana', '2026-12-06', tur, { imlec });
    let manevi = 0;
    for (const x of s) {
      toplamSn += slaytSuresi(x.karakter, ayar.slayt);
      if (x.imlec) { dizi.push(x.imlec); manevi++; imlec = x.imlec; }
    }
    turlar.push(manevi);
    tursayi++;
  }
  /* Son tur sarmalı geçebilir (dizinin başı yeniden gelir): istatistik tek dolaşımla sınırlanır. */
  return { dizi: dizi.slice(0, toplam), turlar, toplam, tursayi, dakika: toplamSn / 60 };
}

/** Dizide ardışık aynı kaynağın en uzun serisi: { tur, uzunluk }. `yalnizTur` verilirse yalnız o çeşit sayılır. */
export function enUzunSeri(dizi, yalnizTur) {
  let en = { tur: null, uzunluk: 0 };
  let simdi = 0;
  for (let i = 0; i < dizi.length; i++) {
    simdi = i > 0 && dizi[i].tur === dizi[i - 1].tur ? simdi + 1 : 1;
    if ((!yalnizTur || dizi[i].tur === yalnizTur) && simdi > en.uzunluk) en = { tur: dizi[i].tur, uzunluk: simdi };
  }
  return en;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tests/ekran-dongu-simulasyonu.mjs')) {
  const yaml = readFileSync(new URL('../src/content/ayarlar/ekran.yaml', import.meta.url), 'utf8');
  const sayi = (ad) => Number(new RegExp('^\\s*' + ad + ':\\s*([0-9.]+)', 'm').exec(yaml)[1]);
  const ayar = { turHedefSn: sayi('turHedefSn'), slayt: { tabanSn: sayi('tabanSn'), karakterSn: sayi('karakterSn'), enAzSn: sayi('enAzSn'), enCokSn: sayi('enCokSn') } };
  for (const d of [0, 1]) {
    const r = dolasimSimule(ayar, d);
    const adet = {};
    for (const x of r.dizi) adet[x.tur] = (adet[x.tur] || 0) + 1;
    console.log(JSON.stringify(ayar));
    console.log(`duyuru=${d}: öğe=${r.toplam} tur=${r.tursayi} tur-başına-manevi=${r.turlar[0]} (en az ${Math.min(...r.turlar)}, en çok ${Math.max(...r.turlar)}) dolaşım=${r.dakika.toFixed(1)} dk`);
    console.log(`  çeşitler=${JSON.stringify(adet)} en uzun kart serisi=${enUzunSeri(r.dizi, 'kart').uzunluk} en uzun aynı-kaynak serisi=${JSON.stringify(enUzunSeri(r.dizi))}`);
  }
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { vakitIlerlemesi, SON_DAKIKA } from '../src/lib/ekran/ilerleme.ts';
import { vakitGorunumu } from '../src/lib/ekran/secim.ts';
import { brukselTarih } from '../src/lib/namaz.ts';

/* Sıradaki vakit çubuğu (src/lib/ekran/ilerleme.ts): önceki vakitten sıradakine geçen payın oranı, yalnız Diyanet saatleriyle. */
const gun = (tarih, o = {}) => ({ tarih, hicri: '', imsak: '06:30', gunes: '08:20', ogle: '12:30', ikindi: '14:40', aksam: '16:45', yatsi: '18:20', ...o });
const GUNLER = [gun('2026-12-09'), gun('2026-12-10'), gun('2026-12-11')];
const an = (hm, tarih = '2026-12-10') => new Date(brukselTarih(tarih, hm).getTime());

test('önceki ve sıradaki vakit arasındaki oran', () => {
  const r = vakitIlerlemesi(GUNLER, an('13:35')); // öğle 12:30 → ikindi 14:40 = 130 dk; 65 dk geçti
  assert.equal(r.onceki, 'ogle');
  assert.equal(r.sonraki, 'ikindi');
  assert.ok(Math.abs(r.oran - 0.5) < 1e-9);
  assert.equal(r.son, false);
});

test('tam vakitte yeni aralık başlar (oran 0), vakite 1 sn kala oran ≈ 1', () => {
  assert.equal(vakitIlerlemesi(GUNLER, an('12:30')).oran, 0);
  assert.equal(vakitIlerlemesi(GUNLER, an('12:30')).onceki, 'ogle');
  const son = vakitIlerlemesi(GUNLER, new Date(an('14:40').getTime() - 1000));
  assert.ok(son.oran > 0.9998 && son.oran < 1);
});

test('son 10 dakika: nabız bayrağı sınırda açılır', () => {
  assert.equal(SON_DAKIKA, 10);
  assert.equal(vakitIlerlemesi(GUNLER, new Date(an('14:40').getTime() - 10 * 60_000)).son, true);
  assert.equal(vakitIlerlemesi(GUNLER, new Date(an('14:40').getTime() - 10 * 60_000 - 1000)).son, false);
  assert.equal(vakitIlerlemesi(GUNLER, new Date(an('14:40').getTime() - 1000)).son, true);
});

test('imsaktan önce önceki vakit dünün yatsısı, yatsıdan sonra sıradaki yarının imsakı', () => {
  const sabah = vakitIlerlemesi(GUNLER, an('03:00'));
  assert.equal(sabah.onceki, 'yatsi');
  assert.equal(sabah.sonraki, 'imsak');
  const gece = vakitIlerlemesi(GUNLER, an('22:00'));
  assert.equal(gece.onceki, 'yatsi');
  assert.equal(gece.sonraki, 'imsak');
  assert.ok(gece.oran > 0 && gece.oran < 1);
});

test('imsak ile güneş arasında sıradaki güneştir (ekranın vurgusuyla aynı)', () => {
  const r = vakitIlerlemesi(GUNLER, an('07:00'));
  assert.equal(r.onceki, 'imsak');
  assert.equal(r.sonraki, 'gunes');
});

test('eksik kayıt: bugün yoksa, dün yokken imsaktan önce, yarın yokken yatsıdan sonra null', () => {
  assert.equal(vakitIlerlemesi([gun('2026-12-09'), gun('2026-12-11')], an('10:00')), null);
  assert.equal(vakitIlerlemesi([gun('2026-12-10'), gun('2026-12-11')], an('03:00')), null);
  assert.equal(vakitIlerlemesi([gun('2026-12-09'), gun('2026-12-10')], an('22:00')), null);
  assert.equal(vakitIlerlemesi([], an('10:00')), null);
  assert.equal(vakitIlerlemesi(null, an('10:00')), null);
  // Gün içinde dünün/yarının kaydı gerekmez.
  assert.notEqual(vakitIlerlemesi([gun('2026-12-10')], an('10:00')), null);
});

test('gerçek Diyanet verisi: iki hafta boyunca dakika dakika sıradaki vakit ekranın vurgusuyla aynıdır, oran 0–1', () => {
  const kaynak = JSON.parse(readFileSync(new URL('../src/data/namaz-vakitleri.json', import.meta.url), 'utf8'));
  const gunler = kaynak.gunler;
  const ilk = gunler.findIndex((g, i) => i > 0 && i < gunler.length - 2);
  let sayac = 0;
  for (let gi = ilk; gi < Math.min(gunler.length - 1, ilk + 14); gi++) {
    for (let dk = 0; dk < 24 * 60; dk += 11) {
      const t = new Date(brukselTarih(gunler[gi].tarih, '00:00').getTime() + dk * 60_000);
      const r = vakitIlerlemesi(gunler, t);
      const g = vakitGorunumu(gunler, t);
      assert.ok(r, gunler[gi].tarih + ' ' + dk);
      assert.ok(r.oran >= 0 && r.oran <= 1);
      if (g && g.siradaki) assert.equal(r.sonraki, g.siradaki.vakit, `${gunler[gi].tarih} +${dk} dk`);
      sayac++;
    }
  }
  assert.ok(sayac > 1000);
});

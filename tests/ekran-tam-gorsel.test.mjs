import test from 'node:test';
import assert from 'node:assert/strict';
import { tamGorselGoster, tamGorselSuresiSn, vakitPayinaDegiyorMu, TAM_GORSEL_EN_AZ_SN } from '../src/lib/ekran/tamGorsel.ts';
import { brukselTarih } from '../src/lib/namaz.ts';

/* Dikey ekranda tam boy afiş slaytı kararı (src/lib/ekran/tamGorsel.ts): saf; vakit saatleri Diyanet kaydından verilir. */
const gun = (tarih) => ({ tarih, hicri: '', imsak: '06:30', gunes: '08:20', ogle: '12:30', ikindi: '14:40', aksam: '16:45', yatsi: '18:20' });
const GUNLER = [gun('2026-12-09'), gun('2026-12-10'), gun('2026-12-11')];
const an = (hm, tarih = '2026-12-10') => brukselTarih(tarih, hm).getTime();
const TEMEL = { dikey: true, gorselHazir: true, saatGecerli: true, ezanAktif: false, sureSn: 20, gunler: GUNLER };

test('süre: max(20 sn, normal süre)', () => {
  assert.equal(TAM_GORSEL_EN_AZ_SN, 20);
  assert.equal(tamGorselSuresiSn(15), 20);
  assert.equal(tamGorselSuresiSn(20), 20);
  assert.equal(tamGorselSuresiSn(31.5), 31.5);
  assert.equal(tamGorselSuresiSn(45), 45);
  assert.equal(tamGorselSuresiSn(NaN), 20);
});

test('vakitten uzakta, dikey, afiş hazır: tam boy afiş gösterilir', () => {
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: an('10:00') }), true);
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: an('15:00') }), true);
});

test('yatay düzende, afiş hazır değilken, saat güvensizken ya da ezan katmanı açıkken asla', () => {
  const simdi = an('10:00');
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, dikey: false }), false);
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, gorselHazir: false }), false);
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, saatGecerli: false }), false);
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, ezanAktif: true }), false);
});

test('her vaktin ±10 dakikası: sınır dâhil gösterilmez, 10 dk 1 sn dışında gösterilir', () => {
  for (const hm of ['06:30', '08:20', '12:30', '14:40', '16:45', '18:20']) {
    const t = an(hm);
    for (const fark of [-10 * 60_000, -5 * 60_000, 0, 5 * 60_000, 10 * 60_000]) {
      assert.equal(tamGorselGoster({ ...TEMEL, simdi: t + fark }), false, `${hm} ${fark / 60_000} dk`);
    }
    assert.equal(tamGorselGoster({ ...TEMEL, simdi: t + 10 * 60_000 + 1000 }), true, `${hm} +10 dk 1 sn`);
  }
});

test('afişin süresi vaktin payına girerse (süre boyunca) gösterilmez', () => {
  const ogle = an('12:30');
  // 12:19:50 başlar, 20 sn sürer: 12:20:10'da paya (12:20) girer.
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: ogle - 10 * 60_000 - 10_000 }), false);
  // 12:19:30 başlar, 20 sn: 12:19:50'de biter, payın dışında.
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: ogle - 10 * 60_000 - 30_000 }), true);
  // Uzun süre (45 sn) ile aynı başlangıç paya girer.
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: ogle - 10 * 60_000 - 30_000, sureSn: 45 }), false);
});

test('gece yarısı: dünün yatsısı ve yarının imsakı da hesaba girer', () => {
  // 00:05'te dünün yatsısı (18:20) uzakta; yarının imsakı (06:30) uzakta.
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: an('00:05') }), true);
  // Dünün kaydı olmasa da bugünün kaydı yeter.
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: an('10:00'), gunler: [gun('2026-12-10')] }), true);
  // Bugünün yatsısından 5 dk sonra, yarının kaydı olmasa da yatsı payı içindedir.
  assert.equal(tamGorselGoster({ ...TEMEL, simdi: an('18:25'), gunler: [gun('2026-12-10')] }), false);
});

test('bugünün Diyanet kaydı yoksa ya da liste boşsa karar hayırdır (bilinmeyen = güvenli taraf)', () => {
  const simdi = an('10:00');
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, gunler: [gun('2026-12-09'), gun('2026-12-11')] }), false);
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, gunler: [] }), false);
  assert.equal(tamGorselGoster({ ...TEMEL, simdi, gunler: null }), false);
  assert.equal(vakitPayinaDegiyorMu(undefined, simdi, simdi + 1000), true);
});

test('yaz saati geçişi: Brüksel duvar saatiyle (UTC ofseti değişen günde) pay doğru işler', () => {
  const dst = [gun('2026-10-24'), gun('2026-10-25'), gun('2026-10-26')];
  const ogle = brukselTarih('2026-10-25', '12:30').getTime();
  assert.equal(tamGorselGoster({ ...TEMEL, gunler: dst, simdi: ogle - 9 * 60_000 }), false);
  assert.equal(tamGorselGoster({ ...TEMEL, gunler: dst, simdi: ogle - 11 * 60_000 }), true);
});
